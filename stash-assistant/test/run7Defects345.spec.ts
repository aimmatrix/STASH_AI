// Run 7 end-to-end tester, defects 3, 4 and 5 (fixer round): the walk-through of the REAL router with the run 7 flags on.
//  D3: a split's yes logs the bill; that log must not put its own "one-off?" question beside the split's pay-me question, and no
//      message shows the internal "CASH SPEND" label.
//  D4: bank details typed inside another sentence never reach any model call (classify, reply, structured), and a spend logged from
//      such a sentence keeps neither the account name nor the digits in its label.
//  D5: "stop asking about Tesco" while the Tesco basket question is open says it will stop asking about Tesco.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { afterNewTxns } from '../src/brain/events';
import { refresh } from '../src/brain/context';
import { advanceTo } from '../src/scheduler/scheduler';
import { findsSettled } from '../src/brain/findTurn';
import { basketsSettled } from '../src/brain/basketTurn';
import { maskAccountLike } from '../src/engine/categoryLibrary';
import { hasBankDetails, scrubForModel } from '../src/brain/prompt';
import { readKnowledge } from '../src/brain/knowledge';
import { detectTopic } from '../src/brain/rules';
import { signUp } from './support/signUp';
import type { Deps, OutboundMessage, Txn } from '../src/types';

const SORT = '40-11-62'; const ACC = '87654321'; const ACC_NAME = 'Zebedee Quartermain';
const MARKERS = [SORT, '401162', '40 11 62', ACC, 'Zebedee', 'Quartermain'];
// Run 8, question 167: runway has its own switch (RUNWAY_ENABLED); every run 7 feature, runway included, is on in these worlds as before.
const FLAGS = ['SEARCH_ENABLED', 'MEDIA_ENABLED', 'BASKETS_ENABLED', 'SPLIT_ENABLED', 'CATEGORY_PLAN_ENABLED', 'SCREENSHOT_ENABLED', 'RUNWAY_ENABLED'];
const thrower = globalThis.fetch;
afterEach(() => { vi.unstubAllEnvs(); globalThis.fetch = thrower; });

const card = (() => { let n = 0; return (id: string, pence: number, date: string, description: string, category: Txn['category'] = 'Food'): Txn => { n += 1; return { id: `${id}${n}`, date, amount: -pence, description, type: 'card', category }; }; })();
const empty = (async () => ({ ok: true, status: 200, statusText: '200', json: async () => ({ results: [], warnings: [], usage: [] }) })) as unknown as typeof fetch;

async function makeWorld(o: { currency?: 'GBP' | 'NGN'; replyAll?: boolean } = {}) {
  for (const f of FLAGS) vi.stubEnv(f, '1');
  vi.stubEnv('PARALLEL_API_KEY', 'test-parallel-key');
  globalThis.fetch = empty;
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  // A model that always answers: any call it gets is one the details could have reached.
  const llm = new FakeLlm({ structured: () => ({ readings: [] }), reply: o.replyAll ? () => 'Okay.' : null });
  const recorder = createRecordingSender(store, clock);
  const all: OutboundMessage[] = [];
  const deps: Deps = { store, clock, llm, send: async (u, k, t, opts) => { const m = await recorder(u, k, t, opts); all.push(m); return m; }, baseUrl: 'https://stash.example' };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  // The tester's naira person: the same history, the account in Nigeria (run7-e2e.spec.ts `ngn`).
  if (o.currency === 'NGN') { st.profile.country = 'NG'; st.profile.currency = 'NGN'; st.profile.tz = 'Africa/Lagos'; }
  for (const q of st.questions) q.status = 'answered';
  st.flags.onboardingQuestionsAsked = 3;
  st.txns = st.txns.filter((t) => !/TESCO|LIDL/.test(t.description));
  for (const [d, p] of [['2026-09-14', 1420], ['2026-09-28', 1610], ['2026-10-12', 1535], ['2026-10-26', 1390]] as const) st.txns.push(card('hist', p, d, 'TESCO STORES 3492'));
  refresh(st, clock.now());
  store.put(st);
  let seen = all.length;
  const fresh = () => { const out = all.slice(seen); seen = all.length; return out; };
  const say = async (text: string) => { await handleInbound(deps, { userId, text, channel: 'simulator' }); await findsSettled(); await basketsSettled(); return fresh(); };
  const land = async (t: Txn) => { await afterNewTxns(deps, userId, [t], { source: 'bank' }); await findsSettled(); await basketsSettled(); return fresh(); };
  const to = async (day: string, hhmm: string) => { await advanceTo(deps, londonAt(day, hhmm), { everyday: false }); return fresh(); };
  const at = (day: string, hhmm: string) => clock.set(londonAt(day, hhmm).toISOString());
  const prompts = () => JSON.stringify([llm.classifyCalls, llm.replyCalls, llm.structuredCalls]);
  return { store, userId, llm, all, say, land, to, at, prompts, s: () => store.require(userId) };
}

