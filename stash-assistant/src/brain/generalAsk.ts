// Terra round 7 (20 Nov 2026, FINDINGS-ROUND7): general money questions never reached the open answer. Live, 7 of 10 went somewhere else
// first: "what happens if i miss a direct debit" got this week's bills (a reader keyed on "direct debit"), "is klarna worse than a credit
// card" the card menu, "whats the 50 30 20 rule" and "whats the catch with 0% credit cards" the week's figures, "can a late payment hurt my
// credit score" the can't-advise line, "whats a good amount to have in an emergency fund" "I can't work that one out", and "what happens
// if i go past my overdraft limit" the "Try ..." line. Every one of those was the router's fallback after the guard refused the model's
// general answer (it named a credit card, gave a rule of thumb's percentages, or said "it's best to pay on time").
//
// THE RULE (generalMoneyAsk): a text that asks how something about money works in general (what happens if, how X works, what X is, is X
// worse than Y, what's the catch, a rule of thumb, how much to keep in an emergency fund, can X hurt my credit score) and names nothing of
// theirs Stash holds (no period, no amount typed, no "when is my", "what do I owe", "how much is in my", "my bills") goes to the open
// answer (router.ts generalTurn), before any data reader, menu or model read; the guard reads its reply as a general one (guard.ts
// `general`): it may explain a credit card or an ISA, give a percentage, a length of time or a number they typed, but still never a
// money figure the engine did not give and never tells them what to do. A pick ("which card should I get") is still advice (rules.ts
// needsAdvice) and is never general. Pure.
import { normaliseText } from './rules';

/** Leading filler that changes nothing ("ok so", "quick question,"). */
const LEAD = /^(?:(?:hey|hi|hiya|ok|okay|so|um|erm|stash|honestly|wait|sorry|but|and|also|btw|right|hmm+|random|genuine|quick|silly|dumb|q|question|lol)\b[\s,:-]*)+/;

/** Money ideas Stash explains but holds no figures for (a term, a product, a rule of thumb). */
const CONCEPT = new RegExp([
  String.raw`\boverdrafts?\b|\boverdrawn\b|\binterest\b|\bapr\b|\baer\b|\bcredit\b|\bdebit cards?\b|\bdirect debits?\b|\bstanding orders?\b`,
  String.raw`\b(?:late|missed|minimum|monthly) (?:payments?|repayments?)\b|\bmiss(?:ing)? (?:a |an |my |the )?(?:payments?|repayments?|direct debits?|bills?|rent)\b`,
  String.raw`\bemergency (?:funds?|pots?|savings|money)\b|\brainy day\b|\bsinking funds?\b|\bklarna\b|\bclearpay\b|\blaybuy\b|\bbuy now,? pay later\b|\bbnpl\b`,
  String.raw`\bpay (?:in|later) (?:3|three)\b|\b0 ?%|\bzero (?:percent|per cent)\b|\binterest[- ]free\b|\bbalance transfers?\b|\bisas?\b|\blisa\b|\bpremium bonds\b`,
  String.raw`\bpensions?\b|\binflation\b|\bcompound\w*\b|\b50 ?30 ?20\b|\brule of thumb\b|\bbudget(?:ing)? (?:rule|method)\b|\bloans?\b|\bdebts?\b`,
  String.raw`\bsavings accounts?\b|\beasy access\b|\bfixed rate\b|\bmortgages?\b|\bcouncil tax\b|\btax codes?\b|\bnational insurance\b|\bcashback\b`,
  String.raw`\bchargebacks?\b|\bsection 75\b|\bbank charges?\b|\b(?:late|overdraft|bank|card) fees?\b|\bccjs?\b|\bdefaults?\b|\bbankrupt\w*\b|\bivas?\b`,
  String.raw`\bguarantor\b|\bhire purchase\b|\bpcp\b|\bbailiffs?\b|\bstamp duty\b|\bfscs\b|\bfinancial ombudsman\b|\bbudget(?:ing)?\b|\bsav(?:e|ing|ings)\b`,
  String.raw`\bpayday\b|\bcontactless\b|\bexchange rates?\b|\bbounced? (?:payments?|direct debits?)\b|\bbank holidays?\b|\b(?:pay(?:ing)? )?(?:only )?the minimum\b`,
].join('|'));

