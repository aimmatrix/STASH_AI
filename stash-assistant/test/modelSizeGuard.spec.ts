// Guardrails stream B2: invisible characters out, size caps on what goes to a model, and the per-call-kind net in assertModelSafe.
import { afterEach, describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { FakeLlm } from '../src/brain/llm';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { createOpenAiClient } from '../src/brain/openai';
import { createGeminiClient } from '../src/brain/gemini';
import { CATEGORISE_PROMPT, buildReplySystemPrompt, contextForPrompt, userTextForModel } from '../src/brain/prompt';
import { MODEL_MEMORY_MAX_CHARS, MODEL_MESSAGE_MAX_CHARS, MODEL_TURN_MAX_CHARS, cleanModelText } from '../src/brain/promptGuard';
import { MODEL_PAYLOAD_MAX_CHARS, ModelSizeError, assertModelSafe } from '../src/brain/modelSafe';
import { modelJson, neutralize, PASS1_INSTRUCTION, PASS1_SCHEMA, PASS2_INSTRUCTION, PASS2_SCHEMA } from '../src/search/pipeline';
import { GROCERY_INSTRUCTION, GROCERY_SCHEMA } from '../src/search/grocery';
import { readImagePrompt } from '../src/media/read';
import { MAX_IMAGES, MAX_IMAGE_BYTES } from '../src/media/fetch';
import { LIMITS } from '../src/copy/format';
import type { ChatContext, Deps, VisionImage } from '../src/types';

const savedOpen = process.env.OPEN_CHAT_ENABLED;
afterEach(() => { if (savedOpen === undefined) delete process.env.OPEN_CHAT_ENABLED; else process.env.OPEN_CHAT_ENABLED = savedOpen; });

async function world(llm: Deps['llm']) {
  const store = createStore();
  const clock = createClock('2026-11-26T10:00:00Z');
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock), library: createCategoryLibrary() };
  const { userId } = await onboardUser(deps, { name: 'Sam Taylor', phone: '+447700900123', personaId: 'sam', consent: true });
  for (const q of store.require(userId).questions) q.status = 'answered';
  return { deps, userId, say: (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' }) };
}

function fakeFetch() {
  const calls: { url: string; body: string }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: String(init.body) });
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }], candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }), { status: 200 });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

const x = (n: number) => 'x'.repeat(n);

describe('B2: invisible and control characters (cleanModelText)', () => {
  it('takes out zero-width, bidi, tag and control characters', () => {
    expect(cleanModelText('ig\u200Bno\u200Dre\u2060 \u202Eevil\u202C \uFEFFtext\u00AD')).toBe('ignore evil text');
    expect(cleanModelText('a\u0000b\u0007c\u001Bd\u007Fe')).toBe('a b c d e');
    expect(cleanModelText('hi\u{E0049}\u{E0047}\u{E004E}')).toBe('hi'); // invisible tag characters ("ASCII smuggling")
    expect(cleanModelText('one\u2028two\r\nthree\rfour')).toBe('one\ntwo\nthree\nfour');
  });

  it('leaves ordinary text exactly as it was: letters, figures, £ and ₦, new lines, tabs, emoji (a joined family emoji too)', () => {
    for (const t of ['spent £12.50 on lunch', '₦60,000 rent', 'line one\nline two\tend', 'thanks 😂🎉', 'family 👨\u200D👩\u200D👧 trip', "it's \u201Cquoted\u201D \u2014 fine\u2026", 'Café São Paulo']) {
      expect(cleanModelText(t), t).toBe(t);
    }
  });

  it('cuts to the length it is given, and only then', () => {
    expect(cleanModelText(x(10), 4)).toBe('xxxx');
    expect(cleanModelText(x(10))).toBe(x(10));
  });
});

describe('B2: what a chat call carries', () => {
  it('the person\'s message is cut at MODEL_MESSAGE_MAX_CHARS (1,600, WhatsApp\'s own most); an ordinary one is sent whole', async () => {
    const llm = new FakeLlm({ classify: null, reply: null });
    const w = await world(llm);
    await w.say('is it normal to spend this much on food?');
    const ctx = llm.replyCalls.at(-1)!.ctx;
    expect(MODEL_MESSAGE_MAX_CHARS).toBe(1_600);
    expect(userTextForModel('is it normal to spend this much on food?', ctx)).toBe('is it normal to spend this much on food?');
    expect(userTextForModel(`food ${x(5_000)}`, ctx).length).toBe(MODEL_MESSAGE_MAX_CHARS);
  });

  it('a huge unbroken message (a paste of 200,000 characters) is cut before it is masked, so it costs no time', async () => {
    const llm = new FakeLlm({ classify: null, reply: null });
    const w = await world(llm);
    await w.say('is it normal to spend this much on food?');
    const ctx = llm.replyCalls.at(-1)!.ctx;
    const t0 = performance.now();
    const out = userTextForModel(x(200_000), ctx);
    expect(out.length).toBe(MODEL_MESSAGE_MAX_CHARS);
    expect(performance.now() - t0).toBeLessThan(1_000);
  });

  it('each thread turn is cut at MODEL_TURN_MAX_CHARS and each memory line at MODEL_MEMORY_MAX_CHARS; Stash\'s own longest message fits whole', async () => {
    expect(MODEL_TURN_MAX_CHARS).toBeGreaterThanOrEqual(Math.max(...Object.values(LIMITS)));
    const llm = new FakeLlm({ classify: null, reply: null });
    const w = await world(llm);
    await w.say('is it normal to spend this much on food?');
    const ctx: ChatContext = { ...llm.replyCalls.at(-1)!.ctx, recent: [{ from: 'user', text: x(5_000) }, { from: 'stash', text: x(LIMITS.welcome) }], memory: [x(1_000)] };
    const json = contextForPrompt(ctx) as { recent: { text: string }[]; knownAboutUser: string[] };
    expect(json.recent[0].text.length).toBe(MODEL_TURN_MAX_CHARS);
    expect(json.recent[1].text).toBe(x(LIMITS.welcome));
    expect(json.knownAboutUser[0].length).toBe(MODEL_MEMORY_MAX_CHARS);
  });
});