const isQuestion = (m: OutboundMessage) => m.kind === 'question' || /\?/.test(m.text);

describe('D4: bank details inside another sentence never reach a model (SPLIT_ENABLED=1)', () => {
  const SENTENCES = [
    `can I afford £30 if my sort code is ${SORT} and account ${ACC}?`,
    `${ACC_NAME} ${SORT} ${ACC} £5`,
  ];
  it('the three tester sentences: no prompt holds the sort code, the account number or the name', async () => {
    const w = await makeWorld({ replyAll: true });
    w.at('2026-11-09', '12:00');
    for (const s of SENTENCES) await w.say(s);
    await w.say('split £60 dinner with Jay and Priya'); await w.say('yes');
    await w.say(`is it ok if I give you ${ACC_NAME} ${SORT} ${ACC}`);
    // Later ordinary messages that do reach a model see a thread that holds none of it either.
    await w.say('what does my week look like then, honestly?');
    await w.say('hmm tell me something about my money');
    expect(w.llm.replyCalls.length + w.llm.classifyCalls.length).toBeGreaterThan(0);
    const p = w.prompts();
    for (const m of MARKERS) expect(p.includes(m), m).toBe(false);
  });
  it('"…details and I spent £4 on coffee" after the pay-me question: no prompt holds them, and a logged spend keeps neither name nor digits', async () => {
    const w = await makeWorld({ replyAll: true });
    w.at('2026-11-09', '12:00');
    await w.say('split £60 dinner with Jay and Priya'); await w.say('yes');
    await w.say(`${ACC_NAME} ${SORT} ${ACC} and I spent £4 on coffee`);
    await w.say('yes'); await w.say('no');
    await w.say('what does my week look like then, honestly?');
    const p = w.prompts();
    for (const m of MARKERS) expect(p.includes(m), m).toBe(false);
    for (const t of w.s().txns) {
      for (const m of MARKERS) expect(`${t.description} ${t.counterparty ?? ''}`.toLowerCase().includes(m.toLowerCase()), `${t.description} ${m}`).toBe(false);
    }
    // The £4 is still counted (money out), under the spend words only.
    expect(w.s().txns.filter((t) => t.amount === -400).map((t) => t.description)).toEqual(['COFFEE']);
  });
  it('a spend sentence with details in it: logged (money out is counted) under a neutral label', async () => {
    const w = await makeWorld({ replyAll: true });
    w.at('2026-11-09', '12:00');
    const before = w.s().txns.length;
    // The rules are not sure: they offer the spend (no model is asked), and the pick logs it.
    const out = await w.say(`${ACC_NAME} ${SORT} ${ACC} £5`);
    expect(out.map((m) => m.text).join(' ')).toMatch(/^Did you mean/);
    await w.say('1');
    const p = w.prompts();
    for (const m of MARKERS) expect(p.includes(m), m).toBe(false);
    const added = w.s().txns.slice(before);
    expect(added.map((t) => [t.amount, t.description])).toEqual([[-500, 'CASH SPEND']]);
    for (const t of added) {
      const text = `${t.description} ${t.counterparty ?? ''}`.toLowerCase();
      for (const m of MARKERS) expect(text.includes(m.toLowerCase()), `${text} ${m}`).toBe(false);
      expect(text).not.toMatch(/\d{2}\s*-\s*\d{2}|- -/);
    }
    // Nothing said back holds the name or the digits either.
    for (const m of w.all) for (const mk of MARKERS) expect(m.text.includes(mk), m.text).toBe(false);
  });
  it('with SPLIT_ENABLED unset, the same sentences still reach no model with the details in them', async () => {
    const w = await makeWorld({ replyAll: true });
    vi.stubEnv('SPLIT_ENABLED', '');
    w.at('2026-11-09', '12:00');
    for (const s of SENTENCES) await w.say(s);
    await w.say(`is it ok if I give you ${ACC_NAME} ${SORT} ${ACC}`);
    await w.say('what does my week look like then, honestly?');
    const p = w.prompts();
    for (const m of MARKERS) expect(p.includes(m), m).toBe(false);
  });
  it('hasBankDetails / scrubForModel: a sort code with an account, or a NUBAN, is the whole message replaced; money and dates stay', () => {
    expect(hasBankDetails(`${ACC_NAME} ${SORT} ${ACC}`)).toBe(true);
    expect(hasBankDetails('my details 401162 87654321')).toBe(true);
    expect(hasBankDetails('send to 0123456789 GTBank Tolu Ade')).toBe(true);
    expect(hasBankDetails('04-00-04 12345678 Alex Carter')).toBe(true);
    expect(hasBankDetails('spent £12 on lunch')).toBe(false);
    // Phones are not bank details (they stay masked as [phone]); money in naira is not either.
    expect(hasBankDetails('call me on 07700 900123 or +44 7700 900123')).toBe(false);
    expect(hasBankDetails('nos 07700900111,07700900222')).toBe(false);
    expect(hasBankDetails('spent ₦1,250,000 and 250000 naira on fuel')).toBe(false);
    expect(hasBankDetails('rent £1,250 on 2026-11-12')).toBe(false);
    expect(scrubForModel(`hi ${ACC_NAME} ${SORT} ${ACC}`)).not.toMatch(/Zebedee|40|8765/);
    expect(scrubForModel('spent £12 on lunch')).toBe('spent £12 on lunch');
    expect(maskAccountLike(`sort code ${SORT}`)).toBe('sort code [number]');
  });
});

