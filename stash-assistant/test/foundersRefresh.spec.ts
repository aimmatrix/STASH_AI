// Owner decision of 11 Nov 2026 (question 109): the founders list refreshes itself.
//   - With STRIPE_SECRET_KEY set, the running server reads the buyers from Stripe (the existing read-only reader, under the Stripe
//     timeout) once at start and then every FOUNDERS_REFRESH_MS, and writes the buyers CSV atomically (a temp file, then a rename), so
//     founderList's "re-read when the modification time changes" path picks it up.
//   - A failed or empty-by-error refresh keeps the last good list (a founder is never dropped by an error).
//   - It never blocks start-up; no key means nothing runs. The by-hand script keeps working.
// No test calls Stripe: every read goes to a fake fetch (the global fetch throws in tests).
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BUYERS_FILE_DEFAULT, BUYERS_RECHECK_MS, founderList, isFounder, setFounderList } from '../src/billing/founders';
import { EARLY_ACCESS_LINK_URL, toCsv, type Buyer } from '../src/server/earlyAccessBuyers';
import { FOUNDERS_REFRESH_MS, buyersFile, refreshFounders, startFoundersRefresh, writeBuyersFile } from '../src/server/foundersRefresh';
import { STRIPE_TIMEOUT_MS, type Fetch } from '../src/server/stripe';

const dir = mkdtempSync(join(tmpdir(), 'stash-founders-refresh-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
let n = 0;
/** A fresh buyers file path per test (the founder list caches by path). */
const freshFile = () => { n += 1; return join(dir, `case-${n}`, 'buyers.csv'); };
beforeEach(() => setFounderList(null));
afterEach(() => { setFounderList(null); vi.restoreAllMocks(); vi.useRealTimers(); });

const A = '+447700900101';
const B = '+447700900102';
const C = '+447700900103';

let seq = 0;
function buyer(phone: string | null, over: Partial<Buyer> = {}): Buyer {
  seq += 1;
  return { sessionId: `cs_live_${seq}`, paidAt: `2026-11-0${(seq % 9) + 1}T10:00:00.000Z`, email: `buyer${seq}@example.com`, phone, app: 'whatsapp', amount: 499, currency: 'gbp', refunded: false, ...over };
}

/** A fake Stripe for the real reader (listBuyers): the payment link, then the paid sessions for these phones. `mode` changes the answer. */
function fakeStripe(phones: string[]) {
  const s = { phones, mode: 'ok' as 'ok' | 'down' | 'empty_body' | 'no_link' | 'hang', calls: [] as { url: string; method: string; signal: AbortSignal | null | undefined; auth: string }[] };
  const f: Fetch = async (input, init) => {
    const url = String(input);
    s.calls.push({ url, method: init?.method ?? 'GET', signal: init?.signal, auth: (init?.headers as Record<string, string>).Authorization });
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (s.mode === 'hang') return new Promise<Response>((_, reject) => { init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)); });
    if (s.mode === 'down') return json({ error: { message: 'secret sk_live_leak for buyer@example.com' } }, 500);
    if (s.mode === 'empty_body') return json({});
    if (url.includes('/payment_links')) return json({ data: s.mode === 'no_link' ? [] : [{ id: 'plink_early', url: EARLY_ACCESS_LINK_URL }], has_more: false });
    if (url.includes('/checkout/sessions')) {
      return json({
        data: s.phones.map((p, i) => ({
          id: `cs_live_${i}`, created: 1_762_600_000 + i * 60, status: 'complete', payment_status: 'paid', amount_total: 499, currency: 'gbp',
          client_reference_id: `whatsapp_${p.slice(1)}`, customer_details: { email: `b${i}@example.com`, phone: p },
          payment_intent: { id: `pi_${i}`, latest_charge: { id: `ch_${i}`, refunded: false } },
        })),
        has_more: false,
      });
    }
    return json({ error: { message: 'unexpected' } }, 404);
  };
  return { f, s };
}

const listOf = (file: string, nowMs: number) => founderList({ EARLY_ACCESS_BUYERS_FILE: file }, nowMs);

describe('the settings', () => {
  it('refreshes about every ten minutes, and writes the file the server reads founders from', () => {
    expect(FOUNDERS_REFRESH_MS).toBe(10 * 60_000);
    expect(buyersFile({})).toBe(BUYERS_FILE_DEFAULT);
    expect(buyersFile({ EARLY_ACCESS_BUYERS_FILE: ' /tmp/x.csv ' })).toBe('/tmp/x.csv');
  });
});

