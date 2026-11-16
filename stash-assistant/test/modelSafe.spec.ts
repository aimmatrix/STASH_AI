// Security run S2.2 (P1, P2): the model payload audit. One choke point (src/brain/modelSafe.ts assertModelSafe) that every adapter calls:
// Stash token links, secrets, sort codes in every form and card numbers never reach a provider; ordinary amounts, dates and times do.
// Mocked transports only.
import { afterEach, describe, expect, it } from 'vitest';
import { createClaudeClient } from '../src/brain/claude';
import { createGeminiClient } from '../src/brain/gemini';
import { createOpenAiClient } from '../src/brain/openai';
import { XAI_URL } from '../src/brain/llm';
import { ModelSafeError, assertModelSafe, modelSafeText, setModelSafeObserver, setModelSafeStrict, type ModelPayload } from '../src/brain/modelSafe';
import { LINK_STAND_IN, maskForModel, maskSortCodes, maskStashLinks } from '../src/brain/prompt';
import type { ChatContext } from '../src/types';

afterEach(() => { setModelSafeStrict(false); setModelSafeObserver(null); });

const TOKEN = 'Q7f_kZ2m-Rx9bT4wLp0aVc'; // 22 url-safe characters, as identity.ts makes them
const SORT_FORMS = ['12.34.56', '12 34 56', '12-34-56', '12.34-56'];

describe('S2.2 sort codes and card numbers are masked in every form', () => {
  for (const form of SORT_FORMS) {
    it(`sort code ${form}`, () => {
      for (const kind of ['chat', 'json'] as const) expect(modelSafeText(`my sort code is ${form}`, kind)).not.toContain(form);
      expect(maskForModel(`my sort code is ${form}`)).not.toContain(form);
    });
  }
  it('sort code 123456 in an account-like context', () => {
    expect(modelSafeText('sort code 123456 please', 'chat')).not.toContain('123456');
    expect(maskForModel('sort code 123456 please')).not.toContain('123456');
  });
  it('a card number in groups of four (spaces or dashes) and as one run', () => {
    for (const card of ['4929 1234 5678 9012', '4929-1234-5678-9012', '4929123456789012']) {
      for (const kind of ['chat', 'json', 'categorise'] as const) expect(modelSafeText(`card ${card} ok`, kind).replace(/\D/g, '')).not.toContain('49291234');
      expect(maskForModel(`card ${card} ok`).replace(/\D/g, '')).not.toContain('49291234');
    }
  });
  it('a dotted date is masked in a MODEL payload only (fail-safe), and maskSortCodes leaves a dash-only or longer form to maskAccountLike', () => {
    expect(maskSortCodes('on 16.11.26')).toBe('on [number]');
    expect(maskSortCodes('on 16.11.2026')).toBe('on 16.11.2026');
    expect(maskSortCodes('code 12-34-56')).toBe('code 12-34-56');
  });
});

describe('S2.2 ordinary text is unchanged', () => {
  const ORDINARY = [
    'spent £12.50 on lunch', '£3.20 coffee', 'it was 12.50', 'I earn £1,234.56 a month', '₦150,000 rent', 'on 2026-11-16 at 18:30',
    'lunch at 12.30 on 16 Nov', 'can I afford a £60 jacket this week?', 'I want to save £400 for a holiday by March', 'paid Jay £20',
    'see https://www.argos.co.uk/product/9520103 for the air fryer',
  ];
  for (const text of ORDINARY) {
    it(text, () => {
      if (!text.includes('http')) {
        expect(modelSafeText(text, 'chat')).toBe(text);
        expect(maskForModel(text)).toBe(text);
      }
      expect(modelSafeText(text, 'json')).toBe(text);
    });
  }
  it('a product page address with digits and a slug is never altered in a search (json) payload', () => {
    const t = 'https://www.currys.co.uk/products/ninja-af100uk-air-fryer-10215678.html and https://www.amazon.co.uk/dp/B0BDJ4F8Z8';
    expect(modelSafeText(t, 'json')).toBe(t);
  });
});