describe('D3: a split\'s yes puts at most one question in front of the person, and never "CASH SPEND"', () => {
  for (const [label, currency, sentence] of [['GBP', 'GBP', 'split £1,200 with Jay and Priya'], ['NGN', 'NGN', 'split ₦60,000 with Jay and Priya']] as const) {
    it(`${label}: ${sentence}, then yes`, async () => {
      const w = await makeWorld({ currency });
      w.at('2026-11-09', '12:00');
      await w.say(sentence);
      const out = await w.say('yes');
      expect(out.length).toBeGreaterThan(0);
      expect(out.filter(isQuestion).length, out.map((m) => m.text).join(' | ')).toBeLessThanOrEqual(1);
      expect(w.all.map((m) => m.text).join('\n')).not.toMatch(/CASH SPEND/i);
      // Not more than one question waiting at a time.
      expect(w.s().questions.filter((q) => q.status === 'asked').length).toBeLessThanOrEqual(1);
    });
  }
  it('a split with a label ("dinner") never shows the internal label either', async () => {
    const w = await makeWorld();
    w.at('2026-11-09', '12:00');
    await w.say('split £1,200 dinner with Jay and Priya');
    const out = await w.say('yes');
    expect(out.filter(isQuestion).length).toBeLessThanOrEqual(1);
    expect(w.all.map((m) => m.text).join('\n')).not.toMatch(/CASH SPEND/i);
  });
});

describe('D5: "stop asking about Tesco" while the Tesco question is open', () => {
  it('says it will not ask about Tesco again', async () => {
    const w = await makeWorld();
    w.at('2026-11-09', '12:00');
    await w.land(card('zara', 2000, '2026-11-09', 'ZARA UK', 'Shopping')); await w.land(card('tesco', 1520, '2026-11-09', 'TESCO STORES 3492'));
    await w.to('2026-11-09', '20:30'); w.at('2026-11-09', '20:35');
    const out = await w.say('stop asking about Tesco');
    const text = out.map((m) => m.text).join(' ');
    expect(text).toMatch(/Tesco/);
    expect(text).not.toMatch(/Text "help"/);
  });
});

