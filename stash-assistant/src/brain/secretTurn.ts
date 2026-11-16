// Security run S2.2 (P1, P3): a secret typed in chat (a card number, a CVV, a PIN, a password, a one-time code) is never saved, never
// sent to a model and never logged.
//  - Detection and masking here are pure (no store, no network), so prompt.ts and modelSafe.ts can use them on every model payload.
//    That masking is ALWAYS on: it changes only what a model sees, never a reply.
//  - The turn (secretTurn) is behind SECRET_GUARD_ENABLED=1 (features.ts secretGuardOn): the message is replaced in the inbox by a
//    placeholder once read (the payeeTurn.ts scrubInbox mechanism), nothing else reads it, and the person gets one fixed line
//    (copy/security.ts SECRET_REPLY). Unset, it returns false before reading anything.
// FAIL-SAFE (a secret typed in chat): when unsure whether a message is a secret, treat it as one. The cost is one extra line.
import { secretGuardOn } from '../features';
import * as securityCopy from '../copy/security';
import type { OutboundKind, UserState } from '../types';

/** What a secret's value becomes in a model payload. */
export const SECRET_STAND_IN = '[secret]';

/** "code" words that are never a secret: a sort code is payee details (payeeTurn.ts), the others are places or shapes. */
const NOT_A_SECRET_CODE = String.raw`(?<!\b(?:sort|post|area|zip|dialling|dialing|country|bar|qr)[\s-]?)`;
/** Words for a one-time code (or a passcode). 'code' alone counts: unsure = a secret. */
const CODE_WORDS = String.raw`(?:one[\s-]?time\s+(?:pass)?(?:code|password|pin)|otp|2fa(?:\s+code)?|verification\s+code|security\s+code|auth(?:entication|orisation|orization)?\s+code|access\s+code|log-?in\s+code|confirmation\s+code|passcode|code)`;
/** Between the word and the value: no digit, no money sign, no new line, no JSON quote (so a payload's next field is never read). */
const GAP = (n: number) => String.raw`[^\d\n"£₦$€]{0,${n}}?`;

