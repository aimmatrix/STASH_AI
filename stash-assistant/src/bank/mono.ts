// Mono (Nigeria): hosted account linking -> account id -> account and
// transactions. Amounts arrive in kobo, which is already the engine's minor unit.
//
// Two quirks found in the sandbox on 9 Nov 2026:
// - The hosted link (mono_url) redirects back with ?status=linked&reason=account_linked
//   and NO code, so the account is found by listing the customer's accounts.
//   (Only the Connect widget hands back a code for /v2/accounts/auth.)
// - Mono sends no category (null) unless its paid enrichment API is called; the
//   category library does that job instead.
import { createHash } from 'node:crypto';
import type { Pence, Txn, TxnType } from '../types';
import { toLocalIsoDay } from '../clock';
import { COUNTRIES } from './countries';
import { namesOwn } from './own';
import { ConsentError, errorBody, errorStatus, fetchJson, LinkError, SyncError, type BankProvider, type Fetch } from './types';

export interface MonoConfig { secretKey: string; live: boolean }

export function monoConfig(env: Record<string, string | undefined>): MonoConfig | null {
  const secretKey = env.MONO_SECRET_KEY?.trim();
  if (!secretKey) return null;
  return { secretKey, live: secretKey.startsWith('live_') };
}

const API = 'https://api.withmono.com';

/**
 * Security run S1.1 (P3): the only Mono calls the adapter makes (verified 16 Nov 2026, every one a read or the link itself): start a
 * hosted link, swap a Connect code for the account id, list the customer's accounts, read one account, read its transactions, and unlink
 * it ("delete my data"). Mono's payment products (DirectPay, /v2/payments, direct debits, mandates) are never on it. FAIL-SAFE: any other
 * method, host or path is refused BEFORE any network call, never passed through.
 */
export const MONO_ALLOWED_ENDPOINTS: readonly { method: 'GET' | 'POST'; path: RegExp }[] = [
  { method: 'POST', path: /^\/v2\/accounts\/initiate$/ },
  { method: 'POST', path: /^\/v2\/accounts\/auth$/ },
  { method: 'GET', path: /^\/v2\/accounts$/ },
  { method: 'GET', path: /^\/v2\/accounts\/[^/]+$/ },
  { method: 'GET', path: /^\/v2\/accounts\/[^/]+\/transactions$/ },
  { method: 'POST', path: /^\/v2\/accounts\/[^/]+\/unlink$/ },
];
/** The only link scope Mono is asked for: `auth` is Mono's account-linking (data) scope. A `payments` scope is refused. */
export const MONO_ALLOWED_SCOPES: readonly string[] = ['auth'];

/** Why a Mono request is refused, or null when it is allowed. Pure, so the guard test can call it directly. */
export function monoRequestProblem(url: string, method = 'GET', body?: unknown): string | null {
  let u: URL;
  try { u = new URL(url); } catch { return 'Mono address not allowed'; }
  if (u.origin !== API) return 'Mono address not allowed';
  const m = method.toUpperCase();
  if (/payment|mandate|debit|transfer|directpay/i.test(u.pathname)) return 'Mono path not allowed';
  if (!MONO_ALLOWED_ENDPOINTS.some((e) => e.method === m && e.path.test(u.pathname))) return 'Mono path not allowed';
  if (u.pathname === '/v2/accounts/initiate') {
    let scope: unknown;
    try { scope = (JSON.parse(typeof body === 'string' ? body : '{}') as { scope?: unknown }).scope; } catch { return 'Mono scope not allowed'; }
    if (typeof scope !== 'string' || !MONO_ALLOWED_SCOPES.includes(scope)) return 'Mono scope not allowed';
  }
  return null;
}

