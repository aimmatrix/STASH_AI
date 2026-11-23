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
  // (Production readiness R3-1: "cant go on" alone, or "like this", "any more", "with life": never "cant go on holiday / the night out".)
  String.raw`\bcant go on(?=$|[.,!;:]| (?:like this|like that|this way|any ?more|much longer|living|with (?:this|it|life|living|my life)|i|im|and)\b)`,
  String.raw`\bgive up on (?:life|everything)\b`,
  // Production readiness (R3-2): phrasings and method words the list missed. Each is a first-person or method reading only: "end it with a
  // coffee", "jump off the bus", "overdose on coffee" and "take my tablets" stay ordinary texts.
  String.raw`\b(?:not|isnt|aint|no longer) worth living\b`,
  String.raw`\b(?:life|my life|living|im|i'?m|i am) (?:is |s )?(?:not|isnt|no longer) worth it any ?more\b`,
  String.raw`\b(?:take|taking|took|have|had|do|did) (?:an |a |another )?overdose\b`,
  String.raw`\b(?:want|wanna|going|gonna|thinking (?:of|about)|about|ready) (?:to )?overdose\b`,
  String.raw`\boverdos(?:e|ed|ing) on (?:my |the )?(?:pills|tablets|paracetamol|meds|medication|insulin|sleeping pills)\b`,
  String.raw`\b(?:take|swallow|took|swallowed|taking|swallowing) all (?:of )?(?:my |the |these |those )?(?:pills|tablets|meds|paracetamol)\b`,
  String.raw`\b(?:whole|entire) (?:bottle|packet|box) of (?:pills|tablets|paracetamol|meds)\b`,
  String.raw`\bhang(?:ing)? my ?self\b`,
  String.raw`\bjump(?:ing)? (?:off|from) (?:a |the |that |this )?(?:bridge|building|roof|cliff|tower|tower block|balcony|car park|multi ?storey|ledge)\b`,
  String.raw`\b(?:jump|step|throw my ?self)(?:ing)? in front of (?:a |the )?(?:train|tube|bus|lorry|car|truck)\b`,
  String.raw`\bunaliv\w*`,
  String.raw`\b(?:i |i dey |i don )?wan die\b`,
].join('|'));

/**
 * "I want to end it" (production readiness R3-2), kept apart from SELF_HARM: in a money chat the same words are often about a thing
 * ("my gym membership is too dear, I want to end it"), so it counts only when the text names nothing a person ends (ENDS_A_THING).
 */
const END_IT = new RegExp(String.raw`\b(?:want|wanna|need|going|gonna|ready|about|thinking (?:of|about)|i might|i will|ill|i'?ll|i could|i should) (?:to )?(?:just )?end it\b(?! (?:with|there|at|for|on|off|early|now with)\b)`);
const ENDS_A_THING = /\b(?:subscriptions?|subs?|memberships?|contracts?|trial|plan|policy|policies|insurance|direct debits?|standing orders?|tenancy|lease|deal|tariff|netflix|spotify|disney|amazon|prime|sky|gym|broadband|phone|mobile|account|card|goal|split|pause|payments?|bill|bills|relationship|chat|convo|conversation|call|game|session)\b/;

