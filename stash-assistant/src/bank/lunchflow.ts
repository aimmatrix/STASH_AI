// Lunch Flow (https://www.lunchflow.app) Personal API: an EXPERIMENT for the owner's own test, 30 Nov 2026.
// The owner links their banks inside Lunch Flow (UK banks go through GoCardless), makes a "REST API" destination there and
// gives Stash its key. Stash then reads the accounts, balances and transactions with that key (x-api-key header).
//
// SAFETY: a Personal API key reads ONE person's banks (the owner's). So this provider is only configured with SIMULATOR=1 (a local
// test server, where anyone who links sees the owner's accounts), or on a live server with LUNCHFLOW_PHONES: then ONLY those phone
// numbers (the owner's own) are routed to it (bank/index.ts providerForUser) and start() refuses every other number. A live server
// still refuses to start when a whole country is sent to it (server/liveGuard.ts). Read-only: the API has no write calls.
// The key never leaves env and is never stored, logged or put in a credential (the credential is a fixed marker).
import { readFileSync } from 'node:fs';
import { normalisePhone } from '../store/store';
import type { Pence, Txn, TxnType } from '../types';
import { toIsoDay } from '../clock';
import { looksLikePerson, REFUND_WORDS } from '../engine/normalise';
import { lookupMerchant } from '../fixtures/merchants';
import { namesOwn, saysOwnMove, partyNamesOwn } from './own';
import { ConsentError, errorStatus, fetchJson, LinkError, SyncError, type BankProvider, type Fetch, type LinkedAccount } from './types';

export const LUNCHFLOW_BASE = 'https://www.lunchflow.app/api/v1';
/** What the stored "credential" says: the key itself stays in env. */
export const LUNCHFLOW_CREDENTIAL = 'lunchflow:personal';

export interface LunchFlowConfig { apiKey: string; /** Live servers: the only numbers (E.164) that may link with it. Empty = SIMULATOR=1, anyone. */ phones: string[] }

/** The LUNCHFLOW_PHONES list, normalised. */
export function lunchFlowPhones(env: Record<string, string | undefined>): string[] {
  return (env.LUNCHFLOW_PHONES ?? '').split(',').map((x) => x.trim()).filter(Boolean).map((x) => normalisePhone(x));
}

/**
 * LUNCHFLOW_API_KEY, or LUNCHFLOW_API_KEY_FILE (a file holding only the key). Null unless SIMULATOR=1 or LUNCHFLOW_PHONES names who
 * may use it (FAIL-SAFE: a key alone on a live server does nothing).
 */
export function lunchFlowConfig(env: Record<string, string | undefined>): LunchFlowConfig | null {
  const simulator = env.SIMULATOR === '1';
  const phones = simulator ? [] : lunchFlowPhones(env);
  if (!simulator && phones.length === 0) return null;
  let apiKey = env.LUNCHFLOW_API_KEY?.trim() ?? '';
  const file = env.LUNCHFLOW_API_KEY_FILE?.trim();
  if (!apiKey && file) {
    try { apiKey = readFileSync(file.replace(/^~(?=\/)/, process.env.HOME ?? '~'), 'utf8').trim(); } catch { apiKey = ''; }
  }
  return apiKey ? { apiKey, phones } : null;
}

export interface LfAccount {
  id: number | string;
  name?: string | null;
  institution_name?: string | null;
  institutionName?: string | null;
  provider?: string | null;
  currency?: string | null;
  type?: string | null;
  status?: string | null;
}
export interface LfTxn {
  id?: string | null;
  accountId?: number | string;
  amount: number | string;
  currency?: string | null;
  date: string;
  merchant?: string | null;
  description?: string | null;
  isPending?: boolean | null;
}

const toMinor = (major: number | string): Pence => Math.round(Number(major) * 100);
const PAY_WORDS = /\b(?:SALARY|WAGES|PAYROLL)\b/i;
const PAYOUT_TEXT = /\b(?:PAYOUTS?|RIDER|RIDERS|COURIER|COURIERS|FLEX|EARNINGS|DRIVER|COMMISSION|FARES)\b/i;

