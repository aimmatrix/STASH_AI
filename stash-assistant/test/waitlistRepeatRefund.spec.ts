// SRV-3: the refund helper for a repeat early-access payment. Fake fetch only; nothing reaches Stripe.
import { describe, expect, it } from 'vitest';
import { refundPaymentAtStripe, StripeError, STRIPE_TIMEOUT_MS, type Fetch } from '../src/server/stripe';

const cfg = { secretKey: 'sk_test_fake' };

describe('refundPaymentAtStripe', () => {
  it('posts a form-encoded full refund by payment id, with a fixed idempotency key and the Stripe time limit', async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const f: Fetch = async (url, init) => { seen.push({ url: String(url), init: init! }); return new Response(JSON.stringify({ id: 're_1', status: 'succeeded' }), { status: 200 }); };
    expect(await refundPaymentAtStripe(cfg, 'pi_abc123', f)).toEqual({ id: 're_1', status: 'succeeded' });
    expect(seen).toHaveLength(1);
    const [{ url, init }] = seen;
    expect(url).toBe('https://api.stripe.com/v1/refunds');
    expect(init.method).toBe('POST');
    const h = init.headers as Record<string, string>;
    expect(h['Content-Type']).toBe('application/x-www-form-urlencoded');
    expect(h['Idempotency-Key']).toBe('waitlist-repeat-refund-pi_abc123');
    const body = new URLSearchParams(String(init.body));
    expect(body.get('payment_intent')).toBe('pi_abc123');
    expect(body.get('reason')).toBe('duplicate');
    expect(body.has('amount')).toBe(false); // in full
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(STRIPE_TIMEOUT_MS).toBe(8_000);
  });

  it('refuses an id that is not a payment id without calling Stripe, and passes on a Stripe refusal', async () => {
    let calls = 0;
    const f: Fetch = async () => { calls += 1; return new Response(JSON.stringify({ error: { message: 'charge already refunded', code: 'charge_already_refunded' } }), { status: 400 }); };
    await expect(refundPaymentAtStripe(cfg, 'pi_x/../customers', f)).rejects.toBeInstanceOf(StripeError);
    expect(calls).toBe(0);
    await expect(refundPaymentAtStripe(cfg, 'pi_abc123', f)).rejects.toMatchObject({ status: 400, code: 'charge_already_refunded' });
  });
});
