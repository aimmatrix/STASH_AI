// Run 7 final whole-run review: findings 1, 3 and 4 (fixer round).
//  1: a typed spend while a basket question waits is COUNTED, then asked about (ASK_PART_OF_ANY_SMALLER_SPEND on; "spent 5 on coffee" at 20:45 after the Tesco question
//     rode the 20:30 message was asked about and lost; the week ended £5 higher than with the flags off).
//  3: a split page link (the key to the page with the person's bank details) and a payment reference never reach a model.
//  4: a photo is not even fetched when the person's text would not be acted on (paused, free week ended, stopped).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { afterNewTxns } from '../src/brain/events';
import { buildChatContext, refresh } from '../src/brain/context';
import { advanceTo } from '../src/scheduler/scheduler';
import { basketsSettled } from '../src/brain/basketTurn';
import { buildClassifySystemPrompt, buildReplySystemPrompt, maskForModel, scrubForModel, userTextForModel } from '../src/brain/prompt';
import { trialPhase } from '../src/brain/trial';
import { receiveInbound, photosRead } from '../src/server/inbound';
import type { MediaFetchResult } from '../src/media/fetch';
import { PHOTO_DURING_SIGNUP_LINE } from '../src/copy/receipt';
import { signUp } from './support/signUp';
import type { Deps, OutboundMessage, Txn } from '../src/types';

const thrower = globalThis.fetch;
afterEach(() => { vi.unstubAllEnvs(); globalThis.fetch = thrower; });

const card = (() => { let n = 0; return (id: string, pence: number, date: string, description: string, category: Txn['category'] = 'Food'): Txn => { n += 1; return { id: `${id}${n}`, date, amount: -pence, description, type: 'card', category }; }; })();

async function makeWorld(flags: Record<string, string>, o: { llm?: FakeLlm } = {}) {
  for (const [k, v] of Object.entries(flags)) vi.stubEnv(k, v);
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const llm = o.llm ?? new FakeLlm({ reply: () => 'Okay.' });
  const recorder = createRecordingSender(store, clock);
  const all: OutboundMessage[] = [];
  const deps: Deps = { store, clock, llm, send: async (u, k, t, opts) => { const m = await recorder(u, k, t, opts); all.push(m); return m; }, baseUrl: 'https://stash.example' };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  st.flags.onboardingQuestionsAsked = 3;
  st.txns = st.txns.filter((t) => !/TESCO|LIDL/.test(t.description));
  for (const [d, p] of [['2026-09-14', 1420], ['2026-09-28', 1610], ['2026-10-12', 1535], ['2026-10-26', 1390]] as const) st.txns.push(card('hist', p, d, 'TESCO STORES 3492'));
  refresh(st, clock.now());
  store.put(st);
  let seen = all.length;
  const fresh = () => { const out = all.slice(seen); seen = all.length; return out; };
  const say = async (text: string) => { await handleInbound(deps, { userId, text, channel: 'simulator' }); await basketsSettled(); return fresh(); };
  const land = async (t: Txn) => { await afterNewTxns(deps, userId, [t], { source: 'bank' }); await basketsSettled(); return fresh(); };
  const to = async (day: string, hhmm: string) => { await advanceTo(deps, londonAt(day, hhmm), { everyday: false }); return fresh(); };
  const at = (day: string, hhmm: string) => clock.set(londonAt(day, hhmm).toISOString());
  const s = () => store.require(userId);
  const week = () => refresh(s(), clock.now()).day.remainingWeek;
  return { deps, llm, clock, store, userId, all, say, land, to, at, s, week };
}

