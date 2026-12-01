import { describe, expect, it } from 'vitest';
import { SYSTEM_PROMPT, createGeminiClient, parseClassification } from '../src/brain/gemini';
import { FakeLlm, createLlm } from '../src/brain/llm';
import { parseIntent } from '../src/brain/intents';
import { replyUserText } from '../src/brain/prompt';
import type { ChatContext } from '../src/types';

const ctx: ChatContext = {
  profile: {
    userId: 'u_1', name: 'Sam', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z',
  },
  week: {
    weekStart: '2026-11-09', weekEnd: '2026-11-15', incomeWeekly: 49385, obligationsWeekly: 23884, goalsWeekly: 0, buffer: 2469,
    budget: 23000, available: 23000, prorated: false, countFrom: '2026-11-09', notCounted: [],
    billsThisWeek: [{ label: 'Rent', amount: 85000, due: '2026-11-12' }], tight: false, shortfall: false,
  },
  day: {
    date: '2026-11-09', spentBeforeToday: 0, spentToday: 1200, allowanceToday: 3200, remainingWeek: 21800,
    daysLeftIncludingToday: 7, overToday: false, overWeek: false,
  },
  goals: [],
  allowedNumbers: ['£230', '£32'],
  recent: [{ from: 'user', text: 'hi' }, { from: 'stash', text: 'Hi Sam' }],
};

const KEY = 'test-key-abc123';

function geminiBody(text: string) {
  return { candidates: [{ content: { parts: [{ text }] } }] };
}

function okResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
}

interface Seen { url: string; init: RequestInit; body: any }

function fakeFetch(respond: (seen: Seen) => Response | Promise<Response>) {
  const calls: Seen[] = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    const seen: Seen = { url: String(url), init: init ?? {}, body: JSON.parse(String(init?.body ?? '{}')) };
    calls.push(seen);
    return respond(seen);
  }) as typeof fetch;
  return { fn, calls };
}

