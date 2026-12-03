// Fena (https://www.fena.co, FCA 934835) AIS Data API: UK bank data through Open Banking, 2 Dec 2026.
//
// How a link works (docs.fena.co "AIS Data API", read 2 Dec 2026):
//   1. Fena does not show a bank list of its own: Stash does (GET /public/providers/list, the banks with `dataApi`). The person taps
//      their bank on the /link page (server/linkRoutes.ts bankChoices), which calls start() with that bank.
//   2. start() creates a consent (POST /open/data-api/consents, FULL_ACCESS) whose redirectUrl is the link's own /back page, and sends
//      the person to Fena's `authUrl`. The consent id is kept in the link's meta.
//   3. The bank sends them back; finish() reads the consent until it is ACTIVE (Fena moves it there on the bank's webhook, which can
//      land a moment after the person is back), then the accounts, balances and the last 89 days of transactions.
//   4. sync() reads the transactions again with the consent id (the stored credential), and the balances when asked.
//
// Limits Fena sets: 4 live reads per account per 24 h, each for transactions and balances (reset 00:00 UTC); answers are cached for 6 h
// and a read past the budget returns the cached copy (200), so a sync never fails for it. 90 days of history at most. A consent lasts
// 90 days; Fena says when it ends (consentExpiresAt) and Stash asks for a re-approval as for any bank.
//
// SAFETY: the terminal id and secret stay in env and are never logged, stored or put in a credential. Nobody is sent to Fena unless the
// UK is pointed at it (BANK_PROVIDER_GB=fena) or their number is on FENA_PHONES (bank/index.ts providerForUser). A 401/403 from Fena is
// a problem with OUR key, never the person's consent: it is a SyncError (try later), so a key mistake cannot make everyone re-link.
import { createHash } from 'node:crypto';
import type { Pence, Txn, TxnType } from '../types';
import { toLocalIsoDay } from '../clock';
import { normalisePhone } from '../store/store';
import { lunchFlowType } from './lunchflow';
import { namesOwn, saysOwnMove, partyNamesOwn, holderNamed, isHolder } from './own';
import { ConsentError, errorBody, errorStatus, fetchJson, LinkError, SyncError, type BankProvider, type Fetch, type LinkedAccount } from './types';

export const FENA_API_BASE = 'https://epos.api.fena.co';

export interface FenaConfig {
  terminalId: string;
  terminalSecret: string;
  /** https://epos.api.fena.co unless FENA_API_BASE says otherwise (tests, Fena's own sandbox host). */
  base: string;
  /** FENA_PHONES: numbers (E.164) sent to Fena whatever the UK uses. Empty: only BANK_PROVIDER_GB=fena sends anyone. */
  phones: string[];
}

/** FENA_TERMINAL_ID + FENA_TERMINAL_SECRET, or null (Fena is then not configured and the link page says it is not switched on). */
export function fenaConfig(env: Record<string, string | undefined>): FenaConfig | null {
  const terminalId = env.FENA_TERMINAL_ID?.trim() ?? '';
  const terminalSecret = env.FENA_TERMINAL_SECRET?.trim() ?? '';
  if (!terminalId || !terminalSecret) return null;
  const base = (env.FENA_API_BASE?.trim() || FENA_API_BASE).replace(/\/+$/, '');
  const phones = (env.FENA_PHONES ?? '').split(',').map((x) => x.trim()).filter(Boolean).map((x) => normalisePhone(x));
  return { terminalId, terminalSecret, base, phones };
}

/** Whether this number is on FENA_PHONES (the owner's test numbers). */
export function fenaPhoneAllows(cfg: FenaConfig | null, phone: string | undefined): boolean {
  return !!cfg && cfg.phones.length > 0 && !!phone && cfg.phones.includes(normalisePhone(phone));
}

// ---- Fena's shapes (only the fields Stash reads) ---------------------------------------------------------------------------------

export type FenaConsentStatus = 'DRAFT' | 'AWAITING_AUTH' | 'ACTIVE' | 'RECONSENT_DUE' | 'EXPIRED' | 'REJECTED' | 'CANCELLED' | 'FAILED';