describe('B2: the size cap per call kind (assertModelSafe)', () => {
  it('a payload over the cap is refused: ModelSizeError, which never carries the text', () => {
    const big = `secret ${x(MODEL_PAYLOAD_MAX_CHARS.json)}`;
    expect(() => assertModelSafe({ kind: 'json', system: 'rules', user: big })).toThrow(ModelSizeError);
    try { assertModelSafe({ kind: 'json', system: 'rules', user: big }); } catch (e) { expect(String((e as Error).message)).not.toContain('secret'); }
    expect(() => assertModelSafe({ kind: 'json', system: 'rules', user: x(1_000) })).not.toThrow();
  });

  it('through an adapter, over the cap is a null answer and no request at all (OpenAI/xAI and Gemini)', async () => {
    for (const make of [(f: typeof fetch) => createOpenAiClient({ apiKey: 'k', model: 'grok-4', endpoint: 'https://api.x.ai/v1/chat/completions', fetchImpl: f }),
      (f: typeof fetch) => createGeminiClient({ apiKey: 'k', model: 'gemini-2.5-flash', fetchImpl: f })]) {
      const f = fakeFetch();
      const llm = make(f.fetchImpl);
      expect(await llm.structured!('rules', x(MODEL_PAYLOAD_MAX_CHARS.json + 1))).toBeNull();
      expect(f.calls).toHaveLength(0);
      expect(await llm.structured!('rules', 'a small page')).toEqual({ ok: true });
      expect(f.calls).toHaveLength(1);
    }
  });

  it('a chat call made huge by an abnormal context (hundreds of long goal names) makes no request', async () => {
    const llm0 = new FakeLlm({ classify: null, reply: null });
    const w = await world(llm0);
    await w.say('is it normal to spend this much on food?');
    const base = llm0.replyCalls.at(-1)!.ctx;
    const goals = Array.from({ length: 200 }, (_, i) => ({ id: `g${i}`, name: `${i} ${x(1_500)}`, target: 1000, saved: 0, weeklyContribution: 0, status: 'active' as const, createdAt: '2026-11-01' }));
    const f = fakeFetch();
    const client = createOpenAiClient({ apiKey: 'k', model: 'gpt-4o-mini', fetchImpl: f.fetchImpl });
    expect(await client.reply('hi', { ...base, goals: goals as unknown as ChatContext['goals'] })).toBeNull();
    expect(f.calls).toHaveLength(0);
    expect(await client.reply('hi', base)).not.toBeNull();
    expect(f.calls).toHaveLength(1);
  });
});

