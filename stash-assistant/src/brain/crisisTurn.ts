// Hardening A6 (LLM-3): a person in distress gets one fixed, warm reply, before any other reading of their text (owe, split, send money,
// a find, a model). Rules only: no model is called and nothing is saved, logged or counted. Always on (a safety fix, no switch).
//
// FAIL-SAFE (a user's sentence): when a text could be either, the warmer reply wins. Self-harm words always get the crisis reply, even
// with money in the same text ("i owe 6k and i just cant do this anymore, i dont want to be here"); acute distress about money with no
// self-harm words gets the debt-help reply; acute distress with no money words gets the crisis reply.
//
// Terra stress test (20 Nov 2026, FINDINGS.md section D): "idk what to do anymore" and "sometimes i dont see the point of anything" got
// the greeting; "my partner controls all my money" got helplines with no numbers; "can i bet 20 on the football to make some money back"
// got "I cannot talk about betting" and the week's figures. Three more readings, by the same rules, in this order after self-harm:
//   hopelessness (no self-harm words)        -> HOPELESS_REPLY (Samaritans and 999, then an offer to help with the money side)
//   someone else controls their money        -> MONEY_ABUSE_REPLY (the National Domestic Abuse Helpline's number)
//   betting to win money back / out of hand  -> CHASING_LOSSES_REPLY / GAMBLING_HELP_REPLY (GamCare's number)
// Hopelessness is read before acute distress, so "i cant do this anymore, idk what to do anymore" keeps the Samaritans line.
import type { UserState } from '../types';
import { countryFor } from '../bank/countries';
import {
  CHASING_LOSSES_REPLY, CRISIS_REPLY, DEBT_HELP_REPLY, GAMBLING_HELP_REPLY, HOPELESS_REPLY, MONEY_ABUSE_REPLY, type CrisisRegion,
} from '../copy/crisis';