/** Whether this number may link with Lunch Flow: anyone on the simulator, only the listed numbers on a live server. */
export function lunchFlowAllows(cfg: LunchFlowConfig | null, phone: string | undefined): boolean {
  if (!cfg) return false;
  if (cfg.phones.length === 0) return true;
  return !!phone && cfg.phones.includes(normalisePhone(phone));
}

/** A card account by its name or type (Lunch Flow does not always say; Chase's card is named so). */
export function isCardAccount(a: Pick<LfAccount, 'name' | 'type'>): boolean {
  return /credit|card/i.test(`${a.type ?? ''}`) || /credit card/i.test(`${a.name ?? ''}`);
}
/** Savings are not spending: their payments do not feed the budget (as TrueLayer's non-TRANSACTION accounts). */
export function isSavingsAccount(a: Pick<LfAccount, 'name' | 'type'>): boolean {
  return /saving|saver|isa\b|deposit/i.test(`${a.type ?? ''} ${a.name ?? ''}`);
}

/** The payment's type from its wording only (the Personal API's normalised fields carry no category). */
export function lunchFlowType(text: string, signed: number, card: boolean, merchant?: string | null): { type: TxnType; proven: boolean } {
  const up = text.toUpperCase();
  if (/\b(?:DIRECT DEBIT|DD)\b/.test(up)) return { type: 'direct_debit', proven: true };
  if (/\bSTANDING ORDER\b|\bS\/O\b/.test(up)) return { type: 'standing_order', proven: true };
  if (/\b(?:ATM|CASH WITHDRAWAL|CASHPOINT)\b/.test(up)) return { type: 'atm', proven: true };
  if (signed > 0) {
    if (!PAY_WORDS.test(up) && REFUND_WORDS.test(up)) return { type: 'refund', proven: true };
    if (PAYOUT_TEXT.test(up)) return { type: 'bacs', proven: true };
    const shop = lookupMerchant(text.trim());
    const fromShop = !!shop && (shop.kind === undefined || shop.kind === 'subscription');
    if (card) return { type: 'refund', proven: true };
    if (!fromShop && !PAY_WORDS.test(up) && looksLikePerson({ description: text, counterparty: merchant ?? undefined })) return { type: 'faster_payment', proven: true };
    return { type: /\bTRANSFER\b|\bFASTER PAYMENT\b|\bFPS\b/.test(up) ? 'faster_payment' : 'bacs', proven: true };
  }
  if (!card && /\b(?:TRANSFER|FASTER PAYMENT|FPS|PAYMENT TO|BANK TRANSFER)\b/.test(up)) return { type: 'faster_payment', proven: true };
  // Any other money out: a card payment. Only a card account proves it (CARD_EVIDENCE_RULE in truelayer.ts).
  return { type: 'card', proven: card };
}

/** One Lunch Flow transaction in the engine's shape. */
/**
 * Chase UK (via GoCardless) names a bank transfer as merchant "Chase" with the description "To Junaid Dikko" / "From A Usman":
 * the person is the counterparty, not the bank. Returns the person's name, or undefined when it is not that shape.
 */
export function transferParty(description: string): { dir: 'to' | 'from'; name: string } | undefined {
  const m = /^(to|from)\s+(.+)$/i.exec(description.trim());
  if (!m) return undefined;
  const name = m[2]!.trim();
  return name.length >= 2 ? { dir: m[1]!.toLowerCase() as 'to' | 'from', name } : undefined;
}

