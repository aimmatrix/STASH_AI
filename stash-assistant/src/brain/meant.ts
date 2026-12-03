// "no i mean on chase" (owner, 3 Dec 2026: "have it be smart enough to understand mistakes"). Live, 3 Dec: after "what did i spend this
// month" this got the Chase BALANCE: the text was read on its own, and a bank's name alone asks for its balance. A text that is only a
// correction or a follow-up naming ONE linked bank ("no i mean on chase", "i meant monzo", "and on monzo?", "what about chase") is the
// question they asked just before, asked again for that bank. Code only: no model, and never an action (a send, a spend, a change):
// the earlier text must itself be a question.
import type { UserState } from '../types';
import { bankNameWords, namedBank } from './bankScope';
import { ACTION_START } from './slips';

/** How far back the question being corrected may be, and how many of their texts back. */
export const MEANT_SESSION_MS = 30 * 60 * 1000;
const MEANT_BACK = 4;

const FILLER = /\b(?:no+|nah|nope|sorry|oops|oh|wait|actually|and|but|ok|okay|so|i|i've|ive|meant|mean|ment|was|asking|asked|about|said|what|how|on|in|for|from|at|with|just|only|instead|please|pls|plz|my|the|one|bank|account|not|that|though|tho|rather|same)\b/g;
const QUESTION = /\b(?:how|what|whats|what's|wats|wat|where|when|which|who|did|do|does|have|has|show|list|any|is|are|can)\b|\?\s*$/i;

/** The linked bank this text names and nothing else but correction or follow-up words, as that bank's first word; or null. */
function onlyBank(raw: string, state: UserState): string | null {
  const t = String(raw ?? '').toLowerCase().replace(/[’']/g, "'").replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.split(' ').length < 2 || t.split(' ').length > 9) return null; // (a bank's name alone is its balance, as before)
  const scope = namedBank(t, state);
  if (!scope) return null;
  if (scope.rest.replace(FILLER, ' ').trim() !== '') return null;
  return bankNameWords(scope.label)[0] ?? null;
}

/**
 * The earlier question, asked again for the bank this text names; or null (not such a text, no question in the last half hour, or
 * the earlier text was an action). `raw` is the text being read now: the newest inbox entry is skipped when it is that text.
 */
export function meantAgain(raw: string, state: Pick<UserState, 'inbox'> & UserState, now: Date): string | null {
  const word = onlyBank(raw, state);
  if (!word) return null;
  const inbox = state.inbox ?? [];
  let i = inbox.length - 1;
  if (i >= 0 && inbox[i]!.text.trim() === String(raw).trim()) i--;
  for (let seen = 0; i >= 0 && seen < MEANT_BACK; i--, seen++) {
    const m = inbox[i]!;
    if (now.getTime() - Date.parse(m.at) > MEANT_SESSION_MS) return null;
    const text = String(m.text ?? '').trim();
    if (!text || onlyBank(text, state)) continue; // an earlier correction: the question is further back
    if (text.length > 200 || ACTION_START.test(text) || !QUESTION.test(text)) return null;
    const scope = namedBank(text, state);
    if (!scope && /\b(?:across|both|all (?:my )?(?:banks|accounts))\b/i.test(text)) return null;
    const rest = (scope ? scope.rest : text).replace(/[?!.]+$/, '').replace(/\s+/g, ' ').trim();
    return rest ? `${rest} on ${word}` : null;
  }
  return null;
}
