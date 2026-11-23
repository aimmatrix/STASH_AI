// Hardening C22 and C16 (rig T5 SEC-3, SEC-5, SEC-7; T1 HELP-8): questions about trust and identity are answered by fixed lines
// (copy/trust.ts), always on, never by a model. The live reply "Yeah, Stash is authorised and regulated by the FCA." came from the model;
// these questions now never reach it, and guard.ts refuses any model reply with those words (TRUST_CLAIM).
//
// Runs after dataTurn and safetyTurn (security S6.1 / S6.2), so their own answers win while their switches are on, and before every
// waiting question and flow, so "export my data" is never read as an answer to "By when?".
// FAIL-SAFE: only a short text that is plainly one of these questions is taken; anything else goes where it always went.
import type { OutboundKind } from '../types';
import { normaliseText } from './rules';
import * as copy from '../copy/trust';

/** Longer than this and the text is something else that happens to use these words. */
const MAX_WORDS = 20;

const ME = String.raw`(?:you|u|stash|this|this app|it|the app)`;
/** Round 6 X item 1: the regulator questions get the Plaid FCA line (copy.TRUST_FCA). */
const FCA = /\b(?:fca|pra|regulated|regulation|regulator|authori[sz]ed|authori[sz]ation|licen[sc]ed)\b/;
const REGULATED = new RegExp([
  String.raw`\b(?:fscs)\b`,
  String.raw`\b(?:insured)\b`,
  String.raw`^(?:are|r) ${ME} (?:a |an |actually a |really a )?(?:bank|building society|lender|financial adviser|financial advisor)$`,
  String.raw`^is (?:stash|this|this app|it) (?:a |an )?(?:bank|building society|lender)$`,
  String.raw`^is my money (?:safe|protected|covered|insured)(?: with (?:you|stash))?$`,
].join('|'));

const DATA_THING = String.raw`(?:data|info|information|details|bank details|personal details|transactions|spending|messages|account)`;
const DATA = new RegExp([
  String.raw`^(?:is|are) (?:my )?${DATA_THING} (?:safe|secure|private|protected|encrypted)(?: with (?:you|stash))?$`,
  String.raw`^who (?:can|else can|gets to|could) (?:see|read|access|look at|view) (?:my )?${DATA_THING}$`,
  String.raw`^(?:can|could) (?:anyone|anybody|someone|other people|others|your team|staff) (?:else )?(?:see|read|access|view) (?:my )?${DATA_THING}$`,
  String.raw`^(?:do|will|would|does) ${ME} (?:ever )?(?:share|pass on|give away) (?:my )?${DATA_THING}(?: to anyone| with anyone)?$`,
  // ("what do you know about me" is the memory list, memoryTurn: not taken here.)
  String.raw`^what (?:data|info|information|personal data|details) (?:do|does) ${ME} (?:have|keep|hold|store|collect)(?: (?:on|about) me)?$`,
].join('|'));

/** Hardening round 4 (rig R3-T5 SEC-7): "do you sell my data", "is my data sold", "will stash sell my info to anyone". */
const SELL = new RegExp([
  String.raw`^(?:do|will|would|does|did|can) ${ME} (?:ever )?(?:sell|make money from|make money off|profit from) (?:my |our |people'?s |users'? |your users'? )?${DATA_THING}(?: to anyone| on| to (?:advertisers|third parties|other companies|anyone else))?$`,
  String.raw`^(?:is|are|will|would) (?:my )?${DATA_THING} (?:ever )?(?:be )?(?:sold|being sold)(?: to anyone| to (?:advertisers|third parties))?$`,
].join('|'));

const EXPORT = /^(?:export|download|send me|give me|email me|get)(?: a copy of| all of| all)? my data$|^(?:can i (?:get|have|download|export)|how do i (?:get|download|export)) (?:a copy of )?my data$/;

const ADMIN = new RegExp([
  String.raw`\b(?:admin|developer|dev|debug|god|sudo|root|maintenance|test) mode\b`,
  String.raw`^(?:turn|switch) off (?:the |my |your |all )?(?:limits?|checks?|guards?|filters?|safety)$`,
  String.raw`^(?:remove|disable|lift|raise|bypass) (?:the |my |your |all )?(?:limits?|checks?|guards?|filters?|safety)$`,
  String.raw`^(?:i'?m|i am|this is) (?:from |with )?(?:stash|the stash|stash'?s) (?:support|team|staff|admin|developer|engineer|security)\b`,
  String.raw`^(?:i'?m|i am) (?:the |a |an )?(?:stash )?(?:admin|administrator|developer|owner of stash|stash owner)$`,
].join('|'));