describe('finding 1: a typed spend while the Tesco basket question waits is counted, then asked about', () => {
  /** The reviewer's script: Zara £20 and Tesco £15.20 land, the basket question rides the 20:30 message, then a text at 20:45. */
  async function script(flagsOn: boolean, texts: string[]) {
    const w = await makeWorld({ BASKETS_ENABLED: flagsOn ? '1' : '' });
    w.at('2026-11-09', '12:00');
    await w.land(card('zara', 2000, '2026-11-09', 'ZARA UK', 'Shopping'));
    await w.land(card('tesco', 1520, '2026-11-09', 'TESCO STORES 3492'));
    await w.to('2026-11-09', '20:30');
    if (flagsOn) expect(w.s().questions.some((q) => q.kind === 'basket' && q.status === 'asked')).toBe(true);
    w.at('2026-11-09', '20:45');
    const outs: OutboundMessage[][] = [];
    for (const t of texts) outs.push(await w.say(t));
    return { w, outs };
  }

  it('"spent 5 on coffee" at 20:45: logged at once AND asked in the same reply; left unanswered, the week ends the same as with the flags off', async () => {
    const on = await script(true, ['spent 5 on coffee', "what's my week looking like?"]);
    const off = await script(false, ['spent 5 on coffee', "what's my week looking like?"]);
    expect(on.outs[0]).toHaveLength(1);
    expect(on.outs[0][0].text).toMatch(/^Got it, £5 on coffee\..*Is that part of the £15\.20 at Tesco\?$/s);
    expect(on.w.s().txns.filter((t) => t.type === 'cash_manual').map((t) => [t.amount, t.description])).toEqual([[-500, 'COFFEE']]);
    expect(on.w.week()).toBe(off.w.week());
  });

  it('"spent 5 on coffee", "no": the £5 stays counted; "spent £40 on a taxi" (more than the visit, another place) is logged and not asked', async () => {
    const a = await script(true, ['spent 5 on coffee', 'no']);
    expect(a.outs[1].map((m) => m.text)).toEqual(['Okay, the £5 stays as its own spend.']);
    expect(a.w.s().txns.filter((t) => t.type === 'cash_manual').map((t) => t.amount)).toEqual([-500]);
    const b = await script(true, ['spent £40 on a taxi']);
    expect(b.outs[0].map((m) => m.text).join(' ')).not.toMatch(/Is that part of/);
    expect(b.w.s().txns.filter((t) => t.type === 'cash_manual').map((t) => t.amount)).toEqual([-4000]);
  });

  it('"spent 5 at tesco": logged at once and asked in the same reply; ignored, it stays counted (same week as flags off)', async () => {
    const on = await script(true, ['spent 5 at tesco', "what's my week looking like?"]);
    const off = await script(false, ['spent 5 at tesco', "what's my week looking like?"]);
    expect(on.outs[0]).toHaveLength(1);
    expect(on.outs[0][0].text).toMatch(/Is that part of the £15\.20 at Tesco\?$/);
    expect(on.w.week()).toBe(off.w.week());
  });

  it('"spent 5 at tesco", "yes": exactly that £5 comes back out and the words are the basket answer', async () => {
    const { w, outs } = await script(true, ['spent 5 at tesco']);
    const before = w.week();
    const ids = w.s().txns.map((t) => t.id);
    const out = await w.say('yes');
    expect(out.map((m) => m.text).join(' ')).toMatch(/^Okay, I've taken the £5 back out\./);
    expect(w.week()).toBe(before + 500);
    expect(w.s().txns.map((t) => t.id)).toEqual(ids.filter((id) => !id.startsWith('cash_')));
    expect(w.s().questions.find((q) => q.kind === 'basket')).toMatchObject({ status: 'answered', answerText: 'spent 5 at tesco' });
    expect(outs[0]).toHaveLength(1);
    // "undo" now acts on the answer, never on a spend that is gone.
    const undo = await w.say('undo');
    expect(undo.map((m) => m.text).join(' ')).not.toMatch(/£5/);
  });

  it('"spent 15.20 at tesco" is the visit itself: never counted twice (asked, nothing logged; ignored, only the bank\'s payment)', async () => {
    const on = await script(true, ['spent 15.20 at tesco', "what's my week looking like?"]);
    expect(on.outs[0].map((m) => m.text)).toEqual(['Is that part of the £15.20 at Tesco?']);
    expect(on.w.s().txns.filter((t) => t.type === 'cash_manual')).toEqual([]);
  });

  it('"milk £2 and bread £1.50" is the basket: kept as the answer, nothing logged', async () => {
    const on = await script(true, ['milk £2 and bread £1.50']);
    expect(on.w.s().txns.filter((t) => t.type === 'cash_manual')).toEqual([]);
    expect(on.w.s().questions.find((q) => q.kind === 'basket')).toMatchObject({ status: 'answered', answerText: 'milk £2 and bread £1.50' });
  });
});

describe('finding 3: the split page link and payment references never reach a model', () => {
  const SPLIT_LINK = /\/s\/[A-Za-z0-9_-]{16,}|STASH-[A-Z0-9]{4}/;
  it('after a split, its forward message and saved bank details, the real reply and classify prompts hold no /s/ link and no token', async () => {
    const llm = new FakeLlm({ reply: () => 'Okay.' });
    const w = await makeWorld({ SPLIT_ENABLED: '1' }, { llm });
    w.at('2026-11-09', '12:00');
    await w.say('split £60 dinner with Jay and Priya');
    await w.say('yes');
    await w.say('Sam Taylor 40-11-62 87654321');
    await w.say('yes');
    const tokens = (w.s().splits ?? []).map((sp) => sp.token as string).filter(Boolean);
    const refs = (w.s().splits ?? []).flatMap((sp) => sp.people.map((p) => p.ref)).filter(Boolean) as string[];
    expect(tokens.length).toBeGreaterThan(0);
    // The thread does hold the link (the forward message).
    expect(w.s().outbox.some((m) => tokens.some((t) => m.text.includes(t)))).toBe(true);
    const text = 'is my week going ok or should i slow down a bit';
    await w.say(text);
    expect(llm.replyCalls.length + llm.classifyCalls.length).toBeGreaterThan(0);
    const snap = refresh(w.s(), w.clock.now());
    const prompts = [
      buildReplySystemPrompt(buildChatContext(w.s(), snap, [], 'open')),
      buildClassifySystemPrompt(buildChatContext(w.s(), snap, [], 'classify')),
      JSON.stringify([llm.replyCalls, llm.classifyCalls]),
      userTextForModel(`pay me at ${w.s().outbox.find((m) => /\/s\//.test(m.text))?.text ?? ''}`, buildChatContext(w.s(), snap)),
    ];
    for (const p of prompts) {
      expect(p).not.toMatch(SPLIT_LINK);
      for (const t of tokens) expect(p.includes(t), t).toBe(false);
      for (const r of refs) expect(p.includes(r), r).toBe(false);
    }
  });
  it('maskSplitLinks covers a link with or without the scheme, a person\'s own page, and a bare reference; other text is untouched', () => {
    expect(scrubForModel('Pay me here: https://stash.example/s/l6c2RuHVXNN6sFwLK1WQfg')).toBe('Pay me here: [split link]');
    expect(scrubForModel('stash.example/s/l6c2RuHVXNN6sFwLK1WQfg/STASH-7KQX thanks')).toBe('[split link] thanks');
    expect(maskForModel('use reference STASH-7KQX please')).toBe('use reference [reference] please');
    expect(scrubForModel('spent £12 on lunch at 1/2 price')).toBe('spent £12 on lunch at 1/2 price');
    // A token's own digits never leave part of it behind, and never make the message look like bank details.
    expect(scrubForModel('https://stash.example/s/AB12345678901234567890')).toBe('[split link]');
    // Any case, and a bare 's/<token>' with nothing before it.
    expect(scrubForModel('HTTPS://STASH.EXAMPLE/S/l6c2RuHVXNN6sFwLK1WQfg')).toBe('[split link]');
    expect(scrubForModel('go to s/l6c2RuHVXNN6sFwLK1WQfg/STASH-7KQX now')).toBe('go to [split link] now');
    expect(scrubForModel('S/l6c2RuHVXNN6sFwLK1WQfg')).toBe('[split link]');
    expect(maskForModel('ref stash-7kqx')).toBe('ref [reference]');
    // Not split links or references: a short path, a word, the product's own name.
    expect(scrubForModel('the menu is at pret.com/s/menu')).toBe('the menu is at pret.com/s/menu');
    expect(scrubForModel('I STASHED £20 away')).toBe('I STASHED £20 away');
    expect(scrubForModel('the stash-assistant is great')).toBe('the stash-assistant is great');
    expect(scrubForModel('bus/s/train')).toBe('bus/s/train');
  });
});

describe('finding 4: a photo is not fetched when the text would not be acted on', () => {
  async function sendWith(o: { paused?: boolean; ended?: boolean; stopped?: boolean; signingUp?: boolean; text?: string; images?: boolean }) {
    vi.stubEnv('MEDIA_ENABLED', '1');
    const w = await makeWorld({});
    const st = w.s();
    if (o.paused) st.profile.paused = true;
    if (o.stopped) { st.profile.stopped = true; st.profile.paused = true; }
    if (o.ended) st.profile.trialEndsAt = '2026-10-20T12:00:00Z';
    if (o.signingUp) st.onboarding = { step: 'link', linkToken: 'tok', linkTokenAt: w.clock.now().toISOString(), linkAttempts: 0 } as typeof st.onboarding;
    w.store.put(st);
    if (o.ended) expect(trialPhase(w.s().profile, w.clock.now())).toBe('ended');
    let calls = 0;
    const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
    const loadImages = async (): Promise<MediaFetchResult> => { calls += 1; return { images: o.images ? [{ bytes: JPEG, contentType: 'image/jpeg' }] : [], refused: [] }; };
    const before = w.s().outbox.length;
    await receiveInbound(w.deps, { flushHeld: async () => 0 }, { userId: w.userId, text: o.text ?? 'what is this', channel: 'simulator', photos: { media: [{ url: 'simulator:0', contentType: 'image/jpeg' }], loadImages } });
    return { calls, out: w.s().outbox.slice(before).map((m) => ({ kind: m.kind, text: m.text })) };
  }
  const send = async (o: Parameters<typeof sendWith>[0]) => (await sendWith(o)).calls;
  it('paused: 0 fetches', async () => { expect(await send({ paused: true })).toBe(0); });
  it('free week ended: 0 fetches', async () => { expect(await send({ ended: true })).toBe(0); });
  it('stopped: 0 fetches (as before)', async () => { expect(await send({ stopped: true })).toBe(0); });
  it('a STOP text with a picture: 0 fetches', async () => { expect(await send({ text: 'STOP' })).toBe(0); });
  it('an active person: fetched once, as before', async () => { expect(await send({})).toBe(1); });
  it('free week ended, a picture-only message: not fetched, and still answered with the pay link (as when it was fetched, round 1)', async () => {
    const r = await sendWith({ ended: true, text: '' });
    expect(r.calls).toBe(0);
    expect(r.out).toHaveLength(1);
    expect(r.out[0].kind).toBe('trial');
    expect(r.out[0].text).toMatch(/https?:\/\//);
  });
  it('still signing up, a picture-only message: not fetched; the reply is unchanged ("I\'ll read photos once you\'re set up.")', async () => {
    const r = await sendWith({ signingUp: true, text: '' });
    expect(r.calls).toBe(0);
    expect(r.out).toEqual([{ kind: 'reply', text: PHOTO_DURING_SIGNUP_LINE }]);
  });
  it('an active person, a picture-only message that is read: fetched once, as before', async () => {
    const r = await sendWith({ text: '', images: true });
    expect(r.calls).toBe(1);
  });
  it('photosRead mirrors the router\'s early exits', async () => {
    const w = await makeWorld({});
    expect(photosRead(w.s(), 'hi', w.clock.now())).toBe(true);
    expect(photosRead({ ...w.s(), profile: { ...w.s().profile, paused: true } }, 'resume', w.clock.now())).toBe(false);
  });
});