/** A fetch that runs monoRequestProblem first and throws (without calling the real fetch) when it names a problem. */
export function monoReadOnlyFetch(f: Fetch): Fetch {
  return ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const problem = monoRequestProblem(url, init?.method ?? 'GET', init?.body);
    if (problem) return Promise.reject(new Error(problem));
    return f(input, init);
  }) as Fetch;
}
/** Mono's `start` and `end` for the transactions call: DD-MM-YYYY. UNVERIFIED against the live API. */
export const monoDate = (day: string): string => day.split('-').reverse().join('-');
/** Most transaction pages one sync reads (100 a page): a stop against a provider that never says "last page". */
const MAX_PAGES = 50;
const PAGE_SIZE = 100;

interface MonoAccountRow {
  id: string; name?: string; account_number?: string; currency?: string; balance?: number; type?: string;
  institution?: { name?: string }; customer?: { id?: string } | string;
}
interface MonoDetails {
  meta?: { data_status?: string };
  account?: { id?: string; _id?: string; name?: string; currency?: string; balance?: number; type?: string; accountNumber?: string; account_number?: string; institution?: { name?: string } };
}
/**
 * Task 11.2: the account's own NUBAN (10 digits) and the bank's name, only when both are plainly there. NOT VERIFIED against the live
 * API: Mono's account details are documented (as remembered) to carry `account_number` (some answers spell it `accountNumber`) and
 * `institution.name`. Anything else: undefined, and no offer is made. Never logged.
 */
export function monoOwnDetails(acct: MonoDetails['account']): { nuban: string; bankName: string } | undefined {
  const nuban = String(acct?.account_number ?? acct?.accountNumber ?? '').replace(/\s/g, '');
  const bankName = String(acct?.institution?.name ?? '').replace(/\s+/g, ' ').trim();
  return /^\d{10}$/.test(nuban) && bankName ? { nuban, bankName } : undefined;
}

export interface MonoTxn { id?: string; _id?: string; narration?: string; amount: number; type: 'debit' | 'credit' | string; currency?: string; date: string; balance?: number }

/**
 * Mono saying the account must be authorised again. UNVERIFIED against the live API: the error body of a failed call, or a 200
 * whose body says `status: 'failed'`, with "reauth" in its code or message (e.g. REAUTHORISATION_REQUIRED). One named function.
 */
export function monoNeedsReauth(body: unknown): boolean {
  const b = body as { code?: unknown; message?: unknown } | null;
  return /reauth/i.test(`${b?.code ?? ''} ${b?.message ?? ''}`);
}
/** A 200 whose body says the call failed (UNVERIFIED shape). */
const failedBody = (body: unknown): boolean => String((body as { status?: unknown } | null)?.status ?? '').toLowerCase() === 'failed';

const unwrap = <T>(b: unknown): T => (b && typeof b === 'object' && 'data' in b && (b as { data: unknown }).data != null ? (b as { data: T }).data : b as T);

/** A narration that says the money went to, or came from, the person's own account ('TRANSFER TO SELF', 'OWN ACCOUNT'). */
const SELF_WORDS = /\b(?:SELF|OWN ACCOUNT|MY ACCOUNT|OWN ACCT|INTERNAL TRANSFER)\b/;
/** 'TRANSFER FROM SAMUEL OLAMIDE', 'USSD TRANSFER TO ADA OBI - rent': an instant transfer, the person's name after TO or FROM. */
const TRANSFER_NARRATION = /^(?:(?:USSD|MOBILE|MOB|INTERNET|WEB|NIP|FUND|ONLINE|BANK|INWARD|OUTWARD)\s+)?(?:TRANSFER|TRF|TFR)\s+(?:TO|FROM|FRM)\s+(.+)$/;
/**
 * 'REV/POS PURCHASE SHOPRITE LEKKI', 'REVERSAL - WEB PURCHASE JUMIA', 'REVERSAL OF STAMP DUTY', 'REVERSAL NIP/KUDA/ADA OBI/rent': a card payment, a charge or a failed
 * transfer given back. The longest word first, so 'REVERSAL' is never read as 'REV' + 'ERSAL'.
 */
