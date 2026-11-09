// TrueLayer (UK) Data API: hosted bank login -> code -> accounts, cards and 12
// months of transactions. Same auth URL rules as the app's
// supabase/functions/_shared/trueLayerClient.ts (sandbox needs the mock bank).
import type { Pence, Txn, TxnType } from '../types';
import { toIsoDay } from '../clock';
import { fetchJson, LinkError, type BankProvider, type Fetch, type LinkedAccount } from './types';

export interface TrueLayerConfig { clientId: string; clientSecret: string; redirectUri: string; live: boolean }

export function trueLayerConfig(env: Record<string, string | undefined>): TrueLayerConfig | null {
  const clientId = env.TRUELAYER_CLIENT_ID?.trim();
  const clientSecret = env.TRUELAYER_CLIENT_SECRET?.trim();
  const redirectUri = env.TRUELAYER_REDIRECT_URI?.trim();
  if (!clientId || !clientSecret || !redirectUri) return null;
  return { clientId, clientSecret, redirectUri, live: env.TRUELAYER_ENV?.trim() === 'live' };
}

const SCOPES = 'info accounts balance cards transactions offline_access';
const HISTORY_DAYS = 365;

interface TlAccount { account_id: string; account_type?: string; display_name?: string; currency?: string; provider?: { display_name?: string } }
interface TlCard { account_id: string; card_type?: string; display_name?: string; currency?: string; provider?: { display_name?: string } }
interface TlBalance { current?: number; available?: number }
export interface TlTxn {
  transaction_id: string; timestamp: string; description?: string; amount: number; currency?: string;
  transaction_type?: 'DEBIT' | 'CREDIT' | string; transaction_category?: string; merchant_name?: string;
}

const toMinor = (major: number): Pence => Math.round(major * 100);

/** TrueLayer's category -> how the engine reads the payment. */
function typeOf(t: TlTxn, signed: Pence): TxnType {
  switch ((t.transaction_category ?? '').toUpperCase()) {
    case 'ATM': case 'CASH': return 'atm';
    case 'DIRECT_DEBIT': return 'direct_debit';
    case 'STANDING_ORDER': return 'standing_order';
    case 'TRANSFER': case 'BILL_PAYMENT': return 'faster_payment';
    case 'CREDIT': case 'INTEREST': case 'DIVIDEND': return signed > 0 ? 'bacs' : 'card';
    default: return signed > 0 ? 'refund' : 'card';
  }
}

/** One TrueLayer transaction in the engine's shape. ownNames are the user's account names (moves between them are not spending). */
export function mapTrueLayerTxn(t: TlTxn, ownNames: string[] = []): Txn {
  const abs = Math.abs(toMinor(t.amount));
  const signed = t.transaction_type === 'DEBIT' ? -abs : t.transaction_type === 'CREDIT' ? abs : toMinor(t.amount);
  const description = (t.description ?? t.merchant_name ?? 'Unknown').trim();
  const text = `${description} ${t.merchant_name ?? ''}`.toLowerCase();
  const own = ownNames.some((n) => n.length > 3 && text.includes(n.toLowerCase()));
  return {
    id: `tl_${t.transaction_id}`,
    date: toIsoDay(new Date(t.timestamp)),
    amount: signed,
    description,
    ...(t.merchant_name ? { counterparty: t.merchant_name } : {}),
    type: own ? 'transfer_own' : typeOf(t, signed),
  };
}

