// Mono (Nigeria): hosted account linking -> account id -> account and
// transactions. Amounts arrive in kobo, which is already the engine's minor unit.
//
// Two quirks found in the sandbox on 9 Nov 2026:
// - The hosted link (mono_url) redirects back with ?status=linked&reason=account_linked
//   and NO code, so the account is found by listing the customer's accounts.
//   (Only the Connect widget hands back a code for /v2/accounts/auth.)
// - Mono sends no category (null) unless its paid enrichment API is called; the
//   category library does that job instead.
import type { Pence, Txn, TxnType } from '../types';
import { toLocalIsoDay } from '../clock';
import { COUNTRIES } from './countries';
import { fetchJson, LinkError, type BankProvider, type Fetch } from './types';

export interface MonoConfig { secretKey: string; live: boolean }

export function monoConfig(env: Record<string, string | undefined>): MonoConfig | null {
  const secretKey = env.MONO_SECRET_KEY?.trim();
  if (!secretKey) return null;
  return { secretKey, live: secretKey.startsWith('live_') };
}

const API = 'https://api.withmono.com';

interface MonoAccountRow {
  id: string; name?: string; account_number?: string; currency?: string; balance?: number; type?: string;
  institution?: { name?: string }; customer?: { id?: string } | string;
}
interface MonoDetails {
  meta?: { data_status?: string };
  account?: { id?: string; _id?: string; name?: string; currency?: string; balance?: number; type?: string; accountNumber?: string; account_number?: string; institution?: { name?: string } };
}
export interface MonoTxn { id?: string; _id?: string; narration?: string; amount: number; type: 'debit' | 'credit' | string; currency?: string; date: string }

const unwrap = <T>(b: unknown): T => (b && typeof b === 'object' && 'data' in b && (b as { data: unknown }).data != null ? (b as { data: T }).data : b as T);

/**
 * Nigerian bank narrations: 'NIP/KUDA/SAMUEL OLAMIDE/TRANSFER 1' is an instant
 * transfer to or from a person (their name becomes the description, so the
 * engine treats it as person-to-person); 'POS PURCHASE SHOPRITE LEKKI' is a card
 * spend at Shoprite.
 */
export function mapMonoTxn(t: MonoTxn): Txn {
  const narration = (t.narration ?? '').replace(/\s+/g, ' ').trim();
  const abs: Pence = Math.abs(Math.round(Number(t.amount) || 0));
  const out = String(t.type).toLowerCase() === 'debit';
  const amount = out ? -abs : abs;
  const upper = narration.toUpperCase();
  let type: TxnType = out ? 'card' : 'faster_payment';
  let description = narration || 'Unknown';

  const nip = upper.match(/^NIP\/([^/]+)\/([^/]+)(?:\/(.*))?$/);
  const card = upper.match(/^(?:POS|WEB|CARD|POS PURCHASE|WEB PURCHASE)\s*(?:PURCHASE)?\s*[-:/]?\s*(.+)$/);
  if (nip) {
    type = 'faster_payment';
    description = nip[2].trim();
  } else if (/\bATM\b|CASH WITHDRAWAL/.test(upper)) {
    type = 'atm';
  } else if (card) {
    type = out ? 'card' : 'refund';
    description = card[1].trim();
  } else if (!out && /\bSALARY\b|\bSAL\b|PAYROLL/.test(upper)) {
    type = 'bacs';
  }
  return { id: `mono_${t.id ?? t._id}`, date: toLocalIsoDay(new Date(t.date), COUNTRIES.NG.tz), amount, description, type };
}

export function createMono(
  cfg: MonoConfig | null,
  f: Fetch = fetch,
  o: { sleep?: (ms: number) => Promise<void>; pollTries?: number } = {},
): BankProvider {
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
          customer: { name: i.name, email: i.email ?? `${i.userId}@users.stashai.co.uk` },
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
        const customer = i.meta?.customer;
        const mine = (Array.isArray(rows) ? rows : []).filter((r) => {
          const c = typeof r.customer === 'string' ? r.customer : r.customer?.id;
          return !customer || c === customer;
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
      const txns = (Array.isArray(raw) ? raw : []).filter((t) => t && t.date).map(mapMonoTxn);

      return {
        provider: 'mono',
        institution: acct.institution?.name ?? 'your bank',
        currency: 'NGN',
        accounts: [{
          id: accountId, name: acct.name ?? 'Account', type: acct.type ?? 'ACCOUNT', currency,
          balance: typeof acct.balance === 'number' ? Math.round(acct.balance) : null, used: true,
        }],
        txns,
      };
    },
  };
}
