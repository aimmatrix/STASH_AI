// Transport quality push (part D2): an inline reply ("reply" on one of Stash's messages) to a question, read by rules, no model.
//
// Each turn's last asking message is tagged with the open item it asked about (OutboundMessage.asks: the key state.lastAsk uses, 'q:<id>' or
// 'flow:<type>', and that flow's own `at`). When the person's text is an inline reply to a tagged message, we know exactly which question
// they mean:
//  - that question is still the open one: a bare "1", "yes", "the second one" answers IT, even when Stash has asked something newer since
//    (router.ts route, step 1-alone: it is never parked as "a reply to a newer question");
//  - that question has closed (answered, skipped, expired, or its flow replaced by a newer one of the same kind, such as a second send-money
//    confirmation): a bare answer is NOT used for whatever is open now. One fixed line says so and nothing changes (router.ts routeAll,
//    before send money and every flow). SAFE DIRECTION: a stale "yes" can never confirm a newer or expired money movement;
//  - still open but not the one a bare reply would answer now (a flow opened since): the same, with its own line.
// Only exact references count: a LoopMessage reference inferred from a reply thread (transport/replyTo.ts `inferred`) is for the model only.
// A Stash message that asked nothing tracked (an 'other' question, a statement, a proactive nudge with no set-up question) gives no rule:
// the text is read as it is today, and the model is told what it replies to (part D3).
import type { OutboundMessage, UserState } from '../types';
import { bareReply, plainYesNo } from './setupAnswer';
import { answerOf } from './rules';

/** A closed question's bare answer, not used. */
export const INLINE_CLOSED_LINE = "That question has closed, so I haven't used that answer. Tell me in words what you'd like and I'll sort it.";
/**
 * A bare answer inline-replying to a message that is known NOT to ask the question Stash is waiting on, not used. Review N4: it never says
 * the latest message asks something (it may not), only what is true wherever it is shown: the reply points at a different message from
 * the question that is waiting.
 */
export const INLINE_NOT_CURRENT_LINE = "I haven't used that: you replied to a different message, not the question I'm waiting on. Answer that question, or tell me in words what you'd like.";

const PICK_WORDS = /^(?:the )?(?:first|second|third|fourth|1st|2nd|3rd|4th|last|top|bottom)(?: one)?$/;

/** A reply that only answers something: a yes, no, number, amount, option or "the second one". */
export function answerOnly(raw: string): boolean {
  const t = String(raw ?? '').toLowerCase().replace(/[.!]+$/, '').trim();
  return bareReply(raw) || plainYesNo(raw) || PICK_WORDS.test(t) || answerOf(raw) !== null; // (fix round 3: the shared reader too)
}

/** The open item a Stash message asked about: its tag, else a set-up question whose words it carries (one sent by the scheduler). */
export function askedBy(state: Pick<UserState, 'questions'>, m: OutboundMessage): { key: string; flowAt?: string } | null {
  if (m.asks) return m.asks;
  // (Any copy of the question counts: one asked again later is still the same question.)
  const q = state.questions.find((x) => x.prompt && m.text.includes(x.prompt.replace(/\?[\s\S]*$/, '').slice(0, 40)));
  return q ? { key: `q:${q.id}` } : null;
}

/** Is the item still open, as the same question (a flow of the same kind started again since is a different one)? */
function stillOpen(state: Pick<UserState, 'questions' | 'flow'>, key: string, flowAt: string | undefined): boolean {
  if (key.startsWith('q:')) {
    const id = key.slice(2);
    const q = state.questions.find((x) => x.id === id);
    if (q?.status === 'asked') return true;
    // (A set-up question answered in words is waiting in its own free-text flow, keyed the same.)
    return state.flow?.type === 'free_text_answer' && state.flow.questionId === id;
  }
  if (key.startsWith('flow:')) {
    const f = state.flow;
    if (!f || `flow:${f.type}` !== key) return false;
    return flowAt === undefined || f.at === flowAt;
  }
  return false;
}

/**
 * The question the person's newest text inline-replies to, by rule: its key and whether it is still open. Null when the text is not an
 * exact inline reply to a Stash message that asked a tracked question.
 */
export function inlineReplyTarget(state: Pick<UserState, 'inbox' | 'outbox' | 'questions' | 'flow'>): { key: string; open: boolean } | null {
  const ref = state.inbox.at(-1)?.replyTo;
  if (!ref || ref.from !== 'stash' || ref.inferred || !ref.id) return null;
  const m = state.outbox.find((x) => x.id === ref.id);
  if (!m) return null;
  const asked = askedBy(state, m);
  if (!asked) return null;
  return { key: asked.key, open: stillOpen(state, asked.key, asked.flowAt) };
}

/**
 * The Stash message the newest text is an EXACT inline reply to (never an inferred one), when the text is a bare answer (answerOnly);
 * null otherwise.
 */