describe('one refresh', () => {
  it('reads the buyers from Stripe (read-only, under the Stripe timeout) and writes the CSV the by-hand script writes', async () => {
    const spy = vi.spyOn(AbortSignal, 'timeout');
    const file = freshFile();
    const stripe = fakeStripe([A, B]);
    const logs: string[] = [];
    expect(await refreshFounders({ key: 'rk_live_read', file, fetch: stripe.f, log: (l) => logs.push(l) })).toBe('written');
    const text = readFileSync(file, 'utf8');
    expect(text.split('\n')[0]).toBe('paid_at,email,phone,app,amount_pence,currency,stripe_session');
    expect(text).toContain(A);
    expect(text).toContain(B);
    expect(stripe.s.calls.length).toBeGreaterThanOrEqual(2);
    for (const c of stripe.s.calls) {
      expect(c.method).toBe('GET'); // never changes anything in Stripe
      expect(c.auth).toBe('Bearer rk_live_read');
      expect(c.signal).toBeInstanceOf(AbortSignal);
    }
    expect(spy.mock.calls.map((c) => c[0])).toEqual(stripe.s.calls.map(() => STRIPE_TIMEOUT_MS));
    expect(logs).toEqual(['founders list refreshed from Stripe: 2 buyer(s)']);
    expect(statSync(file).mode & 0o777).toBe(0o600); // emails and numbers: the owner only
  });

  it('a new buyer is a founder once the file is re-read (the modification-time path), with no restart', async () => {
    const file = freshFile();
    const stripe = fakeStripe([A]);
    await refreshFounders({ key: 'k', file, fetch: stripe.f });
    let now = 1_800_000_000_000;
    expect(isFounder({ phone: A }, listOf(file, now))).toBe(true);
    expect(isFounder({ phone: B }, listOf(file, now))).toBe(false);

    stripe.s.phones = [A, B]; // B buys
    expect(await refreshFounders({ key: 'k', file, fetch: stripe.f })).toBe('written');
    utimesSync(file, new Date(), new Date(Date.now() + 5_000)); // a later modification time, whatever the disk's clock grain
    now += BUYERS_RECHECK_MS;
    expect(isFounder({ phone: B }, listOf(file, now))).toBe(true);
    expect(isFounder({ phone: A }, listOf(file, now))).toBe(true);
  });

  it('the write is atomic: a temp file beside it, then a rename; no temp file is left, and the old list is whole until then', () => {
    const file = freshFile();
    writeBuyersFile(file, toCsv([buyer(A)]));
    const before = readFileSync(file, 'utf8');
    writeBuyersFile(file, toCsv([buyer(A), buyer(B)]));
    expect(readFileSync(file, 'utf8')).not.toBe(before);
    expect(readdirSync(join(file, '..'))).toEqual(['buyers.csv']);
    // A write that cannot finish (the target is a directory) leaves no temp file and throws.
    const blocked = join(dir, 'blocked');
    writeBuyersFile(join(blocked, 'buyers.csv', 'inner.csv'), 'x\n'); // makes blocked/buyers.csv a directory
    expect(() => writeBuyersFile(join(blocked, 'buyers.csv'), 'paid_at,email,phone\n')).toThrow();
    expect(readdirSync(blocked)).toEqual(['buyers.csv']);
  });

  it('the same list again does not touch the file', async () => {
    const file = freshFile();
    const stripe = fakeStripe([A]);
    await refreshFounders({ key: 'k', file, fetch: stripe.f });
    utimesSync(file, new Date(1_700_000_000_000), new Date(1_700_000_000_000));
    expect(await refreshFounders({ key: 'k', file, fetch: stripe.f })).toBe('unchanged');
    expect(statSync(file).mtimeMs).toBe(1_700_000_000_000);
  });

  it('a refund takes the buyer off the list (a real change is written)', async () => {
    const file = freshFile();
    const list = vi.fn<(key: string, f: Fetch) => Promise<Buyer[]>>();
    const a = buyer(A);
    const b = buyer(B);
    list.mockResolvedValueOnce([a, b]).mockResolvedValueOnce([a, { ...b, refunded: true }]);
    await refreshFounders({ key: 'k', file, list });
    expect(await refreshFounders({ key: 'k', file, list })).toBe('written');
    expect(readFileSync(file, 'utf8')).not.toContain(B);
    expect(readFileSync(file, 'utf8')).toContain(A);
  });
});

