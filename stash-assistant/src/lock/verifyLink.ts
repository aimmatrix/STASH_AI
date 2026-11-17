// Security run S4.1: the /verify/<token> link and what happens once its check passes.
//
// A verify link is a 128-bit token from newToken (brain/identity.ts), single use, VERIFY_LINK_TTL_MS (10 minutes), kept in the person's
// sealed record and bound to that person and ONE pending action from lock/risky.ts VERIFY_ACTIONS (with an optional payload the later
// phase needs, e.g. the new payback details' id). S4.3 and later phases wire it into chat through this API only:
//   createVerifyLink(deps, state, action, payload?) -> the URL to send (the caller saves `state`, as every turn does), or null when
//                                                     PASSKEY_ENABLED is off, the action is unknown or there is no base URL;
//   onVerified(action, hook)                       -> run `hook` once a link for `action` passes its check (returns an unregister).
//
// FAIL-SAFE: a token that is unknown, used, expired, has failed VERIFY_MAX_FAILS checks, or belongs to someone who is stopped is DEAD,
// and every dead token is the same to the outside. The token is removed from the record BEFORE any hook runs, so a hook that throws or a
// second request can never run the action twice. Nothing here logs, and a token never goes into a log, an event, the thread or a model
// payload: it only ever appears in the one URL handed back to the caller.
import type { Deps, UserState, VerifyLinkRecord } from '../types';
import { newToken, cleanToken, tokenLive } from '../brain/identity';
import { passkeyOn, VERIFY_LINK_TTL_MS, VERIFY_LINKS_MAX, VERIFY_MAX_FAILS } from './config';
import { isVerifyAction, type VerifyAction } from './risky';

type Env = Record<string, string | undefined>;

/**
 * Rework 1: an 'enrol' link for someone who already has a passkey must first USE one of theirs (the step-up); the route then marks the
 * link's payload and only then lets the same link add another. FAIL-SAFE: no mark, no adding.
 */
export const STEP_UP_KEY = 'stepUp';
export const STEP_UP_PASSED = 'passed';
export const steppedUp = (l: VerifyLinkRecord): boolean => l.payload?.[STEP_UP_KEY] === STEP_UP_PASSED;

/** The path of a verify page, without the base URL. */
export const verifyPath = (token: string): string => `/verify/${token}`;

const live = (l: VerifyLinkRecord, now: Date): boolean =>
  isVerifyAction(l.action) && tokenLive(l.at, VERIFY_LINK_TTL_MS, now) && (l.fails ?? 0) < VERIFY_MAX_FAILS;

/** Drop the person's dead links (expired, failed out, unknown action). */
export function pruneVerifyLinks(state: UserState, now: Date): void {
  if (!state.verifyLinks) return;
  state.verifyLinks = state.verifyLinks.filter((l) => live(l, now));
  if (state.verifyLinks.length === 0) delete state.verifyLinks;
}

/**
 * A new verify link for `action`, bound to this person. Mutates `state` (the caller saves it). Null when PASSKEY_ENABLED is off, the
 * action is not on VERIFY_ACTIONS, or there is no base URL to build it from (FAIL-SAFE: no link rather than a broken one).
 */
export function createVerifyLink(
  deps: Pick<Deps, 'clock' | 'baseUrl'>, state: UserState, action: VerifyAction, payload?: Record<string, string>, env: Env = process.env,
): string | null {
  if (!passkeyOn(env) || !isVerifyAction(action) || !deps.baseUrl) return null;
  const now = deps.clock.now();
  pruneVerifyLinks(state, now);
  const links = state.verifyLinks ?? [];
  const token = newToken();
  links.push({ token, action, at: now.toISOString(), ...(payload ? { payload: { ...payload } } : {}) });
  while (links.length > VERIFY_LINKS_MAX) links.shift();
  state.verifyLinks = links;
  return `${deps.baseUrl.replace(/\/+$/, '')}${verifyPath(token)}`;
}

/** The person and the live link for a token, or undefined (unknown, used, expired, failed out, or the person is stopped). */
export function findByVerifyToken(deps: Pick<Deps, 'store' | 'clock'>, rawToken: unknown): { state: UserState; link: VerifyLinkRecord } | undefined {
  const t = cleanToken(rawToken);
  if (!t) return undefined;
  const now = deps.clock.now();
  for (const state of deps.store.list()) {
    const link = state.verifyLinks?.find((l) => l.token === t);
    if (!link) continue;
    if (!live(link, now) || state.profile.stopped) return undefined;
    return { state, link };
  }
  return undefined;
}

/** The link is used: removed, with the challenge that was issued for it. Mutates `state` (the caller saves it). */
export function consumeVerifyLink(state: UserState, token: string): void {
  if (state.verifyLinks) {
    state.verifyLinks = state.verifyLinks.filter((l) => l.token !== token);
    if (state.verifyLinks.length === 0) delete state.verifyLinks;
  }
  if (state.passkey?.challenge?.token === token) delete state.passkey.challenge;
}

/** One failed check on this link; at VERIFY_MAX_FAILS it is removed. Mutates `state` (the caller saves it). */
export function noteVerifyFailure(state: UserState, token: string): void {
  const link = state.verifyLinks?.find((l) => l.token === token);
  if (!link) return;
  link.fails = (link.fails ?? 0) + 1;
  if (link.fails >= VERIFY_MAX_FAILS) consumeVerifyLink(state, token);
}

// ---- what happens once the check passes ------------------------------------------------------------------------------------------

export interface VerifiedContext {
  deps: Deps;
  state: UserState;
  action: VerifyAction;
  payload?: Record<string, string>;
  /** 'enrolled' when the check was adding a passkey (S4.3: adding one counts as the check), 'verified' when it was using one. */
  how: 'enrolled' | 'verified';
  /**
   * Final-review rework (lock/strength.ts): an EXISTING passkey was used and it is old enough or came from the bank-link page. The route
   * runs the hooks of a STRONG_ACTION only when this is true; the hooks check it again (FAIL-SAFE: absent is false).
   */
  strong?: boolean;
}

export type VerifiedHook = (ctx: VerifiedContext) => void | Promise<void>;

const hooks = new Map<VerifyAction, Set<VerifiedHook>>();

/** Run `hook` each time a link for `action` passes its check (after the link is used up and the record saved). Returns an unregister. */
export function onVerified(action: VerifyAction, hook: VerifiedHook): () => void {
  const set = hooks.get(action) ?? new Set<VerifiedHook>();
  set.add(hook);
  hooks.set(action, set);
  return () => { set.delete(hook); };
}

/** Every hook for the action, in the order registered. A hook that throws stops the rest and the error reaches the caller (the route). */
export async function runVerifiedHooks(ctx: VerifiedContext): Promise<void> {
  for (const hook of [...(hooks.get(ctx.action) ?? [])]) await hook(ctx);
}

/** Tests only: forget every hook. */
export function clearVerifiedHooks(): void {
  hooks.clear();
}
