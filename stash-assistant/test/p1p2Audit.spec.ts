// P1/P2 audit (16 Nov 2026): what leaves the server for a model provider, a log, or the person's own record. Each block below was a
// failing test against the S1-S7 base before its fix. Demo persona Sam, Monday 9 Nov 2026 at noon London. Mocked transports only.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { FakeLlm, createLlm } from '../src/brain/llm';
import { classifySecret, looksLikeSecret, maskSecrets } from '../src/brain/secretTurn';
import { redactLine } from '../src/log';
import { SECRET_INBOX_PLACEHOLDER, SECRET_REPLY } from '../src/copy/security';
import { signUp } from './support/signUp';
import type { ChatContext, Deps, OutboundMessage } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

async function world(env: Record<string, string> = {}, llm = new FakeLlm({ classify: null, reply: null, structured: null }), name = 'Sam') {
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = {
    store, clock, llm, send: createRecordingSender(store, clock), baseUrl: 'https://stash.example', log: () => {}, guardLog: () => {},
  };
  const { userId } = await signUp(deps, { name, phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-09', '12:00').toISOString());
  const say = (text: string): Promise<OutboundMessage[]> => handleInbound(deps, { userId, text, channel: 'simulator' });
  return { store, userId, say, llm, s: () => store.require(userId) };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 1: a secret-word match swallowed a real spend's amount (SPEND_FIRST). 'security code for the alarm cost 3000' read as a CVV
// statement (the strong 'security code' word, then the next 3-4 digits), so the amount was masked, the fixed secret line was sent and
// the spend lost its figure.
// ---------------------------------------------------------------------------------------------------------------------------------
const AMOUNT_AFTER_SPEND_WORD = [
  'security code for the alarm cost 3000',
  'verification code fee 1500 paid',
  'security number plates cost 4500',
];

describe('P1/P2 audit: a number after a spend word is the amount, not a secret', () => {
  for (const text of AMOUNT_AFTER_SPEND_WORD) {
    it(`"${text}" is not a secret and is never masked`, () => {
      expect(classifySecret(text)).toBe('none');
      expect(maskSecrets(text)).toBe(text);
    });
    it(`"${text}": SECRET_GUARD_ENABLED=1 gives exactly the replies and record of the guard off`, async () => {
      const off = await world({ SECRET_GUARD_ENABLED: "0" });
      const on = await world({ SECRET_GUARD_ENABLED: '1' });
      const a = (await off.say(text)).map((m) => m.text);
      const b = (await on.say(text)).map((m) => m.text);
      expect(b).not.toContain(SECRET_REPLY);
      expect(b).toEqual(a);
      expect(on.s().inbox[on.s().inbox.length - 1].text).toBe(text);
      expect(on.s().txns.length).toBe(off.s().txns.length);
    });
  }

  it('the real secrets beside them are still secrets', () => {
    for (const text of ['my security code is 517', 'verification code 552901', 'the cvv on the back is 517','security code 789, spent £5 on lunch']) {
      expect(looksLikeSecret(text), text).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 2: sign-in secrets the detector missed (so with the guard on they were kept in the inbox, and with it off sent to a model).
// ---------------------------------------------------------------------------------------------------------------------------------
const MISSED: [text: string, value: string][] = [
  ['pw is Fluffy1', 'Fluffy1'],
  ['my pw: Hunter22', 'Hunter22'],
  ["my mother's maiden name is Featherstone", 'Featherstone'],
  ['security answer is rover', 'rover'],
  ['secret word is banana', 'banana'],
  ['Use 552901 to log in to Barclays', '552901'],
  ['use code 4821 to verify your payment', '4821'],
];

describe('P1/P2 audit: short-form passwords, security answers and "use NNNN to log in" texts', () => {
  for (const [text, value] of MISSED) {
    it(`secret: ${text}`, () => {
      expect(looksLikeSecret(text)).toBe(true);
      const out = maskSecrets(text);
      expect(out).not.toContain(value);
      expect(out).toContain('[secret]');
    });
  }

  it('SECRET_GUARD_ENABLED=1: each is the placeholder in the inbox and gets the one line', async () => {
    for (const [text, value] of MISSED) {
      const w = await world({ SECRET_GUARD_ENABLED: '1' });
      const out = await w.say(text);
      expect(out.map((m) => m.text), text).toEqual([SECRET_REPLY]);
      expect(w.s().inbox[w.s().inbox.length - 1].text).toBe(SECRET_INBOX_PLACEHOLDER);
      expect(JSON.stringify({ inbox: w.s().inbox, memories: w.s().memories }), text).not.toContain(value);
    }
  });

  it('still not secrets: talk about a password, and money words', () => {
    for (const text of ['the pw reset link did not work', 'my pw is wrong', 'use 2000 to pay the rent', 'I paid 1500 rent', 'spent £12 on lunch']) {
      expect(looksLikeSecret(text), text).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 3: the open-chat shopping check (router.ts shopTurn, OPEN_CHAT_ENABLED=1 + SEARCH_ENABLED=1) sent the person's message to the
// model with only emails and long digit runs taken out. Every other model call replaces the names on owe notes and bank payees with
// 'someone' and the full name with the first name (context.ts namesToRedact, OWE_NAMES_TO_MODEL = false), and masks random-token links.
// ---------------------------------------------------------------------------------------------------------------------------------
describe('P1/P2 audit: the shopping check sends the message masked like every other chat turn', () => {
  for (const [text, name] of [
    ['I need a present for Jayden, around £40', /Jayden/i], // the friend on an open owe note
    ['I need a present for Sam Featherstonehaugh, around £40', /Featherstonehaugh/i], // the person's own surname
  ] as const) {
    it(`"${text}": the name never reaches the structured call`, async () => {
      const llm = new FakeLlm({ classify: null, reply: null, structured: { shop: false, item: '', min: null, max: null } });
      const w = await world({ OPEN_CHAT_ENABLED: '1', SEARCH_ENABLED: '1' }, llm, 'Sam Featherstonehaugh');
      const st = w.s();
      st.owes = [{
        id: 'o1', name: 'Jayden', amountMinor: 2000, currency: 'GBP', createdDay: '2026-11-08', createdAt: '2026-11-08T10:00:00.000Z', status: 'open',
      }];
      w.store.put(st);
      await w.say(text);
      expect(llm.structuredCalls.length).toBe(1);
      const sent = llm.structuredCalls[0].user;
      expect(sent).not.toMatch(name);
      expect(sent).toContain('£40'); // the figure the reading needs is kept
      expect(llm.structuredCalls[0].system).not.toMatch(name);
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 4: the log redaction (the last line of defence for every server log line) masked only '/link/' and '/pay/' tokens, while
// log.ts promises no "link / pay / re-link token" in a log. '/relink/<token>', '/billing/<token>', '/verify/<token>' and a split page
// '/s/<token>' went through whole.
// ---------------------------------------------------------------------------------------------------------------------------------
describe('P1/P2 audit: every Stash token path is masked in a log line', () => {
  const token = 'Zq8xT2mB4nW6pK1rV3sY5a';
  for (const path of ['link', 'pay', 'relink', 're-link', 'billing', 'verify', 'passkey', 'export', 'connect', 's']) {
    it(`/${path}/<token>`, () => {
      const line = redactLine(`link failed for https://stash.example/${path}/${token}/ABCD`);
      expect(line).not.toContain(token);
    });
  }
  it('ordinary words stay', () => {
    expect(redactLine('scheduler tick failed: TypeError')).toBe('scheduler tick failed: TypeError');
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 5: the per-request "do not store" control each provider documents for the endpoint we call, sent with PROVIDER_GUARD=1.
//  - Gemini generateContent: `store` (request body, boolean; "takes precedence over the project-level logging config"). Since 26 Oct
//    2026 a new paid-tier project stores requests by default for 55 days (ai.google.dev/api/generate-content, .../docs/logs-datasets).
//  - OpenAI /v1/chat/completions: `store` (boolean, documented default false; platform reference "Create chat completion").
//  - xAI /v1/chat/completions (legacy, stateless): no such field documented, so nothing is added (an unknown field could be refused).
// Guard off: the OpenAI and xAI bodies are exactly as before; Gemini sends store: false on every request regardless (19 Nov 2026).
// ---------------------------------------------------------------------------------------------------------------------------------
const ctx: ChatContext = {
  profile: {
    userId: 'u_1', name: 'Sam', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z',
  },
  week: {
    weekStart: '2026-11-09', weekEnd: '2026-11-15', incomeWeekly: 49385, obligationsWeekly: 23884, goalsWeekly: 0, buffer: 2469,
    budget: 23000, available: 23000, prorated: false, countFrom: '2026-11-09', notCounted: [], billsThisWeek: [], tight: false, shortfall: false,
  },
  day: {
    date: '2026-11-09', spentBeforeToday: 0, spentToday: 1200, allowanceToday: 3200, remainingWeek: 21800, daysLeftIncludingToday: 7,
    overToday: false, overWeek: false,
  },
  goals: [],
  allowedNumbers: ['£230'],
  recent: [],
};

function bodies() {
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    sent.push({ url, body: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown> });
    const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } });
    if (url.includes('generativelanguage')) return ok({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] });
    return ok({ choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] });
  }) as typeof fetch;
  return { fn, sent };
}

async function oneReply(env: Record<string, string>) {
  const t = bodies();
  const llm = createLlm(env, t.fn, () => {});
  await llm!.reply('is it worth getting a coffee machine', ctx);
  await llm!.structured?.('Reply with JSON.', 'air fryer');
  return t.sent;
}

describe('P1/P2 audit: provider "do not store" controls (PROVIDER_GUARD=1; Gemini always)', () => {
  it('Gemini: store false on every request with the guard on', async () => {
    const sent = await oneReply({ GEMINI_API_KEY: 'gem-key-audit-0001', PROVIDER_GUARD: '1', CONFIRMED_PROVIDERS: 'gemini' });
    expect(sent.length).toBe(2);
    for (const s of sent) expect(s.body.store).toBe(false);
  });

  it('OpenAI: store false on every request with the guard on', async () => {
    const sent = await oneReply({ OPENAI_API_KEY: 'sk-audit-0003', PROVIDER_GUARD: '1', CONFIRMED_PROVIDERS: 'openai' });
    expect(sent.length).toBe(2);
    for (const s of sent) expect(s.body.store).toBe(false);
  });

  it('xAI: no store field (not documented for its chat completions endpoint)', async () => {
    const sent = await oneReply({ XAI_API_KEY: 'xai-key-audit-0002', PROVIDER_GUARD: '1', CONFIRMED_PROVIDERS: 'xai' });
    expect(sent.length).toBe(2);
    for (const s of sent) expect('store' in s.body).toBe(false);
  });

  it('guard off: OpenAI and xAI carry no store field (the base bodies)', async () => {
    const envs: Record<string, string>[] = [{ OPENAI_API_KEY: 'sk-audit-0003' }, { XAI_API_KEY: 'xai-key-audit-0002' }];
    for (const env of envs) {
      for (const s of await oneReply(env)) expect('store' in s.body).toBe(false);
    }
  });

  // Gemini move (19 Nov 2026): personal money data and receipt photos, so every Gemini request opts out of request logging, guard or not.
  it('guard off: Gemini still sends store false on every request', async () => {
    const sent = await oneReply({ GEMINI_API_KEY: 'gem-key-audit-0001' });
    expect(sent.length).toBe(2);
    for (const s of sent) expect(s.body.store).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Finding 6: with SECRET_GUARD_ENABLED=1 the raw secret was still written to the store once (transport/outbox.ts recordInbound saved the
// message, and emitted it, before secretTurn replaced it). "Never save it" means not even for one write.
// ---------------------------------------------------------------------------------------------------------------------------------
describe('P1/P2 audit: a secret typed in chat is never written to the store or emitted, not even once', () => {
  const spy = (w: Awaited<ReturnType<typeof world>>) => {
    const seen: string[] = [];
    const put = w.store.put.bind(w.store);
    w.store.put = (state) => { seen.push(JSON.stringify(state.inbox)); return put(state); };
    const emit = w.store.emit.bind(w.store);
    w.store.emit = (event) => { seen.push(JSON.stringify(event)); return emit(event); };
    return seen;
  };

  it('SECRET_GUARD_ENABLED=1: "my pin is 4821" reaches no put and no event', async () => {
    const w = await world({ SECRET_GUARD_ENABLED: '1' });
    const seen = spy(w);
    const out = (await w.say('my pin is 4821')).map((m) => m.text);
    expect(out).toEqual([SECRET_REPLY]);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.join('\n')).not.toContain('4821');
    expect(w.s().inbox[w.s().inbox.length - 1].text).toBe(SECRET_INBOX_PLACEHOLDER);
  });

  it('SECRET_GUARD_ENABLED=1: a secret beside a spend keeps the masked text from the first write, and the spend is still logged', async () => {
    const off = await world({ SECRET_GUARD_ENABLED: "0" });
    const w = await world({ SECRET_GUARD_ENABLED: '1' });
    const before = w.s().txns.length;
    const seen = spy(w);
    const text = 'my pin is 4821, spent £5 on lunch';
    await off.say(text);
    const out = (await w.say(text)).map((m) => m.text);
    expect(out).toContain(SECRET_REPLY);
    expect(seen.join('\n')).not.toContain('4821');
    expect(w.s().inbox[w.s().inbox.length - 1].text).toBe(maskSecrets(text));
    expect(w.s().txns.length - before).toBe(off.s().txns.length - before);
  });

  it('the same secret sent twice is the placeholder both times, with one line each', async () => {
    const w = await world({ SECRET_GUARD_ENABLED: '1' });
    expect((await w.say('my pin is 4821')).map((m) => m.text)).toEqual([SECRET_REPLY]);
    expect((await w.say('my pin is 4821')).map((m) => m.text)).toEqual([SECRET_REPLY]);
    expect(w.s().inbox.slice(-2).map((m) => m.text)).toEqual([SECRET_INBOX_PLACEHOLDER, SECRET_INBOX_PLACEHOLDER]);
  });

  it('guard off: the message is recorded exactly as sent (the base behaviour)', async () => {
    const w = await world({ SECRET_GUARD_ENABLED: '0' }); // hardening C23: on by default, so off is now '0'
    await w.say('my pin is 4821');
    expect(w.s().inbox[w.s().inbox.length - 1].text).toBe('my pin is 4821');
  });
});