export function mapLunchFlowTxn(t: LfTxn, account: { id: string; card: boolean; name?: string }, ownNames: string[] = []): Txn {
  const signed = toMinor(t.amount);
  const party = transferParty(t.description ?? '');
  // A transfer's "merchant" is the bank's own name (or a payment reference): the person in the description is who it was with.
  const merchant = party ? party.name : t.merchant?.trim() || undefined;
  const description = (t.description?.trim() || merchant || 'Unknown').trim();
  if (party && !account.card) {
    const own = partyNamesOwn(party.name, ownNames);
    const type: TxnType = own ? 'transfer_own' : signed > 0 && PAY_WORDS.test(t.merchant ?? '') ? 'bacs' : 'faster_payment';
    const pending = t.isPending === true;
    const day = /^\d{4}-\d{2}-\d{2}$/.test(t.date) ? t.date : toIsoDay(new Date(t.date));
    return {
      id: `${pending ? 'lfp' : 'lf'}_${t.id ? String(t.id) : `${account.id}|${day}|${signed}|${description}`}`,
      date: day, amount: signed, description, counterparty: party.name, type,
      ...(pending ? { pending: true } : {}),
      account: account.id,
    };
  }
  const text = merchant && !description.toUpperCase().includes(merchant.toUpperCase()) ? `${merchant} ${description}` : description;
  const ownElsewhere = signed < 0 && !account.card && saysOwnMove(description, merchant);
  const own = ownElsewhere || namesOwn(`${description} ${merchant ?? ''}`, ownNames);
  const typed = own ? { type: 'transfer_own' as const, proven: true } : lunchFlowType(text, signed, account.card, merchant);
  const pending = t.isPending === true;
  const day = /^\d{4}-\d{2}-\d{2}$/.test(t.date) ? t.date : toIsoDay(new Date(t.date));
  // Lunch Flow's own id; a pending item without one gets an id made from what it says.
  const raw = t.id ? String(t.id) : `${account.id}|${day}|${signed}|${description}`;
  return {
    id: `${pending ? 'lfp' : 'lf'}_${raw}`,
    date: day,
    amount: signed,
    description,
    ...(merchant ? { counterparty: merchant } : {}),
    type: typed.type,
    ...(typed.type === 'card' && !typed.proven ? { cardProven: false as const } : {}),
    ...(pending ? { pending: true } : {}),
    account: account.id,
    ...(account.card ? { onCard: true as const } : {}),
    ...(account.card && account.name ? { cardName: account.name } : {}),
  };
}

/** A balance answer, in whichever of the shapes Lunch Flow may send ({ balance: { amount, currency } } or { amount, currency }). */
export function lunchFlowBalance(body: unknown, card: boolean): { balance: Pence | null; currency?: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const inner = (typeof b.balance === 'object' && b.balance !== null ? b.balance : b) as Record<string, unknown>;
  const raw = inner.amount ?? inner.current ?? (typeof b.balance === 'number' || typeof b.balance === 'string' ? b.balance : undefined);
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  const currency = typeof inner.currency === 'string' ? inner.currency : undefined;
  if (!Number.isFinite(n)) return { balance: null, ...(currency ? { currency } : {}) };
  // A card: what is owed is negative to Stash. Lunch Flow's sign for cards is not documented, so an owed card is read as negative either way.
  const minor = toMinor(n);
  return { balance: card ? -Math.abs(minor) : minor, ...(currency ? { currency } : {}) };
}

function sortOut(err: unknown): Error {
  const status = errorStatus(err);
  // 401/403: the key was removed or the account was switched off in the destination: like an ended consent.
  if (status === 401 || status === 403) return new ConsentError('Lunch Flow no longer accepts the key.');
  return new SyncError(status ? `Lunch Flow answered ${status}` : 'Lunch Flow could not be reached', status);
}

