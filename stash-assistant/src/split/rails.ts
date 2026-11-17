// Ported from the app: lib/settleRails.ts at 1b789c56 (origin/main, 12 Nov 2026). The functions down to validateBankFields are the
// app's, logic unchanged (re-indented); the app's own tests are ported in test/splitRails.spec.ts. Added below them, for this service
// (task 11.3, reused by 11.2): the pay-link allow-list (`payLinkRail`) and `payLinkFor`, which works in minor units. One change to the
// ported code (rework 1): a sort code may be typed with hyphens or dots.
//
// Pure, dependency-free deep-link builders + payment-reference generator + country-aware bank-field templates/validators for
// split-bill settle-up. STASH is a launcher, not a custodian (run 7 rule C: Stash never moves or holds money): these build the URL
// that opens the payer's money app pre-filled as far as each scheme allows. No IO.
import type { CurrencyCode, Pence } from '../types';

export type SettleRail = 'paypal' | 'monzo' | 'revolut' | 'wise' | 'cashapp' | 'bank';

export interface RailUrlCapability { carriesAmount: boolean; carriesReference: boolean }

export const RAIL_CAPABILITIES: Record<Exclude<SettleRail, 'bank'>, RailUrlCapability> = {
  paypal: { carriesAmount: true, carriesReference: false },
  monzo: { carriesAmount: true, carriesReference: true },
  revolut: { carriesAmount: false, carriesReference: false },
  wise: { carriesAmount: false, carriesReference: false },
  cashapp: { carriesAmount: true, carriesReference: false },
};

function cleanHandle(raw: string): string {
  let h = (raw ?? '').trim();
  if (h.includes('/')) {
    const parts = h.split('/').filter(Boolean);
    h = parts[parts.length - 1] ?? h;
  }
  return h.replace(/^[@$]+/, '').trim();
}

function formatAmountForUrl(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '';
  const fixed = Math.round(amount * 100) / 100;
  return Number.isInteger(fixed) ? String(fixed) : fixed.toFixed(2);
}

export function paypalMeUrl(handle: string, amount: number, currency?: string, _ref?: string): string {
  const h = cleanHandle(handle);
  if (!h) return '';
  const amt = formatAmountForUrl(amount);
  if (!amt) return `https://www.paypal.me/${h}`;
  const cur = (currency ?? 'GBP').trim().toUpperCase();
  return `https://www.paypal.me/${h}/${amt}${cur}`;
}

export function monzoMeUrl(handle: string, amount: number, ref?: string): string {
  const h = cleanHandle(handle);
  if (!h) return '';
  const amt = formatAmountForUrl(amount);
  if (!amt) return `https://monzo.me/${h}`;
  const params = new URLSearchParams();
  params.set('amount', amt);
  if (ref) params.set('description', ref);
  return `https://monzo.me/${h}?${params.toString()}`;
}

export function revolutUrl(handle: string, _amount?: number, _ref?: string): string {
  const h = cleanHandle(handle);
  return h ? `https://revolut.me/${h}` : '';
}

export function wiseUrl(handle: string, _amount?: number, _ref?: string): string {
  const h = cleanHandle(handle);
  return h ? `https://wise.com/pay/me/${h}` : '';
}

export function cashAppUrl(handle: string, amount: number, _ref?: string): string {
  const h = cleanHandle(handle);
  if (!h) return '';
  const amt = formatAmountForUrl(amount);
  return amt ? `https://cash.app/$${h}/${amt}` : `https://cash.app/$${h}`;
}

export function railUrl(rail: Exclude<SettleRail, 'bank'>, handle: string, amount: number, ref?: string, currency?: string): string {
  switch (rail) {
    case 'paypal': return paypalMeUrl(handle, amount, currency, ref);
    case 'monzo': return monzoMeUrl(handle, amount, ref);
    case 'revolut': return revolutUrl(handle, amount, ref);
    case 'wise': return wiseUrl(handle, amount, ref);
    case 'cashapp': return cashAppUrl(handle, amount, ref);
  }
}

/** Inputs for currency-aware deep links. Amounts here are MAJOR units (pounds), as in the app. */
export interface RailLinkInput {
  rail: Exclude<SettleRail, 'bank'>;
  handle: string;
  reference?: string;
  /** Amount in the debtor's locked local currency. */
  localAmount: number;
  debtorCurrency: string;
  billCurrency: string;
  handleCurrency?: string | null;
  /** FX rate bill.currency -> debtorCurrency frozen at accept. */
  fxRateLocked: number;
}

