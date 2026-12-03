// Owner, 3 Dec 2026 (WhatsApp after 24 hours): the quick-reply buttons on the templates Stash sends outside the 24-hour window.
//
// WhatsApp lets Stash send only an approved template once a person has been quiet for 24 hours, and a template can only say one fixed
// line. So each of these templates carries one button. A tap is a text FROM the person saying the button's own words (Twilio: Body and
// ButtonText), which opens the window again, and Stash then says the whole thing in its own words, as it does on iMessage:
//
//   "Send the link"      on "It's time for the £20 to Jay you booked."  -> the payment is set up and the approval link goes (sendLater.ts)
//   "Full recap"         on the weekly recap                            -> the full review, now (it used to wait for the next allowed time)
//   "Ask me"             on "I have a quick question..."                -> the question that was waiting
//   "How am I doing?"    on the money-in note                           -> read as the question it is, by the rules that always read it
//
// Typing the same words does the same. Each is only read as a tap while its template is really waiting for one; otherwise the text is
// read as any other (so "send the link" with nothing booked still means what it did before).
import type { Deps, OutboundKind, UserState } from '../types';
import { timeZoneFor } from '../bank/countries';
import { toLocalIsoDay } from '../clock';
import * as copy from '../copy/messages';
import { newThingLead } from '../copy/afford';
import { nextQuestion } from '../engine/questions';
import { privateModeOn } from '../lock/privateMode';
import { normaliseText } from './rules';
import { peopleQuestionAsked } from './peopleMoney';
import { sendTheLinkTurn } from './sendLater';

/** The "Ask me" tap is answered for this long after the template went. */
export const QUESTION_NUDGE_MAX_MS = 7 * 24 * 60 * 60 * 1000;

/** The nudge was tapped after its question was settled another way. */
export const NOTHING_TO_ASK = "That's sorted now, so there's nothing to ask. Thanks.";

const FULL_RECAP = /^(?:show me |send me |see )?(?:the |my )?full recap(?: please| pls)?$/;
const ASK_ME = /^(?:ok(?:ay)? |yes |yep |go on |sure )?ask me(?: then| now| please| pls)?$/;

export interface TapCtx {
  deps: Deps;
  now: Date;
  say: (kind: OutboundKind, text: string) => Promise<void>;
  /** A reply that names a payer or a payee (private mode: it goes behind the link). */
  sayPrivate: (kind: OutboundKind, text: string) => Promise<void>;
}

/** True when the text was a tap (or the same words) on a template that was waiting for it, and it has been answered. */
export async function tapTurn(state: UserState, raw: string, c: TapCtx): Promise<boolean> {
  if (!raw || state.profile.stopped) return false;
  if (await sendTheLinkTurn(c.deps, state, raw, c.now, c.sayPrivate)) return true;
  const t = normaliseText(raw).replace(/[?.!]+$/, '').trim();
  if (FULL_RECAP.test(t)) return fullRecap(state, c);
  if (ASK_ME.test(t)) return askMe(state, c);
  return false;
}

/** The weekly recap's headline went as a template: the full review goes now, worded for the week they are in. */
async function fullRecap(state: UserState, c: TapCtx): Promise<boolean> {
  const held = state.flags.heldReview;
  // (Private mode: the hidden form went, and the review is released by the private-mode link, as before.)
  if (!held?.templated || state.flow || privateModeOn(state)) return false;
  const today = toLocalIsoDay(c.now, timeZoneFor(state.profile));
  await c.say('weekly_review', copy.weeklyReview(held.review, undefined, { late: held.day < today }));
  if (held.flow) state.flow = { type: 'leftover', ...held.flow, at: c.now.toISOString() };
  delete state.flags.heldReview;
  return true;
}

/** "I have a quick question" went as a template: the question that was waiting is asked now. */
async function askMe(state: UserState, c: TapCtx): Promise<boolean> {
  const flags = state.flags;
  const at = Date.parse(flags.questionNudgeAt ?? '');
  if (!Number.isFinite(at) || c.now.getTime() - at > QUESTION_NUDGE_MAX_MS || c.now.getTime() < at) return false;
  // A question already open, or a flow: the words are read as an answer to that, as before.
  if (state.flow || state.questions.some((q) => q.status === 'asked')) return false;
  delete flags.questionNudgeAt;
  const q = nextQuestion(state.questions.filter((x) => x.kind !== 'basket' && x.kind !== 'split_paid'));
  if (!q) { await c.say('reply', NOTHING_TO_ASK); return true; }
  await c.sayPrivate('question', copy.appendQuestion(newThingLead(), q));
  peopleQuestionAsked(state, q, c.now); // (marks it asked, whatever its kind)
  flags.lastQueuedQuestionDay = toLocalIsoDay(c.now, timeZoneFor(state.profile));
  return true;
}
