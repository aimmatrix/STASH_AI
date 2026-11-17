// Task 9.4: vision / structured on the three clients, chainLlm and FakeLlm, the MEDIA_ENABLED gate in createLlm, and readImage.
// Every provider call is a fake fetch; nothing reaches the network.
import { describe, expect, it } from 'vitest';
import { createClaudeClient } from '../src/brain/claude';
import { createGeminiClient } from '../src/brain/gemini';
import { FakeLlm, chainLlm, createLlm } from '../src/brain/llm';
import { OPENAI_URL, createOpenAiClient } from '../src/brain/openai';
import { MEDIA_NO_MODEL_LINE, MEDIA_UNREAD_LINE } from '../src/media/lines';
import { canReadImages, parseImageRead, readImage, readImagePrompt, toMinor } from '../src/media/read';
import { parseModelJson } from '../src/media/vision';
import type { LlmClient, VisionImage } from '../src/types';

const KEY = 'test-key-abc123';
const JPEG: VisionImage = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), contentType: 'image/jpeg' };
const B64 = Buffer.from(JPEG.bytes).toString('base64');

interface Seen { url: string; headers: Headers; body: any }
function fakeFetch(respond: (seen: Seen) => Response | Promise<Response>) {
  const calls: Seen[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    const headers = new Headers(input instanceof Request ? input.headers : init?.headers);
    const raw = init?.body ?? (input instanceof Request ? await input.text() : '{}');
    const seen: Seen = { url, headers, body: JSON.parse(String(raw)) };
    calls.push(seen);
    return respond(seen);
  }) as typeof fetch;
  return { fn, calls };
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const openAi = (content: string | null) => ({ choices: [{ message: { content }, finish_reason: 'stop' }] });
const gemini = (text: string) => ({ candidates: [{ content: { parts: [{ text }] } }] });
const claude = (text: string, stop_reason = 'end_turn') => ({
  id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason, stop_sequence: null,
  content: [{ type: 'text', text }], usage: { input_tokens: 1, output_tokens: 1 },
});
/** A provider that never answers; like a real fetch, it stops when the request is aborted. */
function hanging() {
  return (async (_input: string | URL | Request, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true });
  })) as typeof fetch;
}

const RECEIPT = {
  kind: 'receipt',
  receipt: {
    merchant: 'Tesco', total: 15.2, currency: 'gbp', date: '2026-11-11',
    line_items: [
      { name: 'Semi Skimmed Milk 2.272L', qty: 1, unit_price: 1.65, line_total: 1.65, loyalty_discount: 0.4 },
      { name: 'Bread', qty: 2, unit_price: 1.4, line_total: 2.8, loyalty_discount: 0 },
      { name: 'Coffee', qty: 1, unit_price: null, line_total: '11.15' },
    ],
    tax: 0, service: 0, discount: -0.4, loyalty_scheme: 'Clubcard',
  },
  screenshot: null,
};