describe('S2.2 Stash token links (the S1.2 sweep leak 2)', () => {
  const LINKS = [
    `https://stash.test/link/${TOKEN}`, `https://stash.test/relink/${TOKEN}`, `https://stash.test/pay/${TOKEN}`,
    `https://stash.test/billing/${TOKEN}`, `https://stash.test/verify/${TOKEN}`, `stash.test/link/${TOKEN}`, `link/${TOKEN}`,
    `HTTPS://STASH.TEST/LINK/${TOKEN}`,
  ];
  for (const link of LINKS) {
    it(link.replace(TOKEN, '<token>'), () => {
      for (const kind of ['chat', 'json', 'categorise', 'vision'] as const) expect(modelSafeText(`Tap here: ${link}`, kind)).not.toContain(TOKEN);
      expect(maskForModel(`Tap here: ${link}`)).not.toContain(TOKEN);
    });
  }
  it('split links keep their own stand-in', () => {
    expect(maskStashLinks(`https://stash.test/s/${TOKEN}`)).toBe('[split link]');
  });
  it('any address on PUBLIC_BASE_URL is masked, whatever its path', () => {
    const env = { PUBLIC_BASE_URL: 'https://assistant.example.org/' };
    expect(maskStashLinks('go to https://assistant.example.org/anything/new?x=1 now', { env })).toBe(`go to ${LINK_STAND_IN} now`);
    expect(maskStashLinks('go to https://other.example.org/anything now', { env })).toBe('go to https://other.example.org/anything now');
  });
  it('in chat, an address carrying a random token anywhere (a new page, a query) is masked; a product slug is not', () => {
    expect(modelSafeText(`https://x.example/new-page/${TOKEN}`, 'chat')).toBe(LINK_STAND_IN);
    expect(modelSafeText(`https://x.example/p?token=${TOKEN}`, 'chat')).toBe(LINK_STAND_IN);
    expect(modelSafeText('https://shop.example/apple-iphone-15-pro-max-256gb', 'chat')).toBe('https://shop.example/apple-iphone-15-pro-max-256gb');
  });
});

describe('S2.2 secrets typed in chat never reach a model', () => {
  const SECRETS: [string, string][] = [
    ['my pin is 4821', '4821'], ['PIN: 0937', '0937'], ['cvv 517', '517'], ['the 3 digits on the back are 902', '902'],
    ['my password is Tr0ub4dor&3', 'Tr0ub4dor&3'], ["memorable word: fluffybunny", 'fluffybunny'],
    ['the code they sent me is 552901', '552901'], ['OTP 7391', '7391'], ['verification code: 123 456', '123 456'],
    ['card 4929 1234 5678 9012 exp 09/28 cvv 517', '09/28'],
    // Review round 1: code first, password forms, card and CVV formats.
    ['4821 is your Monzo code', '4821'], ['48210 is your one-time passcode for Barclays', '48210'],
    ['Barclays: 552901 is your one time passcode', '552901'], ['my password is the name of my dog Rex1', 'Rex1'],
    ['my password is my birthday 010190', '010190'], ['password hunter2', 'hunter2'], ['username sam99 password Hunter22', 'Hunter22'],
    ['username sam99 password Hunter22', 'sam99'], ['4929.1234.5678.9012 exp 12/27', '4929.1234.5678.9012'],
    ['4929  1234  5678  9012', '4929  1234  5678  9012'], ['4929-1234 5678-9012', '4929-1234 5678-9012'],
    ['the 3 numbers on the back are 517', '517'], ['my pin is 4821, spent £14 on lunch', '4821'],
  ];
  for (const [text, value] of SECRETS) {
    it(text, () => {
      for (const kind of ['chat', 'json'] as const) expect(modelSafeText(text, kind)).not.toContain(value);
      expect(maskForModel(text)).not.toContain(value);
    });
  }
});

describe('S2.2 review round 1: a spend keeps its amount on the way to a model', () => {
  for (const text of ['got the dress code wrong, spent 1450 on a suit', 'access code for the gym cost 3000 a year', 'pin money 200', 'my password is wrong']) {
    it(text, () => {
      expect(modelSafeText(text, 'chat')).toBe(text);
      expect(maskForModel(text)).toBe(text);
    });
  }
});

describe('S2.2 the choke point: assertModelSafe', () => {
  it('a bank-details message in a chat user turn is replaced whole', () => {
    const out = assertModelSafe({ kind: 'chat', system: 'S', user: 'my bank details are 40-11-62 51627384 Rosalind Featherstonehaugh' });
    expect(out.user).toBe('[bank details]');
  });
  it('image parts are left as they are; text parts are masked', () => {
    const parts = [{ inlineData: { mimeType: 'image/jpeg', data: 'AAAA' } }, { text: `see https://stash.test/link/${TOKEN}` }];
    const out = assertModelSafe({ kind: 'vision', system: 'S', user: parts });
    expect(out.user[0]).toEqual(parts[0]);
    expect(JSON.stringify(out.user)).not.toContain(TOKEN);
  });
  it('strict mode (tests) throws on anything it had to change, and never puts the text in the error', () => {
    setModelSafeStrict(true);
    expect(() => assertModelSafe({ kind: 'chat', system: `link https://stash.test/link/${TOKEN}`, user: 'hi' })).toThrow(ModelSafeError);
    try { assertModelSafe({ kind: 'json', system: 'S', user: 'my pin is 4821' }); } catch (e) { expect(String(e)).not.toContain('4821'); }
    expect(() => assertModelSafe({ kind: 'chat', system: 'S', user: 'spent £12 on lunch' })).not.toThrow();
  });
});

