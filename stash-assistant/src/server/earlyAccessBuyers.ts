// Who bought early access on stashai.co.uk/early-access (a Stripe Payment Link),
// read straight from Stripe: the list behind the beta invites and each buyer's
// three free months at launch. Read-only: it never changes anything in Stripe.
//
// Run with scripts/early-access-buyers.ts (needs STRIPE_SECRET_KEY; a restricted
// key with read access to Payment Links, Checkout Sessions and Charges is enough).
import { isUkMobile } from '../bank/countries';
import { stripeSignal, type Fetch } from './stripe';

export const EARLY_ACCESS_LINK_URL = 'https://buy.stripe.com/9B63cwg5gap73Z42qyfnO01';

export interface Buyer {
  sessionId: string;
  paidAt: string;               // ISO
  email: string | null;
  phone: string | null;         // E.164: from the page, else as Stripe collected it
  app: 'whatsapp' | 'imessage' | null; // which app they had on screen
  amount: number;               // pence
  currency: string;
  refunded: boolean;            // fully refunded: no beta invite, no free months
}

interface StripeList<T> { data: T[]; has_more: boolean }
interface PaymentLink { id: string; url: string }
interface Session {
  id: string;
  created: number;
  status: string | null;
  payment_status: string | null;
  amount_total: number | null;
  currency: string | null;
  client_reference_id: string | null;
  customer_details: { email?: string | null; phone?: string | null } | null;
  payment_intent: string | { latest_charge?: { refunded?: boolean } | string | null } | null;
}

async function get<T>(key: string, f: Fetch, path: string): Promise<T> {
  const res = await f(`https://api.stripe.com/v1${path}`, { headers: { Authorization: `Bearer ${key}` }, signal: stripeSignal() });
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } } & T;
  if (!res.ok) throw new Error(body.error?.message ?? `Stripe answered ${res.status}`);
  return body;
}

/** Every page of a Stripe list endpoint. */
async function all<T extends { id: string }>(key: string, f: Fetch, path: string): Promise<T[]> {
  const out: T[] = [];
  let after = '';
  for (;;) {
    const sep = path.includes('?') ? '&' : '?';
    const page = await get<StripeList<T>>(key, f, `${path}${sep}limit=100${after ? `&starting_after=${after}` : ''}`);
    out.push(...page.data);
    if (!page.has_more || page.data.length === 0) return out;
    after = page.data[page.data.length - 1].id;
  }
}

export async function findPaymentLinkId(key: string, f: Fetch, url = EARLY_ACCESS_LINK_URL): Promise<string> {
  const links = await all<PaymentLink>(key, f, '/payment_links');
  const link = links.find((l) => l.url === url);
  if (!link) throw new Error(`No Payment Link with the URL ${url} in this Stripe account.`);
  return link.id;
}

/**
 * The page sends "<app>_<digits>" ("whatsapp_447700900123": the number they
 * typed, with its country code, already checked on the page). Older payments
 * carry only the app, and Stripe's own phone field is the fallback.
 */
export function parseReference(ref: string | null): { app: Buyer['app']; phone: string | null } {
  const m = /^(whatsapp|imessage)(?:_([1-9]\d{7,14}))?$/.exec(ref ?? '');
  if (!m) return { app: null, phone: null };
  return { app: m[1] as 'whatsapp' | 'imessage', phone: m[2] ? `+${m[2]}` : null };
}

export async function listBuyers(key: string, f: Fetch = fetch, url = EARLY_ACCESS_LINK_URL): Promise<Buyer[]> {
  const linkId = await findPaymentLinkId(key, f, url);
  const sessions = await all<Session>(
    key, f, `/checkout/sessions?payment_link=${encodeURIComponent(linkId)}&status=complete&expand[]=data.payment_intent.latest_charge`,
  );
  return sessions
    .filter((s) => s.payment_status === 'paid')
    .map((s): Buyer => {
      const pi = typeof s.payment_intent === 'object' && s.payment_intent ? s.payment_intent : null;
      const charge = pi && typeof pi.latest_charge === 'object' ? pi.latest_charge : null;
      const ref = parseReference(s.client_reference_id);
      return {
        sessionId: s.id,
        paidAt: new Date(s.created * 1000).toISOString(),
        email: s.customer_details?.email ?? null,
        phone: ref.phone ?? s.customer_details?.phone ?? null,
        app: ref.app,
        amount: s.amount_total ?? 0,
        currency: s.currency ?? '',
        refunded: charge?.refunded === true,
      };
    })
    .sort((a, b) => a.paidAt.localeCompare(b.paidAt));
}

/**
 * Paid, not refunded, and the number we have is not a UK mobile (an unknown number is not counted). Early access is UK only (24 Nov 2026), and the terms promise a full refund when
 * Stash isn't available in someone's country, so each of these is owed a refund. Nothing refunds them automatically: the owner does.
 */
export function owedRefundOutsideUk(buyers: Buyer[]): Buyer[] {
  return buyers.filter((b) => !b.refunded && b.phone !== null && !isUkMobile(b.phone));
}

/** One line for the owner: how many paid, how many are still owed beta access and free months. */
export function summarise(buyers: Buyer[]): string {
  const active = buyers.filter((b) => !b.refunded);
  const byApp = (app: Buyer['app']) => active.filter((b) => b.app === app).length;
  const outside = owedRefundOutsideUk(buyers).length;
  return `${buyers.length} paid, ${buyers.length - active.length} refunded, ${active.length} owed beta access + 3 free months `
    + `(WhatsApp ${byApp('whatsapp')}, iMessage ${byApp('imessage')}, unknown ${byApp(null)})`
    + (outside ? `; ${outside} with a non-UK number, owed a refund (UK only for now)` : '');
}

/** CSV for a spreadsheet or a messaging tool. Refunded buyers are left out. */
export function toCsv(buyers: Buyer[]): string {
  const esc = (v: string | number | null) => {
    const s = v === null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = buyers.filter((b) => !b.refunded).map((b) => [b.paidAt, b.email, b.phone, b.app, b.amount, b.currency, b.sessionId].map(esc).join(','));
  return ['paid_at,email,phone,app,amount_pence,currency,stripe_session', ...rows].join('\n') + '\n';
}