describe('UNSAFE DIRECTION: a founder is never dropped by an error', () => {
  it.each([null, 'invalid-phone', '+12'])('keeps phone founders when a nonempty snapshot has no usable phone (%s)', async (phone) => {
    const file = freshFile();
    writeBuyersFile(file, toCsv([buyer(A)]));
    const before = readFileSync(file, 'utf8');
    expect(await refreshFounders({ key: 'k', file, list: async () => [buyer(phone)] })).toBe('kept_empty');
    expect(readFileSync(file, 'utf8')).toBe(before);
    expect(isFounder({ phone: A }, listOf(file, Date.now()))).toBe(true);
  });
  it.each([
    ['Stripe is down', 'down'],
    ['Stripe answers something that cannot be read', 'empty_body'],
    ['the payment link is not in this account (a wrong key)', 'no_link'],
  ] as const)('%s: the last good list stays, the file is untouched, and one line names no secret', async (_n, mode) => {
    const file = freshFile();
    const stripe = fakeStripe([A, B]);
    await refreshFounders({ key: 'sk_live_supersecret', file, fetch: stripe.f });
    const before = readFileSync(file, 'utf8');
    const mtime = statSync(file).mtimeMs;
    stripe.s.mode = mode;
    const logs: string[] = [];
    expect(await refreshFounders({ key: 'sk_live_supersecret', file, fetch: stripe.f, log: (l) => logs.push(l) })).toBe('failed');
    expect(readFileSync(file, 'utf8')).toBe(before);
    expect(statSync(file).mtimeMs).toBe(mtime);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatch(/^founders list refresh failed, the last good list is kept \(/);
    for (const leak of ['sk_live', 'supersecret', 'example.com', A, 'buy.stripe.com', 'secret']) expect(logs[0]).not.toContain(leak);
    expect(isFounder({ phone: A }, listOf(file, 1_800_000_000_000))).toBe(true);
  });

  it('a Stripe that never answers is given up on (the timeout) and keeps the list', async () => {
    const real = AbortSignal.timeout.bind(AbortSignal);
    const file = freshFile();
    const stripe = fakeStripe([A]);
    await refreshFounders({ key: 'k', file, fetch: stripe.f });
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => real(20));
    stripe.s.mode = 'hang';
    expect(await refreshFounders({ key: 'k', file, fetch: stripe.f })).toBe('failed');
    expect(readFileSync(file, 'utf8')).toContain(A);
  });

  it('an EMPTY answer while the file holds buyers is treated as an error: the last good list stays', async () => {
    const file = freshFile();
    const stripe = fakeStripe([A, B]);
    await refreshFounders({ key: 'k', file, fetch: stripe.f });
    const before = readFileSync(file, 'utf8');
    stripe.s.phones = [];
    const logs: string[] = [];
    expect(await refreshFounders({ key: 'k', file, fetch: stripe.f, log: (l) => logs.push(l) })).toBe('kept_empty');
    expect(readFileSync(file, 'utf8')).toBe(before);
    expect(logs).toEqual(['founders list refresh: Stripe answered with no buyers, so the last good list is kept']);
    // Every buyer refunded reads the same from here, and is kept too: the by-hand script is the way to write an empty list.
    expect(await refreshFounders({ key: 'k', file, list: async () => [buyer(A, { refunded: true })] })).toBe('kept_empty');
    expect(readFileSync(file, 'utf8')).toBe(before);
  });

  it('an empty answer with no file yet (nobody has bought) writes the empty list: nobody is a founder, nobody is dropped', async () => {
    const file = freshFile();
    expect(await refreshFounders({ key: 'k', file, fetch: fakeStripe([]).f })).toBe('written');
    expect(readFileSync(file, 'utf8')).toBe('paid_at,email,phone,app,amount_pence,currency,stripe_session\n');
    expect(listOf(file, 1_800_000_000_000).phones.size).toBe(0);
  });

  it('a file that cannot be written fails like any other error and never throws', async () => {
    const file = freshFile();
    writeBuyersFile(join(file, 'inner.csv'), 'x\n'); // the path is now a directory
    const logs: string[] = [];
    expect(await refreshFounders({ key: 'k', file, fetch: fakeStripe([A]).f, log: (l) => logs.push(l) })).toBe('failed');
    expect(logs).toHaveLength(1);
  });
});