export interface FenaBalance { amount?: string | number | null; currency?: string | null; type?: string | null; fetchedAt?: string | null; stale?: boolean | null }
export interface FenaAccount {
  accountId: string;
  name?: string | null;
  /** Sort code + account number (14 digits) on most UK banks; some send the account number alone. */
  identification?: string | null;
  currency?: string | null;
  accountType?: string | null;
  /** Open Banking: CurrentAccount, Savings, CreditCard, ChargeCard, PrePaidCard, EMoney, Loan, Mortgage. */
  accountSubType?: string | null;
  lastBalance?: FenaBalance | null;
}
export interface FenaConsent {
  id: string;
  status: FenaConsentStatus | string;
  institution?: { id?: string; externalId?: string; name?: string } | null;
  authUrl?: string | null;
  consentExpiresAt?: string | null;
  accounts?: FenaAccount[] | null;
  lastError?: { code?: string; message?: string } | null;
}
export interface FenaTxn {
  externalId?: string | null;
  bookingDateTime: string;
  amount: string | number;
  currency?: string | null;
  creditDebit?: 'Credit' | 'Debit' | string | null;
  status?: 'Booked' | 'Pending' | 'Rejected' | 'Future' | 'Information' | string | null;
  description?: string | null;
  merchantName?: string | null;
}
export interface FenaBank { id: string; name: string; popularity: number }

// ---- mapping (pure, tested) ------------------------------------------------------------------------------------------------------

const toMinor = (major: number | string): Pence => Math.round(Math.abs(Number(major)) * 100);

const CARD_SUBTYPES = /^(?:creditcard|chargecard)$/i;
const SPENDING_SUBTYPES = /^(?:currentaccount|creditcard|chargecard|prepaidcard|emoney)$/i;
/** A card account: its purchases count once and its own repayments are not spending (engine/moves.ts). */
export function fenaIsCard(a: Pick<FenaAccount, 'accountSubType' | 'name'>): boolean {
  return CARD_SUBTYPES.test(a.accountSubType ?? '') || (!a.accountSubType && /credit card/i.test(a.name ?? ''));
}
/** Savings, loans and mortgages are not spending: their payments do not feed the budget. Unknown subtype: treated as a current account. */
export function fenaIsUsed(a: Pick<FenaAccount, 'accountSubType' | 'name'>): boolean {
  if (!a.accountSubType) return !/saving|saver|isa\b|loan|mortgage/i.test(a.name ?? '');
  return SPENDING_SUBTYPES.test(a.accountSubType);
}
function linkedType(a: FenaAccount): string {
  if (fenaIsCard(a)) return 'CREDIT_CARD';
  return fenaIsUsed(a) ? 'TRANSACTION' : 'SAVINGS';
}

/** The account's own sort code and number when Fena gives both (14 digits); otherwise nothing. Never logged (types.ts LinkedAccount.own). */
export function fenaOwnDetails(identification: string | null | undefined): { sortCode: string; accountNumber: string } | undefined {
  const d = String(identification ?? '').replace(/\D/g, '');
  return /^\d{14}$/.test(d) ? { sortCode: d.slice(0, 6), accountNumber: d.slice(6) } : undefined;
}

/**
 * A balance in minor units, signed: Fena's `type` usually carries the credit/debit indicator (docs: "lastBalance.type today often carries
 * Credit / Debit"), so Debit is money owed (an overdraft, a card's balance). Any other type: the amount's own sign. A card with no
 * indicator is read as owed. Null when Fena has no number.
 */
export function fenaBalance(b: FenaBalance | null | undefined, card: boolean): { balance: Pence | null; currency?: string } {
  const raw = b?.amount;
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  const currency = typeof b?.currency === 'string' && b.currency ? b.currency : undefined;
  if (!Number.isFinite(n)) return { balance: null, ...(currency ? { currency } : {}) };
  const minor = toMinor(n);
  const ind = String(b?.type ?? '').toLowerCase();
  const signed = ind === 'debit' ? -minor : ind === 'credit' ? (card ? -minor : minor) : card ? -minor : n < 0 ? -minor : minor;
  // A card in credit (the bank owes them) is rare and Fena's sign for it is not documented: a card is always read as owed or zero.
  return { balance: signed === 0 ? 0 : signed, ...(currency ? { currency } : {}) };
}

/** Booked and pending payments are money that moved; a rejected, future or information line is not (docs: "Treat Booked / Pending as money movements"). */
export function fenaCounts(t: Pick<FenaTxn, 'status'>): boolean {
  const s = String(t.status ?? 'Booked').toLowerCase();
  return s === 'booked' || s === 'pending';
}

