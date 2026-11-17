// Security run S2.2 (P1, P3): a secret typed in chat (a card number, a CVV, a PIN, a password, a one-time code) is never saved, never
// sent to a model and never logged.
//  - Detection and masking here are pure (no store, no network), so prompt.ts and modelSafe.ts can use them on every model payload.
//    That masking is ALWAYS on: it changes only what a model sees, never a reply.
//  - The turn (secretTurn) is behind SECRET_GUARD_ENABLED=1 (features.ts secretGuardOn): the message is replaced in the inbox by a
//    placeholder once read (the payeeTurn.ts scrubInbox mechanism), nothing else reads it, and the person gets one fixed line
//    (copy/security.ts SECRET_REPLY). Unset, it hands the text back untouched before reading anything.
// FAIL-SAFE (a secret typed in chat): when unsure whether a message is a secret, treat it as one. The cost is one extra line.
// SPEND_FIRST (review round 1): a message that reads as a spend ('got the dress code wrong, spent 1450 on a suit', 'pin money 200') is
// never swallowed by a LOOSE match ('code', 'access code', 'pin' with no 'is'); only an UNAMBIGUOUS secret (a card number, a CVV, 'pin
// is 4821', a password statement, a one-time code statement) counts there, and then the secret is masked and the spend still goes on.
import { secretGuardOn } from '../features';
import * as securityCopy from '../copy/security';
import type { OutboundKind, UserState } from '../types';

/** What a secret's value becomes in a model payload. */
export const SECRET_STAND_IN = '[secret]';

/** "code" words that are never a secret: a sort code is payee details (payeeTurn.ts), the others are places, shapes or rules. */
const NOT_A_SECRET_CODE = String.raw`(?<!\b(?:sort|post|area|zip|dialling|dialing|country|bar|qr|dress|tax|source|colou?r)[\s-]?)`;
/** Words that only ever name a one-time code or a passcode: an unambiguous secret. */
const STRONG_CODE_WORDS = String.raw`(?:one[\s-]?time\s+(?:pass)?(?:code|password|pin)|otp|2fa(?:\s+code)?|verification\s+code|security\s+code|auth(?:entication|orisation|orization)?\s+code|log-?in\s+code|confirmation\s+code|passcode)`;
/** 'code' and 'access code' on their own: probably a code, but a spend can use them too ('access code for the gym cost 3000'). */
const LOOSE_CODE_WORDS = String.raw`(?:access\s+code|code)`;
/** Between the word and the value: no digit, no money sign, no new line, no JSON quote (so a payload's next field is never read). */
const GAP = (n: number) => String.raw`[^\d\n"£₦$€]{0,${n}}?`;
const CODE_VALUE = String.raw`(\d(?:[ -]?\d){3,7})(?!\d)`;

/** 'verification code 123456', 'OTP: 4821 09', 'my one time passcode is 7391'. */
const OTP_STRONG = new RegExp(String.raw`\b${NOT_A_SECRET_CODE}(${STRONG_CODE_WORDS})\b(${GAP(30)})${CODE_VALUE}`, 'gi');
/** 'the code they sent me is 552901'. Loose: not counted in a message that reads as a spend. */
const OTP_LOOSE = new RegExp(String.raw`\b${NOT_A_SECRET_CODE}(${LOOSE_CODE_WORDS})\b(${GAP(30)})${CODE_VALUE}`, 'gi');
/** The code first, as a bank's text puts it: '4821 is your Monzo code', 'Barclays: 552901 is your one time passcode'. */
const OTP_CODE_FIRST = new RegExp(String.raw`(?<![\d£₦$€.,])(\d(?:[ -]?\d){3,7})(?!\d)(\s+is\s+your\b[^\d\n"]{0,40}?\b(?:${STRONG_CODE_WORDS}|${LOOSE_CODE_WORDS}|pin|password)\b)`, 'gi');
/** P1/P2 audit (16 Nov): a bank's one-time-code text worded 'Use 552901 to log in to Barclays', 'use code 4821 to verify'. */
const OTP_USE = /\b(use\s+(?:code\s+)?)(\d(?:[ -]?\d){3,7})(?!\d)(\s+(?:to|as)\s+(?:log\s?-?\s?in|sign\s?-?\s?in|verify|confirm|authori[sz]e|approve|complete|continue)\b)/gi;
/**
 * SPEND_AMOUNT_GAP (P1/P2 audit, 16 Nov): a code word followed later by a spend word and then the number ('security code for the alarm
 * cost 3000', 'verification code fee 1500 paid'): the number is what was spent, never a secret, so it is neither counted nor masked.
 * Before this the amount was masked and the spend lost its figure (SPEND_FIRST broken) while the fixed secret line was sent.
 */