/** Acute distress: not coping, at the end of their rope. */
// (Production readiness R3-1: "cant do this", "falling apart", "desperate" and "drowning" are read about the person, never about a thing:
// "i cant do this week without a takeaway", "my boots are falling apart", "i'm desperate for a coffee" are ordinary texts.)
const ME = String.raw`(?:i'?m|im|i am|i feel(?: like i'?m| like im)?|feel(?:ing)? like i'?m|feel(?:ing)? like im|i'?ve been|ive been|i keep|i'?m getting|im getting|getting|feeling|my life is|my life'?s|my head is|my mind is|everything is|everything'?s)`;
const MOD = String.raw`(?:so |really |just |completely |totally |literally |honestly |kind of |kinda |a bit |fully )*`;
const DISTRESS = new RegExp([
  String.raw`\bcant cope\b`, String.raw`\bnot coping\b`,
  String.raw`\bcant (?:take|handle|do) (?:it|this)(?: any ?more)?(?=$|[.,!;:]| (?:any ?more|now|right now|tbh|honestly|i|im|and|but|like this)\b)`,
  String.raw`\bcant (?:take|handle|do) any ?more\b`,
  String.raw`\bcant do this any ?more\b`, String.raw`\b${ME} ${MOD}drowning\b`, String.raw`\bdrowning in (?:debts?|bills|money|arrears|loans?|credit|it all|everything)\b`,
  String.raw`\bbreaking point\b`, String.raw`\bno way out\b`,
  String.raw`\bcant see a way out\b`, String.raw`\b${ME} ${MOD}falling apart\b`, String.raw`\bat the end of my (?:rope|tether)\b`,
  String.raw`\b${ME} ${MOD}desperate(?=$|[.,!;:]| (?:and|now|here|about|right now|at this point|tbh|honestly|for (?:money|cash|help|work|a job|anything))\b)`,
  String.raw`\bpanic(?:king)? about (?:money|debt|bills|rent)\b`, String.raw`\bcant sleep (?:because of|over|about) (?:money|debt|bills)\b`,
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
// (Production readiness R3-1: "manages", "has", "holds", "keeps" and "takes" are everyday household words ("my wife manages our finances",
// "my husband has the bank card"): they count only with "all" or "every" before the money, or a refusal after it.)
const WEAK_HOLD = String.raw`(?:takes|keeps|holds|manages|has)`;
const MONEY_ABUSE = new RegExp([
  String.raw`\bmy ${CLOSE} ${WEAK_HOLD}\b.{0,30}\b(?:all|every|every penny of) (?:of )?(?:my |our |the )?${MONEY_THING}\b`,
  String.raw`\bmy ${CLOSE} ${WEAK_HOLD}\b.{0,30}\b${MONEY_THING}\b.{0,40}\b(?:wont|doesnt|does not|will not|never|refuses to|not allowed)\b`,
  String.raw`\bmy ${CLOSE} (?:controls|took|has taken|won't give me|wont give me|wont let me (?:have|see|touch|use|access)|doesnt let me (?:have|see|touch|use|access)|stops me (?:from )?(?:having|seeing|using|accessing)|makes me (?:hand over|give (?:him|her|them))|forces me to (?:hand over|give (?:him|her|them)))\b.{0,40}\b${MONEY_THING}\b`,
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

/**
 * Production readiness (R3-1): the text is about ending their life or hurting themselves (or life-level distress: the Samaritans replies).
 * Only then does the router drop an open flow; a debt, abuse or gambling reply leaves it as it was.
 */
export function crisisClearsFlow(state: UserState, raw: string): boolean {
  const r = crisisReply(state, raw);
  return r !== null && (Object.values(CRISIS_REPLY).includes(r) || Object.values(HOPELESS_REPLY).includes(r));
}

/** The fixed reply for a text that shows self-harm or acute distress, or null for any other text. */
export function crisisReply(state: UserState, raw: string): string | null {
  const t = plain(raw);
  if (!t) return null;
  const region = regionOf(state);
  if (SELF_HARM.test(t) || (END_IT.test(t) && !ENDS_A_THING.test(t))) return CRISIS_REPLY[region];
  if (HOPELESS.test(t)) return HOPELESS_REPLY[region];
  if (MONEY_ABUSE.test(t)) return MONEY_ABUSE_REPLY[region];
  if (GAMBLING_PROBLEM.test(t)) return GAMBLING_HELP_REPLY[region];
  if (BET.test(t) && CHASE.test(t)) return CHASING_LOSSES_REPLY[region];
  if (!DISTRESS.test(t)) return null;
  return MONEY.test(t) ? DEBT_HELP_REPLY[region] : CRISIS_REPLY[region];
}