describe('the refresher on the running server', () => {
  it('no STRIPE_SECRET_KEY: nothing runs (the file is the by-hand script\'s, as before)', () => {
    const list = vi.fn(async () => [buyer(A)]);
    expect(startFoundersRefresh({ env: {}, list })).toBeNull();
    expect(startFoundersRefresh({ env: { STRIPE_SECRET_KEY: '  ' }, list })).toBeNull();
    expect(list).not.toHaveBeenCalled();
  });

  it('refreshes once at start, without being awaited, then every FOUNDERS_REFRESH_MS; stop ends it', async () => {
    vi.useFakeTimers();
    const file = freshFile();
    const list = vi.fn(async () => [buyer(A)]);
    const r = startFoundersRefresh({ env: { STRIPE_SECRET_KEY: 'k', EARLY_ACCESS_BUYERS_FILE: file }, list })!;
    expect(r.intervalMs).toBe(FOUNDERS_REFRESH_MS);
    expect(list).toHaveBeenCalledTimes(1); // started at once (and startFoundersRefresh returned without waiting for it)
    expect(existsSync(file)).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(existsSync(file)).toBe(true);
    await vi.advanceTimersByTimeAsync(FOUNDERS_REFRESH_MS - 1);
    expect(list).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(list).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(FOUNDERS_REFRESH_MS * 3);
    expect(list).toHaveBeenCalledTimes(5);
    await r.stop();
    await vi.advanceTimersByTimeAsync(FOUNDERS_REFRESH_MS * 3);
    expect(list).toHaveBeenCalledTimes(5);
  });

  it('never blocks start-up: a Stripe that has not answered yet does not hold the caller', async () => {
    let release: (b: Buyer[]) => void = () => {};
    const list = vi.fn(() => new Promise<Buyer[]>((res) => { release = res; }));
    const file = freshFile();
    const r = startFoundersRefresh({ env: { STRIPE_SECRET_KEY: 'k', EARLY_ACCESS_BUYERS_FILE: file }, list, intervalMs: 3_600_000 })!;
    expect(existsSync(file)).toBe(false); // we are here although Stripe has not answered
    expect(await r.refresh()).toBeNull(); // refreshes never overlap: one still running makes the next skip itself
    expect(list).toHaveBeenCalledTimes(1);
    release([buyer(C)]);
    await r.stop(); // waits for the refresh in flight
    expect(readFileSync(file, 'utf8')).toContain(C);
  });

  it('a long outage is one line, not one every ten minutes; a recovery and a later failure are each said once', async () => {
    const file = freshFile();
    const stripe = fakeStripe([A]);
    const logs: string[] = [];
    const r = startFoundersRefresh({ env: { STRIPE_SECRET_KEY: 'k', EARLY_ACCESS_BUYERS_FILE: file }, fetch: stripe.f, log: (l) => logs.push(l), intervalMs: 3_600_000 })!;
    await r.stop(); // lets the first refresh finish (the timer is stopped; refresh() still works)
    stripe.s.mode = 'down';
    for (let i = 0; i < 5; i++) expect(await r.refresh()).toBe('failed');
    stripe.s.mode = 'ok';
    stripe.s.phones = [A, B];
    expect(await r.refresh()).toBe('written');
    stripe.s.mode = 'down';
    expect(await r.refresh()).toBe('failed');
    expect(logs).toHaveLength(4);
    expect(logs[0]).toBe('founders list refreshed from Stripe: 1 buyer(s)');
    expect(logs[1]).toMatch(/^founders list refresh failed/);
    expect(logs[2]).toBe('founders list refreshed from Stripe: 2 buyer(s)');
    expect(logs[3]).toMatch(/^founders list refresh failed/);
    expect(readFileSync(file, 'utf8')).toContain(B); // the last good list, through every failure
  });
});

describe('the by-hand script keeps working', () => {
  it('writes through the same atomic writer, to the file the server reads (EARLY_ACCESS_BUYERS_FILE, else the default)', () => {
    const src = readFileSync(new URL('../scripts/early-access-buyers.ts', import.meta.url), 'utf8');
    expect(src).toContain('listBuyers(key)');
    expect(src).toContain('writeBuyersFile(out, toCsv(buyers))');
    expect(src).toContain('buyersFile(process.env)');
    expect(src).toContain("process.env.STRIPE_SECRET_KEY");
  });

  it('.env.example names the refresh and the buyers file', () => {
    const example = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
    expect(example).toMatch(/^EARLY_ACCESS_BUYERS_FILE=$/m);
    expect(example).toContain('The founders list refreshes itself');
  });
});