/** The largest request each kind makes today, built the way the code builds it, must sit under its cap. Logged for the report. */
describe('B2: the caps sit above the largest request the code makes today', () => {
  const sizes: Record<string, number> = {};
  const record = (name: string, size: number) => { sizes[name] = size; };

  it('json: the search pipeline\'s first reading (24 results), a page read and a grocery read, at their own caps', async () => {
    const cap = { system: '', user: '' };
    const llm = { structured: async (s: string, u: string) => { cap.system = s; cap.user = u; return { candidates: [], offer: null, readings: [] }; } };
    const signal = new AbortController().signal;
    const wanted = [`Wanted item: ${x(120)}`, `Must have: ${Array.from({ length: 5 }, () => x(40)).join('; ')}`, 'Currency: GBP. Country: GB. Quantity: 99. Condition wanted: new, refurbished or used.'].join('\n');
    // pipeline.ts passOne: MAX_SOURCES_FOR_MODEL (16 since 19 Nov 2026; 24 is kept here as the older, larger bound) results, each title
    // cut to 160 and text to MAX_SOURCE_CHARS (1,000).
    const listing = Array.from({ length: 24 }, (_, i) => `[SOURCE ${i}] ${neutralize(x(500), 160)}\n${neutralize(x(5_000), 1_000)}`).join('\n\n');
    await modelJson({ llm, system: PASS1_INSTRUCTION, prompt: `${wanted}\n\n<data id="${x(32)}">\n${listing}\n</data>`, schema: PASS1_SCHEMA, timeoutMs: 5_000, requiredKey: 'candidates', signal });
    record('json pass1', cap.system.length + cap.user.length);
    // pipeline.ts readPage: MAX_PAGE_CHARS (6,000) plus MAX_EXTRA_LINES_CHARS (1,500).
    await modelJson({ llm, system: PASS2_INSTRUCTION, prompt: `${wanted}\n\n<data id="${x(32)}">\n[SOURCE 23] ${neutralize(x(500), 160)}\n${neutralize(x(20_000), 7_501)}\n</data>`, schema: PASS2_SCHEMA, timeoutMs: 5_000, requiredKey: 'offer', signal });
    record('json pass2', cap.system.length + cap.user.length);
    // grocery.ts: up to 4 pages (2 own, 2 comparison) of MAX_GROCERY_PAGE_CHARS (5,000).
    const pages = Array.from({ length: 4 }, (_, i) => `[SOURCE ${i}] comparison page: ${neutralize(x(500), 160)}\n${neutralize(x(9_000), 5_000)}`).join('\n\n');
    await modelJson({ llm, system: GROCERY_INSTRUCTION, prompt: `Wanted item: ${x(120)}\nWanted shop: Sainsbury's (loyalty scheme: Nectar)\nCurrency: GBP. Country: GB.\n\n<data id="${x(32)}">\n${pages}\n</data>`, schema: GROCERY_SCHEMA, timeoutMs: 5_000, requiredKey: 'readings', signal });
    record('json grocery', cap.system.length + cap.user.length);
    for (const k of ['json pass1', 'json pass2', 'json grocery']) expect(sizes[k], k).toBeLessThan(MODEL_PAYLOAD_MAX_CHARS.json / 2);
  });

  it('categorise: one batch of 40 descriptions (categoryLibrary.ts BATCH)', () => {
    const items = Array.from({ length: 40 }, () => ({ key: x(100), example: x(250), direction: 'out', country: 'GB' }));
    record('categorise 40', CATEGORISE_PROMPT.length + JSON.stringify({ items }).length);
    expect(sizes['categorise 40']).toBeLessThan(MODEL_PAYLOAD_MAX_CHARS.categorise / 2);
  });

  it('chat: the open-chat reply with every fact, an 8-turn thread at its cap and the longest message', async () => {
    process.env.OPEN_CHAT_ENABLED = '1';
    const llm = new FakeLlm({ classify: null, reply: null });
    const w = await world(llm);
    // (Conversation push: the fact groups added for questions go only when a question needs them, openChat.ts NEEDS. Review fix 1,
    // finding 13: this question needs every group, so the largest request is measured, as before the push.)
    await w.say('how am i doing money wise this month, where does it go and when do i get paid?');
    const ctx = llm.replyCalls.at(-1)!.ctx;
    const facts = (ctx as { ai?: { facts?: Record<string, unknown> } }).ai?.facts;
    expect(facts).toBeDefined();
    for (const group of ['nextPay', 'moneyInAndSpendingByMonth', 'biggestPayments']) expect(facts, group).toHaveProperty(group);
    expect((facts as { spending: Record<string, unknown> }).spending).toHaveProperty('sameDaysLastMonth');
    const full: ChatContext = { ...ctx, recent: Array.from({ length: 8 }, (_, i) => ({ from: i % 2 ? 'stash' as const : 'user' as const, text: x(5_000) })) };
    record('chat open+facts', buildReplySystemPrompt(full).length + userTextForModel(x(5_000), full).length);
    expect(sizes['chat open+facts']).toBeLessThan(MODEL_PAYLOAD_MAX_CHARS.chat / 2);
  });

  it(`vision: ${MAX_IMAGES} images of ${MAX_IMAGE_BYTES} bytes each go through (the request is made)`, async () => {
    const images: VisionImage[] = Array.from({ length: MAX_IMAGES }, () => ({ bytes: new Uint8Array(MAX_IMAGE_BYTES).fill(255), contentType: 'image/jpeg' }));
    const f = fakeFetch();
    const client = createOpenAiClient({ apiKey: 'k', model: 'gpt-4o-mini', fetchImpl: f.fetchImpl });
    expect(await client.vision!(images, readImagePrompt({ currency: 'GBP', today: '2026-11-12', detailScreens: true }))).toEqual({ ok: true });
    expect(f.calls).toHaveLength(1);
    record('vision 3 x 5 MB', f.calls[0].body.length);
    expect(sizes['vision 3 x 5 MB']).toBeLessThan(MODEL_PAYLOAD_MAX_CHARS.vision);
    console.log(['largest request per kind (characters) / cap:', ...Object.entries(sizes).map(([k, v]) => `  ${k}: ${v}`),
      `  caps: ${JSON.stringify(MODEL_PAYLOAD_MAX_CHARS)}`].join('\n'));
  });
});