/** Many UK banks write a transfer as "To Jay Smith" / "From A Usman" (bank/lunchflow.ts transferParty does the same for Chase). */
function party(description: string): { dir: 'to' | 'from'; name: string } | undefined {
  const m = /^(?:faster payment\s+)?(to|from)\s+([a-z][a-z .'-]{1,60})$/i.exec(description.trim());
  return m ? { dir: m[1]!.toLowerCase() as 'to' | 'from', name: m[2]!.trim() } : undefined;
}

/** One Fena transaction in the engine's shape. `tz` decides the local day (a 00:30 London payment is that London day). */
export function mapFenaTxn(t: FenaTxn, account: { id: string; card: boolean; name?: string }, ownNames: string[] = [], tz = 'Europe/London'): Txn {
  const minor = toMinor(t.amount);
  const signed = String(t.creditDebit ?? '').toLowerCase() === 'credit' ? minor : String(t.creditDebit ?? '').toLowerCase() === 'debit' ? -minor : Number(t.amount) < 0 ? -minor : minor;
  const pending = String(t.status ?? '').toLowerCase() === 'pending';
  const at = new Date(t.bookingDateTime);
  const day = Number.isNaN(at.getTime()) ? String(t.bookingDateTime).slice(0, 10) : toLocalIsoDay(at, tz);
  const merchantName = t.merchantName?.trim() || undefined;
  const description = (t.description?.trim() || merchantName || 'Unknown').replace(/\s+/g, ' ');
  // Pending ids are not permanent at Fena (a booked copy can come under a new id): they get their own prefix, and sync.ts replaces them.
  const raw = t.externalId ? String(t.externalId) : `${account.id}|${day}|${signed}|${description}`;
  const id = `${pending ? 'fnp' : 'fn'}_${raw}`;
  const who = !account.card ? party(description) : undefined;
  if (who) {
    const own = partyNamesOwn(who.name, ownNames);
    const type: TxnType = own ? 'transfer_own' : 'faster_payment';
    return { id, date: day, amount: signed, description, counterparty: who.name, type, ...(pending ? { pending: true } : {}), account: account.id };
  }
  const text = merchantName && !description.toUpperCase().includes(merchantName.toUpperCase()) ? `${merchantName} ${description}` : description;
  const ownElsewhere = signed < 0 && !account.card && saysOwnMove(description, merchantName);
  // (Own-name follow-up, 3 Dec 2026: Monzo words a transfer as the bare name, "Muhammad Usman": their own name is their own account.)
  const own = ownElsewhere || namesOwn(`${description} ${merchantName ?? ''}`, ownNames) || (!account.card && isHolder(description, ownNames));
  const typed = own ? { type: 'transfer_own' as const, proven: true } : lunchFlowType(text, signed, account.card, merchantName);
  return {
    id,
    date: day,
    amount: signed,
    description,
    ...(merchantName ? { counterparty: merchantName } : {}),
    type: typed.type,
    ...(typed.type === 'card' && !typed.proven ? { cardProven: false as const } : {}),
    ...(pending ? { pending: true } : {}),
    account: account.id,
    ...(account.card ? { onCard: true as const } : {}),
    ...(account.card && account.name ? { cardName: account.name } : {}),
  };
}

/**
 * Fena names an account after its holder when the bank gives no nickname (docs: "accounts[].name is the bank nickname when present;
 * otherwise the holder/legal name"). Monzo gives the full legal name ("Muhammad Tukur Musa Usman", live test 2 Dec 2026). True for a
 * name that reads like a person's (bank/own.ts holderNamed). Display only (bank/balances.ts): the stored name stays, it is how a
 * transfer to their own other account is recognised (bank/own.ts isHolder).
 */
export const fenaHolderNamed = holderNamed;

/** A short, non-secret reference Fena keeps with the consent (≤ 50 chars): a hash of the link token, never the token itself. */
export function fenaReference(token: string): string {
  return `stash-${createHash('sha256').update(token).digest('hex').slice(0, 16)}`;
}

/** The banks Fena can read, most used first. `other` (Fena's own "Other bank" catch-all) and anything switched off are left out. */
export function fenaBanksFrom(body: unknown): FenaBank[] {
  const list = (body as { data?: unknown } | null)?.data;
  if (!Array.isArray(list)) return [];
  return list
    .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
    .filter((p) => p.dataApi === true && p.enabled !== false && p.isSandbox !== true && p.deletedAt == null && typeof p.externalId === 'string' && p.externalId !== 'other' && typeof p.name === 'string')
    .map((p) => ({ id: String(p.externalId), name: String(p.name), popularity: typeof p.popularityScore === 'number' ? p.popularityScore : 0 }))
    .sort((a, b) => b.popularity - a.popularity || a.name.localeCompare(b.name));
}

// ---- the provider --------------------------------------------------------------------------------------------------------------

/** How long finish() waits for Fena to mark the consent ACTIVE after the person is back from the bank. */
export const FENA_ACTIVE_WAIT_MS = 20_000;
const FENA_ACTIVE_POLL_MS = 1_500;
/** The bank list is public and changes rarely: read once, kept this long. */
const BANKS_TTL_MS = 6 * 60 * 60 * 1000;
/** Transactions per page and the most pages read in one go (100 x 20 = 2,000 payments: far more than 90 days of an ordinary account). */
const TXN_PAGE = 100;
const TXN_MAX_PAGES = 20;

const ENDED: ReadonlySet<string> = new Set(['EXPIRED', 'REJECTED', 'CANCELLED', 'FAILED']);

export interface FenaOptions {
  now?: () => Date;
  /** Waits between status reads (tests pass an instant one). */
  sleep?: (ms: number) => Promise<void>;
  waitMs?: number;
}

export interface FenaProvider extends BankProvider {
  /** The banks a person can pick on the link page (bank/types.ts BankProvider.banks). */
  banks(): Promise<{ id: string; name: string; popularity?: number }[]>;
}

export function createFena(cfg: FenaConfig | null, f: Fetch = fetch, o: FenaOptions = {}): FenaProvider {
  const now = o.now ?? (() => new Date());
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const waitMs = o.waitMs ?? FENA_ACTIVE_WAIT_MS;
  let bankCache: { at: number; banks: FenaBank[] } | null = null;

  const call = <T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> => {
    if (!cfg) throw new SyncError('Fena is not set up.');
    return fetchJson<T>(f, `${cfg.base}/open/data-api${path}`, {
      method,
      headers: {
        'integration-id': cfg.terminalId,
        'secret-key': cfg.terminalSecret,
        accept: 'application/json',
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  };
  const consent = async (id: string): Promise<FenaConsent> => {
    const r = await call<{ data?: FenaConsent }>('GET', `/consents/${encodeURIComponent(id)}`);
    if (!r?.data?.id) throw new SyncError('Fena gave no consent.');
    return r.data;
  };
  /** Every page of one account's payments between two days (inclusive). */
  const txnsOf = async (consentId: string, accountId: string, from: string, to: string): Promise<FenaTxn[]> => {
    const out: FenaTxn[] = [];
    for (let page = 1; page <= TXN_MAX_PAGES; page++) {
      const q = new URLSearchParams({ accountId, from, to, page: String(page), limit: String(TXN_PAGE) });
      const r = await call<{ data?: { docs?: FenaTxn[]; hasNextPage?: boolean } }>('GET', `/consents/${encodeURIComponent(consentId)}/transactions?${q.toString()}`);
      out.push(...(r?.data?.docs ?? []));
      if (!r?.data?.hasNextPage) break;
    }
    return out;
  };
  /** Each account's balance after a live refresh (or Fena's cached copy past the budget). Empty when it could not be read. */
  const balancesOf = async (consentId: string): Promise<FenaAccount[]> => {
    const r = await call<{ data?: FenaConsent }>('POST', `/consents/${encodeURIComponent(consentId)}/refresh-balances?all=true`);
    return r?.data?.accounts ?? [];
  };
  /** A failed Fena call, sorted: an ended consent means link again; our key refused or anything else means try later. */
  const sortOut = (err: unknown): Error => {
    if (err instanceof ConsentError || err instanceof SyncError) return err;
    const status = errorStatus(err);
    if (status === 404) return new ConsentError('Fena no longer has this consent.');
    const code = (errorBody(err) as { error?: unknown } | null)?.error;
    return new SyncError(status ? `Fena answered ${status}` : 'Fena could not be reached', status, typeof code === 'string' ? code.slice(0, 40) : undefined);
  };

  return {
    id: 'fena',
    label: 'Fena',
    configured: cfg !== null,

    async banks() {
      const t = now().getTime();
      if (bankCache && t - bankCache.at < BANKS_TTL_MS && bankCache.banks.length > 0) return bankCache.banks;
      if (!cfg) return [];
      try {
        const body = await fetchJson<unknown>(f, `${cfg.base}/public/providers/list`, { method: 'GET', headers: { accept: 'application/json' } });
        const banks = fenaBanksFrom(body);
        if (banks.length > 0) bankCache = { at: t, banks };
        return banks;
      } catch {
        return bankCache?.banks ?? [];
      }
    },

    async start(i) {
      if (!cfg) throw new LinkError("Linking banks here isn't switched on yet.", false);
      const bank = i.bank?.trim();
      if (!bank) throw new LinkError('Pick your bank first.');
      let r: { result?: FenaConsent };
      try {
        r = await call<{ result?: FenaConsent }>('POST', '/consents', {
          providerExternalId: bank,
          scopeMode: 'FULL_ACCESS',
          // ?via=fena: Fena may add words of its own to the way back (server/linkRoutes.ts back() then skips its `state` check).
          redirectUrl: `${i.callbackUrl}${i.callbackUrl.includes('?') ? '&' : '?'}via=fena`,
          reference: fenaReference(i.token),
        });
      } catch (err) {
        const status = errorStatus(err);
        throw new LinkError(status === 400 ? "That bank can't be linked right now. Pick another or try again later." : "Your bank's page didn't open. Try again in a minute.");
      }
      const id = r?.result?.id;
      const url = r?.result?.authUrl ?? '';
      if (!id || !/^https:\/\//i.test(url)) throw new LinkError("Your bank's page didn't open. Try again in a minute.");
      return { url, meta: { consentId: id, bank } };
    },

    async finish(i) {
      if (!cfg) throw new LinkError("Linking banks here isn't switched on yet.", false);
      const consentId = i.meta?.consentId;
      if (!consentId) throw new LinkError('That link was never opened. Open the newest link Stash texted you.');
      // Fena moves the consent to ACTIVE when the bank tells it, which can be a moment after the person is back here.
      let c: FenaConsent;
      const until = now().getTime() + waitMs;
      for (;;) {
        try { c = await consent(consentId); } catch { throw new LinkError("I couldn't check with your bank. Try the link again in a minute."); }
        if (c.status === 'ACTIVE' || c.status === 'RECONSENT_DUE') break;
        if (c.status === 'REJECTED') throw new LinkError('You said no at your bank, so nothing was linked.');
        if (ENDED.has(c.status)) throw new LinkError("Your bank didn't finish linking. Try again with a new link.");
        if (now().getTime() >= until) throw new LinkError("Your bank hasn't confirmed yet. Give it a minute, then try a new link.");
        await sleep(FENA_ACTIVE_POLL_MS);
      }
      const accounts = c.accounts ?? [];
      if (accounts.length === 0) throw new LinkError('Your bank shared no accounts. Try again and tick your accounts at the bank.');
      // Balances: one live refresh for all accounts (best effort; the consent's own lastBalance when it fails).
      const fresh = await balancesOf(consentId).catch(() => [] as FenaAccount[]);
      const balanceOf = (a: FenaAccount) => fresh.find((x) => x.accountId === a.accountId)?.lastBalance ?? a.lastBalance;
      const ownNames = accounts.map((a) => a.name?.trim() ?? '').filter(Boolean);
      const tz = i.tz ?? 'Europe/London';
      const today = toLocalIsoDay(now(), tz);
      const from = toLocalIsoDay(new Date(now().getTime() - 89 * 86_400_000), tz);
      const linked: LinkedAccount[] = [];
      const txns: Txn[] = [];
      for (const a of accounts) {
        const card = fenaIsCard(a);
        const used = fenaIsUsed(a);
        const name = a.name?.trim() || (card ? 'Card' : used ? 'Current account' : 'Savings');
        const own = fenaOwnDetails(a.identification);
        linked.push({
          id: a.accountId, name, type: linkedType(a), currency: a.currency ?? 'GBP', balance: fenaBalance(balanceOf(a), card).balance, used,
          ...(own ? { own } : {}),
        });
        if (!used) continue;
        const items = await txnsOf(consentId, a.accountId, from, today).catch(() => [] as FenaTxn[]);
        txns.push(...items.filter(fenaCounts).map((t) => mapFenaTxn(t, { id: a.accountId, card, name }, ownNames, tz)));
      }
      const seen = new Set<string>();
      return {
        provider: 'fena',
        institution: c.institution?.name?.trim() || 'your bank',
        currency: 'GBP',
        accounts: linked,
        txns: txns.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true))),
        credential: consentId,
        ownNames,
        ...(c.consentExpiresAt ? { consentExpiresAt: c.consentExpiresAt } : {}),
      };
    },

    async sync(i) {
      if (!cfg) throw new SyncError('Fena is not set up.');
      const consentId = i.credential;
      let c: FenaConsent;
      try { c = await consent(consentId); } catch (err) { throw sortOut(err); }
      if (ENDED.has(c.status)) throw new ConsentError(`The Fena consent is ${c.status.toLowerCase()}.`);
      const txns: Txn[] = [];
      const failedAccounts: (number | undefined)[] = [];
      const failedCodes: string[] = [];
      let pendingComplete = true;
      for (const a of i.accounts) {
        if (a.type === 'SAVINGS') continue;
        const card = a.type === 'CREDIT_CARD';
        try {
          const items = await txnsOf(consentId, a.id, i.from, i.to);
          txns.push(...items.filter(fenaCounts).map((t) => mapFenaTxn(t, { id: a.id, card, name: a.name }, i.ownNames, i.tz)));
        } catch (err) {
          const e = sortOut(err);
          if (e instanceof ConsentError) throw e;
          failedAccounts.push((e as SyncError).status);
          if ((e as SyncError).code) failedCodes.push((e as SyncError).code!);
          pendingComplete = false;
        }
      }
      let balances: { id: string; balance: Pence | null; currency: string }[] = [];
      if (i.balances) {
        const fresh = await balancesOf(consentId).catch(() => [] as FenaAccount[]);
        balances = i.accounts.map((a) => {
          const got = fresh.find((x) => x.accountId === a.id) ?? c.accounts?.find((x) => x.accountId === a.id);
          const b = fenaBalance(got?.lastBalance, a.type === 'CREDIT_CARD');
          return { id: a.id, balance: b.balance, currency: b.currency ?? 'GBP' };
        }).filter((b) => b.balance !== null);
      }
      const seen = new Set<string>();
      return {
        txns: txns.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true))),
        pendingComplete,
        currency: 'GBP',
        ...(balances.length > 0 ? { balances } : {}),
        ...(failedAccounts.length > 0 ? { failedAccounts } : {}),
        ...(failedCodes.length > 0 ? { failedCodes } : {}),
        ...(c.consentExpiresAt ? { consentExpiresAt: c.consentExpiresAt } : {}),
      };
    },

    async revoke(credential) {
      await call('POST', `/consents/${encodeURIComponent(credential)}/cancel`, {});
    },

    // POST /consents/{id}/renew (docs.fena.co, read 3 Dec 2026): allowed while the consent is ACTIVE or RECONSENT_DUE; resets the 90 days
    // with no new authUrl and no webhook. The person has already said yes to Stash (brain/fenaRenew.ts) before this is called.
    async renew(credential) {
      const r = await call<{ data?: FenaConsent }>('POST', `/consents/${encodeURIComponent(credential)}/renew`, {});
      const status = r?.data?.status;
      if (status && status !== 'ACTIVE' && status !== 'RECONSENT_DUE') throw new SyncError(`Fena left the consent ${status.toLowerCase()}.`);
      return r?.data?.consentExpiresAt ? { consentExpiresAt: r.data.consentExpiresAt } : {};
    },
  };
}