describe('N1: "stop asking about Tesco and Aldi" (a list) while the Tesco question is open', () => {
  const basketWorld = async () => {
    const w = await makeWorld();
    w.at('2026-11-09', '12:00');
    await w.land(card('zara', 2000, '2026-11-09', 'ZARA UK', 'Shopping')); await w.land(card('tesco', 1520, '2026-11-09', 'TESCO STORES 3492'));
    await w.to('2026-11-09', '20:30'); w.at('2026-11-09', '20:35');
    expect(w.s().questions.some((q) => q.kind === 'basket' && q.status === 'asked')).toBe(true);
    return w;
  };
  it('saves both, says both back in one line, closes the Tesco question, lists both in "what do you remember", and Tesco is not asked again', async () => {
    const w = await basketWorld();
    const out = await w.say('stop asking about Tesco and Aldi');
    expect(out.map((m) => m.text)).toEqual(["Okay, I won't ask about Tesco or Aldi again."]);
    expect(w.s().questions.filter((q) => q.kind === 'basket' && (q.status === 'asked' || q.status === 'queued'))).toEqual([]);
    const remember = (await w.say('what do you remember')).map((m) => m.text).join(' ');
    expect(remember).toMatch(/Not asking about Tesco/);
    expect(remember).toMatch(/Not asking about Aldi/);
    // The next Tesco visit is not asked about.
    w.at('2026-11-11', '12:00');
    await w.land(card('tesco', 1610, '2026-11-11', 'TESCO STORES 3492'));
    await w.to('2026-11-11', '20:30');
    expect(w.s().questions.filter((q) => q.kind === 'basket' && (q.status === 'asked' || q.status === 'queued'))).toEqual([]);
  });
  it('reads "Tesco, Aldi and Lidl", "Tesco or Aldi" and "Tesco and my Clubcard"; unknown words are ignored; another statement after a comma stays its own', () => {
    const keys = (t: string) => readKnowledge(t).finds.map((f) => (f.kind === 'no_ask' ? f.key : f.kind));
    expect(keys('stop asking about Tesco, Aldi and Lidl')).toEqual(['TESCO', 'ALDI', 'LIDL']);
    expect(keys('stop asking about Tesco or Aldi')).toEqual(['TESCO', 'ALDI']);
    expect(keys('stop asking about Tesco and my Clubcard')).toEqual(['TESCO', 'clubcard']);
    expect(keys('stop asking about Tesco and Narnia')).toEqual(['TESCO']);
    expect(keys('stop asking about Narnia')).toEqual([]);
    expect(keys("stop asking about Tesco, I've got a Clubcard")).toEqual(['TESCO', 'loyalty']);
    expect(keys('stop asking about marks and spencer')).toEqual(['M&S']);
  });
});

describe('afford item that is only card or account words (cosmetic)', () => {
  it('"can I afford £30, my card ends 4821 and sort code 12 34 56": the reply names no item and offers no find', async () => {
    const w = await makeWorld();
    w.at('2026-11-09', '12:00');
    const out = await w.say('can I afford £30, my card ends 4821 and sort code 12 34 56');
    const text = out.map((m) => m.text).join(' ');
    expect(text).toMatch(/£30/);
    expect(text).not.toMatch(/card|sort code|find some/i);
  });
  it('detectTopic: card and account words are no item; a real item still is', () => {
    expect(detectTopic('can I afford £30, my card ends 4821 and sort code 12 34 56')).toEqual({ kind: 'afford', amount: 3000 });
    expect(detectTopic('can I afford £30 my card')).toEqual({ kind: 'afford', amount: 3000 });
    expect(detectTopic('can I afford a £30 jacket')).toEqual({ kind: 'afford', amount: 3000, label: 'jacket' });
  });
});
