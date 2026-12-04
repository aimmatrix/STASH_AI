// Owner request, 4 Dec 2026: "users can report issues there in the chat and get it sent to me". A person texts "report a problem: the
// link didn't open", "bug: my balance is wrong", "feedback: love it" or just "REPORT"; their words go to the owner's phone as an iMessage
// (Deps.ownerText, set from REPORT_TEXT_TO or else ALERT_TEXT_TO in server/index.ts) and they get one line back. Rules only: no model is
// called. Always on: with no owner number set up, the person is told to email support instead (never "sent" when it was not).
//
// With no details ("report a problem", "I found a bug", "REPORT") Stash asks what happened and the NEXT text, within REPORT_WAIT_MS, is
// the report ("never mind" drops it). Crisis words, a typed secret (masked) and the security steps are read before this (router.ts).
//
// FAIL-SAFE: only plain report words are taken ("report on my spending" or "I have a problem with my budget" go where they always went);
// at most REPORTS_PER_DAY per person and OWNER_TEXTS_PER_HOUR in all are texted (an owner's phone is never flooded); links in the words
// are broken so the owner can't tap one by mistake; the words are never logged.
import type { Deps, IsoTime, OutboundKind, UserState } from '../types';
import { channelOf } from '../transport';
import { reportCopy as copy } from '../copy/report';
import { errorName } from '../log';

/** How long Stash waits for the report after asking what happened. */
export const REPORT_WAIT_MS = 30 * 60_000;
/** The most reports one person can send in 24 hours. */
export const REPORTS_PER_DAY = 5;
/** The most report texts the owner gets in one hour (a fixed window from the first). */
export const OWNER_TEXTS_PER_HOUR = 30;
/** The most characters of a report the owner gets. */
export const REPORT_MAX_CHARS = 800;
const DAY_MS = 24 * 60 * 60_000;
const HOUR_MS = 60 * 60_000;

type Kind = 'problem' | 'feedback';
type Read = { kind: Kind; words: string | null };

const LEAD = /^(?:hey|hi|hello|ok|okay|so|um|erm|stash|please|pls|sorry|hey stash|hi stash)[\s,!.]+/i;
const ABOUT = String.raw`(?:\s+(?:with|about|in|on|for)\s+(?:stash|you|u|the app|this app|the assistant|this|the chat))?`;
/** What follows the report words: details after a colon, dash or comma, or after "that", "where", "because". */
const DETAIL = String.raw`(?:\s*[:;,.!\-–—]+\s*([\s\S]+)|\s+(?:that|where|because|cos|cause|as|when)\s+([\s\S]+))?`;
const NOUN = String.raw`(?:a |an |this |the |another |one more |some )?(?:problem|issue|bug|fault|glitch|error)s?`;
const INTRO = String.raw`(?:(?:i |i'd |id |i would )?(?:want|need|would like|wanna|like|'d like) to |can i |could i |how (?:do|can|could) i |let me |i'?m going to |gonna )?`;

const PREFIX = /^(report|bug|bug report|problem|issue|feedback)\s*[:\-–—]\s*([\s\S]+)$/i;
const BARE = /^(?:report|bug|bug report|report a bug|report bug|report problem|report issue)[?!.]*$/i;
const REPORT = new RegExp(String.raw`^${INTRO}(?:report|flag|raise)\s+${NOUN}${ABOUT}${DETAIL}[\s.!]*$`, 'i');
const FOUND = new RegExp(String.raw`^(?:i (?:think )?(?:found|'ve found|ve found|have found|spotted|got)|there'?s|theres|there is|found) (?:a |an )?(?:bug|glitch)${ABOUT}${DETAIL}[\s.!]*$`, 'i');
const FEEDBACK = new RegExp(String.raw`^(?:(?:i )?(?:have|got|want to give|wanna give|would like to give|'d like to give|want to leave|can i give|can i leave|how (?:do|can) i (?:give|send|leave))\s+(?:some |a bit of |you some |a little )?feedback|feedback)${ABOUT}${DETAIL}[\s.!]*$`, 'i');

const CANCEL = /^(?:cancel|stop|no|nope|nah|never ?mind|nvm|nothing|forget it|forget that|it'?s fine|its fine|all good|it'?s ok|its ok|don'?t worry|dont worry|no worries|sorted|fixed it|it'?s fixed|its fixed|it works now)[\s!.]*$/i;
const ACK = /^(?:ok|okay|k|kk|yes|yeah|yep|yh|sure|hi|hello|hey|thanks|thank you|ty|cool|right|alright)[\s!.]*$/i;