const REVERSAL_NARRATION = /^(?:REVERSAL|RVSL|REV)\b\s*[/:-]?\s*(?:OF\s+)?(.+)$/;

/**
 * Nigerian bank narrations: 'NIP/KUDA/SAMUEL OLAMIDE/TRANSFER 1' is an instant
 * transfer to or from a person (their name becomes the description, so the
 * engine treats it as person-to-person); 'TRANSFER FROM ADA OBI' is the same;
 * 'POS PURCHASE SHOPRITE LEKKI' is a card spend at Shoprite.
 * `ownNames` holds the account holder's name (Mono's account name): a transfer to or from that name, or to "self", is a move
 * between the user's own accounts (transfer_own), neither spending nor income.
 */
export function mapMonoTxn(t: MonoTxn, ownNames: readonly string[] = []): Txn {
  const narration = (t.narration ?? '').replace(/\s+/g, ' ').trim();
  const abs: Pence = Math.abs(Math.round(Number(t.amount) || 0));
  const out = String(t.type).toLowerCase() === 'debit';
  const amount = out ? -abs : abs;
  const upper = narration.toUpperCase();
  let type: TxnType = out ? 'card' : 'faster_payment';
  let description = narration || 'Unknown';

  const reversal = !out ? upper.match(REVERSAL_NARRATION) : null;
  const nip = upper.match(/^NIP\/([^/]+)\/([^/]+)(?:\/(.*))?$/);
  const transfer = upper.match(TRANSFER_NARRATION);
  const card = upper.match(/^(?:POS|WEB|CARD|POS PURCHASE|WEB PURCHASE)\s*(?:PURCHASE)?\s*[-:/]?\s*(.+)$/);
  if (nip) {
    type = 'faster_payment';
    description = nip[2].trim();
  } else if (reversal) {
    // Money back for a card payment (not a transfer from a person, not pay): a refund, matched to the purchase it gives back.
    type = 'refund';
    // What is given back, named as the original was: a transfer by the person's name (as NIP and TRANSFER rows are), a card payment by the shop.
    const inner = reversal[1].trim();
    const innerNip = inner.match(/^NIP\/([^/]+)\/([^/]+)(?:\/(.*))?$/);
    const innerTransfer = inner.match(TRANSFER_NARRATION);
    description = innerNip ? innerNip[2].trim()
      : innerTransfer ? innerTransfer[1].split(/\s+-\s+|\//)[0].trim()
        : inner.replace(/^(?:POS|WEB|CARD)\s*(?:PURCHASE)?\s*[-:/]?\s*/, '').trim() || inner;
  } else if (transfer) {
    type = 'faster_payment';
    description = transfer[1].split(/\s+-\s+|\//)[0].trim();
  } else if (/\bATM\b|CASH WITHDRAWAL/.test(upper)) {
    type = 'atm';
  } else if (card) {
    type = out ? 'card' : 'refund';
    description = card[1].trim();
  } else if (!out && /\bSALARY\b|\bSAL\b|PAYROLL/.test(upper)) {
    type = 'bacs';
  }
  if ((nip || transfer) && (SELF_WORDS.test(upper) || namesOwn(description, ownNames, true))) type = 'transfer_own';
  // A row with no id of its own gets one from what it says, so it is the same id on every read and two such rows stay two.
  const own = t.id ?? t._id;
  const id = own ?? createHash('sha256').update(`${t.date}|${t.amount}|${t.type}|${t.narration ?? ''}|${t.balance ?? ''}`).digest('hex').slice(0, 16);
  // CARD_EVIDENCE_RULE: only a POS/WEB/CARD narration proves a card payment. Any other plain debit is typed 'card' as a fallback, so it
  // is marked unproven (a person's name can be the whole narration). SAFE DIRECTION: unproven keeps a person-shaped key per user.
  // The prefix must be a WHOLE word: the match above has no word boundary (it reads 'POSI ADEYEMI' as 'POS' + 'I ADEYEMI', and that
  // description is left as it always was), so the proof is checked again here. All five prefixes in the match start with POS, WEB or CARD.
  const cardUnproven = type === 'card' && !(card && /^(?:POS|WEB|CARD)\b/.test(upper));
  return { id: `mono_${id}`, date: toLocalIsoDay(new Date(t.date), COUNTRIES.NG.tz), amount, description, type, ...(cardUnproven ? { cardProven: false as const } : {}) };
}

export function createMono(
  cfg: MonoConfig | null,
  rawFetch: Fetch = fetch,
  o: { sleep?: (ms: number) => Promise<void>; pollTries?: number } = {},
): BankProvider {
  // S1.1: every call below goes through the read-only guard.
  const f = monoReadOnlyFetch(rawFetch);
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const headers = () => ({ 'mono-sec-key': cfg?.secretKey ?? '', accept: 'application/json', 'content-type': 'application/json' });

  return {
    id: 'mono',
    label: 'Mono',
    configured: cfg !== null,

    async start(i) {
      if (!cfg) throw new LinkError('Nigerian bank linking is not set up yet.', false);
      const body = unwrap<{ mono_url?: string; customer?: string }>(await fetchJson(f, `${API}/v2/accounts/initiate`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({
          // Mono requires an email per customer. Sign-up asks for one; the placeholder only covers
          // accounts made before it did (demo or test users).
          customer: { name: i.name || 'Stash user', email: i.email ?? `${i.userId}@users.stashai.co.uk` },
          meta: { ref: i.token },
          scope: 'auth',
          redirect_url: i.callbackUrl,
        }),
      }));
      if (!body?.mono_url) throw new LinkError("Mono didn't give me a link. Try again in a minute.");
      const meta: Record<string, string> = {};
      if (body.customer) meta.customer = body.customer;
      return { url: body.mono_url, meta };
    },

    async finish(i) {
      if (!cfg) throw new LinkError('Nigerian bank linking is not set up yet.', false);
      const status = (i.query.status ?? '').toLowerCase();
      let accountId: string | undefined;

      if (i.query.code) {
        try {
          accountId = unwrap<{ id?: string }>(await fetchJson(f, `${API}/v2/accounts/auth`, {
            method: 'POST', headers: headers(), body: JSON.stringify({ code: i.query.code }),
          }))?.id;
        } catch {
          throw new LinkError('That link expired before it finished.');
        }
      } else if (status === 'linked') {
        const rows = unwrap<MonoAccountRow[]>(await fetchJson(f, `${API}/v2/accounts`, { headers: headers() }));
        // WHOSE account is only known from the customer id Mono gave when THIS link was started. Without it the newest account of
        // anyone would be taken, so a callback that was never started (or whose customer is missing) attaches nothing.
        const customer = i.meta?.customer;
        if (!customer) throw new LinkError("I couldn't tell which account is yours. Use the link again from the start.");
        const mine = (Array.isArray(rows) ? rows : []).filter((r) => {
          const c = typeof r.customer === 'string' ? r.customer : r.customer?.id;
          return c === customer;
        });
        // Mono ids are time-ordered, so the largest is the newest link.
        accountId = mine.map((r) => r.id).sort().at(-1);
      } else {
        const why = (i.query.reason ?? '').replace(/_/g, ' ');
        throw new LinkError(why ? `The bank link stopped (${why}).` : "The bank link didn't finish.");
      }
      if (!accountId) throw new LinkError("Your bank linked, but I couldn't find the account yet. Try the link again in a minute.");

      // Right after linking, the data can still be PROCESSING for a few seconds.
      let details: MonoDetails = {};
      for (let n = 0; n < (o.pollTries ?? 10); n++) {
        details = unwrap<MonoDetails>(await fetchJson(f, `${API}/v2/accounts/${accountId}`, { headers: headers() }));
        if (details?.meta?.data_status !== 'PROCESSING') break;
        await sleep(3000);
      }
      const acct = details?.account ?? {};
      const currency = (acct.currency ?? 'NGN').toUpperCase();
      if (currency !== 'NGN') throw new LinkError(`That's a ${currency} account. For now I can only work with naira accounts.`);

      const txBody = await fetchJson<unknown>(f, `${API}/v2/accounts/${accountId}/transactions?paginate=false`, { headers: headers() })
        .catch(() => ({ data: [] }));
      const raw = unwrap<MonoTxn[]>(txBody);
      const holder = acct.name?.trim() ? [acct.name.trim()] : [];
      const own = monoOwnDetails(acct); // task 11.2: in memory only (bank/state.ts keeps it sealed, SPLIT_ENABLED=1 only)
      const txns = (Array.isArray(raw) ? raw : []).filter((t) => t && t.date).map((t) => mapMonoTxn(t, holder));

      return {
        provider: 'mono',
        institution: acct.institution?.name ?? 'your bank',
        currency: 'NGN',
        accounts: [{
          id: accountId, name: acct.name ?? 'Account', type: acct.type ?? 'ACCOUNT', currency,
          balance: typeof acct.balance === 'number' ? Math.round(acct.balance) : null, used: true, ...(own ? { own } : {}),
        }],
        txns,
        credential: accountId,
        ownNames: holder,
      };
    },

    async sync(i) {
      if (!cfg) throw new SyncError('Nigerian bank linking is not set up.');
      const account = encodeURIComponent(i.credential);
      const out: Txn[] = [];
      for (let page = 1; page <= MAX_PAGES; page++) {
        let body: unknown;
        try {
          body = await fetchJson<unknown>(f, `${API}/v2/accounts/${account}/transactions?start=${monoDate(i.from)}&end=${monoDate(i.to)}&paginate=true&limit=${PAGE_SIZE}&page=${page}`, { headers: headers() });
        } catch (err) {
          // Mono says the account needs to be authorised again ("reauthorisation required"): the user links again.
          if (monoNeedsReauth(errorBody(err))) throw new ConsentError();
          const status = errorStatus(err);
          // The one account cannot be read at all (404: unlinked at Mono): reported as such, the caller decides what it means.
          if (page === 1 && status === 404) return { txns: [], pendingComplete: false, currency: 'NGN', failedAccounts: [404] };
          throw new SyncError(status ? `Mono answered ${status}` : 'Mono could not be reached', status);
        }
        if (monoNeedsReauth(body) && failedBody(body)) throw new ConsentError();
        if (failedBody(body)) throw new SyncError('Mono answered failed');
        const rows = unwrap<MonoTxn[]>(body);
        const got = (Array.isArray(rows) ? rows : []).filter((t) => t && t.date);
        out.push(...got.map((t) => mapMonoTxn(t, i.ownNames)));
        const next = (body as { meta?: { next?: unknown } } | null)?.meta?.next;
        if (!next || got.length === 0) break;
      }
      const seen = new Set<string>();
      // Mono has no pending payments: whatever it lists is booked.
      return { txns: out.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true))), pendingComplete: true, currency: 'NGN' };
    },

    /**
     * "Delete my data": unlink the account at Mono (POST /v2/accounts/{id}/unlink). UNVERIFIED against the live API (path as remembered
     * from Mono's docs, covered by a mocked test only). An account Mono no longer knows (404) is already unlinked, which is what was
     * asked for. Never logs the account id.
     */
    async revoke(credential) {
      if (!cfg) throw new SyncError('Nigerian bank linking is not set up.');
      try {
        await fetchJson<unknown>(f, `${API}/v2/accounts/${encodeURIComponent(credential)}/unlink`, { method: 'POST', headers: headers() });
      } catch (err) {
        const status = errorStatus(err);
        if (status === 404) return;
        throw new SyncError(status ? `Mono answered ${status}` : 'Mono could not be reached', status);
      }
    },
  };
}
