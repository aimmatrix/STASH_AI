// Wording for where the person lives (HOME_COUNTRY_ENABLED=1 only; brain/homeTurn.ts). Same rules as the rest of copy: pure functions,
// Stash speaks as "I", plain short words, one '?' at most, at most two short sentences (test/onboardingTrim.spec.ts measures the
// question, which can be the last message of sign-up). Never a promise of a later message.
import type { HomeMarket } from '../bank/markets';

/** The end of the one question. brain/homeTurn.ts knows the question is still the thing waiting when Stash's last message holds it. */
export const HOME_ASK_TAIL = 'Is that right, or which country do you live in?';

/** After a plain "no" to the question: the question again, shorter. */
export const HOME_WHICH = 'Which country do you live in?';

/** 'a UK bank', 'an Irish bank'. "UK", "US" and "UAE" are said with a "you" sound, so only A E I O take "an". */
const article = (word: string): string => (/^[AEIO]/.test(word) ? 'an' : 'a');

/**
 * The one question, asked once ever. `fromBank`: a bank is linked, so its country is named as the reason (the demo personas have none).
 * It says what the answer is for (where Stash searches) without saying Stash can search there.
 */
export function homeQuestion(m: HomeMarket, fromBank: boolean): string {
  return fromBank
    ? `I can see you have ${article(m.adjective)} ${m.adjective} bank, so when I search shops I'll assume you live in ${m.name}. ${HOME_ASK_TAIL}`
    : `When I search shops I'll assume you live in ${m.name}. ${HOME_ASK_TAIL}`;
}

/**
 * Saved. `how`: 'yes' (they said yes to the country Stash assumed) or 'named' (they named it). `searchable`: search is on and covers that
 * country (search/offers.ts isSupportedMarket); `searchOn`: search is on at all. Search off: no word about searching at all.
 */
export function homeSaved(m: HomeMarket, o: { how: 'yes' | 'named'; searchable: boolean; searchOn: boolean }): string {
  if (!o.searchOn) return `Got it, you live in ${m.name}.`;
  if (!o.searchable) return `Got it, you live in ${m.name}. I can't search shops there yet.`;
  return o.how === 'yes' ? `Got it. I'll search ${m.adjective} shops.` : `Got it. I'll search shops in ${m.name} from now on.`;
}

/** A real country Stash has no row for ("I live in Peru"). Nothing is saved; searching stays where it was. */
export function homeNotKnown(name: string, current: HomeMarket, o: { searchOn: boolean }): string {
  return o.searchOn
    ? `I can't set ${name} as your country yet, so I'll keep searching shops in ${current.name}.`
    : `I can't set ${name} as your country yet.`;
}

/** "Where do you think I live?" once they have said. */
export function homeToldMe(m: HomeMarket, o: { searchable: boolean; searchOn: boolean }): string {
  if (!o.searchOn) return `You told me you live in ${m.name}.`;
  return o.searchable ? `You told me you live in ${m.name}, so I search shops there.` : `You told me you live in ${m.name}. I can't search shops there yet.`;
}

/** "Where do you think I live?" before they have said: the assumption, and why. */
export function homeAssumed(m: HomeMarket, fromBank: boolean): string {
  return fromBank
    ? `I'm assuming ${m.name}, because your bank is there. Tell me if you live somewhere else.`
    : `I'm assuming ${m.name}. Tell me if you live somewhere else.`;
}

/** One item in "what data do you have" (brain/dataTurn.ts), only once they have said where they live. */
export const DATA_HOME = 'the country you live in';