// ---- every adapter goes through the choke point (the brief's "one function the test can wrap") -------------------------------------
const ctx: ChatContext = {
  profile: {
    userId: 'u_1', name: 'Sam', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z',
  },
  week: {
    weekStart: '2026-11-09', weekEnd: '2026-11-15', incomeWeekly: 49385, obligationsWeekly: 23884, goalsWeekly: 0, buffer: 2469,
    budget: 23000, available: 23000, prorated: false, countFrom: '2026-11-09', notCounted: [],
    billsThisWeek: [], tight: false, shortfall: false,
  },
  day: {
    date: '2026-11-09', spentBeforeToday: 0, spentToday: 1200, allowanceToday: 3200, remainingWeek: 21800,
    daysLeftIncludingToday: 7, overToday: false, overWeek: false,
  },
  goals: [],
  allowedNumbers: ['£230'],
  recent: [
    { from: 'stash', text: `Add a bank here: https://stash.test/link/${TOKEN}` },
    { from: 'user', text: 'my sort code is 40.11.62 and my pin is 4821' },
  ],
};

function transport() {
  const bodies: string[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    bodies.push(String(init?.body ?? (input instanceof Request ? await input.text() : '')));
    const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } });
    const json = '{"ok":true}';
    if (url.includes('anthropic')) {
      return ok({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', stop_sequence: null, content: [{ type: 'text', text: json }], usage: { input_tokens: 1, output_tokens: 1 } });
    }
    if (url.includes('generativelanguage')) return ok({ candidates: [{ content: { parts: [{ text: json }] } }] });
    return ok({ choices: [{ message: { content: json }, finish_reason: 'stop' }] });
  }) as typeof fetch;
  return { fn, bodies };
}

const UNSAFE = ['40.11.62', '4821', TOKEN, '4929 1234 5678 9012', 'Tr0ub4dor&3'];

describe('S2.2 every adapter sends only what assertModelSafe let through', () => {
  const ADAPTERS = {
    openai: (fetchImpl: typeof fetch) => createOpenAiClient({ apiKey: 'k', model: 'gpt-4o-mini', fetchImpl }),
    xai: (fetchImpl: typeof fetch) => createOpenAiClient({ apiKey: 'k', model: 'grok', endpoint: XAI_URL, fetchImpl }),
    gemini: (fetchImpl: typeof fetch) => createGeminiClient({ apiKey: 'k', model: 'gemini-2.5-flash', fetchImpl }),
    claude: (fetchImpl: typeof fetch) => createClaudeClient({ apiKey: 'k', model: 'claude-opus-5-5', fetchImpl }),
  };
  for (const [name, make] of Object.entries(ADAPTERS)) {
    it(`${name}: classify, reply and structured carry no token, sort code, PIN, card or password, and every request is seen once`, async () => {
      const t = transport();
      const seen: ModelPayload[] = [];
      setModelSafeObserver((p) => seen.push(p));
      const client = make(t.fn);
      await client.classify('my card is 4929 1234 5678 9012', ctx);
      await client.reply('my password is Tr0ub4dor&3', ctx);
      // structured is given RAW text on purpose (no caller masking): only the choke point stands between it and the provider.
      await client.structured!('Reply with JSON.', `pin 4821, sort code 40.11.62, https://stash.test/pay/${TOKEN}`);
      expect(t.bodies).toHaveLength(3);
      expect(seen).toHaveLength(3);
      for (const body of t.bodies) for (const u of UNSAFE) expect(body).not.toContain(u);
    });
    it(`${name}: in strict mode an unsafe payload is never sent (null answer, no request)`, async () => {
      const t = transport();
      setModelSafeStrict(true);
      const client = make(t.fn);
      expect(await client.structured!('Reply with JSON.', 'my pin is 4821')).toBeNull();
      expect(t.bodies).toEqual([]);
    });
  }
});
