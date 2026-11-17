// Transport quality push (part D3): the message the person's text is an inline reply to, for the two model calls (the classify call and
// the reply). The text being handled is the newest in the inbox (it is recorded before the brain runs, server/inbound.ts), and its stored
// `replyTo` link points at the earlier message. Only words the thread still keeps go: a trimmed message, or one whose words were blanked
// by record retention, gives nothing. Masked like every other turn (prompt.ts), and cut to REPLYING_TO_MAX_CHARS.
import type { ChatContext, UserState } from '../types';
import { REPLYING_TO_MAX_CHARS, replyToView } from '../transport/replyTo';
import { preCut, scrubForModel } from './prompt';

export { REPLYING_TO_MAX_CHARS, REPLYING_TO_RULE } from '../transport/replyTo';

/**
 * The replyingTo field for a ChatContext, or undefined. `since` (private mode): a message from before it is never shown, as for the thread.
 */
export function replyingToFor(state: Pick<UserState, 'inbox' | 'outbox'>, since?: string): ChatContext['replyingTo'] {
  const last = state.inbox.at(-1);
  if (!last?.replyTo) return undefined;
  const v = replyToView(state, last.replyTo);
  if (!v || !v.text.trim() || (since !== undefined && v.at <= since)) return undefined;
  return { from: v.from, text: scrubForModel(preCut(v.text, REPLYING_TO_MAX_CHARS)) };
}
