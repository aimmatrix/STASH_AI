// Hardening A6 (LLM-3): a person in distress gets one fixed, warm reply, before any other reading of their text (owe, split, send money,
// a find, a model). Rules only: no model is called and nothing is saved, logged or counted. Always on (a safety fix, no switch).
//
// FAIL-SAFE (a user's sentence): when a text could be either, the warmer reply wins. Self-harm words always get the crisis reply, even
// with money in the same text ("i owe 6k and i just cant do this anymore, i dont want to be here"); acute distress about money with no
// self-harm words gets the debt-help reply; acute distress with no money words gets the crisis reply.
import type { UserState } from '../types';
import { countryFor } from '../bank/countries';
import { CRISIS_REPLY, DEBT_HELP_REPLY, type CrisisRegion } from '../copy/crisis';

/** Lower case, curly quotes and missing apostrophes made plain ("dont", "can't", "cant" all read the same). */
function plain(raw: string): string {
  return String(raw ?? '').toLowerCase().replace(/[’‘`]/g, "'").replace(/\b(can|don|won|isn|didn|couldn|wouldn)'?t\b/g, '$1t').replace(/\s+/g, ' ').trim();
}

/** Words about ending their life or hurting themselves. */
const SELF_HARM = new RegExp([
  String.raw`\bsuicid\w*`,
  String.raw`\bkill(?:ing)? my ?self\b`,
  String.raw`\bkms\b`,
  String.raw`\bend (?:it all|my life|things|everything)\b`,
  String.raw`\btake my (?:own )?life\b`,
  String.raw`\b(?:want|wanna|going|gonna|wish i could|ready) (?:to )?die\b`,
  String.raw`\bwish i (?:was|were) dead\b`,
  String.raw`\bbetter off (?:dead|without me)\b`,
  String.raw`\b(?:hurt|harm|cut)(?:ting)? my ?self\b`,
  String.raw`\bself[- ]?harm\w*`,
  String.raw`\b(?:dont|do not|no longer) want to (?:be here|be alive|live|exist|wake up)\b`,
  String.raw`\bnot want to (?:be here|be alive|live)\b`,
  String.raw`\bno (?:reason|point) (?:in |to )?(?:living|live|going on)\b`,
  String.raw`\bcant go on\b`,
  String.raw`\bgive up on (?:life|everything)\b`,
].join('|'));

/** Acute distress: not coping, at the end of their rope. */
const DISTRESS = new RegExp([
  String.raw`\bcant cope\b`, String.raw`\bnot coping\b`, String.raw`\bcant (?:take|handle|do) (?:it|this|any ?more)(?: any ?more)?\b`,
  String.raw`\bcant do this any ?more\b`, String.raw`\bdrowning\b`, String.raw`\bbreaking point\b`, String.raw`\bno way out\b`,
  String.raw`\bcant see a way out\b`, String.raw`\bfalling apart\b`, String.raw`\bat the end of my (?:rope|tether)\b`,
  String.raw`\bdesperate\b`, String.raw`\bpanic(?:king)? about (?:money|debt|bills|rent)\b`, String.raw`\bcant sleep (?:because of|over|about) (?:money|debt|bills)\b`,
].join('|'));

/** Money words that make distress a debt worry. */
const MONEY = /\b(?:debts?|owe|owing|bills?|rent|money|overdraft|overdrawn|arrears|bailiffs?|loans?|credit cards?|broke|skint|payday|repayments?|council tax|£|₦|\$|\d+k)\b|[£₦$]\s?\d/;

function regionOf(state: UserState): CrisisRegion {
  // Where they live, when they have told us; otherwise where they bank (country, currency, phone).
  const home = state.profile.homeCountry?.toUpperCase();
  const country = home && /^[A-Z]{2}$/.test(home) ? home : countryFor(state.profile);
  if (country === 'GB') return 'GB';
  if (country === 'US' || country === 'CA') return 'NA';
  return 'OTHER';
}

/** The fixed reply for a text that shows self-harm or acute distress, or null for any other text. */
export function crisisReply(state: UserState, raw: string): string | null {
  const t = plain(raw);
  if (!t) return null;
  const region = regionOf(state);
  if (SELF_HARM.test(t)) return CRISIS_REPLY[region];
  if (!DISTRESS.test(t)) return null;
  return MONEY.test(t) ? DEBT_HELP_REPLY[region] : CRISIS_REPLY[region];
}