export function exactInlineBareTarget(state: Pick<UserState, 'inbox' | 'outbox'>, raw: string): OutboundMessage | null {
  const ref = state.inbox.at(-1)?.replyTo;
  if (!ref || ref.from !== 'stash' || ref.inferred || !ref.id || !answerOnly(raw)) return null;
  return state.outbox.find((x) => x.id === ref.id) ?? null;
}

/** Does this Stash message ask the item open now in state.flow (the same flow, or the set-up question a free-text flow waits on)? */
export function asksOpenFlow(state: Pick<UserState, 'questions' | 'flow'>, m: OutboundMessage): boolean {
  const a = askedBy(state, m);
  const f = state.flow;
  if (!a || !f) return false;
  if (a.key === `flow:${f.type}`) return a.flowAt === undefined || a.flowAt === f.at;
  return f.type === 'free_text_answer' && a.key === `q:${f.questionId}`;
}

/**
 * Review finding 5: is the newest text a bare answer EXACTLY inline-replying to a Stash message other than the latest one Stash sent (an
 * inline reply to the latest is the same as a plain reply) and other than the one `own` accepts? Such an answer points at a different
 * message: no handler may take it for its own waiting question. Read at the start of the turn (before this turn says anything).
 */
export function inlineElsewhere(state: Pick<UserState, 'inbox' | 'outbox'>, raw: string, own: (m: OutboundMessage) => boolean = () => false): boolean {
  const target = exactInlineBareTarget(state, raw);
  if (!target) return false;
  let latest: OutboundMessage | undefined;
  for (let i = state.outbox.length - 1; i >= 0 && !latest; i -= 1) if (state.outbox[i].delivery?.status !== 'duplicate') latest = state.outbox[i];
  return target.id !== latest?.id && !own(target);
}

/**
 * Router, before every handler that takes a bare yes, no or number (review finding 5, narrowed by review N4): is the newest text a bare
 * answer EXACTLY inline-replying to an older Stash message (not the latest: an inline reply to the latest is a plain reply) that is KNOWN
 * not to ask the open flow? Known when:
 *  - the message carries a question tag (askedBy) for a different item than the open flow (a closed one was already answered by
 *    closedInlineAnswer: so this one is still open, and not the flow); or
 *  - it carries none (it asked nothing tracked: a statement, a nudge) while a DIFFERENT message is known to ask the open flow.
 * Anything else is let through to the normal handling, as if the reply were not inline: above all a message with no tag while no message
 * is known to ask the open flow (a question sent before tagging existed, or by the scheduler): it may well be the flow's own question.
 * SAFE DIRECTION for money: a send-money confirmation is always tagged with its flow's `at` when it is asked, so a "yes" to an older,
 * replaced or expired one is refused here or by closedInlineAnswer (an untagged older one is refused because the current one is tagged).
 */
export function inlineNotForOpenFlow(state: Pick<UserState, 'inbox' | 'outbox' | 'questions' | 'flow'>, raw: string): boolean {
  if (!state.flow) return false;
  const target = exactInlineBareTarget(state, raw);
  if (!target || !inlineElsewhere(state, raw) || asksOpenFlow(state, target)) return false;
  if (askedBy(state, target)) return true;
  return state.outbox.some((m) => m.id !== target.id && m.delivery?.status !== 'duplicate' && asksOpenFlow(state, m));
}

/**
 * Router, first thing after the secret and crisis checks (review finding 5: before every handler that takes a bare yes, no or number): a
 * bare answer inline-replying to a question that has CLOSED gets INLINE_CLOSED_LINE and nothing else. Null: route as usual.
 */
export function closedInlineAnswer(state: Pick<UserState, 'inbox' | 'outbox' | 'questions' | 'flow'>, raw: string): string | null {
  const t = inlineReplyTarget(state);
  return t && !t.open && answerOnly(raw) ? INLINE_CLOSED_LINE : null;
}

/**
 * Router, step 1-alone (open item `openKey`): 'answer' when the inline reply is to that very item (it answers it, even if Stash asked
 * something newer since); 'older' when it is to another item still open (a bare answer is not used for this one); null otherwise.
 */
export function inlineAgainstOpen(state: Pick<UserState, 'inbox' | 'outbox' | 'questions' | 'flow'>, openKey: string, raw: string): 'answer' | 'older' | null {
  const t = inlineReplyTarget(state);
  if (!t || !t.open) return null;
  if (t.key === openKey) return 'answer';
  return answerOnly(raw) ? 'older' : null;
}

/** End of turn: tags this turn's last asking message (the one state.lastAsk was made from) with the item it asked about. */
export function tagAskingMessage(state: UserState, sent: readonly OutboundMessage[], askText: string, key: string): void {
  if (key === 'other') return;
  const flowAt = key.startsWith('flow:') && state.flow && `flow:${state.flow.type}` === key ? state.flow.at : undefined;
  for (let i = sent.length - 1; i >= 0; i -= 1) {
    if (sent[i].text !== askText) continue;
    const m = state.outbox.find((x) => x.id === sent[i].id);
    if (m) m.asks = { key, ...(flowAt ? { flowAt } : {}) };
    return;
  }
}