export interface RailLinkResult {
  url: string;
  /** When true the page should show a currency-mismatch warning. */
  omitAmountFromUrl: boolean;
  /** Link amount in `linkCurrency` (bill/handle currency). */
  linkAmount: number;
  linkCurrency: string;
  /** Debtor sees their local amount as the "equivalent" note. */
  showEquivalentNote: boolean;
}

/**
 * Builds a payer-app deep link with currency-safe amount handling.
 * PayPal appends ISO currency; Monzo/CashApp/Revolut/Wise omit the amount when the debtor's currency differs from the handle's.
 */
export function buildRailLink(input: RailLinkInput): RailLinkResult {
  const debtorCur = (input.debtorCurrency || 'GBP').trim().toUpperCase();
  const railCur = (input.handleCurrency ?? input.billCurrency ?? 'GBP').trim().toUpperCase();
  const fx = input.fxRateLocked > 0 ? input.fxRateLocked : 1;
  const billAmount = Math.round((input.localAmount / fx) * 100) / 100;
  const sameCurrency = debtorCur === railCur;

  if (sameCurrency) {
    const url = railUrl(input.rail, input.handle, input.localAmount, input.reference, railCur);
    return { url, omitAmountFromUrl: false, linkAmount: input.localAmount, linkCurrency: railCur, showEquivalentNote: false };
  }

  // Debtor currency differs from handle/bill currency: the link amount is the bill-currency equivalent.
  const linkAmount = billAmount;
  const showEquivalentNote = true;

  if (input.rail === 'paypal') {
    return {
      url: paypalMeUrl(input.handle, linkAmount, railCur, input.reference),
      omitAmountFromUrl: false, linkAmount, linkCurrency: railCur, showEquivalentNote,
    };
  }

  // Monzo / Cash App: omit amount when currencies mismatch. Revolut / Wise: never carry amount in URL anyway.
  const url = input.rail === 'monzo'
    ? monzoMeUrl(input.handle, 0, input.reference)
    : input.rail === 'cashapp'
      ? cashAppUrl(input.handle, 0, input.reference)
      : input.rail === 'revolut'
        ? revolutUrl(input.handle)
        : wiseUrl(input.handle);

  return { url, omitAmountFromUrl: true, linkAmount, linkCurrency: railCur, showEquivalentNote };
}

/** Human-readable label for a settle rail. */
export function railDisplayName(rail: SettleRail | 'cash' | null | undefined): string {
  switch (rail) {
    case 'paypal': return 'PayPal';
    case 'monzo': return 'Monzo';
    case 'revolut': return 'Revolut';
    case 'wise': return 'Wise';
    case 'cashapp': return 'Cash App';
    case 'bank': return 'bank transfer';
    case 'cash': return 'cash';
    default: return 'payment';
  }
}

const REF_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I/L/O/0/1

