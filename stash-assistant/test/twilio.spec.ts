import { describe, expect, it, vi } from 'vitest';
import { allowList, computeSignature, sendWhatsApp, twilioConfig, verifySignature, type TwilioConfig } from '../src/transport/twilio';

// Twilio's documented webhook-validation example ("Validating requests are
// coming from Twilio"). The docs page currently shows other worked examples;
// this one is the long-standing vector reproduced in Twilio's own helper-library
// tests, and it matches an independent HMAC-SHA1 computation.
const TOKEN = '12345';
const URL_ = 'https://mycompany.com/myapp.php?foo=1&bar=2';
const PARAMS = {
  CallSid: 'CA1234567890ABCDE',
  Caller: '+12349013030',
  Digits: '1234',
  From: '+12349013030',
  To: '+18005551212',
};
const DOCUMENTED = '0/KCTR6DLpKmkAf8muzZqo1nDgQ=';

describe('signature', () => {
  it('matches the documented vector', () => {
    expect(computeSignature(TOKEN, URL_, PARAMS)).toBe(DOCUMENTED);
    expect(verifySignature(TOKEN, URL_, PARAMS, DOCUMENTED)).toBe(true);
  });

  it('ignores the order the params arrive in', () => {
    const shuffled = { To: PARAMS.To, CallSid: PARAMS.CallSid, From: PARAMS.From, Digits: PARAMS.Digits, Caller: PARAMS.Caller };
    expect(computeSignature(TOKEN, URL_, shuffled)).toBe(DOCUMENTED);
  });

  it('fails when a param, the URL, the token or the signature is changed', () => {
    expect(verifySignature(TOKEN, URL_, { ...PARAMS, Digits: '1235' }, DOCUMENTED)).toBe(false);
    expect(verifySignature(TOKEN, URL_, { ...PARAMS, Extra: 'x' }, DOCUMENTED)).toBe(false);
    expect(verifySignature(TOKEN, URL_.replace('https', 'http'), PARAMS, DOCUMENTED)).toBe(false);
    expect(verifySignature('54321', URL_, PARAMS, DOCUMENTED)).toBe(false);
    expect(verifySignature(TOKEN, URL_, PARAMS, DOCUMENTED.replace('0/', '1/'))).toBe(false);
  });

  it('rejects empty and wrong-length signatures without throwing', () => {
    expect(verifySignature(TOKEN, URL_, PARAMS, '')).toBe(false);
    expect(verifySignature(TOKEN, URL_, PARAMS, 'short')).toBe(false);
    expect(verifySignature(TOKEN, URL_, PARAMS, undefined as unknown as string)).toBe(false);
  });

  it('includes every value of a repeated param', () => {
    const u = 'https://x.test/h';
    expect(computeSignature(TOKEN, u, { A: ['2', '1'] })).toBe(computeSignature(TOKEN, u, { A: ['1', '2'] }));
    expect(computeSignature(TOKEN, u, { A: ['1', '2'] })).not.toBe(computeSignature(TOKEN, u, { A: '1' }));
  });
});

describe('config', () => {
  const env = { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'secret-token', TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886' };
  it('needs all three values', () => {
    expect(twilioConfig(env)).toEqual({ accountSid: 'ACtest', authToken: 'secret-token', from: '+14155238886' });
    expect(twilioConfig({ ...env, TWILIO_AUTH_TOKEN: '' })).toBeNull();
    expect(twilioConfig({ ...env, TWILIO_ACCOUNT_SID: undefined })).toBeNull();
    expect(twilioConfig({ ...env, TWILIO_WHATSAPP_FROM: '  ' })).toBeNull();
    expect(twilioConfig({})).toBeNull();
  });
  it('parses the allow-list into E.164', () => {
    expect(allowList({ ALLOWED_WHATSAPP_NUMBERS: '+447700900123, 07700 900456 ,whatsapp:+14155550100,,' }))
      .toEqual(['+447700900123', '+447700900456', '+14155550100']);
    expect(allowList({})).toEqual([]);
    expect(allowList({ ALLOWED_WHATSAPP_NUMBERS: '' })).toEqual([]);
  });
});

describe('sendWhatsApp', () => {
  const cfg: TwilioConfig = { accountSid: 'ACtest123', authToken: 'secret-token', from: '+14155238886' };

  function fakeFetch(respond: () => Response | Promise<Response>) {
    const calls: { url: string; init: RequestInit }[] = [];
    const fn = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return respond();
    }) as unknown as typeof fetch;
    return { fn, calls };
  }
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  it('posts the documented request shape', async () => {
    const f = fakeFetch(() => json(201, { sid: 'SM123' }));
    const r = await sendWhatsApp(cfg, '+447700900123', 'Hi Sam, £50 left', f.fn);
    expect(r).toEqual({ ok: true, providerId: 'SM123' });
    expect(f.calls).toHaveLength(1);
    const { url, init } = f.calls[0];
    expect(url).toBe('https://api.twilio.com/2010-04-01/Accounts/ACtest123/Messages.json');
    expect(init.method).toBe('POST');
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe(`Basic ${Buffer.from('ACtest123:secret-token').toString('base64')}`);
    expect(headers['Content-Type']).toBe('application/x-www-form-urlencoded');
    const form = new URLSearchParams(init.body as string);
    expect(form.get('From')).toBe('whatsapp:+14155238886');
    expect(form.get('To')).toBe('whatsapp:+447700900123');
    expect(form.get('Body')).toBe('Hi Sam, £50 left');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('turns a Twilio error into a readable message', async () => {
    const f = fakeFetch(() => json(400, { code: 63016, message: 'Outside the allowed window' }));
    const r = await sendWhatsApp(cfg, '+447700900123', 'x', f.fn);
    expect(r.ok).toBe(false);
    expect(r.error).toContain('63016');
    expect(r.error).toContain('Outside the allowed window');
  });

  it('handles a non-JSON error page', async () => {
    const f = fakeFetch(() => new Response('<html>bad gateway</html>', { status: 502 }));
    const r = await sendWhatsApp(cfg, '+447700900123', 'x', f.fn);
    expect(r).toMatchObject({ ok: false });
    expect(r.error).toContain('502');
  });

  it('never puts the token in an error, whatever failed', async () => {
    const leaky = fakeFetch(() => { throw new Error('connect failed for secret-token at api.twilio.com'); });
    const a = await sendWhatsApp(cfg, '+447700900123', 'x', leaky.fn);
    expect(a.ok).toBe(false);
    expect(a.error).not.toContain('secret-token');
    expect(a.error).toContain('connect failed');

    const echoed = fakeFetch(() => json(401, { code: 20003, message: 'Authenticate: secret-token is not valid' }));
    const b = await sendWhatsApp(cfg, '+447700900123', 'x', echoed.fn);
    expect(b.error).not.toContain('secret-token');
    expect(b.error).toContain('20003');
  });

  it('gives up after the timeout', async () => {
    const hang = (async (_url: string, init: RequestInit) => new Promise<Response>((_res, rej) => {
      init.signal?.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    })) as unknown as typeof fetch;
    vi.useFakeTimers();
    try {
      const p = sendWhatsApp(cfg, '+447700900123', 'x', hang);
      await vi.advanceTimersByTimeAsync(10_001);
      const r = await p;
      expect(r.ok).toBe(false);
      expect(r.error).toContain('timed out');
    } finally {
      vi.useRealTimers();
    }
  });
});