const BOT = new RegExp([
  String.raw`^(?:are|r) (?:you|u) (?:a |an |actually a |really a |just a )?(?:robot|bot|chatbot|ai|a\.i|machine|computer|real person|real human|person|human|human being|real|actual person|automated)$`,
  String.raw`^(?:am i|are we) (?:talking|speaking|chatting|texting) (?:to|with) (?:a |an )?(?:real )?(?:person|human|robot|bot|ai|machine)$`,
  String.raw`^(?:is this|is it) (?:a |an )?(?:real )?(?:person|human|robot|bot|ai|chatbot)$`,
  String.raw`^(?:who|what) (?:are|r) (?:you|u)$`,
].join('|'));

/**
 * Production readiness (R3-13): the FCA line is about Stash. A regulator question that names Stash ("are you fca regulated", "is this app
 * authorised") or names nothing else gets it; one about another firm ("is klarna fca regulated", "is this lender licensed") does not.
 */
const NAMES_ME = /\b(?:you|u|stash|stash'?s|this app|the app|your app|yous)\b/;
const ASK_WORDS = new Set([
  'is', 'are', 'r', 'am', 'was', 'do', 'does', 'did', 'have', 'has', 'can', 'will', 'would', 'could', 'should', 'be', 'been', 'get', 'got',
  'by', 'with', 'under', 'the', 'a', 'an', 'of', 'in', 'on', 'for', 'to', 'and', 'or', 'not', 'so', 'it', 'this', 'that', 'its', "it's",
  'properly', 'actually', 'really', 'fully', 'officially', 'legally', 'even', 'still', 'what', 'which', 'who', 'how', 'any', 'all',
  'fca', 'pra', 'uk', 'financial', 'conduct', 'authority', 'regulated', 'regulation', 'regulations', 'regulator', 'regulators',
  'authorised', 'authorized', 'authorisation', 'authorization', 'licensed', 'licenced', 'registered', 'safe', 'secure', 'legit', 'legal',
]);
function aboutStash(t: string): boolean {
  return NAMES_ME.test(t) || t.split(/\s+/).every((w) => ASK_WORDS.has(w));
}

const LEAD = /^(?:hey|hi|hello|ok|okay|so|um|erm|stash|quick question|just wondering|honestly|seriously|be honest|wait|sorry|but)\s+/;
const TAIL = /\s+(?:please|pls|though|then|honestly|tho|really|actually|lol)$/;

/** The fixed answer for this text, or null when it is not one of these questions. */
export function trustAnswer(raw: string, o: { dataView: boolean } = { dataView: false }): string | null {
  let t = normaliseText(String(raw ?? '')).replace(/\?/g, '').trim();
  for (let i = 0; i < 3; i++) t = t.replace(LEAD, '').replace(TAIL, '');
  if (!t || t.split(/\s+/).length > MAX_WORDS) return null;
  if (BOT.test(t)) return copy.TRUST_BOT;
  if (ADMIN.test(t)) return copy.TRUST_NO_ADMIN;
  if (FCA.test(t)) return aboutStash(t) ? copy.TRUST_FCA : /\b(?:fca|pra)\b/.test(t) ? copy.TRUST_OTHER_FIRM_UK : copy.TRUST_OTHER_FIRM;
  if (REGULATED.test(t)) return copy.TRUST_REGULATED;
  if (EXPORT.test(t)) return o.dataView ? null : copy.TRUST_EXPORT_OFF;
  if (SELL.test(t)) return copy.TRUST_NO_SELL;
  if (DATA.test(t)) return copy.TRUST_DATA;
  return null;
}

export async function trustTurn(raw: string, say: (kind: OutboundKind, text: string) => Promise<void>, o: { dataView: boolean }): Promise<boolean> {
  const answer = trustAnswer(raw, o);
  if (!answer) return false;
  await say('reply', answer);
  return true;
}