/**
 * A webhook from Fena (POST /webhooks/fena): the consent id it names. Fena does not sign its webhooks, so the body is never trusted for
 * anything but the id: the caller reads the consent again from Fena's API with our key (fetchConsentStatus) before believing it.
 */
export function fenaWebhookConsentId(body: unknown): string | null {
  const b = (body ?? {}) as Record<string, unknown>;
  const id = typeof b.id === 'string' ? b.id : typeof (b.data as Record<string, unknown> | undefined)?.id === 'string' ? String((b.data as Record<string, unknown>).id) : '';
  return /^[A-Za-z0-9_-]{6,64}$/.test(id) ? id : null;
}

/** The consent's status as Fena's API says it (never the webhook body), or null when it could not be read. */
export async function fetchConsentStatus(cfg: FenaConfig, id: string, f: Fetch = fetch): Promise<string | null> {
  try {
    const r = await fetchJson<{ data?: FenaConsent }>(f, `${cfg.base}/open/data-api/consents/${encodeURIComponent(id)}`, {
      method: 'GET',
      headers: { 'integration-id': cfg.terminalId, 'secret-key': cfg.terminalSecret, accept: 'application/json' },
    });
    return typeof r?.data?.status === 'string' ? r.data.status : null;
  } catch {
    return null;
  }
}
