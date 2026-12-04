// Security run S6.2: straight answers about safety. SAFETY_ANSWERS_ENABLED=1 only: unset, safetyTurn returns false before reading
// anything, and these questions go where they always went.
//
// Written replies (copy/security.ts), chosen by rules on the WHOLE question, never by a model, so they cannot drift:
//   "can you move my money" / "can you make payments"       -> SAFETY_MOVE_MONEY, or SAFETY_MOVE_MONEY_SEND while SEND_MONEY_ENABLED=1
//                                                              (P3 after owner answer 192: "Stash never moves money without your
//                                                              approval at your bank"; unset, the answer is byte-identical to before)
//   "is my data safe" / "who can see my data"               -> SAFETY_DATA_SAFE
//   "do you train ai on my data" / "is my data used for ai" -> SAFETY_AI_TRAINING, ONLY while it is true (trainingLineTrue below)
//   "is this really stash" / "are you a scam"               -> SAFETY_REALLY_STASH
// The fifth (a secret typed in chat) is S2.2's (brain/secretTurn.ts, SECRET_REPLY): reused there, not repeated here.
// FAIL-SAFE: a question that is not one of these, word for word (filler aside), is read as today. The AI-training line is never sent
// while any provider that could be called is unconfirmed: that question is then read as today.
import type { OutboundKind } from '../types';
import { confirmedProviders, featureOn, providerGuardOn } from '../features';
import { unconfirmedProviders } from './llm';
import { normaliseText } from './rules';
import * as copy from '../copy/security';

type Env = Record<string, string | undefined>;

/** SAFETY_ANSWERS_ENABLED: on only when exactly '1'. */
export function safetyAnswersOn(env: Env = process.env): boolean {
  return env.SAFETY_ANSWERS_ENABLED === '1';
}

/**
 * Is "your data isn't used to train AI" true right now? Only with PROVIDER_GUARD=1 and EVERY provider that could be called on
 * CONFIRMED_PROVIDERS: every model provider with a key (llm.ts unconfirmedProviders lists any that is not) and, when search can run
 * (SEARCH_ENABLED=1 and a PARALLEL_API_KEY), Parallel. Stricter than the guard itself (which already never calls an unconfirmed one): a
 * keyed provider that is not confirmed withholds the line too. FAIL-SAFE: a doubt is "not true", and the question is read as today.
 */
export function trainingLineTrue(env: Env = process.env): boolean {
  if (!providerGuardOn(env)) return false;
  if (unconfirmedProviders(env).length > 0) return false;
  const searchKeyed = featureOn(env, 'SEARCH_ENABLED') && Boolean(env.PARALLEL_API_KEY?.trim());
  return !searchKeyed || confirmedProviders(env).has('parallel');
}

const LEAD = /^(?:hey|hi|hello|ok|okay|so|um|erm|stash|quick question|just wondering|honestly|seriously|be honest)\s+/;
const TAIL = /\s+(?:please|pls|though|then|honestly)$/;

const YOU = String.raw`(?:you|stash|this app|this)`;
const MONEY = String.raw`(?:my )?(?:money|funds|cash|savings)`;
const MOVE_RE = new RegExp([
  String.raw`^(?:can|could|will|would|do|does) ${YOU} (?:ever )?(?:move|transfer|send) ${MONEY}(?: for me| from my (?:bank|account)| out of my (?:bank|account))?$`,
  String.raw`^(?:can|could|will|would|do|does) ${YOU} (?:ever )?(?:make|send) (?:payments|a payment|transfers|a transfer)(?: for me| from my (?:bank|account))?$`,
  String.raw`^(?:can|could|does|will) ${YOU} (?:pay|pay for) (?:things|stuff|bills|my bills)(?: for me)?$`,
].join('|'));
const DATA = String.raw`(?:my )?(?:data|info|information|details|personal data|bank data|bank details|transactions|spending)`;
const SAFE_RE = new RegExp([
  String.raw`^(?:is|are) ${DATA} (?:safe|secure|private|protected)(?: with (?:you|stash))?$`,
  String.raw`^who (?:can|else can|gets to) (?:see|read|access|look at) ${DATA}$`,
  String.raw`^(?:can|could) (?:anyone|anybody|someone|other people|others) (?:else )?(?:see|read|access) ${DATA}$`,
  String.raw`^how (?:do you|does stash) (?:keep|protect) ${DATA} (?:safe|secure|private)$`,
].join('|'));
const AI = String.raw`(?:ai|an ai|the ai|your ai|ai models?|models?|llms?|chatgpt|gpt)`;
const TRAIN_RE = new RegExp([
  String.raw`^(?:do|does|will|would) ${YOU} (?:train|use) ${AI} (?:on|with) ${DATA}$`,
  String.raw`^(?:do|does|will|would) ${YOU} (?:train|use) ${DATA} (?:to train|for training|for) ${AI}$`,
  String.raw`^(?:do|does|will|would) ${YOU} train (?:ai |models? )?on ${DATA}$`,
  String.raw`^(?:is|are|will) ${DATA} (?:be )?used (?:to train|for training|for|by|in) ${AI}$`,
  String.raw`^(?:is|are|will) ${DATA} (?:be )?used for (?:ai )?training$`,
  String.raw`^(?:do|does|will) ${AI} (?:get trained|learn|train) (?:on|from) ${DATA}$`,
].join('|'));
const REAL_RE = new RegExp([
  String.raw`^is (?:this|it) (?:really |actually |the real )?stash$`,
  String.raw`^are you (?:really |actually |the real )?stash$`,
  // Not "is this a scam" / "is this legit": the person may be asking about a text someone ELSE sent them (FAIL-SAFE: read as today).
  String.raw`^(?:are you|is stash|is this app|is the stash app) (?:a )?(?:scam|fake|legit|legitimate)$`,
].join('|'));

/**
 * The fixed answer for this whole question, or null (not one of them, or the training line is not true now).
 * `cannotPay` (security review, 4 Dec 2026): sending is switched on for the server but no bank this person has can pay (the beta: UK
 * links only read; brain/sendBetaTurn.ts cannotPayYet). "I only set a payment up when you ask me to" would be untrue for them, so the
 * move-money question is left alone (null) and gets the beta's own "not yet" line, exactly as with this switch off.
 */
export function safetyAnswer(raw: string, env: Env = process.env, o: { cannotPay?: boolean } = {}): string | null {
  let t = normaliseText(String(raw ?? ''));
  for (let i = 0; i < 2; i++) t = t.replace(LEAD, '').replace(TAIL, '');
  if (!t) return null;
  // The answer follows this server's own switch: with sending off no payment request can be made at all, so "No" stays true.
  if (MOVE_RE.test(t)) {
    if (!featureOn(env, 'SEND_MONEY_ENABLED')) return copy.SAFETY_MOVE_MONEY;
    return o.cannotPay ? null : copy.SAFETY_MOVE_MONEY_SEND;
  }
  if (TRAIN_RE.test(t)) return trainingLineTrue(env) ? copy.SAFETY_AI_TRAINING : null;
  if (SAFE_RE.test(t)) return copy.SAFETY_DATA_SAFE;
  if (REAL_RE.test(t)) return copy.SAFETY_REALLY_STASH;
  return null;
}

export async function safetyTurn(raw: string, say: (kind: OutboundKind, text: string) => Promise<void>, env: Env = process.env, o: { cannotPay?: boolean } = {}): Promise<boolean> {
  if (!safetyAnswersOn(env) || !raw) return false;
  const answer = safetyAnswer(raw, env, o);
  if (!answer) return false;
  await say('reply', answer);
  return true;
}