/** 'STASH-XXXX', deterministic per (billId, participantId). Not unique on its own: the caller keeps refs unique within a person's splits. */
export function paymentReference(billId: string, participantId: string): string {
  const seed = `${billId}:${participantId}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  let code = '';
  let n = hash >>> 0;
  for (let i = 0; i < 4; i++) {
    code += REF_ALPHABET[n % REF_ALPHABET.length];
    n = Math.floor(n / REF_ALPHABET.length);
    if (n === 0) n = (hash >>> ((i + 1) * 3)) >>> 0;
  }
  return `STASH-${code}`;
}

// ---- Country-aware bank-transfer field templates + validators ----------------------------------------------------------
export type BankFieldKey =
  | 'account_name' | 'sort_code' | 'account_number'
  | 'bank_name' | 'routing_number' | 'bsb' | 'iban' | 'bic';

export interface BankFieldSpec {
  key: BankFieldKey;
  label: string;
  placeholder: string;
  keyboardType: 'default' | 'number-pad';
  validate: (value: string) => string | null;
}

const required = (label: string) => (v: string): string | null =>
  v.trim().length === 0 ? `${label} is required` : null;
const digitsExactly = (label: string, len: number) => (v: string): string | null => {
  const d = v.replace(/\s/g, '');
  if (d.length === 0) return `${label} is required`;
  return /^\d+$/.test(d) && d.length === len ? null : `${label} must be ${len} digits`;
};
// Changed from the app (rework 1): a UK sort code is written '12-34-56' or '12.34.56' as often as '12 34 56', so the sort code alone
// strips hyphens and dots as well as spaces. Every other field keeps the app's spaces-only rule.
const sortCodeDigits = (label: string) => (v: string): string | null => digitsExactly(label, 6)(v.replace(/[-.]/g, ''));
const digitsRange = (label: string, min: number, max: number) => (v: string): string | null => {
  const d = v.replace(/\s/g, '');
  if (d.length === 0) return `${label} is required`;
  return /^\d+$/.test(d) && d.length >= min && d.length <= max ? null : `${label} must be ${min}-${max} digits`;
};
const digitsWithSeparatorsExactly = (label: string, len: number) => (v: string): string | null => {
  const raw = v.trim();
  if (raw.length === 0) return `${label} is required`;
  const digits = raw.replace(/[\s-]/g, '');
  return /^[\d\s-]+$/.test(raw) && digits.length === len ? null : `${label} must be ${len} digits`;
};
const validateIban = (v: string): string | null => {
  const s = v.replace(/\s/g, '').toUpperCase();
  if (s.length === 0) return 'IBAN is required';
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return 'Enter a valid IBAN';
  const rearranged = s.slice(4) + s.slice(0, 4);
  const expanded = rearranged.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rem = 0;
  for (const ch of expanded) rem = (rem * 10 + Number(ch)) % 97;
  return rem === 1 ? null : 'IBAN checksum failed';
};

const f = {
  accountName: (): BankFieldSpec => ({ key: 'account_name', label: 'Account name', placeholder: 'e.g. Alex Carter', keyboardType: 'default', validate: required('Account name') }),
  sortCode: (): BankFieldSpec => ({ key: 'sort_code', label: 'Sort code', placeholder: '12-34-56', keyboardType: 'number-pad', validate: sortCodeDigits('Sort code') }),
  accountNumberUK: (): BankFieldSpec => ({ key: 'account_number', label: 'Account number', placeholder: '12345678', keyboardType: 'number-pad', validate: digitsExactly('Account number', 8) }),
  bankName: (): BankFieldSpec => ({ key: 'bank_name', label: 'Bank name', placeholder: 'e.g. GTBank', keyboardType: 'default', validate: required('Bank name') }),
  nuban: (): BankFieldSpec => ({ key: 'account_number', label: 'Account number (NUBAN)', placeholder: '0123456789', keyboardType: 'number-pad', validate: digitsExactly('Account number', 10) }),
  routing: (): BankFieldSpec => ({ key: 'routing_number', label: 'Routing number (ABA)', placeholder: '021000021', keyboardType: 'number-pad', validate: digitsExactly('Routing number', 9) }),
  accountNumberUS: (): BankFieldSpec => ({ key: 'account_number', label: 'Account number', placeholder: '000123456789', keyboardType: 'number-pad', validate: digitsRange('Account number', 4, 17) }),
  bsb: (): BankFieldSpec => ({ key: 'bsb', label: 'BSB', placeholder: '123-456', keyboardType: 'number-pad', validate: digitsWithSeparatorsExactly('BSB', 6) }),
  accountNumberAU: (): BankFieldSpec => ({ key: 'account_number', label: 'Account number', placeholder: '123456789', keyboardType: 'number-pad', validate: digitsRange('Account number', 5, 9) }),
  iban: (): BankFieldSpec => ({ key: 'iban', label: 'IBAN', placeholder: 'GB29 NWBK 6016 1331 9268 19', keyboardType: 'default', validate: validateIban }),
  bic: (): BankFieldSpec => ({
    key: 'bic', label: 'BIC (optional)', placeholder: 'NWBKGB2L', keyboardType: 'default',
    validate: (v: string) => v.trim().length === 0 ? null
      : /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(v.replace(/\s/g, '').toUpperCase()) ? null : 'Enter a valid BIC',
  }),
};

export function bankFieldsForCountry(isoCode: string | null | undefined): BankFieldSpec[] {
  switch ((isoCode ?? '').toUpperCase()) {
    case 'GB': return [f.accountName(), f.sortCode(), f.accountNumberUK()];
    case 'NG': return [f.accountName(), f.bankName(), f.nuban()];
    case 'US': return [f.accountName(), f.routing(), f.accountNumberUS()];
    case 'AU': return [f.accountName(), f.bsb(), f.accountNumberAU()];
    default: return [f.accountName(), f.iban(), f.bic()];
  }
}

export function validateBankFields(
  isoCode: string | null | undefined,
  values: Partial<Record<BankFieldKey, string>>,
): Partial<Record<BankFieldKey, string>> {
  const errors: Partial<Record<BankFieldKey, string>> = {};
  for (const spec of bankFieldsForCountry(isoCode)) {
    const err = spec.validate(values[spec.key] ?? '');
    if (err) errors[spec.key] = err;
  }
  return errors;
}

// ========================================================================================================================
// Added for this service (not in the app file).
// ========================================================================================================================

/**
 * The pay-link hosts Stash accepts (task 11.2), each with the path it must start with. Anything else is refused.
 * Run 8 (owner questions 141/162, task 17.2): Paystack and Flutterwave are gone. A link on one of them that a person saved before is
 * kept in their record but never shown (payLinkRail no longer reads it), and they are asked for bank details at their next split.
 * Which of these a person may use goes by their currency: PAY_LINK_RAILS.
 */
export const PAY_LINK_HOSTS: readonly { host: string; pathPrefix: string; rail: PayLinkRail }[] = [
  { host: 'monzo.me', pathPrefix: '/', rail: 'monzo' },
  { host: 'paypal.me', pathPrefix: '/', rail: 'paypal' },
  { host: 'revolut.me', pathPrefix: '/', rail: 'revolut' },
  { host: 'wise.com', pathPrefix: '/pay/', rail: 'wise' },
  { host: 'cash.app', pathPrefix: '/', rail: 'cashapp' },
];

/** Hosts that were allowed before run 8 (task 17.2). Only used to know that a message is a pay link, never to show or save one. */
export const RETIRED_PAY_LINK_HOSTS: readonly string[] = ['paystack.com', 'flutterwave.com'];

/** The rails the ported builder knows. */
export type PayLinkRail = Exclude<SettleRail, 'bank'>;

/**
 * The pay links a person may use, by their account's currency (owner question 141, decision 162). Pounds: Monzo, PayPal, Revolut,
 * Wise. Naira: none, bank transfer only. Cash App only for a dollar account (no dollar account exists in this service today; the row
 * is here so a dollar account never inherits the pound list). A currency not listed gets none. FAIL-SAFE: unsure = no pay link.
 */
export const PAY_LINK_RAILS: Readonly<Record<string, readonly PayLinkRail[]>> = {
  GBP: ['monzo', 'paypal', 'revolut', 'wise'],
  NGN: [],
  USD: ['paypal', 'cashapp'],
};

/** The pay links this currency may use. */
export function payLinkRailsFor(currency: string | null | undefined): readonly PayLinkRail[] {
  return PAY_LINK_RAILS[String(currency ?? '').toUpperCase()] ?? [];
}

/** "Monzo, PayPal, Revolut or Wise" for pounds; '' when the currency takes no pay link. */
export function payLinkNames(currency: string | null | undefined): string {
  const names = payLinkRailsFor(currency).map((r) => railDisplayName(r));
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
}

/** The link is on the allow-list AND its rail is one this currency may use; else null (never shown, never saved). */
export function payLinkAllowed(raw: string, currency: string | null | undefined): PayLinkParts | null {
  const parts = payLinkRail(raw);
  return parts && payLinkRailsFor(currency).includes(parts.rail) ? parts : null;
}

/** The host of a link Stash knows as a pay link, retired ones included ('paystack.com'), or null. Read only to answer it, never to keep it. */
export function knownPayHost(raw: string): string | null {
  let u: URL;
  try { u = new URL(String(raw ?? '').trim()); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  return PAY_LINK_HOSTS.some((h) => h.host === host) || RETIRED_PAY_LINK_HOSTS.includes(host) ? host : null;
}

export interface PayLinkParts {
  rail: PayLinkRail;
  /** The handle, for the rails the builder can pre-fill ('sam' from monzo.me/sam). Absent for odd wise paths. */
  handle?: string;
  /** The link as given, normalised (https, no credentials, no port). */
  url: string;
}

const HANDLE = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * Which allowed pay link this is, or null. FAIL-SAFE: anything not plainly on the allow-list (not https, another host or a
 * look-alike such as monzo.me.evil.com, credentials, a port, a path outside the prefix, an unreadable URL) is null and is never shown.
 */
export function payLinkRail(raw: string): PayLinkParts | null {
  let u: URL;
  try { u = new URL(String(raw ?? '').trim()); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const entry = PAY_LINK_HOSTS.find((h) => h.host === host);
  if (!entry || !u.pathname.startsWith(entry.pathPrefix) || u.pathname === entry.pathPrefix) return null;
  const url = `https://${u.hostname.toLowerCase()}${u.pathname}${u.search}`;
  const segs = u.pathname.split('/').filter(Boolean);
  let handle: string | undefined;
  if (entry.rail === 'cashapp') handle = segs[0]?.replace(/^\$/, '');
  else if (entry.rail === 'wise') handle = segs[0] === 'pay' && segs[1] === 'me' ? segs[2] : undefined;
  else if (entry.rail === 'monzo' || entry.rail === 'paypal' || entry.rail === 'revolut') handle = segs[0];
  if (handle !== undefined && !HANDLE.test(handle)) handle = undefined;
  return { rail: entry.rail, ...(handle ? { handle } : {}), url };
}