describe('gemini client: request shape', () => {
  it('posts to the model URL with the key in a header and the spec body', async () => {
    const { fn, calls } = fakeFetch(() => okResponse(geminiBody('You have £230 this week.')));
    const llm = createGeminiClient({ apiKey: KEY, model: 'gemini-2.5-flash', fetchImpl: fn });
    const out = await llm.reply('how much have I got?', ctx);
    expect(out).toBe('You have £230 this week.');

    expect(calls).toHaveLength(1);
    const { url, init, body } = calls[0];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent');
    expect(url).not.toContain(KEY);
    expect(init.method).toBe('POST');
    const headers = init.headers as Record<string, string>;
    expect(headers['x-goog-api-key']).toBe(KEY);
    expect(headers['content-type']).toBe('application/json');

    // (Gemini replies, 19 Nov 2026: a reply's user turn is the text, then Stash's line of the guard's limits: prompt.ts replyUserText.)
    expect(body.contents).toEqual([{ role: 'user', parts: [{ text: replyUserText('how much have I got?', ctx) }] }]);
    expect(replyUserText('how much have I got?', ctx)).toMatch(/^how much have I got\?\n\n\[Stash: reply in at most 5 lines/);
    expect(body.generationConfig.temperature).toBe(0.3);
    expect(body.generationConfig.maxOutputTokens).toBe(300);
    expect(body.generationConfig.responseMimeType).toBeUndefined();
    const system: string = body.systemInstruction.parts[0].text;
    expect(system.startsWith(SYSTEM_PROMPT)).toBe(true);
    expect(system).toContain('CONTEXT:');
  });

  // Quality push (17 Nov 2026, owner: replies read like "a plain bot"): the voice rewritten; the figure rule and the advice rule kept.
  it('the system prompt is the PLAN.md section 1.3 text with the quality-push voice, in the user\'s currency (£ or ₦)', () => {
    expect(SYSTEM_PROMPT).toBe(
      'You are Stash, a money assistant people text on WhatsApp or iMessage. Write like a sharp, warm person texting a friend about their money: '
      + 'plain British English, and the currency the CONTEXT figures use (£ or ₦). Use ONLY the figures in CONTEXT; never calculate new ones. '
      + 'Put the answer first, plainly. Then, only when it helps, one short paragraph with the useful specifics (a name, an amount, a day). '
      + 'Separate paragraphs with a blank line. When you list three or more things, put each on its own line starting with "• ". '
      + 'At most one question: if you ask one, it goes last, in its own paragraph after a blank line. No filler openers ("Good question", "Sure!", "Great"), no "Anything else?", '
      + 'no recap of what they said, no sign-off. '
      + 'Asked "is that a lot?", give a view from their figures, never "it depends". Never describe yourself. '
      + 'Length follows replyStyle.length: short = one line; normal = up to about 60 words; detailed = up to about 140 words, with the specifics. '
      + 'knownAboutUser is what they told you before: use it when it helps, in a few words, never "I remember". '
      + 'recent is the chat so far, oldest first, each with when it was said: use it for follow-ups; for "what did we talk about yesterday" use only the turns whose when is that day. '
      // (Terra round 6, G1: the advice rule says what advice is, a pick or a should; the old blanket line made the cheap model deny overdraft questions.)
      + "Never pick an investment, credit or tax product or say what to do with one; explaining how one works is fine. If you're unsure what they mean, ask. "
      // R8-3 (23 Nov 2026): no markdown or em dashes.
      + 'Plain text only: no asterisks, no # headings, no em dashes.',
    );
  });

  it('the CONTEXT block carries formatted figures, goals, the pending question, allowed numbers and recent turns', async () => {
    const { fn, calls } = fakeFetch(() => okResponse(geminiBody('ok')));
    const llm = createGeminiClient({ apiKey: KEY, model: 'm', fetchImpl: fn });
    await llm.reply('x', { ...ctx, allowedNumbers: ['£230', '£32', '£60'] });
    const system: string = calls[0].body.systemInstruction.parts[0].text;
    const json = JSON.parse(system.slice(system.indexOf('CONTEXT:\n') + 'CONTEXT:\n'.length));
    expect(json.week.canSpendThisWeek).toBe('£230');
    expect(json.today.todaysAmount).toBe('£32');
    expect(json.today.leftThisWeek).toBe('£218');
    expect(json.week.billsThisWeek[0]).toEqual({ what: 'Rent', amount: '£850', due: '2026-11-12' });
    // Task 8.4: a figure already written in the week or today block is not listed again; every allowed figure is still in the CONTEXT.
    expect(json.allowedNumbers).toEqual(['£60']);
    for (const n of ['£230', '£32', '£60']) expect(JSON.stringify(json), n).toContain(`"${n}"`);
    expect(json.recent).toEqual(ctx.recent);
    // The phone number is never sent.
    expect(system).not.toContain('+447700900123');
  });

  it('classify asks for JSON', async () => {
    const { fn, calls } = fakeFetch(() => okResponse(geminiBody('{"intent":{"type":"week_status"},"confidence":0.9}')));
    // Temperature goes only to the 2.5 and 3.1 families (gemini.ts geminiTemperatureFor).
    const llm = createGeminiClient({ apiKey: KEY, model: 'gemini-3.1-flash-lite', fetchImpl: fn });
    await llm.classify('how is it going', ctx);
    expect(calls[0].body.generationConfig.responseMimeType).toBe('application/json');
    expect(calls[0].body.generationConfig.temperature).toBe(0.3);
  });

  it('uses the model it is given', async () => {
    const { fn, calls } = fakeFetch(() => okResponse(geminiBody('hi')));
    await createGeminiClient({ apiKey: KEY, model: 'gemini-3-test', fetchImpl: fn }).reply('x', ctx);
    expect(calls[0].url).toContain('/models/gemini-3-test:generateContent');
  });
});

describe('gemini client: parsing', () => {
  it('classify parses a valid intent', async () => {
    const { fn } = fakeFetch(() => okResponse(geminiBody('{"intent":{"type":"log_spend","amount":1200,"label":"lunch","category":"Food"},"confidence":0.92}')));
    const r = await createGeminiClient({ apiKey: KEY, model: 'm', fetchImpl: fn }).classify('lunch was twelve quid', ctx);
    expect(r).toEqual({ intent: { type: 'log_spend', amount: 1200, label: 'lunch', category: 'Food' }, confidence: 0.92, source: 'llm' });
  });

  it('tolerates code fences, nulls and a bare intent', () => {
    expect(parseClassification('```json\n{"intent":{"type":"spend_today"},"confidence":0.8}\n```')?.intent.type).toBe('spend_today');
    expect(parseClassification('{"intent":{"type":"set_goal","name":"Holiday","target":null,"targetDate":null},"confidence":0.7}')?.intent)
      .toEqual({ type: 'set_goal', name: 'Holiday', target: undefined, targetDate: undefined });
    const bare = parseClassification('{"type":"help"}');
    expect(bare).toMatchObject({ intent: { type: 'help' }, source: 'llm' });
  });

  it('bad JSON gives null', async () => {
    const { fn } = fakeFetch(() => okResponse(geminiBody('Sure! Here is some text, not JSON')));
    const llm = createGeminiClient({ apiKey: KEY, model: 'm', fetchImpl: fn });
    expect(await llm.classify('x', ctx)).toBeNull();
  });

  it('zod rejects bad intents', () => {
    expect(parseClassification('{"intent":{"type":"transfer_money","amount":100},"confidence":0.9}')).toBeNull();
    expect(parseClassification('{"intent":{"type":"log_spend","amount":-500},"confidence":0.9}')).toBeNull();
    expect(parseClassification('{"intent":{"type":"log_spend","amount":12.5},"confidence":0.9}')).toBeNull();
    expect(parseClassification('{"intent":{"type":"log_spend"},"confidence":0.9}')).toBeNull();
    expect(parseClassification('{"intent":{"type":"set_goal","targetDate":"March"},"confidence":0.9}')).toBeNull();
    expect(parseClassification('{"intent":{"type":"log_spend","amount":100,"category":"Crypto"},"confidence":0.9}')).toBeNull();
    expect(parseClassification('{"intent":{"type":"spend_today"},"confidence":3}')).toBeNull();
    expect(parseClassification('[]')).toBeNull();
    expect(parseClassification('null')).toBeNull();
  });

  it('parseIntent validates the same way', () => {
    expect(parseIntent({ type: 'daily_on' })).toEqual({ type: 'daily_on' });
    expect(parseIntent({ type: 'goal_add_money', amount: 2000, goalName: 'Holiday' })).toEqual({ type: 'goal_add_money', amount: 2000, goalName: 'Holiday' });
    expect(parseIntent({ type: 'goal_add_money' })).toBeNull();
    expect(parseIntent('spend_today')).toBeNull();
  });

  it('a reply with no text gives null', async () => {
    const { fn } = fakeFetch(() => okResponse({ candidates: [{ content: { parts: [] } }] }));
    expect(await createGeminiClient({ apiKey: KEY, model: 'm', fetchImpl: fn }).reply('x', ctx)).toBeNull();
    const none = fakeFetch(() => okResponse({}));
    expect(await createGeminiClient({ apiKey: KEY, model: 'm', fetchImpl: none.fn }).reply('x', ctx)).toBeNull();
  });
});

describe('gemini client: failures give null', () => {
  it('times out', async () => {
    const { fn } = fakeFetch((seen) => new Promise<Response>((_resolve, reject) => {
      (seen.init.signal as AbortSignal).addEventListener('abort', () => reject(new Error('aborted')));
    }));
    const llm = createGeminiClient({ apiKey: KEY, model: 'm', fetchImpl: fn, timeoutMs: 30 });
    expect(await llm.reply('x', ctx)).toBeNull();
    expect(await llm.classify('x', ctx)).toBeNull();
  });

  it('times out even when the fetch ignores the abort signal', async () => {
    const { fn } = fakeFetch(() => new Promise<Response>(() => { /* never settles */ }));
    const llm = createGeminiClient({ apiKey: KEY, model: 'm', fetchImpl: fn, timeoutMs: 30 });
    expect(await llm.reply('x', ctx)).toBeNull();
  });

  it('a network error gives null', async () => {
    const { fn } = fakeFetch(() => { throw new Error('socket hang up'); });
    expect(await createGeminiClient({ apiKey: KEY, model: 'm', fetchImpl: fn }).reply('x', ctx)).toBeNull();
  });

  it('a non-2xx response gives null', async () => {
    const { fn } = fakeFetch(() => new Response('{"error":{"message":"quota"}}', { status: 429 }));
    const llm = createGeminiClient({ apiKey: KEY, model: 'm', fetchImpl: fn });
    expect(await llm.reply('x', ctx)).toBeNull();
    expect(await llm.classify('x', ctx)).toBeNull();
  });

  it('a body that is not JSON gives null', async () => {
    const { fn } = fakeFetch(() => new Response('<html>oops</html>', { status: 200 }));
    expect(await createGeminiClient({ apiKey: KEY, model: 'm', fetchImpl: fn }).reply('x', ctx)).toBeNull();
  });

  it('never uses the global fetch in tests', async () => {
    // The default fetch throws in tests; the client turns that into null rather than crashing.
    const llm = createGeminiClient({ apiKey: KEY, model: 'm' });
    expect(await llm.reply('x', ctx)).toBeNull();
  });
});

describe('createLlm and FakeLlm', () => {
  it('is null without a key', () => {
    expect(createLlm({})).toBeNull();
    expect(createLlm({ GEMINI_API_KEY: '   ' })).toBeNull();
  });

  it('builds a client with GEMINI_MODEL or the default model', async () => {
    const a = fakeFetch(() => okResponse(geminiBody('hi')));
    await createLlm({ GEMINI_API_KEY: KEY }, a.fn)?.reply('x', ctx);
    expect(a.calls[0].url).toContain('/models/gemini-3.1-flash-lite:generateContent');
    const b = fakeFetch(() => okResponse(geminiBody('hi')));
    await createLlm({ GEMINI_API_KEY: KEY, GEMINI_MODEL: 'gemini-other' }, b.fn)?.reply('x', ctx);
    expect(b.calls[0].url).toContain('/models/gemini-other:generateContent');
  });

  it('FakeLlm returns what it is scripted with and records calls', async () => {
    const llm = new FakeLlm({
      classify: { intent: { type: 'help' }, confidence: 0.8, source: 'llm' },
      reply: (text) => `echo ${text}`,
    });
    expect(await llm.classify('a', ctx)).toMatchObject({ intent: { type: 'help' } });
    expect(await llm.reply('b', ctx)).toBe('echo b');
    expect(llm.classifyCalls).toHaveLength(1);
    expect(llm.replyCalls[0].text).toBe('b');
    expect(await new FakeLlm().reply('x', ctx)).toBeNull();
    expect(await new FakeLlm().classify('x', ctx)).toBeNull();
  });
});