/** Their words, tidied: curly quotes made plain, spaces squashed, the lead ("hey stash,") taken off. */
function tidy(raw: string): string {
  let t = String(raw ?? '').replace(/[’‘`]/g, "'").replace(/[ \t]+/g, ' ').trim();
  for (let i = 0; i < 3; i++) t = t.replace(LEAD, '');
  return t.replace(/[?]+$/, '').trim();
}

/** A detail worth sending: something more than a word like "pls". */
function detail(s: string | undefined): string | null {
  const d = (s ?? '').trim();
  return d.replace(/[^\p{L}\p{N}]/gu, '').length >= 4 ? d : null;
}

/** "report a problem: the link broke" -> a problem with its words; "REPORT" -> a problem, no words yet; anything else null. */
export function readReport(raw: string): Read | null {
  const t = tidy(raw);
  if (!t) return null;
  const pre = PREFIX.exec(t);
  if (pre) {
    const words = detail(pre[2]);
    return { kind: /^feedback$/i.test(pre[1]) ? 'feedback' : 'problem', words };
  }
  if (BARE.test(t)) return { kind: 'problem', words: null };
  for (const [re, kind] of [[REPORT, 'problem'], [FOUND, 'problem'], [FEEDBACK, 'feedback']] as const) {
    const m = re.exec(t);
    if (m) return { kind, words: detail(m[1] ?? m[2]) };
  }
  return null;
}

/** Links broken so they can't be tapped on the owner's phone ("evil.com/x" -> "evil[.]com/x", "https://" -> "https[:]//"). */
export function defang(text: string): string {
  return text.split(/(\s+)/).map((tok) => (/^(?:[a-z][a-z0-9+.-]*:\/\/)?(?:[\w-]+\.)+[a-z]{2,}(?:[/?#:]\S*)?$/i.test(tok.replace(/[),.!?'"]+$/, ''))
    ? tok.replace(/:\/\//g, '[:]//').replace(/\./g, '[.]')
    : tok)).join('');
}

let ownerWindowStart = -Infinity;
let ownerTextsInWindow = 0;
/** Tests: start the owner's hourly count again. */
export function resetOwnerWindow(): void { ownerWindowStart = -Infinity; ownerTextsInWindow = 0; }
function ownerAllowed(nowMs: number): boolean {
  if (!(nowMs - ownerWindowStart < HOUR_MS)) { ownerWindowStart = nowMs; ownerTextsInWindow = 0; }
  if (ownerTextsInWindow >= OWNER_TEXTS_PER_HOUR) return false;
  ownerTextsInWindow += 1;
  return true;
}

/** Sends the report; answers the line for the person. */
async function pass(state: UserState, kind: Kind, words: string, o: { deps: Deps; now: Date }): Promise<string> {
  const nowMs = o.now.getTime();
  const recent = (state.flags.reportsAt ?? []).filter((at) => nowMs - Date.parse(at) < DAY_MS);
  if (recent.length >= REPORTS_PER_DAY) { state.flags.reportsAt = recent; return copy.TOO_MANY; }
  const text = o.deps.ownerText;
  if (!text || !ownerAllowed(nowMs)) {
    o.deps.log?.(`report: not sent to the owner (${text ? 'hourly limit' : 'no owner number set up'})`);
    return copy.NOT_SENT;
  }
  const clipped = words.length > REPORT_MAX_CHARS ? `${words.slice(0, REPORT_MAX_CHARS)}…` : words;
  const name = state.profile.name?.trim() || 'Someone';
  const who = state.profile.phone ? `${name}, ${state.profile.phone}` : name;
  const channel = channelOf(state) === 'imessage' ? 'iMessage' : 'WhatsApp';
  let why: string | null;
  try {
    why = await text(copy.owner(kind, who, channel, defang(clipped)));
  } catch (err) {
    why = errorName(err);
  }
  if (why !== null) {
    o.deps.log?.(`report: the text to the owner was not sent (${String(why).replace(/[^A-Za-z0-9 ]/g, '').replace(/\d{7,}/g, '').trim().slice(0, 40)})`);
    return copy.NOT_SENT;
  }
  state.flags.reportsAt = [...recent, o.now.toISOString() as IsoTime];
  o.deps.log?.('report: sent to the owner');
  return copy.SENT;
}

/**
 * Will reportTurn take this text? Synchronous on purpose: the router asks it first and only awaits the turn when it does, so every other
 * text goes on in the same tick as before (a payment's background status check is timed against that). Lets a stale wait go.
 */
export function reportWants(state: UserState, raw: string, now: Date, photoOnly = false): boolean {
  const wait = state.flags.reportWait;
  const waiting = wait !== undefined && now.getTime() - Date.parse(wait.at) < REPORT_WAIT_MS;
  if (wait && !waiting) delete state.flags.reportWait;
  if (waiting) return photoOnly || !!raw.trim();
  return !!raw.trim() && readReport(raw) !== null;
}

/**
 * The report turn. True when it answered (nothing else should read the text). `photoOnly`: a picture with no words came in.
 */
export async function reportTurn(
  state: UserState,
  raw: string,
  o: { deps: Deps; now: Date; photoOnly?: boolean; say: (kind: OutboundKind, text: string) => Promise<void> },
): Promise<boolean> {
  const wait = state.flags.reportWait;
  const waiting = wait !== undefined && o.now.getTime() - Date.parse(wait.at) < REPORT_WAIT_MS;
  if (wait && !waiting) delete state.flags.reportWait;
  if (waiting && o.photoOnly) { await o.say('question', copy.NEED_WORDS); return true; }
  if (!raw.trim()) return false;
  const read = readReport(raw);
  if (read && read.words === null) {
    state.flags.reportWait = { at: o.now.toISOString(), kind: read.kind };
    await o.say('question', read.kind === 'feedback' ? copy.ASK_FEEDBACK : copy.ASK_PROBLEM);
    return true;
  }
  if (read && read.words !== null) {
    delete state.flags.reportWait;
    await o.say('reply', await pass(state, read.kind, read.words, o));
    return true;
  }
  if (!waiting) return false;
  const t = tidy(raw);
  if (CANCEL.test(t)) { delete state.flags.reportWait; await o.say('reply', copy.DROPPED); return true; }
  if (ACK.test(t) || !detail(t)) { await o.say('question', wait!.kind === 'feedback' ? copy.ASK_FEEDBACK : copy.ASK_PROBLEM); return true; }
  delete state.flags.reportWait;
  await o.say('reply', await pass(state, wait!.kind, raw.trim(), o));
  return true;
}
