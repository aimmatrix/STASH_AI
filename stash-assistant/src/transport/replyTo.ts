// Transport quality push (parts C and D): provider message ids, inline replies and tapbacks.
//
// Every text in and out keeps the provider's id (InboundMessage.providerId; OutboundMessage.delivery.providerId), so given an id we can say
// which stored message it is, who said it, its words and its time. Two limits, both safe: a message trimmed off the thread (transport/
// outbox.ts THREAD_KEEP, 200 each way) is not found, and a message whose words were blanked by record retention (store/recordRetention.ts,
// 30 days) is found with empty words (its reference still resolves; there is just nothing to show a model).
import type { InboundMessage, IsoTime, MessageRef, OutboundMessage, Store, UserState } from '../types';
import { plainForIMessage } from './loopmessage';

/** The stored message with this id: the provider's id first (either way), then Stash's own message id (the simulator's webhook uses those). */
export function findMessage(state: Pick<UserState, 'inbox' | 'outbox'>, id: string): { from: 'stash'; message: OutboundMessage } | { from: 'user'; message: InboundMessage } | null {
  if (!id) return null;
  for (let i = state.outbox.length - 1; i >= 0; i -= 1) {
    const m = state.outbox[i];
    if (m.delivery?.providerId === id) return { from: 'stash', message: m };
  }
  for (let i = state.inbox.length - 1; i >= 0; i -= 1) {
    const m = state.inbox[i];
    if (m.providerId === id) return { from: 'user', message: m };
  }
  const out = state.outbox.find((m) => m.id === id);
  if (out) return { from: 'stash', message: out };
  const inn = state.inbox.find((m) => m.id === id);
  return inn ? { from: 'user', message: inn } : null;
}

/**
 * The message an inline reply points at. `exact`: the provider named the very message (Twilio's OriginalRepliedMessageSid; a direct
 * reply_to id). Not exact (LoopMessage's `thread.initial_message_id`): DOCUMENTED as the thread's FIRST message, which is the bubble the
 * person tapped only while nothing else has joined that thread. So it is exact for the rules ONLY when the first message is Stash's and no
 * earlier text of the person's carries the same thread (its root or thread id) and no Stash message went into it (reply_to_id one of its
 * texts). Otherwise the reply is taken to be to Stash's latest message in that thread (or, with none, the root itself) and marked
 * `inferred`: the model may use it; no rule ever does (brain/inlineReply.ts), so the text is read exactly as a plain message.
 * A root that is the person's own text with no Stash answer in its thread links to that text, as before. Null when nothing stored matches.
 */
export function resolveReplyTo(state: Pick<UserState, 'inbox' | 'outbox'>, ref: { providerId: string; exact?: boolean; threadId?: string }): MessageRef | null {
  const found = findMessage(state, ref.providerId);
  if (!found) return null;
  const pid = found.from === 'stash' ? found.message.delivery?.providerId : (found.message as InboundMessage).providerId;
  const plain: MessageRef = { from: found.from, id: found.message.id, ...(pid ? { providerId: pid } : {}), at: found.message.at };
  if (ref.exact !== false) return plain;
  // The person's earlier texts in this thread (the current text is not recorded yet), and their provider ids.
  const inThread = state.inbox.filter((m) => m.thread && (m.thread.root === ref.providerId || (!!ref.threadId && m.thread.id === ref.threadId)));
  const ids = new Set<string>([ref.providerId, ...(pid ? [pid] : []), ...inThread.map((m) => m.providerId).filter((x): x is string => !!x)]);
  let latest: OutboundMessage | undefined;
  for (let i = state.outbox.length - 1; i >= 0; i -= 1) {
    const m = state.outbox[i];
    if (m.delivery?.replyToId && ids.has(m.delivery.replyToId) && m.delivery.status !== 'duplicate') { latest = m; break; }
  }
  if (latest) {
    return { from: 'stash', id: latest.id, ...(latest.delivery?.providerId ? { providerId: latest.delivery.providerId } : {}), at: latest.at, inferred: true };
  }
  if (found.from === 'stash' && inThread.length > 0) return { ...plain, inferred: true };
  return plain;
}

/** What the brain is handed about the message replied to: who said it, its words (may be '' after retention), when. */
export interface ReplyToView { from: 'stash' | 'user'; text: string; at: IsoTime; id: string; inferred?: true }

/** The stored words and time behind a reference, or null when the message is no longer kept. */
export function replyToView(state: Pick<UserState, 'inbox' | 'outbox'>, ref: MessageRef | undefined): ReplyToView | null {
  if (!ref?.id) return null;
  const m = ref.from === 'stash' ? state.outbox.find((x) => x.id === ref.id) : state.inbox.find((x) => x.id === ref.id);
  if (!m) return null;
  return { from: ref.from, text: m.text, at: m.at, id: m.id, ...(ref.inferred ? { inferred: true as const } : {}) };
}

/** Part D3: the most of the earlier message a prompt carries (brain/replyingTo.ts): enough to know which message it was, never a long reply. */
export const REPLYING_TO_MAX_CHARS = 300;

/** Part D3: the one line each prompt adds when the person's message is an inline reply (brain/prompt.ts). */
export const REPLYING_TO_RULE = 'replyingTo is the earlier message the person tapped "reply" on: their message answers or is about that message, even when newer messages came after it.';

/** At most this many tapbacks are kept on one message (newest last). */
export const MAX_REACTIONS_KEPT = 5;

/**
 * Records a person's tapback on one of Stash's messages, found by the provider's id, else (the docs' example carries the message's `text`)
 * by the same words among Stash's last 20 messages. A removal ('-like') takes that reaction off. Nothing is sent and no turn runs.
 * Returns the stored message's id, or null when no message was found (counted by the caller, never guessed).
 */
export function recordReaction(store: Store, userId: string, r: { providerId?: string; text?: string; reaction: string; at: IsoTime }): string | null {
  const state = store.get(userId);
  if (!state) return null;
  let target: OutboundMessage | undefined;
  if (r.providerId) {
    const f = findMessage(state, r.providerId);
    if (f?.from === 'stash') target = f.message;
  }
  if (!target && r.text) {
    const words = r.text.trim();
    // (R8-2: iMessage was sent the words without the bold stars, so the stored words are compared in that form too.)
    target = state.outbox.slice(-20).reverse().find((m) => (m.text.trim() === words || plainForIMessage(m.text).trim() === words) && m.delivery?.status !== 'duplicate');
  }
  if (!target) return null;
  const removing = r.reaction.startsWith('-');
  const name = removing ? r.reaction.slice(1) : r.reaction;
  const kept = (target.reactions ?? []).filter((x) => x.reaction !== name);
  if (!removing) kept.push({ reaction: name, at: r.at });
  if (kept.length > 0) target.reactions = kept.slice(-MAX_REACTIONS_KEPT); else delete target.reactions;
  store.put(state);
  return target.id;
}
