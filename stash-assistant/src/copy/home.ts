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

/** The one time question, at the end of the saved line for a country with several zones (brain/homeTurn.ts waits on it). */
export const HOME_TIME_Q = 'What time is it there right now?';

/** The one re-ask after a reply that could not be read as a time or a zone. Never sent twice for one question. */
export const HOME_TIME_AGAIN = "Sorry, I didn't catch that. What time is it there now, like 3pm?";

/**
 * Saved. `how`: 'yes' (they said yes to the country Stash assumed) or 'named' (they named it). `searchable`: search is on and covers that
 * country (search/offers.ts isSupportedMarket); `searchOn`: search is on at all. Search off: no word about searching at all.
 * `askTime`: the country has several zones, so the line ends with the one time question (HOME_TIME_Q). `zone`: the time zone just
 * changed to the country's only one, named as it reads before "time" ('German', 'UK'), so they know once.
 */
export function homeSaved(m: HomeMarket, o: { how: 'yes' | 'named'; searchable: boolean; searchOn: boolean; askTime?: boolean; zone?: string; keepZone?: string; example?: string }): string {
  // Several zones and the time question is used up: say which time stays and how to change it.
  if (o.keepZone) {
    const keep = `I'm still on ${o.keepZone} time, so tell me your time zone if that's wrong, like "my time zone is ${o.example ?? 'Toronto'}".`;
    if (!o.searchOn || !o.searchable) return `Got it, you live in ${m.name}. ${keep}`;
    return o.how === 'yes' ? `Got it, I'll search ${m.adjective} shops. ${keep}` : `Got it, I'll search shops in ${m.name}. ${keep}`;
  }
  if (o.askTime) {
    if (!o.searchOn) return `Got it, you live in ${m.name}. ${HOME_TIME_Q}`;
    if (!o.searchable) return `Got it, you live in ${m.name}, but I can't search shops there yet. ${HOME_TIME_Q}`;
    return o.how === 'yes' ? `Got it, I'll search ${m.adjective} shops. ${HOME_TIME_Q}` : `Got it, I'll search shops in ${m.name}. ${HOME_TIME_Q}`;
  }
  if (o.zone) {
    if (!o.searchOn) return `Got it, you live in ${m.name}, so I'll use ${o.zone} time.`;
    if (!o.searchable) return `Got it, you live in ${m.name}, so I'll use ${o.zone} time. I can't search shops there yet.`;
    return o.how === 'yes'
      ? `Got it. I'll search ${m.adjective} shops and use ${o.zone} time.`
      : `Got it. I'll search shops in ${m.name} and use ${o.zone} time from now on.`;
  }
  if (!o.searchOn) return `Got it, you live in ${m.name}.`;
  if (!o.searchable) return `Got it, you live in ${m.name}. I can't search shops there yet.`;
  return o.how === 'yes' ? `Got it. I'll search ${m.adjective} shops.` : `Got it. I'll search shops in ${m.name} from now on.`;
}

/** The zone is set (an answer to the time question, or "my time zone is Pacific"). `word`: 'Vancouver' (markets.ts zoneWord). */
export const homeZoneSet = (word: string): string => `Got it, I'll use ${word} time.`;

/** A plain "no" / "not sure" to the time question: nothing changes. */
export const homeTimeSkipped = (word: string): string => `No problem, I'll keep using ${word} time.`;

/** The second reply could not be read either: the question is dropped, and they know how to set it later. */
export const homeTimeDropped = (word: string, example: string): string =>
  `I'll keep using ${word} time for now. You can tell me your time zone any time, like "${example} time".`;

/** "What time zone am I in?" / "what time do you think it is here?". `clock`: '3:20pm'. */
export const homeTimeIs = (word: string, clock: string): string => `I'm using ${word} time, so it's ${clock} for you. Tell me if that's wrong.`;

/** "My time zone is X" with an X that is not a zone of the country they live in (which has several). */
export const homeZoneNotHere = (m: HomeMarket, example: string): string => `I don't know that time zone in ${m.name}. Try a city, like "${example}".`;

/** "My time zone is X" when the country they live in has one zone. */
export const homeZoneFixed = (m: HomeMarket, word: string): string => `You live in ${m.name}, so I use ${word} time. Tell me if you've moved.`;

/** "My time zone is X" before they have said where they live: the zone follows the country, so the country comes first. */
export const homeZoneNeedCountry = (word: string): string =>
  `I'm using ${word} time for now. Tell me the country you live in first, like "I live in Canada".`;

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

/** One item in "what data do you have", only once they have picked a time zone (profile.homeTz). */
export const DATA_HOME_TZ = 'your time zone';