export interface PayLinkForResult {
  url: string;
  /** True when the amount is in the link, so the payer does not type it. */
  amountFilled: boolean;
  /** 'Monzo', 'PayPal', ... for the button. */
  railName: string;
}

/**
 * The currency each rail reads a link amount in (rework 1, finding 1). A share is filled into a link only when this is the share's own
 * currency: monzo.me amounts are pounds, cash.app amounts are dollars, so a naira share on Monzo, or a pound share on Cash App, must
 * open the bare link and let the payer type the amount. PayPal writes its own currency code in the link, but only for a currency it
 * has (no naira). Revolut and Wise links carry no amount we are sure of. FAIL-SAFE: unsure = no amount filled.
 */
export const RAIL_LINK_CURRENCY: Record<Exclude<SettleRail, 'bank'>, readonly string[]> = {
  monzo: ['GBP'],
  cashapp: ['USD'],
  paypal: ['GBP', 'USD', 'EUR'],
  revolut: [],
  wise: [],
};

/**
 * The link a payer taps to pay one share, in MINOR units: the amount (and the reference, on Monzo) filled in only where the rail
 * carries an amount AND reads it in the share's currency (RAIL_LINK_CURRENCY); otherwise the bare link, and the page says the amount
 * to type. Null when the link is not on the allow-list.
 */
