// Hardening R6: "export my data" without Face ID (DATA_VIEW_ENABLED=1 and PASSKEY_ENABLED unset). Built the way verify links work
// (lock/verifyLink.ts): a 128-bit token from newToken, VERIFY_LINK_TTL_MS (10 minutes), single use, dead after VERIFY_MAX_FAILS failed taps,
// kept in the person's sealed record. The page (server/exportRoutes.ts) shows the allow-listed export (lock/export.ts buildExport) once,
// on a tap (a GET never uses the link up, so a link preview cannot spend it). EXPORTS_PER_DAY still applies.
//
// With PASSKEY_ENABLED=1 no export link is made and every one left is dead: the Face ID step stays in front (lock/verifyLink.ts 'export').
// FAIL-SAFE: unknown, used, expired, failed-out, a stopped person's, or any link while the switches say otherwise: the one dead page.
import type { Deps, IsoTime, UserState } from '../types';
import { cleanToken, newToken, tokenLive } from '../brain/identity';
import { passkeyOn, VERIFY_LINK_TTL_MS, VERIFY_MAX_FAILS } from './config';
import { dataViewOn } from './export';

type Env = Record<string, string | undefined>;
type ExportLink = NonNullable<UserState['exportLinks']>[number];

/** At most this many live export links per person (the day limit is 2 anyway). */
export const EXPORT_LINKS_MAX = 2;

/** The path of an export page, without the base URL. */
export const exportPath = (token: string): string => `/export/${token}`;

/** Export links are made and taken only with DATA_VIEW_ENABLED=1 and PASSKEY_ENABLED unset. */
export const exportLinksOn = (env: Env = process.env): boolean => dataViewOn(env) && !passkeyOn(env);

const live = (l: ExportLink, now: Date): boolean => tokenLive(l.at, VERIFY_LINK_TTL_MS, now) && (l.fails ?? 0) < VERIFY_MAX_FAILS;

/** A new export link for this person. Mutates `state` (the caller saves it). Null when off or there is no base URL to build it from. */
export function createExportLink(deps: Pick<Deps, 'clock' | 'baseUrl'>, state: UserState, env: Env = process.env): string | null {
  if (!exportLinksOn(env) || !deps.baseUrl) return null;
  const now = deps.clock.now();
  const links = (state.exportLinks ?? []).filter((l) => live(l, now));
  const token = newToken();
  links.push({ token, at: now.toISOString() as IsoTime });
  while (links.length > EXPORT_LINKS_MAX) links.shift();
  state.exportLinks = links;
  return `${deps.baseUrl.replace(/\/+$/, '')}${exportPath(token)}`;
}

/** The person and the live link for a token, or undefined (see FAIL-SAFE above). */
export function findByExportToken(deps: Pick<Deps, 'store' | 'clock'>, rawToken: unknown, env: Env = process.env): { state: UserState; link: ExportLink } | undefined {
  if (!exportLinksOn(env)) return undefined;
  const t = cleanToken(rawToken);
  if (!t) return undefined;
  const now = deps.clock.now();
  for (const state of deps.store.list()) {
    const link = state.exportLinks?.find((l) => l.token === t);
    if (!link) continue;
    if (!live(link, now) || state.profile.stopped) return undefined;
    return { state, link };
  }
  return undefined;
}

/** The link is used: removed. Mutates `state` (the caller saves it). */
export function consumeExportLink(state: UserState, token: string): void {
  if (!state.exportLinks) return;
  state.exportLinks = state.exportLinks.filter((l) => l.token !== token);
  if (state.exportLinks.length === 0) delete state.exportLinks;
}

/** One failed tap on this link; at VERIFY_MAX_FAILS it is removed. Mutates `state` (the caller saves it). */
export function noteExportFailure(state: UserState, token: string): void {
  const link = state.exportLinks?.find((l) => l.token === token);
  if (!link) return;
  link.fails = (link.fails ?? 0) + 1;
  if (link.fails >= VERIFY_MAX_FAILS) consumeExportLink(state, token);
}
