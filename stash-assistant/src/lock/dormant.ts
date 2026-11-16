// Security run S4.5: a number that went quiet. A phone number can be given to someone else or moved by a SIM swap; the passkey does not
// move with the number, so it (or the bank's own sign-in) is the proof. DORMANT_GUARD=1 only: unset, nothing here is read or written.
//
// "Last proved" is the latest of: the person's last text before the one being read (the inbox, and flags.lastInboundAt /
// lastIMessageAt), the last bank link or re-link that succeeded (onboarding.linkedAt, each bank's linkedAt, lock.bankProvedAt), the last
// passed Face ID check (lock.provedAt) and, for someone who has done none of those, the day they joined. After DORMANT_DAYS with none of
// those the account is dormant. 90 days matches the bank's own consent renewal: someone who never texts but renews the bank link when
// asked is never dormant.
//
// Verify-first finding: a re-link with MULTI_BANK_ENABLED and CONSENT_WARN_ENABLED unset records no time of its own (bank/sync.ts
// completeRelink keeps lastSyncAt, which every daily sync also moves, so it proves nothing). server/linkRoutes.ts records
// lock.bankProvedAt itself at every link, re-link and added bank that succeeds (noteBankProved).
//
// FAIL-SAFE (showing data: when unsure who is asking, do not show it): a time that cannot be read is not a proof, and with no readable
// proof at all the account counts as dormant. Once a text finds the number dormant, lock.dormantSince is kept until a check passes, so the
// texts that follow (which do update lastInboundAt) can never clear it.
import type { BankSync, IsoTime, UserState } from '../types';
import type { LinkedBank } from '../bank/types';
import { linkedAccountIds } from '../bank/banks';
import { tokenLive, RELINK_TTL_MS } from '../brain/identity';

type Env = Record<string, string | undefined>;

/** Days with no proof after which a number is dormant. */
export const DORMANT_DAYS = 90;
/** How long the fresh-start offer (no Face ID, no bank) waits for its YES. */
export const DORMANT_FRESH_START_MS = 10 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** DORMANT_GUARD: on only when exactly '1'. */
export function dormantOn(env: Env = process.env): boolean {
  return env.DORMANT_GUARD === '1';
}

const ms = (iso: string | undefined): number | null => {
  if (typeof iso !== 'string' || !iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : null;
};

const banks = (state: UserState): BankSync[] => [...(state.bank ? [state.bank] : []), ...(state.moreBanks ?? [])];

/**
 * The latest proof, in ms, or null when there is none that can be read. `reading`: the text being read now is the newest inbox entry and
 * has already moved lastInboundAt / lastIMessageAt (transport/outbox.ts recordInbound), so it and those flags at its time are left out.
 */
export function lastProvedMs(state: UserState, o: { reading?: boolean } = {}): number | null {
  const inbox = state.inbox ?? [];
  const current = o.reading ? inbox[inbox.length - 1] : undefined;
  const earlier = current ? inbox.slice(0, -1) : inbox;
  const times: (string | undefined)[] = [
    ...earlier.map((m) => m.at),
    ...[state.flags?.lastInboundAt, state.flags?.lastIMessageAt].filter((t) => !current || t !== current.at),
    state.onboarding?.linkedAt,
    ...banks(state).map((b) => b.linkedAt),
    state.lock?.bankProvedAt,
    state.lock?.provedAt,
    state.profile?.joinedAt,
  ];
  let best: number | null = null;
  for (const t of times) {
    const v = ms(t);
    if (v !== null && (best === null || v > best)) best = v;
  }
  return best;
}

/** True when the number is dormant at `now` (see the top of the file). Never true with DORMANT_GUARD unset. */
export function isDormant(state: UserState, now: Date, o: { reading?: boolean } = {}, env: Env = process.env): boolean {
  if (!dormantOn(env)) return false;
  if (state.lock?.dormantSince) return true;
  const last = lastProvedMs(state, o);
  if (last === null) return true; // FAIL-SAFE: nothing readable proves anything
  return now.getTime() - last > DORMANT_DAYS * DAY_MS;
}

/** A passed check (Face ID used, or the bank's own sign-in): the dormancy ends. Mutates `state` (the caller saves it). True when it was dormant. */
export function endDormancy(state: UserState): boolean {
  const was = !!state.lock?.dormantSince;
  if (state.lock) {
    delete state.lock.dormantSince;
    delete state.lock.freshStartAskedAt;
  }
  return was;
}

/** A bank link, re-link or added bank succeeded (server/linkRoutes.ts): a proof, and the end of any dormancy. DORMANT_GUARD=1 only. */
export function noteBankProved(state: UserState, now: Date, env: Env = process.env): boolean {
  if (!dormantOn(env)) return false;
  state.lock = { ...(state.lock ?? {}), bankProvedAt: now.toISOString() as IsoTime };
  return endDormancy(state);
}

/**
 * The person whose dormancy bank step this token is: dormant, and the token is their first bank's live re-link token (brain/linking.ts
 * relinkUrl made it). A healthy bank's re-link token is otherwise not accepted (brain/linking.ts bankByRelinkToken wants a broken one),
 * so this is the only way a dormant person with a working bank can sign in to it again. Undefined with DORMANT_GUARD unset.
 */
export function findByDormantRelinkToken(list: readonly UserState[], token: string, now: Date, env: Env = process.env): UserState | undefined {
  if (!dormantOn(env) || !token) return undefined;
  return list.find((u) => !!u.lock?.dormantSince && !u.profile.stopped && u.bank?.relinkToken === token && tokenLive(u.bank.relinkTokenAt, RELINK_TTL_MS, now));
}

/**
 * Rework 1 (CRITICAL): a bank sign-in proves a dormant number only when it returns an account this record ALREADY holds: the same
 * provider and an account id in common (or, for Mono, whose stored id is the sealed credential, the same account id once opened). A
 * different account (the number's new holder signing in to their own bank) proves nothing: the caller refuses it, ends that consent at
 * the provider and keeps nothing of it. Unlike bank/banks.ts sameBank, the bank's NAME never counts (two people can bank with Monzo).
 * FAIL-SAFE: anything that cannot be compared (no ids, a seal that will not open) is "not the same".
 */
export function sameHeldAccount(state: UserState, linked: LinkedBank, open?: (sealed: string) => string | null): boolean {
  const held = banks(state).filter((b) => b.provider === linked.provider);
  if (held.length === 0) return false;
  const ids = new Set(held.flatMap((b) => b.accounts.map((a) => a.id)).filter((id) => id && id !== 'mono'));
  if (linkedAccountIds(linked).some((id) => ids.has(id))) return true;
  if (linked.provider !== 'mono' || !linked.credential || !open) return false;
  return held.some((b) => {
    if (!b.credential) return false;
    try { return open(b.credential) === linked.credential; } catch { return false; }
  });
}