const SPEND_AMOUNT_GAP = /\b(?:spent|spend|cost|costs|costing|paid|pay|paying|bought|charged|price|priced|fee|bill|rent)\s*$/i;
const notAnAmount = (m: RegExpMatchArray): boolean => !SPEND_AMOUNT_GAP.test(m[2] ?? '');
/** 'my pin is 4821', 'PIN number: 0937', "pin's 1234": unambiguous. */
const PIN_STRONG = /\b(pin(?:\s*(?:number|no\.?|code))?)\b(\s*(?:\bis\b|\bwas\b|=|:|'s\b)\s*)(\d{3,8})(?!\d)/gi;
/** 'pin 123', 'pin for the card 4821'. Loose; never 'pin money'. */
const PIN_LOOSE = new RegExp(String.raw`\b(pin(?:\s*(?:number|no\.?|code))?)\b(?!\s+money)(${GAP(20)})(\d{3,8})(?!\d)`, 'gi');
/** 'cvv 123', 'the 3 numbers on the back are 517', 'security code is 789'. */
const CVV_STATEMENT = new RegExp(String.raw`\b(cvv2?|cvc2?|cv2|csc|security\s+(?:code|number|digits)|(?:last\s+)?(?:3|three)\s+(?:digits?|numbers?|nums?)\s+on\s+the\s+back(?:\s+of\s+(?:my|the)\s+card)?)\b(${GAP(20)})(\d{3,4})(?!\d)`, 'gi');
/**
 * P1/P2 audit (16 Nov): 'pw' (the usual short form), and the online-banking security answers: a secret word or answer, a security
 * answer, a (mother's) maiden name. FAIL-SAFE (a secret typed in chat): these only ever name a sign-in secret.
 */
const PASSWORD_WORDS = String.raw`(?:password|passcode|passwd|pwd|pw|passphrase|pass\s+word|memorable\s+(?:word|information|info|answer)|secret\s+(?:word|answer)|security\s+answer|(?:mother'?s\s+)?maiden\s+name)`;
/** 'password is hunter2', 'my password is the name of my dog Rex1', 'memorable word: fluffy': the rest of the clause is the value. */
const PASSWORD_JOINED = new RegExp(String.raw`\b(${PASSWORD_WORDS})\b(\s*(?:\bis\b|=|:|'s\b)\s*)([^\n".,;!?]{1,60})`, 'gi');
/** 'password hunter2', 'username sam99 password Hunter22': no joining word, so the next word must look like a password. */
const PASSWORD_BARE = new RegExp(String.raw`\b(${PASSWORD_WORDS})\b(\s+)([^\s"\\,;]{2,})`, 'gi');
/** A username beside a password: masked with it. */
const USERNAME = /\b(user\s?name|login|user\s?id)\b(\s*(?:\bis\b|=|:)?\s*)([^\s"\\,;]{2,})/gi;
/** What follows 'password is' when it is about the password, not the password ('my password is wrong', 'is the same'). */
const NOT_A_PASSWORD = /^(?:wrong|not|incorrect|invalid|too|different|expired|locked|forgotten|lost|long|short|hard|easy|reset|changed|working|broken|stolen|hacked|compromised|correct|right|same|weak|strong|case|required|needed|blocked|what|why|how)$/i;
/** An expiry beside a card number: 'exp 12/27', 'expiry date: 03/2029', 'valid thru 1/28'. */
const EXPIRY_STATEMENT = /\b(exp(?:iry|ires|iration)?(?:\s+date)?|valid\s+(?:until|thru|through|to))\b([^\d\n"]{0,10}?)(\d{1,2}\s*\/\s*\d{2,4})(?!\d)/gi;
/**
 * A card number in groups of four, any of space, dot or dash between them, one or two of them, mixed allowed ('4929 1234 5678 9012',
 * '4929.1234.5678.9012', '4929  1234  5678  9012', '4929-1234 5678-9012'), or Amex 4-6-5.
 */
const CARD_GROUPED = /(?<![\d£₦$€])(?:\d{4}(?:[ .-]{1,2}\d{4}){2}[ .-]{1,2}\d{1,7}|\d{4}[ .-]{1,2}\d{6}[ .-]{1,2}\d{5})(?![\d])/g;
/** A card number as one run: 16 to 19 digits (more than any account, sort code, NUBAN or phone), or 15 that pass the Luhn check. */
const CARD_RUN = /(?<![\d£₦$€.,])\d{15,19}(?![\d])/g;
/** A message that is only a short code ('552901', '4821', '552 901'). */
const BARE_CODE = /^\s*\d(?:[ -]?\d){3,7}\s*$/;
/** A turn that talks about a code or a PIN: the next bare number is that code. 'sort code' and the others above are not. */
const CODE_CONTEXT = new RegExp(String.raw`\b${NOT_A_SECRET_CODE}(?:${STRONG_CODE_WORDS}|${LOOSE_CODE_WORDS}|pin|cvv|cvc)\b`, 'i');
/**
 * READS_AS_SPEND: money written as money ('£12', '20 quid'), or a spend word ('spent', 'cost', 'paid', 'money') with a number. Such a
 * message is never taken by a loose match alone.
 */
const MONEY_WRITTEN = /[£₦$€]\s?\d|\b\d[\d,]*(?:\.\d+)?\s?(?:p|pence|pounds?|quid|naira|k)\b/i;
const SPEND_WORDS = /\b(?:spent|spend|spending|cost|costs|costing|paid|pay|paying|bought|buy|buying|charged|price|priced|money|bill|fee|rent)\b/i;
export function readsAsSpend(text: string): boolean {
  const s = String(text ?? '');
  return MONEY_WRITTEN.test(s) || (SPEND_WORDS.test(s) && /\d/.test(s));
}

function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

const isCardRun = (run: string): boolean => run.length >= 16 || luhn(run);

/** Does the text hold a card number (grouped, or one run)? FAIL-SAFE: a 16 to 19 digit run is a card whether or not it passes Luhn. */
export function hasCardNumber(text: string): boolean {
  const s = String(text ?? '');
  if ([...s.matchAll(CARD_GROUPED)].length > 0) return true;
  return [...s.matchAll(CARD_RUN)].some((m) => isCardRun(m[0]));
}

/** 'the name of my dog Rex1' is a password; 'wrong', 'the same', 'too long' are about one. */
function passwordClause(value: string): boolean {
  const v = value.trim().replace(/^(?:(?:the|a|an|my|so|really|very|still|now|just)\s+)+/i, '');
  const first = v.split(/\s+/)[0] ?? '';
  return first.length > 0 && !NOT_A_PASSWORD.test(first);
}
/** The word after 'password' with no joining word looks like a password: a digit, a capital after the first letter, or a symbol. */
const passwordLike = (word: string): boolean => !NOT_A_PASSWORD.test(word) && (/\d/.test(word) || /^.+[A-Z]/.test(word) || /[^A-Za-z0-9'-]/.test(word));

const hits = (re: RegExp, s: string): RegExpExecArray[] => { re.lastIndex = 0; return [...s.matchAll(re)]; };

/** An unambiguous secret: a card number, a CVV, 'pin is NNNN', a password statement, a one-time code statement (either order). */
function strongSecret(s: string): boolean {
  if (hasCardNumber(s)) return true;
  if (hits(OTP_STRONG, s).some(notAnAmount) || hits(CVV_STATEMENT, s).some(notAnAmount)) return true;
  if (hits(OTP_CODE_FIRST, s).length > 0 || hits(OTP_USE, s).length > 0 || hits(PIN_STRONG, s).length > 0) return true;
  if (hits(PASSWORD_JOINED, s).some((m) => passwordClause(m[3]))) return true;
  return hits(PASSWORD_BARE, s).some((m) => passwordLike(m[3]));
}

/** A loose secret: 'code' or 'access code' with a number, 'pin 123', or a bare number right after a turn about a code. */
function looseSecret(s: string, recent: readonly string[]): boolean {
  if (hits(OTP_LOOSE, s).some(notAnAmount) || hits(PIN_LOOSE, s).some(notAnAmount)) return true;
  return BARE_CODE.test(s) && recent.slice(-2).some((t) => CODE_CONTEXT.test(String(t ?? '')));
}

/**
 * What the message is: 'none'; 'secret' (the whole message is kept out); or 'secret_and_spend' (an unambiguous secret in a message that
 * also reads as a spend: the secret is masked and the rest goes on, so a real spend is never dropped).
 * `recent`: the turns before it, newest last, for the bare-code check. A sort code with an account number is NOT a secret here:
 * payeeTurn.ts reads those. FAIL-SAFE: unsure = a secret, except that a loose match never swallows a message that reads as a spend.
 */
export function classifySecret(text: string, recent: readonly string[] = []): 'none' | 'secret' | 'secret_and_spend' {
  const s = String(text ?? '');
  if (!s.trim()) return 'none';
  const spend = readsAsSpend(s);
  if (strongSecret(s)) return spend ? 'secret_and_spend' : 'secret';
  return !spend && looseSecret(s, recent) ? 'secret' : 'none';
}

/** LOOKS_LIKE_SECRET: classifySecret is not 'none'. */
export function looksLikeSecret(text: string, recent: readonly string[] = []): boolean {
  return classifySecret(text, recent) !== 'none';
}

const keepWord = (_m: string, w: string, gap: string) => `${w}${gap}${SECRET_STAND_IN}`;
/** keepWord, except a number that follows a spend word is an amount and stays (SPEND_AMOUNT_GAP). */
const keepWordUnlessAmount = (m: string, w: string, gap: string) => (SPEND_AMOUNT_GAP.test(gap) ? m : keepWord(m, w, gap));

/** One piece of text (one JSON string, one line) with each secret's value masked. Loose forms are left in a piece that reads as a spend. */
function maskPiece(piece: string): string {
  const spend = readsAsSpend(piece);
  let out = piece
    .replace(CARD_GROUPED, SECRET_STAND_IN)
    .replace(CARD_RUN, (m) => (isCardRun(m) ? SECRET_STAND_IN : m))
    .replace(CVV_STATEMENT, keepWordUnlessAmount)
    .replace(PIN_STRONG, keepWord)
    .replace(OTP_STRONG, keepWordUnlessAmount)
    .replace(OTP_CODE_FIRST, (_m, _code: string, rest: string) => `${SECRET_STAND_IN}${rest}`)
    .replace(OTP_USE, (_m, lead: string, _code: string, rest: string) => `${lead}${SECRET_STAND_IN}${rest}`)
    .replace(EXPIRY_STATEMENT, keepWord);
  let password = false;
  out = out
    .replace(PASSWORD_JOINED, (m, w: string, gap: string, value: string) => (passwordClause(value) ? ((password = true), `${w}${gap}${SECRET_STAND_IN}`) : m))
    .replace(PASSWORD_BARE, (m, w: string, gap: string, value: string) => (value !== SECRET_STAND_IN && passwordLike(value) ? ((password = true), `${w}${gap}${SECRET_STAND_IN}`) : m));
  if (password) out = out.replace(USERNAME, keepWord);
  if (!spend) out = out.replace(PIN_LOOSE, keepWordUnlessAmount).replace(OTP_LOOSE, keepWordUnlessAmount);
  return out;
}

/**
 * Every secret's value in a text replaced by SECRET_STAND_IN, the words around it kept ('my pin is [secret]'). Card numbers are
 * replaced whole. Read one piece at a time (split at quotes and new lines), so on a JSON payload no pattern reads across a field and
 * the spend test is per message. Used on every model payload (always on).
 */
export function maskSecrets(text: string): string {
  return String(text ?? '').split(/("|\n)/).map((piece, i) => (i % 2 === 1 ? piece : maskPiece(piece))).join('');
}

/** The person's last two turns before this message (theirs and Stash's, newest last), for the bare-code check. */
function turnsBefore(state: UserState, raw: string, recorded = true): string[] {
  const inbox = [...state.inbox];
  const last = inbox[inbox.length - 1];
  // `recorded`: this message is already the newest inbox entry, as sent or as inboundTextToKeep left it (the placeholder, the masked text).
  const kept = last?.text.trim();
  if (recorded && last && (kept === raw.trim() || kept === securityCopy.SECRET_INBOX_PLACEHOLDER || kept === maskSecrets(raw).trim())) inbox.pop();
  return [
    ...inbox.slice(-2).map((m) => ({ at: m.at, text: m.text })),
    ...state.outbox.slice(-2).map((m) => ({ at: m.at, text: m.text })),
  ].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).slice(-2).map((t) => t.text);
}

/**
 * Audit 16 Nov (SECRET_GUARD_ENABLED=1 only; unset, the text comes back untouched): what transport/outbox.ts recordInbound KEEPS of a
 * message, decided before it is first written or emitted. The secret used to be saved once (and sent to the event stream) before
 * secretTurn replaced it; "never save it" means not even for one write. Called with the inbox as it is BEFORE this message is added,
 * so it reads the same earlier turns secretTurn does and the two always agree. FAIL-SAFE: unsure = a secret = the placeholder.
 */
export function inboundTextToKeep(state: UserState, raw: string): string {
  if (!secretGuardOn()) return raw;
  const text = String(raw ?? '');
  const kind = classifySecret(text, turnsBefore(state, text, false));
  return kind === 'none' ? raw : kind === 'secret_and_spend' ? maskSecrets(text) : securityCopy.SECRET_INBOX_PLACEHOLDER;
}

/**
 * SECRET_GUARD_ENABLED=1 only. Returns the text the router goes on with, or null when the message was handled here.
 *  - A secret: the message is replaced in the inbox by SECRET_INBOX_PLACEHOLDER, nothing else reads it (no rule, flow, memory or
 *    model), the person gets SECRET_REPLY, and null comes back.
 *  - An unambiguous secret beside a spend ('my pin is 4821, spent £5 on lunch'): the inbox keeps the MASKED text, the person gets
 *    SECRET_REPLY, and the masked text comes back so the spend is still logged (or asked about). SAFE SHAPE: the secret is never
 *    saved or read, and the spend is never lost; the cost is one extra line beside the spend's own reply.
 *  - Anything else (or the switch off): the text, untouched.
 */
export async function secretTurn(state: UserState, raw: string, say: (kind: OutboundKind, text: string) => Promise<void>): Promise<string | null> {
  if (!secretGuardOn()) return raw;
  const text = String(raw ?? '');
  const kind = classifySecret(text, turnsBefore(state, text));
  if (kind === 'none') return raw;
  // The same mechanism as payeeTurn.ts scrubInbox: the kept copy of this message is the placeholder (or the masked text) from now on.
  const last = state.inbox[state.inbox.length - 1];
  const masked = kind === 'secret_and_spend' ? maskSecrets(text) : null;
  if (last && last.text.trim() === text.trim()) last.text = masked ?? securityCopy.SECRET_INBOX_PLACEHOLDER;
  await say('reply', securityCopy.SECRET_REPLY);
  return masked;
}