describe('vision and structured on each client', () => {
  it('OpenAI: images as base64 data URLs in one JSON-mode request; the parsed object back', async () => {
    const t = fakeFetch(() => json(openAi(JSON.stringify(RECEIPT))));
    const llm = createOpenAiClient({ apiKey: KEY, model: 'gpt-4o-mini', fetchImpl: t.fn });
    expect(await llm.vision!([JPEG], 'SYS')).toEqual(RECEIPT);
    const { url, body } = t.calls[0];
    expect(url).toBe(OPENAI_URL);
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(body.messages[0]).toEqual({ role: 'system', content: 'SYS' });
    expect(body.messages[1].content[0]).toEqual({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${B64}` } });
    expect(body.messages[1].content[1].type).toBe('text');
    expect(await llm.structured!('SYS', 'hello')).toEqual(RECEIPT);
    expect(t.calls[1].body.messages[1]).toEqual({ role: 'user', content: 'hello' });
  });

  it('Gemini: images as inlineData in one JSON request', async () => {
    const t = fakeFetch(() => json(gemini(JSON.stringify({ kind: 'other' }))));
    const llm = createGeminiClient({ apiKey: KEY, model: 'gemini-2.5-flash', fetchImpl: t.fn });
    expect(await llm.vision!([JPEG], 'SYS')).toEqual({ kind: 'other' });
    const { headers, body } = t.calls[0];
    expect(headers.get('x-goog-api-key')).toBe(KEY);
    expect(body.systemInstruction).toEqual({ parts: [{ text: 'SYS' }] });
    expect(body.contents[0].parts[0]).toEqual({ inlineData: { mimeType: 'image/jpeg', data: B64 } });
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(await llm.structured!('SYS', 'q')).toEqual({ kind: 'other' });
    expect(t.calls[1].body.contents[0].parts).toEqual([{ text: 'q' }]);
  });

  it('Claude: images as base64 image blocks; JSON read from the text (fences tolerated)', async () => {
    const t = fakeFetch(() => json(claude('```json\n{"kind":"other"}\n```')));
    const llm = createClaudeClient({ apiKey: KEY, model: 'claude-opus-5-5', fetchImpl: t.fn });
    expect(await llm.vision!([JPEG], 'SYS')).toEqual({ kind: 'other' });
    const { body } = t.calls[0];
    expect(body.system).toBe('SYS');
    expect(body.messages[0].content[0]).toEqual({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: B64 } });
    expect(body.messages[0].content[1].type).toBe('text');
    expect(await llm.structured!('SYS', 'q')).toEqual({ kind: 'other' });
  });

  it('every failure is null: non-2xx, network error, refusal, not JSON, timeout, no sendable image', async () => {
    const makers: ((f: typeof fetch, v?: number) => LlmClient)[] = [
      (f, v) => createOpenAiClient({ apiKey: KEY, model: 'gpt-4o-mini', fetchImpl: f, visionTimeoutMs: v }),
      (f, v) => createGeminiClient({ apiKey: KEY, model: 'g', fetchImpl: f, visionTimeoutMs: v }),
      (f, v) => createClaudeClient({ apiKey: KEY, model: 'c', fetchImpl: f, visionTimeoutMs: v }),
    ];
    for (const make of makers) {
      expect(await make(fakeFetch(() => json({ error: 'x' }, 500)).fn).vision!([JPEG], 'S')).toBeNull();
      expect(await make(fakeFetch(() => { throw new Error('offline'); }).fn).vision!([JPEG], 'S')).toBeNull();
      expect(await make(fakeFetch(() => json(openAi('not json at all'))).fn).structured!('S', 'u')).toBeNull();
      const none = fakeFetch(() => json({}));
      expect(await make(none.fn).vision!([{ bytes: new Uint8Array([1]), contentType: 'image/heic' }], 'S')).toBeNull();
      expect(none.calls).toHaveLength(0); // nothing that is not JPEG, PNG or WebP is ever sent
      const t0 = Date.now();
      expect(await make(hanging(), 30).vision!([JPEG], 'S')).toBeNull();
      expect(Date.now() - t0).toBeLessThan(2000);
    }
    expect(await createOpenAiClient({ apiKey: KEY, model: 'm', fetchImpl: fakeFetch(() => json({ choices: [{ message: { content: null, refusal: 'no' } }] })).fn }).vision!([JPEG], 'S')).toBeNull();
    expect(await createClaudeClient({ apiKey: KEY, model: 'm', fetchImpl: fakeFetch(() => json(claude('', 'refusal'))).fn }).vision!([JPEG], 'S')).toBeNull();
  });
});

describe('chainLlm, FakeLlm and the MEDIA_ENABLED gate', () => {
  it('chainLlm falls through for vision and structured, and has neither when no client does', async () => {
    const a = new FakeLlm({ vision: null, structured: null });
    const b = new FakeLlm({ vision: { kind: 'other' }, structured: { ok: 1 } });
    const chain = chainLlm([a, b]);
    expect(await chain.vision!([JPEG], 'S')).toEqual({ kind: 'other' });
    expect(await chain.structured!('S', 'u')).toEqual({ ok: 1 });
    expect(a.visionCalls).toHaveLength(1);
    const plain = chainLlm([new FakeLlm(), new FakeLlm()]);
    expect(plain.vision).toBeUndefined();
    expect(plain.structured).toBeUndefined();
    expect(canReadImages(plain)).toBe(false);
  });

  it('a FakeLlm has vision only when its script names it', async () => {
    expect(canReadImages(new FakeLlm())).toBe(false);
    const f = new FakeLlm({ vision: (images: VisionImage[]) => ({ n: images.length }) });
    expect(await f.vision!([JPEG, JPEG], 'S')).toEqual({ n: 2 });
  });

  it('createLlm gives a model images only with MEDIA_ENABLED=1', () => {
    const f = fakeFetch(() => json(openAi('{}'))).fn;
    expect(createLlm({ OPENAI_API_KEY: KEY }, f)?.vision).toBeUndefined();
    expect(createLlm({ OPENAI_API_KEY: KEY, MEDIA_ENABLED: 'true' }, f)?.vision).toBeUndefined();
    expect(typeof createLlm({ OPENAI_API_KEY: KEY, MEDIA_ENABLED: '1' }, f)?.vision).toBe('function');
    expect(typeof createLlm({ OPENAI_API_KEY: KEY }, f)?.structured).toBe('function'); // structured carries no image
    const chain = { OPENAI_API_KEY: KEY, GEMINI_API_KEY: KEY, LLM_PROVIDERS: 'openai,gemini' };
    expect(createLlm(chain, f)?.vision).toBeUndefined();
    expect(typeof createLlm({ ...chain, MEDIA_ENABLED: '1' }, f)?.vision).toBe('function');
    expect(createLlm({ MEDIA_ENABLED: '1' })).toBeNull();
  });
});

describe('readImage', () => {
  it('no model that can read images = one line and no call', async () => {
    expect(await readImage([JPEG], null)).toEqual({ kind: 'unread', why: 'no_model', line: MEDIA_NO_MODEL_LINE });
    const noVision = new FakeLlm();
    expect(await readImage([JPEG], noVision)).toEqual({ kind: 'unread', why: 'no_model', line: MEDIA_NO_MODEL_LINE });
  });

  it('a null, throwing or off-schema answer = one line, nothing else', async () => {
    expect(await readImage([JPEG], new FakeLlm({ vision: null }))).toMatchObject({ kind: 'unread', why: 'no_answer', line: MEDIA_UNREAD_LINE });
    expect(await readImage([JPEG], new FakeLlm({ vision: () => { throw new Error('x'); } }))).toMatchObject({ kind: 'unread', why: 'no_answer' });
    expect(await readImage([JPEG], new FakeLlm({ vision: { kind: 'receipt', receipt: { total: 'lots' } } }))).toMatchObject({ kind: 'unread', why: 'bad_answer' });
    expect(await readImage([JPEG], new FakeLlm({ vision: { kind: 'selfie' } }))).toMatchObject({ kind: 'unread', why: 'bad_answer' });
    expect(await readImage([], new FakeLlm({ vision: { kind: 'other' } }))).toMatchObject({ kind: 'unread', why: 'no_images' });
  });

  it('a receipt in integer minor units, with the loyalty scheme and each line\'s loyalty saving (one vision call)', async () => {
    const llm = new FakeLlm({ vision: RECEIPT });
    const r = await readImage([JPEG], llm, { currency: 'GBP', today: '2026-11-12' });
    expect(llm.visionCalls).toHaveLength(1);
    expect(llm.visionCalls[0].system).toBe(readImagePrompt({ currency: 'GBP', today: '2026-11-12' }));
    expect(r).toEqual({
      kind: 'receipt',
      receipt: {
        merchant: 'Tesco', currency: 'GBP', date: '2026-11-11', totalMinor: 1520, taxMinor: 0, serviceMinor: 0, discountMinor: 40,
        loyaltyScheme: 'Clubcard', clear: true, // (hardening C19: the model's legibility word; absent reads as clear)
        lines: [
          { name: 'Semi Skimmed Milk 2.272L', qty: 1, unitMinor: 165, lineTotalMinor: 165, loyaltyDiscountMinor: 40 },
          { name: 'Bread', qty: 2, unitMinor: 140, lineTotalMinor: 280, loyaltyDiscountMinor: 0 },
          { name: 'Coffee', qty: 1, unitMinor: null, lineTotalMinor: 1115, loyaltyDiscountMinor: 0 },
        ],
      },
    });
  });

  it('a negative or absurd receipt amount fails the schema (nothing is read rather than a wrong figure)', () => {
    expect(parseImageRead({ ...RECEIPT, receipt: { ...RECEIPT.receipt, total: -15.2 } })).toBeNull();
    expect(parseImageRead({ ...RECEIPT, receipt: { ...RECEIPT.receipt, total: 1e12 } })).toBeNull();
    expect(parseImageRead({ ...RECEIPT, receipt: { ...RECEIPT.receipt, line_items: [{ name: '', line_total: 1 }] } })).toBeNull();
  });

  it('a banking app screen: rows in minor units, a muddled direction kept as unknown, the balance apart', async () => {
    const shot = {
      kind: 'bank_screenshot',
      receipt: null,
      screenshot: {
        transactions: [
          { merchant: 'Tesco', amount: 12.5, currency: 'GBP', date: '2026-11-10', direction: 'expense', category: 'Food', confidence: 0.9, isSubscription: false, cycle: null },
          { merchant: 'Mum', amount: 50, currency: null, date: null, direction: 'sideways', category: 'Gifts', confidence: 2, isSubscription: 'no', cycle: 'daily' },
          { merchant: 'Refund', amount: -3, currency: 'GBP', date: '2026-11-09', direction: 'income', category: 'Shopping', confidence: 0.5, isSubscription: false, cycle: null },
        ],
        balance: { amount: -20.05, currency: 'GBP' },
      },
    };
    const r = await readImage([JPEG], new FakeLlm({ vision: shot }));
    expect(r).toEqual({
      kind: 'bank_screenshot',
      screenshot: {
        rows: [
          { merchant: 'Tesco', amountMinor: 1250, currency: 'GBP', date: '2026-11-10', direction: 'expense', category: 'Food', confidence: 0.9, isSubscription: false, cycle: null },
          { merchant: 'Mum', amountMinor: 5000, currency: null, date: null, direction: 'unknown', category: 'Other', confidence: 0, isSubscription: false, cycle: null },
          { merchant: 'Refund', amountMinor: 300, currency: 'GBP', date: '2026-11-09', direction: 'unknown', category: 'Shopping', confidence: 0.5, isSubscription: false, cycle: null },
        ],
        balance: { amountMinor: -2005, currency: 'GBP' },
      },
    });
  });

  it('anything else is "other"', async () => {
    expect(await readImage([JPEG], new FakeLlm({ vision: { kind: 'other', receipt: null, screenshot: null } }))).toEqual({ kind: 'other' });
  });

  it('the prompt carries the app\'s receipt rules plus the loyalty fields', () => {
    const p = readImagePrompt();
    for (const s of ['"line_items"', '"loyalty_discount"', '"loyalty_scheme"', 'VAT @20% included', 'subtotal + tax = total', '"transactions"', '"balance"']) {
      expect(p).toContain(s);
    }
  });

  it('run 10 task 26.2: with detailScreens (PHOTO_SPLIT_ENABLED=1) the prompt says a one-payment detail screen is a bank screenshot', () => {
    const plain = readImagePrompt({ currency: 'GBP', today: '2026-11-12' });
    const detail = readImagePrompt({ currency: 'GBP', today: '2026-11-12', detailScreens: true });
    expect(plain).not.toMatch(/ONE payment/);
    expect(detail).toMatch(/ONE payment \(a tapped transaction's detail page, an Apple Pay, Google Pay or card payment screen inside a banking app\) is "bank_screenshot"/);
    // One line added, nothing else changed.
    expect(detail.split('\n').filter((l) => !plain.split('\n').includes(l))).toHaveLength(1);
    expect(plain.split('\n').every((l) => detail.split('\n').includes(l))).toBe(true);
  });

  it('run 10 task 26.2: a detail screen (Apple Pay, a tapped transaction) read as a bank screenshot with one row', async () => {
    const applePay = { kind: 'bank_screenshot', receipt: null, screenshot: { transactions: [
      { merchant: "Nando's", amount: 42, currency: 'GBP', date: '2026-11-12', direction: 'expense', category: 'Food', confidence: 0.92, isSubscription: false, cycle: null },
    ], balance: null } };
    const llm = new FakeLlm({ vision: applePay });
    const r = await readImage([JPEG], llm, { currency: 'GBP', today: '2026-11-12', detailScreens: true });
    expect(llm.visionCalls[0].system).toBe(readImagePrompt({ currency: 'GBP', today: '2026-11-12', detailScreens: true }));
    expect(r).toEqual({ kind: 'bank_screenshot', screenshot: { rows: [
      { merchant: "Nando's", amountMinor: 4200, currency: 'GBP', date: '2026-11-12', direction: 'expense', category: 'Food', confidence: 0.92, isSubscription: false, cycle: null },
    ], balance: null } });
    const tapped = { kind: 'bank_screenshot', receipt: null, screenshot: { transactions: [
      { merchant: 'Uber', amount: 12.4, currency: null, date: '2026-11-11', direction: 'expense', category: 'Transport', confidence: 0.88, isSubscription: false, cycle: null },
    ], balance: { amount: 512.1, currency: 'GBP' } } };
    expect(await readImage([JPEG], new FakeLlm({ vision: tapped }), { detailScreens: true })).toMatchObject({ kind: 'bank_screenshot', screenshot: { rows: [{ merchant: 'Uber', amountMinor: 1240 }] } });
  });

  it('money and JSON helpers', () => {
    expect(toMinor(2.675)).toBe(268);
    expect(toMinor(0.1 + 0.2)).toBe(30);
    expect(toMinor(1234.5)).toBe(123450);
    expect(parseModelJson('Here you go: {"a":1} thanks')).toEqual({ a: 1 });
    expect(parseModelJson('```\n{"a":2}\n```')).toEqual({ a: 2 });
    expect(parseModelJson('nope')).toBeNull();
    expect(parseModelJson(null)).toBeNull();
  });
});