export function createLunchFlow(cfg: LunchFlowConfig | null, f: Fetch = fetch, now: () => Date = () => new Date()): BankProvider {
  const get = <T>(path: string): Promise<T> => {
    if (!cfg) throw new SyncError('Lunch Flow is not set up.');
    // GET only: the Personal API is read-only, and nothing here ever sends anything else.
    return fetchJson<T>(f, `${LUNCHFLOW_BASE}${path}`, { method: 'GET', headers: { 'x-api-key': cfg.apiKey, accept: 'application/json' } });
  };
  const accountsOf = async (): Promise<LfAccount[]> => {
    const body = await get<{ accounts?: LfAccount[] } | LfAccount[]>('/accounts');
    return Array.isArray(body) ? body : body?.accounts ?? [];
  };
  const txnsOf = async (id: string): Promise<LfTxn[]> => {
    const body = await get<{ transactions?: LfTxn[] } | LfTxn[]>(`/accounts/${encodeURIComponent(id)}/transactions?include_pending=true`);
    return Array.isArray(body) ? body : body?.transactions ?? [];
  };

  return {
    id: 'lunchflow',
    label: 'Lunch Flow',
    configured: cfg !== null,

    async start(i) {
      if (!cfg) throw new LinkError('Lunch Flow is only for the local test server.', false);
      if (!lunchFlowAllows(cfg, i.phone)) throw new LinkError('Lunch Flow is not switched on for this number.', false);
      // The banks are already linked inside Lunch Flow: nothing to sign in to here, straight back to Stash.
      return { url: `${i.callbackUrl}${i.callbackUrl.includes('?') ? '&' : '?'}lunchflow=1` };
    },

    async finish() {
      if (!cfg) throw new LinkError('Lunch Flow is only for the local test server.', false);
      let accounts: LfAccount[];
      try { accounts = await accountsOf(); } catch { throw new LinkError("I couldn't read your banks from Lunch Flow. Check the API key."); }
      if (accounts.length === 0) throw new LinkError('Lunch Flow shows no accounts. Turn them on in the API destination.');
      const ownNames = accounts.map((a) => a.name ?? '').filter(Boolean);
      const linked: LinkedAccount[] = [];
      const txns: Txn[] = [];
      for (const a of accounts) {
        const id = String(a.id);
        const card = isCardAccount(a);
        const used = !isSavingsAccount(a);
        const bal = await get<unknown>(`/accounts/${encodeURIComponent(id)}/balance`).then((b) => lunchFlowBalance(b, card)).catch(() => ({ balance: null }));
        const name = a.name?.trim() || (card ? 'Card' : 'Account');
        linked.push({ id, name, type: card ? 'CREDIT_CARD' : isSavingsAccount(a) ? 'SAVINGS' : 'TRANSACTION', currency: a.currency ?? 'GBP', balance: bal.balance, used });
        if (!used) continue;
        const items = await txnsOf(id).catch(() => [] as LfTxn[]);
        txns.push(...items.map((t) => mapLunchFlowTxn(t, { id, card, name }, ownNames)));
      }
      const seen = new Set<string>();
      const first = accounts[0];
      return {
        provider: 'lunchflow',
        institution: first?.institution_name ?? first?.institutionName ?? 'your bank (via Lunch Flow)',
        currency: 'GBP',
        accounts: linked,
        txns: txns.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true))),
        credential: LUNCHFLOW_CREDENTIAL,
        ownNames,
      };
    },

    async sync(i) {
      if (!cfg) throw new SyncError('Lunch Flow is not set up.');
      const txns: Txn[] = [];
      const failedAccounts: (number | undefined)[] = [];
      let pendingComplete = true;
      for (const a of i.accounts) {
        const card = a.type === 'CREDIT_CARD';
        try {
          const items = await txnsOf(a.id);
          txns.push(...items.filter((t) => t.date.slice(0, 10) >= i.from && t.date.slice(0, 10) <= i.to)
            .map((t) => mapLunchFlowTxn(t, { id: a.id, card, name: a.name }, i.ownNames)));
        } catch (err) {
          const e = sortOut(err);
          if (e instanceof ConsentError) throw e;
          failedAccounts.push((e as SyncError).status);
          pendingComplete = false;
        }
      }
      const balances: { id: string; balance: Pence | null; currency: string }[] = [];
      if (i.balances) {
        for (const a of i.accounts) {
          try {
            const b = lunchFlowBalance(await get<unknown>(`/accounts/${encodeURIComponent(a.id)}/balance`), a.type === 'CREDIT_CARD');
            balances.push({ id: a.id, balance: b.balance, currency: b.currency ?? 'GBP' });
          } catch { /* left out: the held balance stays */ }
        }
      }
      void now;
      const seen = new Set<string>();
      return {
        txns: txns.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true))),
        pendingComplete,
        currency: 'GBP',
        ...(balances.length > 0 ? { balances } : {}),
        ...(failedAccounts.length > 0 ? { failedAccounts } : {}),
      };
    },
    // No revoke: Stash holds no credential at Lunch Flow (the owner deletes the API destination there).
  };
}