/** 'the code they sent me is 552901', 'OTP: 4821 09', 'verification code 123456'. */
const OTP_STATEMENT = new RegExp(String.raw`\b${NOT_A_SECRET_CODE}(${CODE_WORDS})\b(${GAP(30)})(\d(?:[ -]?\d){3,7})(?!\d)`, 'gi');
/** 'my pin is 4821', 'PIN number: 0000', 'pin 123'. */
const PIN_STATEMENT = new RegExp(String.raw`\b(pin(?:\s*(?:number|no\.?|code))?)\b(${GAP(20)})(\d{3,8})(?!\d)`, 'gi');
/** 'cvv 123', 'the 3 digits on the back are 456', 'security code is 789'. */
const CVV_STATEMENT = new RegExp(String.raw`\b(cvv2?|cvc2?|cv2|csc|security\s+(?:code|number|digits)|(?:3|three)\s+digits?\s+on\s+the\s+back)\b(${GAP(20)})(\d{3,4})(?!\d)`, 'gi');
/** 'password is hunter2', 'memorable word: fluffy', "passcode's 1234". 'is', '=', ':' or "'s" must join them. */
const PASSWORD_STATEMENT = /\b(password|passcode|passwd|pwd|passphrase|pass\s+word|memorable\s+(?:word|information|info|answer))\b(\s*(?:\bis\b|=|:|'s\b)\s*)([^\s"\\,;]{2,})/gi;
/** What follows 'password is' when it is about the password, not the password itself ('my password is wrong'). */
const NOT_A_PASSWORD = /^(?:wrong|not|incorrect|invalid|the|too|different|expired|locked|forgotten|lost|long|short|hard|easy|reset|changed|working|broken|stolen|hacked|correct|right|same|weak|strong|case|required|needed|what|why|how|it|that|this|a|an|my|in|on|for|to)$/i;
/** An expiry beside a card number: 'exp 12/27', 'expiry date: 03/2029', 'valid thru 1/28'. */
const EXPIRY_STATEMENT = /\b(exp(?:iry|ires|iration)?(?:\s+date)?|valid\s+(?:until|thru|through|to))\b([^\d\n"]{0,10}?)(\d{1,2}\s*\/\s*\d{2,4})(?!\d)/gi;
/** A card number in groups ('4929 1234 5678 9012', '4929-1234-5678-9012', Amex '3714 496353 98431'). */
const CARD_GROUPED = /(?<![\d£₦$€])(?:\d{4}([ -])\d{4}\1\d{4}\1\d{1,7}|\d{4}([ -])\d{6}\2\d{5})(?![\d])/g;
/** A card number as one run: 16 to 19 digits (more than any account, sort code, NUBAN or phone), or 15 that pass the Luhn check. */
const CARD_RUN = /(?<![\d£₦$€.,])\d{15,19}(?![\d])/g;
/** A message that is only a short code ('552901', '4821', '552 901'). */
const BARE_CODE = /^\s*\d(?:[ -]?\d){3,7}\s*$/;
/** A turn that talks about a code or a PIN: the next bare number is that code. 'sort code' and the others above are not. */
const CODE_CONTEXT = new RegExp(String.raw`\b${NOT_A_SECRET_CODE}(?:${CODE_WORDS}|pin|cvv|cvc)\b`, 'i');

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

const passwordValue = (value: string): boolean => !NOT_A_PASSWORD.test(value.replace(/[.!?]+$/, ''));

/**
 * LOOKS_LIKE_SECRET: the message is, or holds, a card number (with or without an expiry or CVV), a CVV, a PIN, a password or a
 * one-time code statement; or it is only a short number (4 to 8 digits) right after a turn that talks about a code or a PIN
 * (`recent`: the turns before it, newest last). A sort code with an account number is NOT a secret here: payeeTurn.ts reads those.
 * FAIL-SAFE: unsure = a secret.
 */
export function looksLikeSecret(text: string, recent: readonly string[] = []): boolean {
  const s = String(text ?? '');
  if (!s.trim()) return false;
  if (hasCardNumber(s)) return true;
  const hit = (re: RegExp) => { re.lastIndex = 0; return re.test(s); };
  if (hit(OTP_STATEMENT) || hit(PIN_STATEMENT) || hit(CVV_STATEMENT)) return true;
  if ([...s.matchAll(PASSWORD_STATEMENT)].some((m) => passwordValue(m[3]))) return true;
  if (BARE_CODE.test(s) && recent.slice(-2).some((t) => CODE_CONTEXT.test(String(t ?? '')))) return true;
  return false;
}

/**
 * Every secret's value in a text replaced by SECRET_STAND_IN, the words around it kept ('my pin is [secret]'). Card numbers are
 * replaced whole. Safe on a JSON payload: no pattern reads across a quote. Used on every model payload (always on).
 */
export function maskSecrets(text: string): string {
  return String(text ?? '')
    .replace(CARD_GROUPED, SECRET_STAND_IN)
    .replace(CARD_RUN, (m) => (isCardRun(m) ? SECRET_STAND_IN : m))
    .replace(CVV_STATEMENT, (_m, w: string, gap: string) => `${w}${gap}${SECRET_STAND_IN}`)
    .replace(PIN_STATEMENT, (_m, w: string, gap: string) => `${w}${gap}${SECRET_STAND_IN}`)
    .replace(OTP_STATEMENT, (_m, w: string, gap: string) => `${w}${gap}${SECRET_STAND_IN}`)
    .replace(EXPIRY_STATEMENT, (_m, w: string, gap: string) => `${w}${gap}${SECRET_STAND_IN}`)
    .replace(PASSWORD_STATEMENT, (m, w: string, gap: string, value: string) => (passwordValue(value) ? `${w}${gap}${SECRET_STAND_IN}` : m));
}

/** The person's last two turns before this message (theirs and Stash's, newest last), for the bare-code check. */
function turnsBefore(state: UserState, raw: string): string[] {
  const inbox = [...state.inbox];
  const last = inbox[inbox.length - 1];
  if (last && last.text.trim() === raw.trim()) inbox.pop();
  return [
    ...inbox.slice(-2).map((m) => ({ at: m.at, text: m.text })),
    ...state.outbox.slice(-2).map((m) => ({ at: m.at, text: m.text })),
  ].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).slice(-2).map((t) => t.text);
}

/**
 * SECRET_GUARD_ENABLED=1 only. A secret typed in chat: the message is replaced in the inbox by SECRET_INBOX_PLACEHOLDER, nothing else
 * reads it (no rule, no flow, no memory, no model), and the person gets SECRET_REPLY. True when it handled the message.
 */
export async function secretTurn(state: UserState, raw: string, say: (kind: OutboundKind, text: string) => Promise<void>): Promise<boolean> {
  if (!secretGuardOn()) return false;
  const text = String(raw ?? '');
  if (!looksLikeSecret(text, turnsBefore(state, text))) return false;
  // The same mechanism as payeeTurn.ts scrubInbox: the kept copy of this message is the placeholder from now on.
  const last = state.inbox[state.inbox.length - 1];
  if (last && last.text.trim() === text.trim()) last.text = securityCopy.SECRET_INBOX_PLACEHOLDER;
  await say('reply', securityCopy.SECRET_REPLY);
  return true;
}
