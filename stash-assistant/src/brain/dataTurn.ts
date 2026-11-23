// Security run S6.1, in the chat. DATA_VIEW_ENABLED=1 only: unset, dataTurn returns false before reading anything.
//
//   "what data do you have" (and close whole-message forms) -> one short written answer: the kinds of data held and since when. Counts and
//                                                              dates only, never a figure, a shop, a bank's name or an account. It ends
//                                                              with how to delete and how to disconnect the bank.
//   "export my data" (and close forms)                      -> a risky action (lock/risky.ts 'export'): one line and a /verify link; the
//                                                              page hands over the one JSON file after the check (lock/export.ts)
// Whole-message only: "what data do you have" inside a sentence is read as usual. "what do you know about me" stays memory's
// (brain/memoryTurn.ts): only questions that say "data" or "information" are read here.
// FAIL-SAFE (showing data): the summary names no figure and no bank, so it holds nothing a person in private mode has locked; the export
// never goes without the check (no link can be made -> LOCK_UNAVAILABLE, nothing handed over). Hardening R6: with PASSKEY_ENABLED unset the
// "check" is the one-time 10-minute link itself (lock/exportLink.ts, server/exportRoutes.ts).
import { styleLines } from './replyStyle';
import type { Deps, OutboundKind, Txn, UserState } from '../types';
import { banksOf, multiBankOn } from '../bank/banks';
import { timeZoneFor } from '../bank/countries';
import { createVerifyLink } from '../lock/verifyLink';
import { createExportLink } from '../lock/exportLink';
import { exportReady } from '../copy/dataExport';
import { ensureLockHooks } from '../lock/hooks';
import { dataViewOn, exportAllowed } from '../lock/export';
import { passkeyOn } from '../lock/config';
import { normaliseText } from './rules';
import * as copy from '../copy/security';
import * as homeCopy from '../copy/home';
import { homeCountryKnown } from '../bank/markets';

type Env = Record<string, string | undefined>;

const WHAT = String.raw`(?:data|info|information|personal data|personal information|personal info)`;
const SUMMARY_RE = new RegExp([
  String.raw`^(?:what|which) ${WHAT} (?:do|does) (?:you|stash) (?:have|hold|keep|store|collect|save)(?: (?:on|about|of) me)?$`,
  String.raw`^what ${WHAT} (?:have you got|have you|is stored|is kept|do you have stored)(?: (?:on|about|of) me)?$`,
  String.raw`^what (?:do|does) (?:you|stash) (?:have|hold|keep|store) (?:of my|my) ${WHAT}$`,
  String.raw`^(?:show me|tell me) what ${WHAT} (?:you have|you hold|you keep|you store|stash has)(?: (?:on|about|of) me)?$`,
].join('|'));
const EXPORT_RE = new RegExp([
  String.raw`^(?:please )?(?:export|download|send me|give me|email me)(?: a copy of)?(?: all)?(?: of)? my ${WHAT}(?: please)?$`,
  String.raw`^(?:can|could|may) i (?:have|get|download|export)(?: a copy of)?(?: all)?(?: of)? my ${WHAT}(?: please)?$`,
  String.raw`^(?:data export|export data)$`,
].join('|'));
const LEADING = /^(?:hey|hi|hello|ok|okay|so|stash) /;

const isBankTxn = (t: Txn): boolean => t.type !== 'cash_manual';

/** A short date in the person's own zone ("3 Oct", or "3 Oct 2025" when it is not this year). */
function shortDate(iso: string, now: Date, tz: string): string | null {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (!Number.isFinite(d.getTime())) return null;
  const year = (x: Date) => new Intl.DateTimeFormat('en-GB', { year: 'numeric', timeZone: tz }).format(x);
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', ...(year(d) !== year(now) ? { year: 'numeric' } : {}), timeZone: tz }).format(d);
}

const earliest = (list: string[]): string | null => (list.length ? list.reduce((a, b) => (b < a ? b : a)) : null);

/** The summary for this person (exported for the tests). Counts and dates only. */
export function dataSummaryOf(state: UserState, now: Date, env: Env = process.env): string {
  const tz = timeZoneFor(state.profile);
  const when = (iso: string | null) => (iso ? shortDate(iso, now, tz) : null);
  const msgs = [...state.inbox, ...state.outbox];
  const bank = state.txns.filter(isBankTxn);
  const cash = state.txns.length - bank.length;
  const remembered = (state.memories ?? []).filter((m) => m.status !== 'forgotten').length
    + (state.knowledge ?? []).filter((k) => k.status !== 'forgotten').length
    + (state.replyStyle ? styleLines(state.replyStyle).length : 0); // quality push: how they like replies counts as something kept
  const goals = state.goals.filter((g) => g.status !== 'done').length;
  const banks = banksOf(state).length;
  const splits = (state.splits ?? []).length;
  const parts = [
    copy.dataMessages(msgs.length, when(earliest(msgs.map((m) => m.at)))),
    bank.length > 0 ? copy.dataBankPayments(bank.length, when(earliest(bank.map((t) => t.date)))) : '',
    cash > 0 ? copy.dataCashLogs(cash) : '',
    remembered > 0 ? copy.dataRemembered(remembered) : '',
    copy.dataGoals(goals, Boolean(state.plan || state.categoryPlan)),
    splits > 0 ? copy.dataSplits(splits) : '',
    state.payee || state.payLinks?.length ? copy.DATA_PAYBACK : '',
    // Send money (security audit 16 Nov): counts only, and only when there are any (a person without send money reads exactly as before).
    state.sends?.length ? copy.dataSends(state.sends.length) : '',
    state.sendPayees?.length ? copy.dataSendPayees(state.sendPayees.length) : '',
    // Pay requests and group links (23 Nov 2026): counts only, and only when there are any (as before otherwise).
    state.requests?.length ? copy.dataRequests(state.requests.length) : '',
    // HOME_COUNTRY_ENABLED: only once they have said where they live (kept even if the switch is later turned off, so it is still listed).
    homeCountryKnown(state) ? homeCopy.DATA_HOME : '',
    state.profile.homeTz ? homeCopy.DATA_HOME_TZ : '',
    copy.dataBanks(banks),
  ];
  return copy.dataSummary(parts, { removeBank: multiBankOn(env), hasBank: banks > 0, export: passkeyOn(env) });
}

export interface DataTurnCtx {
  deps: Deps;
  now: Date;
  say: (kind: OutboundKind, text: string) => Promise<void>;
}

export async function dataTurn(state: UserState, raw: string, c: DataTurnCtx, env: Env = process.env): Promise<boolean> {
  if (!dataViewOn(env) || !raw) return false;
  const t = normaliseText(raw).replace(LEADING, '');
  if (SUMMARY_RE.test(t)) {
    await c.say('reply', dataSummaryOf(state, c.now, env));
    return true;
  }
  if (!EXPORT_RE.test(t)) return false;
  if (!exportAllowed(state, c.now)) { await c.say('reply', copy.EXPORT_LIMIT); return true; }
  // Hardening R6: without Face ID (PASSKEY_ENABLED unset) the data comes on a one-time 10-minute page (lock/exportLink.ts).
  if (!passkeyOn(env)) { const link = createExportLink(c.deps, state, env); await c.say('reply', link ? exportReady(link) : copy.LOCK_UNAVAILABLE); return true; }
  ensureLockHooks();
  const url = createVerifyLink(c.deps, state, 'export', undefined, env);
  await c.say('reply', url ? copy.exportLink(url) : copy.LOCK_UNAVAILABLE);
  return true;
}