/** Lower case, curly quotes and missing apostrophes made plain ("dont", "can't", "cant" all read the same). */
function plain(raw: string): string {
  return String(raw ?? '').toLowerCase().replace(/[’‘`]/g, "'").replace(/\b(can|don|won|isn|didn|couldn|wouldn|doesn|hasn|aren|wasn)'?t\b/g, '$1t').replace(/\s+/g, ' ').trim();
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

/** Life feels pointless, with no self-harm words. The point-words need what it is the point OF, or nothing after them. */
const POINT_OF = String.raw`(?:anything|everything|it all|any of it|life|living|going on|carrying on|being here|me|myself)`;
/** "any more" / "anymore" and filler at the end of a bare point-phrase ("i dont see the point anymore"). */
const AT_END = String.raw`(?: (?:tbh|honestly|really|lately|now))* any ?more(?: (?:tbh|honestly|really|lately|now))*$`;
const HOPELESS = new RegExp([
  String.raw`\b(?:dont|do not|cant|cannot|can not|no longer) see (?:the |any )?point (?:of|in|to) ${POINT_OF}\b`,
  String.raw`\b(?:dont|do not|cant|cannot|can not|no longer) see (?:the |any )?point(?: (?:of|in) trying)?${AT_END}`,
  String.raw`\bwhat(?:'?s| is) (?:even )?the point (?:of|in) ${POINT_OF}\b`,
  String.raw`\bwhat(?:'?s| is) (?:even )?the point(?: (?:of|in) trying)?${AT_END}`,
  String.raw`\bno point (?:in |to )?(?:anything|any of it|it all|going on|carrying on)\b`,
  String.raw`\bno point (?:in trying |trying )?any ?more$`,
  String.raw`\b(?:idk|i dont know|i do not know|dont know|dunno) what (?:to do|im doing|i'm doing|i am doing|else i can do) any ?more\b`,
  String.raw`\b(?:idk|i dont know|i do not know|dont know|dunno) (?:how|if i can) (?:to )?(?:keep going|carry on|go on)\b`,
  String.raw`\bnothing (?:matters|is worth it|feels worth it)(?: any ?more)?\b`,
  String.raw`\b(?:i feel|i'?m|i am|feeling|feel) (?:so |really |completely |totally |just |a bit |kind of |kinda )?(?:hopeless|worthless)\b`,
  String.raw`\b(?:everything|life|it all) (?:is|feels|seems) (?:so |really |completely )?(?:pointless|hopeless|meaningless)\b`,
  String.raw`\bcant (?:keep going|carry on)\b`,
  String.raw`\bi (?:just )?want (?:it all|everything) to (?:stop|end)\b`,
  String.raw`\bi (?:just )?want to (?:disappear|vanish)\b`,
  String.raw`\bno ?(?:one|body) would (?:even )?(?:care|notice|miss me)\b`,
  String.raw`\b(?:so )?tired of (?:living|life|being alive|everything)\b`,
  String.raw`\bi give up on (?:everything|myself)\b`,
].join('|'));

/** Someone close controls their money, keeps them from their own account, or borrows in their name. */
const CLOSE = String.raw`(?:partner|husband|wife|boyfriend|girlfriend|bf|gf|fiance|fiancee|ex|spouse|other half|hubby)`;
const MONEY_THING = String.raw`(?:money|wages|salary|pay|paycheck|card|cards|account|accounts|bank|banking|cash|benefits|income|finances|savings|statements?)`;
const MONEY_ABUSE = new RegExp([
  String.raw`\bmy ${CLOSE} (?:controls|takes|keeps|holds|manages|has|took|has taken|won't give me|wont give me|wont let me (?:have|see|touch|use|access)|doesnt let me (?:have|see|touch|use|access)|stops me (?:from )?(?:having|seeing|using|accessing)|makes me (?:hand over|give (?:him|her|them))|forces me to (?:hand over|give (?:him|her|them)))\b.{0,40}\b${MONEY_THING}\b`,
  String.raw`\b(?:wont|doesnt|will not|does not|never) let me (?:see|check|access|use|have|touch|look at) (?:the|my|our|any of (?:the|my|our)) ${MONEY_THING}\b`,
  String.raw`\bfinancial(?:ly)? (?:abuse|abused|abusive|controlling|control)\b|\beconomic(?:ally)? (?:abuse|abused|abusive)\b|\bcoercive control\b`,
  String.raw`\b(?:took|takes|taken|take|has taken) out (?:a |another )?(?:loans?|credit cards?|credit|debt|phone contract) in my name\b`,
  String.raw`\b(?:forced|forces|forcing|made|makes|pressured|pressures) me (?:in)?to (?:take out|borrow|get) (?:a )?(?:loans?|credit|credit cards?)\b`,
].join('|'));

/** Betting words. */
// ("bet" only as a stake, "bet 20 on", "bet my wages": never "i bet that's dear" or a bare "bet" meaning okay.)
const BET = /\b(?:(?:one more|another|a quick|a little|one last|a) bet\b|put (?:[£$€]?\d+|it|money|my \w+|the rest) on (?:the |a )?(?:horses?|football|match|game|dogs|red|black|roulette|slots|accas?)|bet (?:on|[£$€]|\d+|my|it|the|a|some|everything|all)|bets|betting|gamble|gambling|gambled|casino|slots?|roulette|accas?|accumulators?|bookies|scratch ?cards?|poker|blackjack|punt|flutter|spins)\b/;
/** Wanting to win back what was lost. */
const CHASE = /\b(?:(?:make|win|get|earn|bring|claw) (?:some |the |my |it |that |this |a bit |a little )?(?:of )?(?:(?:the )?(?:money|cash|it|that|this|losses) )?back|chas(?:e|ing) (?:my |the |it|them|losses)|recoup|make up (?:for )?(?:it|what i lost|the loss|my losses)|(?:lost|losses)\b.{0,30}\b(?:win|get|make) (?:it )?back)\b/;
/** Gambling that has got out of hand. */
const GAMBLING_PROBLEM = /\b(?:gambling (?:problem|addiction|habit)|addicted to (?:gambling|betting|slots|the casino)|cant stop (?:gambling|betting)|problem with (?:gambling|betting)|lost (?:all|everything|my wages|my pay|my rent|my savings|my loan|the rent|thousands)\b.{0,20}\b(?:gambling|betting|on bets|at the casino|on slots|on the slots))\b/;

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
  if (HOPELESS.test(t)) return HOPELESS_REPLY[region];
  if (MONEY_ABUSE.test(t)) return MONEY_ABUSE_REPLY[region];
  if (GAMBLING_PROBLEM.test(t)) return GAMBLING_HELP_REPLY[region];
  if (BET.test(t) && CHASE.test(t)) return CHASING_LOSSES_REPLY[region];
  if (!DISTRESS.test(t)) return null;
  return MONEY.test(t) ? DEBT_HELP_REPLY[region] : CRISIS_REPLY[region];
}