export function createTrueLayer(cfg: TrueLayerConfig | null, f: Fetch = fetch, now: () => Date = () => new Date()): BankProvider {
  const authBase = cfg?.live ? 'https://auth.truelayer.com' : 'https://auth.truelayer-sandbox.com';
  const apiBase = cfg?.live ? 'https://api.truelayer.com' : 'https://api.truelayer-sandbox.com';

  async function list<T>(token: string, path: string): Promise<T[]> {
    const body = await fetchJson<{ results?: T[] }>(f, `${apiBase}${path}`, { headers: { authorization: `Bearer ${token}` } });
    return body?.results ?? [];
  }

  return {
    id: 'truelayer',
    label: 'TrueLayer',
    configured: cfg !== null,

    async start(i) {
      if (!cfg) throw new LinkError('UK bank linking is not set up yet.', false);
      const params = new URLSearchParams({
        response_type: 'code',
        client_id: cfg.clientId,
        scope: SCOPES,
        redirect_uri: cfg.redirectUri,
        state: i.token,
        providers: cfg.live ? 'uk-ob-all uk-oauth-all' : 'uk-cs-mock uk-ob-all uk-oauth-all',
        enable_mock: cfg.live ? 'false' : 'true',
        enable_oauth_providers: 'true',
        enable_open_banking_providers: 'true',
        enable_credentials_sharing_providers: 'false',
      });
      return { url: `${authBase}/?${params}` };
    },

    async finish(i) {
      if (!cfg) throw new LinkError('UK bank linking is not set up yet.', false);
      if (i.query.error) {
        throw new LinkError(i.query.error === 'access_denied' ? 'You cancelled at your bank.' : "Your bank didn't finish the link.");
      }
      if (!i.query.code) throw new LinkError("Your bank didn't send the link back.");

      let access: string;
      try {
        const tokens = await fetchJson<{ access_token: string }>(f, `${authBase}/connect/token`, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            grant_type: 'authorization_code', client_id: cfg.clientId, client_secret: cfg.clientSecret,
            redirect_uri: cfg.redirectUri, code: i.query.code,
          }),
        });
        access = tokens.access_token;
      } catch {
        throw new LinkError('That link expired before it finished.');
      }

      const accounts = await list<TlAccount>(access, '/data/v1/accounts');
      const cards = await list<TlCard>(access, '/data/v1/cards').catch(() => [] as TlCard[]);
      const ownNames = [...accounts, ...cards].map((a) => a.display_name ?? '').filter(Boolean);
      const to = toIsoDay(now());
      const from = toIsoDay(new Date(now().getTime() - HISTORY_DAYS * 86_400_000));

      const linked: LinkedAccount[] = [];
      const txns: Txn[] = [];
      const pull = async (kind: 'accounts' | 'cards', id: string): Promise<{ balance: Pence | null; txns: TlTxn[] }> => {
        const [bal] = await list<TlBalance>(access, `/data/v1/${kind}/${id}/balance`).catch(() => [] as TlBalance[]);
        const items = await list<TlTxn>(access, `/data/v1/${kind}/${id}/transactions?from=${from}&to=${to}`).catch(() => [] as TlTxn[]);
        return { balance: bal?.current !== undefined ? toMinor(bal.current) : null, txns: items };
      };

      for (const a of accounts) {
        const used = (a.account_type ?? 'TRANSACTION').toUpperCase() === 'TRANSACTION';
        const got = await pull('accounts', a.account_id);
        linked.push({ id: a.account_id, name: a.display_name ?? 'Account', type: a.account_type ?? 'TRANSACTION', currency: a.currency ?? 'GBP', balance: got.balance, used });
        if (used) txns.push(...got.txns.map((t) => mapTrueLayerTxn(t, ownNames)));
      }
      for (const c of cards) {
        const got = await pull('cards', c.account_id);
        linked.push({ id: c.account_id, name: c.display_name ?? 'Card', type: 'CREDIT_CARD', currency: c.currency ?? 'GBP', balance: got.balance === null ? null : -Math.abs(got.balance), used: true });
        txns.push(...got.txns.map((t) => mapTrueLayerTxn(t, ownNames)));
      }
      if (linked.length === 0) throw new LinkError("Your bank linked, but I couldn't see any accounts.");

      const seen = new Set<string>();
      return {
        provider: 'truelayer',
        institution: accounts[0]?.provider?.display_name ?? cards[0]?.provider?.display_name ?? 'your bank',
        currency: 'GBP',
        accounts: linked,
        txns: txns.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true))),
      };
    },
  };
}
