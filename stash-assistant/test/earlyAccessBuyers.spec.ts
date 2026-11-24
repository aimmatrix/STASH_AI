import { describe, expect, it } from 'vitest';
import { EARLY_ACCESS_LINK_URL, listBuyers, owedRefundOutsideUk, summarise, toCsv } from '../src/server/earlyAccessBuyers';
import type { Fetch } from '../src/server/stripe';

const OTHER_LINK = { id: 'plink_business', url: 'https://buy.stripe.com/bJe5kE5qCgNv2V0e9gfnO00' };
const LINK = { id: 'plink_early', url: EARLY_ACCESS_LINK_URL };

const session = (n: number, over: Record<string, unknown> = {}) => ({
  id: `cs_live_${n}`,
  created: 1_762_600_000 + n * 60,
  status: 'complete',
  payment_status: 'paid',
  amount_total: 499,
  currency: 'gbp',
  client_reference_id: n % 2 ? 'imessage' : 'whatsapp',
  customer_details: { email: `buyer${n}@example.com`, phone: `+4477009001${String(n).padStart(2, '0')}` },
  payment_intent: { id: `pi_${n}`, latest_charge: { id: `ch_${n}`, refunded: false } },
  ...over,
});

/** A fake Stripe with two pages of sessions and two payment links. */
function fakeStripe(sessions: ReturnType<typeof session>[]) {
  const calls: string[] = [];
  const f: Fetch = async (input, init) => {
    const url = String(input);
    calls.push(url);
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer rk_live_read');
    expect(init?.method ?? 'GET').toBe('GET'); // read-only, always
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
    if (url.startsWith('https://api.stripe.com/v1/payment_links')) return json({ data: [OTHER_LINK, LINK], has_more: false });
    if (url.startsWith('https://api.stripe.com/v1/checkout/sessions')) {
      const q = new URL(url).searchParams;
      expect(q.get('payment_link')).toBe('plink_early');
      expect(q.get('status')).toBe('complete');
      const after = q.get('starting_after');
      const start = after ? sessions.findIndex((s) => s.id === after) + 1 : 0;
      const page = sessions.slice(start, start + 2); // tiny pages to exercise paging
      return json({ data: page, has_more: start + 2 < sessions.length });
    }
    return new Response(JSON.stringify({ error: { message: 'unexpected' } }), { status: 404 });
  };
  return { f, calls };
}

describe('early access buyers (read from Stripe)', () => {
  it('lists every paid buyer of the early access link, across pages, oldest first', async () => {
    const s = fakeStripe([session(3), session(1), session(2), session(4, { payment_status: 'unpaid' }), session(5)]);
    const buyers = await listBuyers('rk_live_read', s.f);
    expect(buyers.map((b) => b.sessionId)).toEqual(['cs_live_1', 'cs_live_2', 'cs_live_3', 'cs_live_5']);
    expect(buyers[0]).toEqual({
      sessionId: 'cs_live_1', paidAt: new Date((1_762_600_000 + 60) * 1000).toISOString(),
      email: 'buyer1@example.com', phone: '+447700900101', app: 'imessage', amount: 499, currency: 'gbp', refunded: false,
    });
    expect(s.calls.filter((c) => c.includes('/checkout/sessions'))).toHaveLength(3);
  });

  it('marks refunds, keeps an unknown app as unknown, and leaves refunds out of the CSV', async () => {
    const s = fakeStripe([
      session(1),
      session(2, { payment_intent: { id: 'pi_2', latest_charge: { id: 'ch_2', refunded: true } } }),
      session(3, { client_reference_id: null, customer_details: { email: 'a,b@example.com', phone: null } }),
    ]);
    const buyers = await listBuyers('rk_live_read', s.f);
    expect(buyers.map((b) => [b.refunded, b.app])).toEqual([[false, 'imessage'], [true, 'whatsapp'], [false, null]]);
    expect(summarise(buyers)).toBe('3 paid, 1 refunded, 2 owed beta access + 3 free months (WhatsApp 0, iMessage 1, unknown 1)');
    const csv = toCsv(buyers).trim().split('\n');
    expect(csv).toHaveLength(3);
    expect(csv[0]).toBe('paid_at,email,phone,app,amount_pence,currency,stripe_session');
    expect(csv[2]).toContain('"a,b@example.com",,,499,gbp,cs_live_3');
  });

  it('takes the number typed on the page (any of UK, EU, Canada, US) over Stripe\'s field', async () => {
    const s = fakeStripe([
      session(1, { client_reference_id: 'whatsapp_33612345678', customer_details: { email: 'fr@example.com', phone: null } }),
      session(2, { client_reference_id: 'imessage_12015550123' }),
      session(3, { client_reference_id: 'whatsapp_0123' }), // malformed: no app, Stripe's number
    ]);
    const buyers = await listBuyers('rk_live_read', s.f);
    expect(buyers.map((b) => [b.app, b.phone])).toEqual([
      ['whatsapp', '+33612345678'], ['imessage', '+12015550123'], [null, '+447700900103'],
    ]);
  });

  it('says plainly when the link is missing from the account', async () => {
    const f: Fetch = async () => new Response(JSON.stringify({ data: [OTHER_LINK], has_more: false }), { status: 200 });
    await expect(listBuyers('rk_live_read', f)).rejects.toThrow(`No Payment Link with the URL ${EARLY_ACCESS_LINK_URL}`);
  });
});

describe('UK only (24 Nov 2026): a paid buyer with a non-UK number is owed a refund', () => {
  const buyer = (phone: string | null, refunded = false) => ({
    sessionId: 'cs_x', paidAt: '2026-11-24T00:00:00.000Z', email: null, phone, app: 'whatsapp' as const, amount: 499, currency: 'gbp', refunded,
  });
  it('lists only known non-UK numbers that are not refunded, and says so in the summary', () => {
    const buyers = [buyer('+447700900123'), buyer('+12015550123'), buyer('+2348031234567', true), buyer(null)];
    expect(owedRefundOutsideUk(buyers).map((b) => b.phone)).toEqual(['+12015550123']);
    expect(summarise(buyers)).toMatch(/; 1 with a non-UK number, owed a refund \(UK only for now\)$/);
    expect(summarise([buyer('+447700900123')])).not.toMatch(/non-UK/);
  });
});