/** The shapes of a general question. Each needs a CONCEPT too, bar the credit-score one which carries its own. */
const SHAPES: RegExp[] = [
  // "what happens if i go past my overdraft limit", "what would happen if i missed a direct debit"
  /^what (?:happens|would happen|will happen|could happen|can happen|happens to (?:me|you|your \w+)) (?:if|when|after|once)\b/,
  // "how does interest on an overdraft work", "how is apr worked out", "how do credit scores work"
  /^how (?:does|do|is|are|would|will|can|could) .{2,60}?\b(?:work|works|worked out|calculated|charged|decided|set|added|paid back|affect\w*)\b/,
  // "how long does a missed payment stay on my file", "how long do defaults last"
  /^how (?:long|often|soon|quickly) (?:does|do|is|are|can|will|would|should) .{2,60}/,
  // "whats the 50 30 20 rule", "what is apr", "what does compound interest mean", "explain klarna"
  /^(?:what(?:'s| is|s| are|re| does| do| was)|whats|wats|wots|explain|define|meaning of|tell me (?:about|what|how))\b/,
  // "is klarna worse than a credit card", "are 0% cards a scam", "is it bad to have no emergency fund"
  /^(?:is|are|isnt|isn't|arent|aren't|would|could|does|do) .{2,70}?\b(?:worse|better|bad|good|safer|riskier|risky|cheaper|dearer|more expensive|expensive|worth it|a good idea|a bad idea|a scam|safe|legit|the same|different|normal|common|free)\b/,
  // "whats the catch with 0% credit cards", "difference between apr and aer", "pros and cons of klarna"
  /\b(?:the )?(?:catch|downside|downsides|upside|point|difference|differences|risks?|pros and cons|pros|cons|problem)\b (?:with|of|between|in|to|about)\b/,
  // "whats a good amount to have in an emergency fund", "how much should i keep in savings for emergencies"
  /^(?:how much|how many months|what(?:'s| is|s)? (?:a )?(?:good|normal|sensible|decent|right|usual) (?:amount|figure|size|number)) .{0,50}?\b(?:should|to|do people|does (?:someone|anyone)|would)\b/,
  // "why do banks charge interest", "why is klarna bad"
  /^why (?:do|does|is|are|would|can'?t|cant|did|does|should) (?:banks?|people|lenders?|cards?|interest|it|they|overdrafts?|klarna|shops?|companies|credit|apps?|everyone|anyone)\b/,
];

/** "can a late payment hurt my credit score", "will klarna affect my credit rating", "does checking my score lower it": general by itself. */
const CREDIT_EFFECT = /^(?:can|could|does|do|will|would|is|are|might|may)\b.{0,70}?\b(?:hurt|affect|damage|harm|ruin|lower|drop|raise|boost|improve|help|build|fix|show up on|show on|go on|stay on|count against|mess up|impact)\b.{0,40}?\b(?:credit|score|rating|file|report)\b/;

/** Credit-score effects said the other way round:"will checking my credit score lower it", "does my credit score drop if i miss rent". */
const CREDIT_EFFECT_AFTER = /^(?:can|could|does|do|will|would|is|are|might|may)\b.{0,50}?\b(?:credit (?:score|rating|file|report)|score)\b.{0,30}?\b(?:go down|go up|drop|fall|lower|rise|change|suffer|be affected|get hurt|take a hit)\b|^(?:can|could|does|do|will|would|is|are|might|may)\b.{0,30}?\bchecking\b.{0,30}?\b(?:credit|score|rating)\b/;

/** A pick between products for them ("is klarna or a credit card better for me", "which card is best"): advice, never general. */
const PICK = /\bfor me\b|\bshould i (?:get|use|choose|pick|go with|take|open|switch|apply)\b|\bwhich\b|\bbest\b|\brecommend\w*/;

/** A period of theirs: the question is about their own figures. */
const PERIOD = /\b(?:today|tonight|yesterday|tomorrow|this (?:week|month|year|weekend|morning)|last (?:week|month|year|weekend|night)|next (?:week|month)|so far|since (?:payday|monday|i)|(?:till|until|before|by) (?:payday|pay day|friday|the weekend))\b/;
/** An amount they typed ("£40", "40 quid", "2k"): a sum of theirs, never general. ("0%" and "50 30 20" are not amounts.) */
const AMOUNT = /[£$€₦]\s?\d|\b\d[\d,.]*\s?(?:k|quid|pounds?|p|pence|grand)\b/;
/** Their own figures asked about: Stash's data readers own these ("when is my direct debit to EE", "what do i owe on my credit card"). */
const OWN_DATA = new RegExp([
  String.raw`\bwhen (?:is|does|do|will|did|are|was) (?:my|the next|it)\b|\bwhat day (?:is|does|do)\b`,
  String.raw`\b(?:what|how much) (?:do|did|have|will|am|would) i (?:owe|spend|spent|paid|pay|got|have|get|earn|save|saved|left)\b`,
  String.raw`\bhow much (?:is|was|have|did|do|am|will|does|has|is there|money|cash|'s|s) (?:i|in|on|my|left|it cost|i've|ive|there)\b`,
  String.raw`\bhow much (?:i've|ive|i have|do i|i owe|i spent|left)\b|\bhow much (?:is|are) my\b`,
  String.raw`\b(?:do|did|have|am|can|could|will) i (?:afford|have|spend|spent|owe|got|get paid|earn|overspen\w*|go over)\b`,
  String.raw`\bam i (?:in|over|under|overdrawn|on track|ok|okay|doing)\b|\bhave i (?:gone|been|got|spent|paid|missed)\b`,
  String.raw`\bmy (?:balance|bills?|spending|budget|week|weekly|goals?|next|last|account balance|statement|transactions?|payments? (?:this|last)|subscriptions|income|salary|pay ?day|rent|savings (?:goal|balance)|limit is|overdraft is|card is)\b`,
  String.raw`\b(?:coming out|going out|due (?:this|next|today|tomorrow|soon)|left (?:this|to spend|today|over)|show me|list|remind me|set up|cancel|log|add|send|pay \w+ (?:back|£))\b`,
  String.raw`\bmy (?:savings|money|finances?|accounts?|targets?|pots?|cash|funds)\b|\bwhat(?:'s| is|s) (?:my|in my|on my|left)\b|\bwhats (?:my|in my|on my|left)\b|\bwhich (?:of my|bills?|account)\b`,
  // (Their own product's figure, "the interest on my card", "the apr on my loan": never a general rate a model would make up for them.)
  String.raw`\b(?:interest|apr|aer|rate|limit|fees?|charges?|minimum payment)s? (?:on|of|for|with|at) (?:my|our)\b`,
].join('|'));

function plain(raw: string): string {
  return normaliseText(String(raw ?? '')).replace(/[?!.]+$/g, '').replace(/\s+/g, ' ').trim().replace(LEAD, '').trim();
}

/** True when the text is a general money question (the rule above). Pure. */
export function generalMoneyAsk(raw: string): boolean {
  const t = plain(raw);
  if (!t || t.length > 160) return false;
  if (PERIOD.test(t) || AMOUNT.test(t) || OWN_DATA.test(t) || PICK.test(t)) return false;
  if (CREDIT_EFFECT.test(t) || CREDIT_EFFECT_AFTER.test(t)) return true;
  if (!CONCEPT.test(t)) return false;
  return SHAPES.some((re) => re.test(t));
}

/** The numbers they typed ("50 30 20", "0%"): a general answer may say them back. */
export function typedNumbers(raw: string): number[] {
  return [...String(raw ?? '').matchAll(/(?<![\d.])\d+(?:\.\d+)?/g)].map((m) => Number(m[0])).filter((n) => Number.isFinite(n));
}

/**
 * Terra round 7: a general answer's closing offer of their own figures ("Do you want to see your spending for this month?"). It is off
 * the subject, and no yes to it would be taken (it is no offer the router stored): dropped, the answer kept. Null when there is none, or
 * when nothing would be left.
 */
const CLOSING_OFFER = /(?:^|\n|(?<=[.!]))\s*(?:(?:do|would) you (?:want|like)(?: me)? to|want me to|shall i|should i|can i|could i|would it help (?:if i|to)|fancy|want to|do you want|would you like)\b[^?\n]{0,120}\?\s*$/i;
export function dropClosingOffer(text: string): string | null {
  const m = CLOSING_OFFER.exec(text);
  if (!m) return null;
  const rest = text.slice(0, m.index).trim();
  return rest.length >= 20 ? rest : null;
}