export function payLinkFor(raw: string, amountMinor: Pence, currency: CurrencyCode, reference: string): PayLinkForResult | null {
  const parts = payLinkRail(raw);
  if (!parts) return null;
  const name = railDisplayName(parts.rail);
  if (!parts.handle) {
    return { url: parts.url, amountFilled: false, railName: name };
  }
  const rail = parts.rail;
  const fills = RAIL_CAPABILITIES[rail].carriesAmount && RAIL_LINK_CURRENCY[rail].includes(currency) && amountMinor > 0;
  if (!fills) {
    // The bare link: the ported builders with no amount.
    const bare = railUrl(rail, parts.handle, 0);
    return { url: bare || parts.url, amountFilled: false, railName: name };
  }
  // The rail's own currency goes in as handleCurrency, so the ported mismatch guard stays live as a second check.
  const built = buildRailLink({
    rail, handle: parts.handle, reference, localAmount: amountMinor / 100,
    debtorCurrency: currency, billCurrency: currency, handleCurrency: currency, fxRateLocked: 1,
  });
  if (!built.url) return { url: parts.url, amountFilled: false, railName: name };
  return { url: built.url, amountFilled: !built.omitAmountFromUrl && !built.showEquivalentNote, railName: name };
}

/**
 * Task 11.2 (the 11.3 reviewer's follow-up): the form of an allowed pay link that Stash SAVES. https, the host, and the path down
 * to the handle only: the query string and anything after the handle (an amount such as monzo.me/sam/20 or paypal.me/sam/20GBP, a
 * note) are dropped, so an amount left in the person's own link can never prefill a payer's app (payLinkFor puts each share's own
 * amount in at page time).
 * FAIL-SAFE: null when the link is not on the allow-list (payLinkRail), or it is on an allowed host but its path cannot be cut down
 * to a handle we can read (wise.com/pay/r/..., a handle with odd characters): it is refused, never saved as it came.
 */
export function payLinkToSave(raw: string): string | null {
  const parts = payLinkRail(raw);
  if (!parts?.handle) return null;
  const bare = railUrl(parts.rail, parts.handle, 0);
  return bare && payLinkRail(bare) ? bare : null;
}

/**
 * Hardening B3 (DAT-3): the basic UK sort-code check that needs no data file: six digits, and not one digit six times (00-00-00,
 * 99-99-99 and the like are never a bank's). Not a modulus check: an account number with a wrong digit still reads as fine here, which is
 * why a new payee's read-back shows the sort code and says the name cannot be checked. Hardening C17: pay-back details use it too.
 */
export function sortCodeProblem(sortCode: string): 'not_six' | 'same_digit' | null {
  if (!/^\d{6}$/.test(sortCode)) return 'not_six';
  if (/^(\d)\1{5}$/.test(sortCode)) return 'same_digit';
  return null;
}
