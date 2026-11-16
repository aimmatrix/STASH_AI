// Security run S2.2 (P1, P3): a secret typed in chat (card number, CVV, PIN, password, one-time code) is never saved, never sent to a
// model and never logged. SECRET_GUARD_ENABLED=1: the inbox keeps a placeholder, the person gets the one fixed line (S6.2), and no rule,
// flow or model reads the message. Unset: the base behaviour. Demo persona Sam, Monday 9 Nov 2026 at noon London.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { FakeLlm } from '../src/brain/llm';
import { looksLikeSecret, maskSecrets } from '../src/brain/secretTurn';
import { SECRET_INBOX_PLACEHOLDER, SECRET_REPLY } from '../src/copy/security';
import { signUp } from './support/signUp';
import type { Deps, OutboundMessage } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

const SECRETS: [text: string, value: string][] = [
  ['my card number is 4929 1234 5678 9012', '4929 1234 5678 9012'],
  ['4929-1234-5678-9012 exp 09/28 cvv 517', '4929-1234-5678-9012'],
  ['card 4929123456789012', '4929123456789012'],
  ['my pin is 4821', '4821'],
  ['PIN number: 093', '093'],
  ['cvv 517', '517'],
  ['my password is Tr0ub4dor&3', 'Tr0ub4dor&3'],
  ["my banking passcode's 902211", '902211'],
  ['the code they sent me is 552901', '552901'],
  ['my one time passcode is 7391 02', '7391 02'],
  ['OTP: 664210', '664210'],
];

/** Ordinary messages that must stay ordinary (including the payee flow's own details: payeeTurn.ts reads those). */
const NOT_SECRETS = [
  'spent £12 on lunch', '£3.20 coffee', 'I want to save £400 for a holiday by March', 'can I afford a £60 jacket this week?',
  'my bank details are 40-11-62 51627384 Rosalind Featherstonehaugh', 'my sort code is 40-11-62', '40116251627384',
  'my number is 07700 900123', 'my postcode is SW1A 1AA', 'I forgot my password', 'my password is wrong', 'pin it for me',
  'the code works', '1', '2', 'paid Jay £20', 'meeting at 12.30 on 16.11.26', 'I got 4821 points',
];

describe('S2.2 looksLikeSecret', () => {
  for (const [text] of SECRETS) it(`secret: ${text}`, () => expect(looksLikeSecret(text)).toBe(true));
  for (const text of NOT_SECRETS) it(`not a secret: ${text}`, () => expect(looksLikeSecret(text)).toBe(false));

  it('a bare 6-digit code is a secret only right after a turn about a code (a sort code question is not one)', () => {
    expect(looksLikeSecret('552901')).toBe(false);
    expect(looksLikeSecret('552901', ['my bank just texted me a code'])).toBe(true);
    expect(looksLikeSecret('552 901', ['Enter the one-time passcode we sent'])).toBe(true);
    expect(looksLikeSecret('401162', ["What's your sort code and account number?"])).toBe(false);
    expect(looksLikeSecret('4821', ['spent £12 on lunch', 'Logged £12 on lunch.'])).toBe(false);
  });

  it('maskSecrets keeps the words and drops each value', () => {
    for (const [text, value] of SECRETS) {
      const out = maskSecrets(text);
      expect(out, text).not.toContain(value);
      expect(out, text).toContain('[secret]');
    }
    for (const text of NOT_SECRETS.filter((t) => !/\d{2}[.-]\d{2}[.-]\d{2}/.test(t))) expect(maskSecrets(text)).toBe(text);
  });
});

async function world(flag: string | null) {
  vi.unstubAllEnvs();
  if (flag !== null) vi.stubEnv('SECRET_GUARD_ENABLED', flag);
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const logLines: string[] = [];
  const llm = new FakeLlm({ classify: null, reply: null, structured: null });
  const deps: Deps = {
    store, clock, llm, send: createRecordingSender(store, clock), baseUrl: 'https://stash.example',
    log: (l) => { logLines.push(l); }, guardLog: () => {},
  };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-09', '12:00').toISOString());
  const say = (text: string): Promise<OutboundMessage[]> => handleInbound(deps, { userId, text, channel: 'simulator' });
  return { store, userId, say, llm, logLines, s: () => store.require(userId) };
}

describe('S2.2 SECRET_GUARD_ENABLED=1: never saved, never sent to a model, never logged', () => {
  for (const [text, value] of SECRETS) {
    it(text, async () => {
      const w = await world('1');
      const out = await w.say(text);
      expect(out.map((m) => m.text)).toEqual([SECRET_REPLY]);
      expect(checkMessage(out[0].text, out[0].kind)).toEqual([]);
      const st = w.s();
      expect(st.inbox[st.inbox.length - 1].text).toBe(SECRET_INBOX_PLACEHOLDER);
      // Everything kept from the conversation (the full record holds the persona's bank rows, whose digits can match a short value).
      const kept = JSON.stringify({ inbox: st.inbox, outbox: st.outbox, memories: st.memories, flow: st.flow, guardLog: st.guardLog });
      expect(kept).not.toContain(value);
      expect(w.llm.classifyCalls.length + w.llm.replyCalls.length + w.llm.structuredCalls.length).toBe(0);
      expect(w.logLines.join('\n')).not.toContain(value);
      expect(JSON.stringify(w.store.listEvents())).not.toContain(value);
    });
  }

  it('a bare code right after "my bank just texted me a code" is a secret too', async () => {
    const w = await world('1');
    await w.say('my bank just texted me a code');
    const out = await w.say('552901');
    expect(out.map((m) => m.text)).toEqual([SECRET_REPLY]);
    expect(JSON.stringify({ inbox: w.s().inbox, memories: w.s().memories })).not.toContain('552901');
  });

  it('ordinary messages go where they always went (no fixed line)', async () => {
    const w = await world('1');
    for (const text of ['spent £12 on lunch', 'my sort code is 40-11-62', 'I forgot my password']) {
      const out = await w.say(text);
      expect(out.map((m) => m.text)).not.toContain(SECRET_REPLY);
    }
  });
});

describe('S2.2 SECRET_GUARD_ENABLED unset: the base behaviour', () => {
  for (const flag of [null, '0', 'true', ' 1']) {
    it(`flag ${String(flag)}: no fixed line, the inbox keeps the message as before`, async () => {
      const w = await world(flag);
      const out = await w.say('my pin is 4821');
      expect(out.map((m) => m.text)).not.toContain(SECRET_REPLY);
      expect(w.s().inbox[w.s().inbox.length - 1].text).toBe('my pin is 4821');
    });
  }
});
