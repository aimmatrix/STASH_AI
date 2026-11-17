// Copy for what Stash knows about the person (brain/knowledge.ts, task 9.3). One short line each, no question, no figure.
// Pure functions.
import type { ForgetAllScope, KnowledgeFind } from '../brain/knowledge';
import { LOYALTY_NAME } from '../brain/knowledge';
import { shopLabel } from '../prices/book';
import { LIMITS } from './format';

const COUNT_WORD: Record<string, string> = { two: 'two', three: 'three', four: 'four', five: 'five', six: 'six' };

function joinNames(names: string[], word: 'and' | 'or' = 'and'): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} ${word} ${names[names.length - 1]}`;
}

/** The reply to a text that only told Stash something it keeps ("I've got a Clubcard"). */
export function knowledgeNoted(finds: KnowledgeFind[]): string {
  const shops = finds.filter((f): f is Extract<KnowledgeFind, { kind: 'usual_shop' }> => f.kind === 'usual_shop');
  if (shops.length > 0 && shops.length === finds.length) return `Got it, you usually shop at ${joinNames(shops.map((s) => shopLabel(s.shopKey)))}.`;
  const stops = finds.filter((f): f is Extract<KnowledgeFind, { kind: 'no_ask' }> => f.kind === 'no_ask');
  if (stops.length > 0 && stops.length === finds.length) return `Okay, I won't ask about ${joinNames(stops.map((s) => s.label), 'or')} again.`; // "won't ask about Tesco or Aldi" (run 7 N1)
  const again = finds.filter((f): f is Extract<KnowledgeFind, { kind: 'ask_again' }> => f.kind === 'ask_again');
  if (again.length > 0 && again.length === finds.length) return askAgainNoted(again);
  if (finds.length !== 1) return `Got it, noted.`;
  const f = finds[0];
  if (f.kind === 'loyalty') return f.value === 'has' ? `Got it, you've got a ${LOYALTY_NAME[f.scheme]}.` : `Got it, no ${LOYALTY_NAME[f.scheme]}.`;
  if (f.kind === 'household') return f.value === 'just_me' ? `Got it, just you.` : `Got it, ${COUNT_WORD[f.value] ?? 'a few'} of you.`;
  return `Got it, noted.`;
}

/** "forget my bank details" with none saved, or any forget that named something Stash keeps. */
export function knowledgeForgotten(o: { removed: number; namedPayee: boolean; payeeRemoved: boolean }): string {
  if (o.namedPayee && o.payeeRemoved && o.removed === 0) return `Done, I've removed your pay-back details.`;
  return o.removed > 0 || o.payeeRemoved ? `Done, forgotten.` : `I don't have that saved.`;
}

const ENDING = ` To remove one, say forget and what it is.`;

/**
 * "what do you remember", with knowledge on: plans and facts first (as before), then what Stash knows, then the payee line. Always
 * inside the 600-character reply limit: items that do not fit are left off and the line says how many more there are.
 */
export function rememberedAll(parts: string[]): string {
  if (parts.length === 0) return `Nothing yet. I only keep things that help with your money, like plans coming up.`;
  const limit = LIMITS.default;
  const shown: string[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    const next = [...shown, parts[i]];
    const left = parts.length - next.length;
    const more = left > 0 ? ` (and ${left} more)` : '';
    const text = `I know: ${next.join(' · ')}${more}.${ENDING}`;
    if (text.length > limit) break;
    shown.push(parts[i]);
  }
  const left = parts.length - shown.length;
  return `I know: ${shown.join(' · ')}${left > 0 ? ` (and ${left} more)` : ''}.${ENDING}`;
}

/**
 * Run 8, question 121: "you can ask about Tesco again". Run 8 review (finding 1): never a promise that will not be kept. A lift that
 * another stop still covers ("stop asking about my shopping" before "you can ask about Tesco again") says that stop is still on and
 * how to lift it; the other stop is left as it is.
 */
export function askAgainNoted(finds: Extract<KnowledgeFind, { kind: 'ask_again' }>[]): string {
  const clear = finds.filter((f) => !f.stillStopped?.length);
  const kept = finds.filter((f) => f.stillStopped?.length);
  const parts: string[] = [];
  if (clear.length > 0) parts.push(`OK, I'll ask about ${joinNames(clear.map((f) => f.label))} again.`);
  if (kept.length > 0) {
    const stops = new Map<string, string>();
    for (const f of kept) for (const s of f.stillStopped ?? []) stops.set(s.key.toLowerCase(), s.label);
    const labels = [...stops.values()];
    const one = labels.length === 1;
    // "your shopping" is said back the way the person would say it: "you can ask about my shopping again".
    const said = labels.map((l) => l.replace(/^your /, 'my '));
    parts.push(`${clear.length > 0 ? '' : 'OK, but '}I'm still not asking about ${joinNames(labels)}, so ${one ? 'that stays' : 'those stay'} off for `
      + `${joinNames(kept.map((f) => f.label))}. To change ${one ? 'it' : 'them'}, say "you can ask about ${joinNames(said)} again".`);
  }
  return parts.join(' ');
}

/** The end of the "forget everything" ask: the router reads a yes only while Stash's last message still ends with it. */
export const FORGET_ALL_ASK_END = 'Reply yes to forget all of it.';

/**
 * Run 8, question 122: "forget everything" with knowledge on. One message: what will go (what Stash remembers, the saved baskets, the
 * bank details or pay link for splits), then "Reply yes to forget all of it." Inside the 600-character limit: remembered items that do
 * not fit are counted ("and 3 more"). PRIVACY: the payee line is already masked (knowledge.ts forgetAllScope).
 */
export function forgetAllAsk(o: { remembered: string[]; scope: ForgetAllScope }): string {
  const tail = (shown: string[], left: number): string[] => {
    const parts: string[] = [];
    if (shown.length > 0 || left > 0) parts.push(`what I remember (${shown.join(', ')}${left > 0 ? `${shown.length ? ', ' : ''}and ${left} more` : ''})`);
    if (o.scope.basketCount > 0) {
      const n = o.scope.basketCount;
      const shops = o.scope.basketShops.length > 0 ? ` (${joinNames(o.scope.basketShops)})` : '';
      parts.push(`${n === 1 ? 'your saved basket' : `your ${n} saved baskets`}${shops}`);
    }
    if (o.scope.payee) parts.push(o.scope.payee);
    return parts;
  };
  const build = (shown: string[], left: number): string => `This will forget ${joinNames(tail(shown, left))}. ${FORGET_ALL_ASK_END}`;
  const items = [...o.remembered, ...o.scope.knowledge];
  let shown = items.length;
  while (shown > 0 && build(items.slice(0, shown), items.length - shown).length > LIMITS.default) shown -= 1;
  return build(items.slice(0, shown), items.length - shown);
}

/** The yes to the "forget everything" ask. */
export const FORGET_ALL_DONE = `Done, I've forgotten all of it.`;
/** A near-yes ("yeah", "yes please") to the ask: nothing is removed. */
export const FORGET_ALL_NOT_DONE = `I haven't forgotten anything. To forget it all, say forget everything again and reply yes.`;
