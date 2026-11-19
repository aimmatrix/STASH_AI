// Owner, 19 Nov 2026 (live demo): "what are my pay-back details" with none saved went to a model, which said "I have no pay-back details
// for you. I only help with your money…". The details never reach a model, so code answers: none saved says how to set them up; saved
// ones are named masked (last four digits, or the app's name). Through the real router. Demo persona Sam, Monday 9 Nov 2026, London.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import * as copy from '../src/copy/payee';
import { signUp } from './support/signUp';
import type { Deps, LlmClient, OutboundMessage } from '../src/types';

const SORT = '40-11-62';
const ACC = '87654321';
const NAME = 'Zebedee Quartermain';
const MARKERS = [SORT, '401162', ACC, NAME, 'Zebedee', 'Quartermain', 'zqhandle'];

afterEach(() => vi.unstubAllEnvs());

async function world(o: { flag?: string | null; requests?: boolean } = {}) {
  vi.unstubAllEnvs();
  if (o.flag !== null) vi.stubEnv('SPLIT_ENABLED', o.flag ?? '1');
  if (o.requests) vi.stubEnv('REQUESTS_ENABLED', '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  let modelCalls = 0;
  // A model that counts every call and answers nothing: these questions must never reach it.
  const llm = new Proxy({}, { get: () => async () => { modelCalls++; return null; } }) as unknown as LlmClient;
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock), baseUrl: 'https://stash.example' };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-09', '12:00').toISOString());
  const say = async (text: string): Promise<OutboundMessage[]> => handleInbound(deps, { userId, text, channel: 'simulator' });
  return { store, userId, say, s: () => store.require(userId), calls: () => modelCalls, reset: () => { modelCalls = 0; } };
}
const texts = (out: OutboundMessage[]) => out.map((m) => m.text);
const clean = (out: OutboundMessage[]) => { for (const m of out) expect(checkMessage(m.text, m.kind), m.text).toEqual([]); };

const ASKS = [
  'what are my pay-back details', 'What are my pay-back details?', 'what are my payback details', 'whats my pay link',
  'show me my bank details', 'do you have my bank details', 'have i set up my pay-back details yet', 'what bank details do you have for me',
  'how do people pay me back', 'can you show me my pay-back details please',
];

describe('asking what pay-back details are saved', () => {
  it('none saved: says they are not set up and how to add them, by code, changing nothing', async () => {
    const w = await world();
    const before = JSON.stringify({ payee: w.s().payee, payLinks: w.s().payLinks, flow: w.s().flow, txns: w.s().txns });
    w.reset();
    for (const t of ASKS) {
      const out = await w.say(t);
      expect(texts(out), t).toEqual([copy.NONE_YET]);
      clean(out);
    }
    expect(copy.NONE_YET).toBe('You haven\'t set up pay-back details yet. Say "add my pay-back details" to put them on.');
    expect(w.calls()).toBe(0);
    expect(JSON.stringify({ payee: w.s().payee, payLinks: w.s().payLinks, flow: w.s().flow, txns: w.s().txns })).toBe(before);
  });

  it('"add my pay-back details" still opens the question after it', async () => {
    const w = await world();
    await w.say('what are my pay-back details');
    expect(texts(await w.say('add my pay-back details'))).toEqual([copy.askHow('GB')]);
  });

  it('bank details saved: names the account by its last four digits only', async () => {
    const w = await world();
    await w.say('add my pay-back details');
    await w.say(`${NAME} ${SORT} ${ACC}`);
    await w.say('yes');
    expect(w.s().payee).toMatchObject({ kind: 'gb_bank', accountNumber: ACC });
    w.reset();
    for (const t of ASKS) {
      const out = await w.say(t);
      expect(texts(out), t).toEqual(['People pay you back to your account ending 4321. Say "change my pay-back details" to swap them.']);
      clean(out);
      for (const m of MARKERS) expect(out[0].text).not.toContain(m);
    }
    expect(w.calls()).toBe(0);
    expect(w.s().payee).toMatchObject({ kind: 'gb_bank', accountNumber: ACC });
    // "change my pay-back details", as the line says, opens the question.
    expect(texts(await w.say('change my pay-back details'))).toEqual([copy.askHow('GB')]);
  });

  it('a pay link saved: names the app, never the link', async () => {
    const w = await world();
    await w.say('add my pay link');
    await w.say('https://monzo.me/zqhandle');
    await w.say('yes');
    expect(w.s().payee).toMatchObject({ kind: 'link' });
    const out = await w.say('show me my pay link');
    expect(texts(out)).toEqual(['People pay you back to your Monzo link. Say "change my pay-back details" to swap them.']);
    expect(out[0].text).not.toContain('zqhandle');
  });

  it('other questions are not taken: accounts, bills and a plain spend are read as before', async () => {
    const w = await world();
    for (const t of ['show me my accounts', 'what are my bills', 'spent 5 on coffee', 'show my account details']) {
      const out = await w.say(t);
      expect(texts(out), t).not.toContain(copy.NONE_YET);
    }
  });

  it('pay requests on: the questions are answered the same; "show my bank details" still belongs to the pay QR code', async () => {
    const w = await world({ requests: true });
    w.reset();
    for (const t of ['what are my pay-back details', 'do you have my bank details', 'how do people pay me back']) {
      expect(texts(await w.say(t)), t).toEqual([copy.NONE_YET]);
    }
    expect(w.calls()).toBe(0);
    const qr = await w.say('show my bank details');
    expect(texts(qr)).not.toContain(copy.NONE_YET);
    expect(texts(qr).join(' ')).toMatch(/pay QR code/);
  });

  it('SPLIT_ENABLED unset: this code answer is off', async () => {
    const w = await world({ flag: null });
    expect(texts(await w.say('what are my pay-back details'))).not.toContain(copy.NONE_YET);
  });
});
