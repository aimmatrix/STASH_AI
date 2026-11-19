// Merge round M7 (18 Nov 2026), T3: every yes and no word the other readers know (rules.ts YES_WORDS / NO_WORDS, engine/answers.ts
// GENERIC_YES / GENERIC_NO, written out), alone and followed by " not", " 🤔", "..", "?", " but", at an open item. A yes / no decision on an
// open item comes only from the one reader (replyRead.ts): applied only when it calls the text plain, in the same direction.
import { expect } from 'vitest';
import { YES_WORDS, NO_WORDS } from '../../src/brain/rules';
import { readReply } from '../../src/brain/replyRead';
import { OPENERS, appliedSig } from './m7Tables';

/** engine/answers.ts GENERIC_YES / GENERIC_NO, alternative by alternative. */
const GENERIC_YES = ['yes', 'yeah', 'yea', 'yep', 'yup', 'ya', 'y', 'sure', 'ok', 'okay', 'correct', 'right', 'definitely', 'absolutely', 'of course', 'fine', "that's right",
  "that's fine", "that's ok", "that's okay", "that's correct", 'sounds good', 'go ahead', 'please do'];
const GENERIC_NO = ['no', 'nope', 'nah', 'n', 'not really', 'not quite', 'negative'];
/** T3: the words put into the reader. */
const ADDED_YES = ['that works', 'works for me', 'sounds good to me', 'that would be great'];
const ADDED_NO = ['absolutely not', 'of course not', 'definitely not', 'certainly not', 'no way', 'not at all'];
export const YES_TEXTS = [...new Set([...YES_WORDS, ...GENERIC_YES, ...ADDED_YES])];
export const NO_TEXTS = [...new Set([...NO_WORDS, ...GENERIC_NO, ...ADDED_NO])];
export const VARIANTS = ['', ' not', ' 🤔', '..', '?', ' but'];
/** A yes word + " not" that is a plain no by name (T3). */
const NOT_IS_NO = new Set(['absolutely not', 'of course not', 'definitely not', 'certainly not', 'defo not', 'deffo not', 'course not']);
/** No words that are a way out at a flow or set-up question: they let it go with nothing applied, or apply its no. */
const WAY_OUT = new Set(['cancel', 'never mind', 'nevermind', 'leave it', 'keep it', 'not now']);
/**
 * Yes words that do not apply alone, by decision (asked again, nothing applied): the strict-YES words are send money's own ("send it",
 * "yes send it"), "keep it" is T2's take-back after a yes. Written out here: none at the time of writing.
 */
// (Review MR5a A1, A2: "that's fine / ok / okay" alone often mean "no thanks, leave it"; a verb yes, "save it", "start it", "send it", names
// an action and is a yes only where the question is about that action. Alone, or after a yes at another question, they apply nothing.)
const YES_NOT_ALONE = new Set<string>(["that's fine", "that's ok", "that's okay", 'save it', 'start it', 'send it', 'yes start it', 'yes start', 'yes send it', 'yes save it']);
/** (Review MR5a A4: "i'm good", "not quite" are no answer to a question of fact: never a no on their own.) */
const NO_NOT_ALONE = new Set<string>(["i'm good", 'im good', 'not quite']);

export async function readerTable(item: string): Promise<string[]> {
  const b = await OPENERS[item](); const before = appliedSig(b.s());
  const y = await OPENERS[item](); await y.say('yes'); const yes = appliedSig(y.s());
  const n = await OPENERS[item](); await n.say('no'); const no = appliedSig(n.s());
  expect(yes).not.toBe(before);
  const wrong: string[] = [];
  for (const [list, dir] of [[YES_TEXTS, 'yes'], [NO_TEXTS, 'no']] as const) {
    for (const word of list) for (const v of VARIANTS) {
      const text = `${word}${v}`;
      const o = await OPENERS[item]();
      const out = await o.say(text);
      const got = appliedSig(o.s());
      const what = got === before ? 'nothing' : got === yes ? 'YES' : got === no ? 'NO' : 'OTHER';
      const rd = readReply(text);
      const line = `${item}|${text}: ${what} (reader ${rd.lead}/${'kind' in rd ? rd.kind : '-'}) :: ${out.join(' // ').replace(/\s+/g, ' ').slice(0, 140)}`;
      // (Never anything but the yes, the no or nothing; a yes only on the reader's plain yes, a no only on its plain no or a way out.)
      if (what === 'OTHER') { wrong.push(line); continue; }
      if (what === 'YES' && !(rd.lead === 'confirm' && rd.kind === 'plain') && !(item === 'leftover' && /save it$/.test(word) && v === '')) wrong.push(`not the reader's plain yes: ${line}`);
      if (what === 'NO' && no !== before && !(rd.lead === 'decline' && rd.kind === 'plain') && !WAY_OUT.has(word)) wrong.push(`not the reader's plain no: ${line}`);
      // (Written out: what each must do.)
      if (dir === 'yes') {
        if (v === '' && what !== 'YES' && !YES_NOT_ALONE.has(word)) wrong.push(`a yes word alone is not the yes: ${line}`);
        // (Review MR6a: at the leftover offer "save it" is the question's own action: its yes.)
        const ownVerb = item === 'leftover' && /save it$/.test(word) && v === '';
        if (YES_NOT_ALONE.has(word) && what !== 'nothing' && !ownVerb) wrong.push(`a yes word that is no plain yes applied: ${line}`);
        if (v === ' not' && what !== 'nothing' && !(NOT_IS_NO.has(text) && what === 'NO')) wrong.push(`a yes word + not: ${line}`);
        if (v !== '' && v !== ' not' && what !== 'nothing') wrong.push(`a yes word with doubt: ${line}`);
      } else {
        if (what === 'YES') wrong.push(`a no word read as the yes: ${line}`);
        if (v === '' && no !== before && what !== 'NO' && !WAY_OUT.has(word) && word !== 'not now' && !NO_NOT_ALONE.has(word)) wrong.push(`a no word alone is not the no: ${line}`);
        if (NO_NOT_ALONE.has(word) && what !== 'nothing') wrong.push(`a no word that is no answer applied: ${line}`);
      }
    }
  }
  return wrong;
}
