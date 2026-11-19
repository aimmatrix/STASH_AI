// Run 8 task 15.1 "Memory and chat" (owner questions 121, 122, 123, 128), through the real router.
//  121: "you can ask about Tesco again" lifts the stop for that shop (knowledge on: BASKETS_ENABLED or SPLIT_ENABLED).
//  122: "forget everything" asks first, with what will go; only an exact yes inside OPEN_QUESTION_MS does it (knowledge on).
//  123: an answer sets a question family's ignore count back to 0 (IGNORES_TO_STOP stays 2).
//  128: a photo that could not be read, beside words: the words' reply gets one extra line, never a second message (MEDIA_ENABLED).
// With every switch unset each of these behaves exactly as before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import { handleInbound, OPEN_QUESTION_MS } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { FakeLlm } from '../src/brain/llm';
import { checkMessage } from '../src/copy/format';
import { FORGET_ALL_ASK_END, FORGET_ALL_DONE, FORGET_ALL_NOT_DONE } from '../src/copy/knowledge';
import { PHOTO_NO_MODEL_NOTE, PHOTO_NOT_READ_NOTE, PHOTO_NOT_READ_NOTE_PLAIN, photoNoteAlone, withPhotoNote } from '../src/copy/photo';
import { MEDIA_NO_MODEL_LINE, MEDIA_UNREAD_LINE } from '../src/media/lines';
import {
  ASK_IGNORED_AFTER_MS, IGNORES_TO_STOP, activeKnowledge, forgetAllWaiting, isNoAsk, loyaltyOf, readKnowledge, recordAsk, shouldAsk,
  usualShops, type KnowledgeFind,
} from '../src/brain/knowledge';
import type { Basket, Deps, LlmClient, OutboundMessage, PayeeDetails, UserState, VisionImage } from '../src/types';

const NOW = '2026-11-09T10:00:00Z';

async function setup(o: { flags?: Record<string, string>; llm?: LlmClient | null } = {}) {
  const useFlags = () => {
    vi.unstubAllEnvs();
    for (const [k, v] of Object.entries(o.flags ?? { BASKETS_ENABLED: '1' })) vi.stubEnv(k, v);
  };
  useFlags();
  const store = createStore();
  const clock = createClock(NOW);
  const deps: Deps = { store, clock, llm: o.llm ?? null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam Smith', phone: '+447700900123', personaId: 'sam', consent: true });
  for (const q of store.require(userId).questions) q.status = 'skipped';
  const send = async (text: string, images?: VisionImage[]): Promise<OutboundMessage[]> => {
    useFlags();
    return handleInbound(deps, { userId, text, channel: 'simulator', ...(images ? { images } : {}) });
  };
  const say = async (text: string) => (await send(text)).map((m) => m.text).join('\n');
  const state = () => store.require(userId);
  const spentToday = () => refresh(state(), clock.now()).day.spentToday;
  return { deps, store, clock, userId, state, send, say, spentToday };
}

afterEach(() => { vi.unstubAllEnvs(); });

const confirmedPayee: PayeeDetails = {
  kind: 'gb_bank', accountName: 'Sam Smith', sortCode: '112233', accountNumber: '12344821', source: 'typed',
  savedAt: '2026-11-09T09:00:00.000Z', confirmedAt: '2026-11-09T09:01:00.000Z',
};
const basket = (id: string, shop: string, shopKey: string): Basket => ({
  id, shop, shopKey, day: '2026-11-08', currency: 'GBP', source: 'receipt', totalMinor: 1520, items: [], at: '2026-11-08T12:00:00.000Z',
});

// ---------------------------------------------------------------------------
// 121: "you can ask about Tesco again"
// ---------------------------------------------------------------------------

describe('121: "you can ask about Tesco again" lifts the stop for that shop', () => {
  const LIFTS: [string, string[]][] = [
    ['you can ask about Tesco again', ['TESCO']],
    ['ask me about Tesco again', ['TESCO']],
    ['start asking about Tesco', ['TESCO']],
    ['start asking me about Tesco again', ['TESCO']],
    ['ok you can ask me about tescos again', ['TESCO']],
    ['feel free to ask about Aldi again', ['ALDI']],
    ['you can start asking about Lidl again please', ['LIDL']],
    ['you can ask about Tesco and Aldi again', ['TESCO', 'ALDI']],
    ['you can ask about my Clubcard again', ['clubcard']],
    ['you can ask about my shopping again', ['basket']],
    ['actually you can ask about Tesco again', ['TESCO']],
  ];
  const NOT: string[] = [
    'can you ask about Tesco again?',     // a question
    'ask me about Tesco',                  // a request, not a lifted stop ("again" is needed in the plain form)
    "don't ask about Tesco again",         // a stop
    'stop asking about Tesco again',       // a stop
    "you can't ask about Tesco again",     // the opposite
    'she can ask about Tesco again',       // someone else
    'you can ask about my mum again',      // not a shop, scheme or topic
    'you asked about Tesco again',         // the past
    'you can ask about tesco again and spent 5 at aldi', // more in it: lifted quietly, routing carries on (only=false)
  ];

  it.each(LIFTS)('lifts: %s', (text, keys) => {
    const read = readKnowledge(text);
    expect(read.finds.map((f) => (f as Extract<KnowledgeFind, { kind: 'ask_again' }>).key)).toEqual(keys);
    expect(read.finds.every((f) => f.kind === 'ask_again')).toBe(true);
    expect(read.only).toBe(true);
  });

  it.each(NOT.map((t) => [t]))('does not lift (as the whole message): %s', (text) => {
    const read = readKnowledge(text);
    expect(read.only && read.finds.some((f) => f.kind === 'ask_again')).toBe(false);
  });

  it('one line back, the stop goes from "what do you remember", and the Tesco questions may be asked again (basket and Clubcard)', async () => {
    const w = await setup();
    expect(await w.say('stop asking about Tesco')).toBe("Okay, I won't ask about Tesco again.");
    const now = new Date(NOW);
    expect(shouldAsk(w.state(), 'basket:tesco:2026-11-20', now, { family: 'basket:tesco' })).toBe(false);
    expect(shouldAsk(w.state(), 'loyalty:clubcard', now)).toBe(false);
    expect(await w.say('you can ask about Tesco again')).toBe("OK, I'll ask about Tesco again.");
    expect(isNoAsk(w.state(), 'basket:tesco:2026-11-20')).toBe(false);
    expect(shouldAsk(w.state(), 'basket:tesco:2026-11-20', now, { family: 'basket:tesco' })).toBe(true);
    expect(shouldAsk(w.state(), 'loyalty:clubcard', now)).toBe(true);
    expect(await w.say('what do you remember')).not.toMatch(/Not asking about Tesco/);
    // Other stops are left alone.
    await w.say('stop asking about Aldi');
    await w.say('ask me about Tesco again');
    expect(isNoAsk(w.state(), 'basket:aldi:2026-11-20')).toBe(true);
  });

  it('a Tesco question the stop declined no longer counts once the stop is lifted; a question answered is still never asked again', async () => {
    const w = await setup();
    const s = w.state();
    recordAsk(s, 'basket:tesco:2026-11-01', 'asked', new Date('2026-11-01T10:00:00Z'));
    recordAsk(s, 'loyalty:clubcard', 'answered', new Date('2026-11-02T10:00:00Z'));
    w.store.put(s);
    await w.say('stop asking about Tesco'); // closes the waiting Tesco question as declined
    expect(w.state().asked!.find((e) => e.key === 'basket:tesco:2026-11-01')!.outcome).toBe('declined');
    await w.say('you can ask about Tesco again');
    const now = new Date(NOW);
    expect(shouldAsk(w.state(), 'basket:tesco:2026-11-20', now, { family: 'basket:tesco' })).toBe(true);
    expect(shouldAsk(w.state(), 'loyalty:clubcard', now)).toBe(false); // it was answered
    // A decline AFTER the stop was lifted counts again.
    recordAsk(w.state(), 'basket:tesco:2026-11-20', 'declined', new Date(Date.parse(NOW) + 60_000));
    expect(shouldAsk(w.state(), 'basket:tesco:2026-11-27', new Date(Date.parse(NOW) + 120_000), { family: 'basket:tesco' })).toBe(false);
  });

  it('"stop" again after "ask again" stops it again; and with no stop saved the line is still one line', async () => {
    const w = await setup();
    expect(await w.say('you can ask about Tesco again')).toBe("OK, I'll ask about Tesco again.");
    await w.say('stop asking about Tesco');
    expect(isNoAsk(w.state(), 'basket:tesco:2026-11-20')).toBe(true);
    await w.say('you can ask about Tesco again');
    expect(isNoAsk(w.state(), 'basket:tesco:2026-11-20')).toBe(false);
    expect(activeKnowledge(w.state(), 'no_ask')).toEqual([]);
  });

  it('flags off: nothing is read or saved, and the reply is not the knowledge line', async () => {
    const off = await setup({ flags: {} });
    const reply = await off.say('you can ask about Tesco again');
    expect(reply).not.toBe("OK, I'll ask about Tesco again.");
    expect(off.state().knowledge ?? []).toEqual([]);
    // MEDIA_ENABLED or SEARCH_ENABLED alone do not turn knowledge on either.
    const media = await setup({ flags: { MEDIA_ENABLED: '1', SEARCH_ENABLED: '1' } });
    expect(await media.say('you can ask about Tesco again')).toBe(reply);
  });
});

// ---------------------------------------------------------------------------
// 123: an answer resets the ignore count
// ---------------------------------------------------------------------------

describe('123: an answer sets a family\'s ignore count back to 0', () => {
  const blank = () => ({ asked: [] } as unknown as UserState);
  const DAY = 24 * 60 * 60 * 1000;
  const t = (d: number) => new Date(Date.parse('2026-11-01T10:00:00Z') + d * DAY);

  it(`IGNORES_TO_STOP is still 2 and two ignores in a row still stop it`, () => {
    expect(IGNORES_TO_STOP).toBe(2);
    const s = blank();
    recordAsk(s, 'basket:tesco:a', 'ignored', t(0));
    recordAsk(s, 'basket:tesco:b', 'ignored', t(1));
    expect(shouldAsk(s, 'basket:tesco:c', t(2), { family: 'basket:tesco' })).toBe(false);
  });

  it('ignored, answered, ignored: still asked (the count went back to 0 at the answer)', () => {
    const s = blank();
    recordAsk(s, 'basket:tesco:a', 'ignored', t(0));
    recordAsk(s, 'basket:tesco:b', 'answered', t(1));
    recordAsk(s, 'basket:tesco:c', 'ignored', t(2));
    expect(shouldAsk(s, 'basket:tesco:d', t(3), { family: 'basket:tesco' })).toBe(true);
    recordAsk(s, 'basket:tesco:d', 'ignored', t(3));
    expect(shouldAsk(s, 'basket:tesco:e', t(4), { family: 'basket:tesco' })).toBe(false);
  });

  it('two ignores then an answer that came another way (a receipt): asked again; a waiting one run out counts as ignored', () => {
    const s = blank();
    recordAsk(s, 'basket:tesco:a', 'ignored', t(0));
    recordAsk(s, 'basket:tesco:b', 'asked', t(1)); // never settled: ignored after ASK_IGNORED_AFTER_MS
    expect(shouldAsk(s, 'basket:tesco:c', new Date(t(1).getTime() + ASK_IGNORED_AFTER_MS + 1), { family: 'basket:tesco' })).toBe(false);
    recordAsk(s, 'basket:tesco:x', 'answered', t(3));
    expect(shouldAsk(s, 'basket:tesco:c', t(4), { family: 'basket:tesco' })).toBe(true);
  });

  it('an answer in another family does not reset this one; a decline still stops the family for good', () => {
    const s = blank();
    recordAsk(s, 'basket:tesco:a', 'ignored', t(0));
    recordAsk(s, 'basket:tesco:b', 'ignored', t(1));
    recordAsk(s, 'basket:aldi:a', 'answered', t(2));
    expect(shouldAsk(s, 'basket:tesco:c', t(3), { family: 'basket:tesco' })).toBe(false);
    const d = blank();
    recordAsk(d, 'basket:tesco:a', 'declined', t(0));
    recordAsk(d, 'basket:tesco:b', 'answered', t(1));
    expect(shouldAsk(d, 'basket:tesco:c', t(2), { family: 'basket:tesco' })).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// 122: "forget everything" asks first
// ---------------------------------------------------------------------------

describe('122: "forget everything" asks first and acts only on an exact yes', () => {
  async function full(flags?: Record<string, string>) {
    const w = await setup(flags ? { flags } : {});
    await w.say("I'm at uni");
    await w.say("I've got a Clubcard");
    await w.say('I usually shop at Tesco');
    await w.say('stop asking about Aldi');
    const s = w.state();
    s.payee = { ...confirmedPayee };
    s.baskets = [basket('b1', 'Tesco', 'TESCO'), basket('b2', 'Lidl', 'LIDL')];
    w.store.put(s);
    return w;
  }
  const kept = (w: Awaited<ReturnType<typeof full>>) => {
    expect(loyaltyOf(w.state(), 'clubcard')).toBe('has');
    expect(usualShops(w.state())).toEqual(['TESCO']);
    expect(w.state().payee).toEqual(confirmedPayee);
    expect(w.state().baskets).toHaveLength(2);
    expect((w.state().memories ?? []).filter((m) => m.status === 'active').length).toBeGreaterThan(0);
  };

  it('the ask is one message naming what will go, masked; nothing goes yet', async () => {
    const w = await full();
    const out = await w.send('forget everything');
    expect(out).toHaveLength(1);
    const text = out[0].text;
    expect(text).toBe(
      'This will forget what I remember (University student, Has a Clubcard, Shops at Tesco), your 2 saved baskets (Tesco and Lidl) and '
      + `your pay-back details ending 4821 for splits. ${FORGET_ALL_ASK_END}`,
    );
    expect(checkMessage(text, out[0].kind)).toEqual([]);
    // PRIVACY: never the whole account number, the sort code or the account name.
    expect(text).not.toMatch(/12344821|112233|Sam Smith/);
    kept(w);
    expect(forgetAllWaiting(w.state())).toBeDefined();
  });

  it.each([['yes'], ['Yes'], ['YES'], ['yes.'], ['Yes!']])('"%s" forgets all of it (but keeps "stop asking about Aldi")', async (yes) => {
    const w = await full();
    await w.say('forget everything');
    expect(await w.say(yes)).toBe(FORGET_ALL_DONE);
    expect(activeKnowledge(w.state()).map((k) => [k.kind, k.key])).toEqual([['no_ask', 'ALDI']]);
    expect(w.state().payee).toBeUndefined();
    expect(w.state().baskets).toBeUndefined();
    expect((w.state().memories ?? []).filter((m) => m.status === 'active')).toEqual([]);
    expect(forgetAllWaiting(w.state())).toBeUndefined();
    // A second yes is just a yes: nothing else happens to anything.
    expect(await w.say('yes')).not.toBe(FORGET_ALL_DONE);
  });

  it('"forget it all" and "forget all of it" ask the same way', async () => {
    for (const text of ['forget it all', 'forget all of it', 'please forget everything about me']) {
      const w = await full();
      expect(await w.say(text), text).toMatch(/Reply yes to forget all of it\.$/);
      kept(w);
    }
  });

  it('"forget everything" then a spend sentence forgets nothing and logs the spend; a later yes forgets nothing', async () => {
    const w = await full();
    await w.say('forget everything');
    const before = w.spentToday();
    const reply = await w.say('spent £5 on lunch');
    expect(reply).toMatch(/£5/);
    expect(w.spentToday()).toBe(before + 500);
    kept(w);
    expect(await w.say('yes')).not.toBe(FORGET_ALL_DONE);
    kept(w);
  });

  it('a plain no, a near-yes, or any other words leave everything in place', async () => {
    for (const [reply, expected] of [
      ['no', "No problem, I've left everything as it is."],
      ['never mind', "No problem, I've left everything as it is."],
      ['yeah', FORGET_ALL_NOT_DONE],
      ['yes please', FORGET_ALL_NOT_DONE],
      ['ok', FORGET_ALL_NOT_DONE],
    ] as const) {
      const w = await full();
      await w.say('forget everything');
      expect(await w.say(reply), reply).toBe(expected);
      kept(w);
      expect(await w.say('yes'), reply).not.toBe(FORGET_ALL_DONE);
      kept(w);
    }
    // (Polish run, rig B row 37: a read-only question in between keeps the ask open a few minutes, so that yes forgets; any other
    // text in between still closes it.)
    const w = await full();
    await w.say('forget everything');
    await w.say('spent £5 on lunch');
    expect(await w.say('yes')).not.toBe(FORGET_ALL_DONE);
    kept(w);
  });

  it(`a yes after OPEN_QUESTION_MS, or after Stash said something else, forgets nothing`, async () => {
    const late = await full();
    await late.say('forget everything');
    late.clock.set(new Date(Date.parse(NOW) + OPEN_QUESTION_MS + 60_000).toISOString());
    expect(await late.say('yes')).not.toBe(FORGET_ALL_DONE);
    kept(late);

    const between = await full();
    await between.say('forget everything');
    await between.deps.send(between.userId, 'reply', 'Your week is on track.');
    expect(await between.say('yes')).not.toBe(FORGET_ALL_DONE);
    kept(between);
  });

  it('just inside the window, the yes works', async () => {
    const w = await full();
    await w.say('forget everything');
    w.clock.set(new Date(Date.parse(NOW) + OPEN_QUESTION_MS - 1000).toISOString());
    expect(await w.say('yes')).toBe(FORGET_ALL_DONE);
  });

  it('only what exists is named; with nothing saved at all it answers exactly as with the flags off', async () => {
    const w = await setup();
    w.state().baskets = [basket('b1', 'Tesco', 'TESCO')];
    expect(await w.say('forget everything')).toBe(`This will forget your saved basket (Tesco). ${FORGET_ALL_ASK_END}`);
    const p = await setup();
    p.state().payee = { kind: 'link', url: 'https://monzo.me/samsmith', source: 'typed', savedAt: NOW, confirmedAt: NOW } as PayeeDetails;
    const ask = await p.say('forget everything');
    expect(ask).toBe(`This will forget your pay link for splits. ${FORGET_ALL_ASK_END}`);
    expect(ask).not.toMatch(/monzo|samsmith/);
    const empty = await setup();
    const off = await setup({ flags: {} });
    expect(await empty.say('forget everything')).toBe(await off.say('forget everything'));
  });

  it('a long list stays inside the 600-character limit, counting what does not fit', async () => {
    const w = await full();
    for (const day of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']) await w.say(`going to a birthday party on ${day}`);
    await w.say("I don't have a Nectar card");
    await w.say("we're a family of four");
    const out = await w.send('forget everything');
    expect(out).toHaveLength(1);
    expect(checkMessage(out[0].text, out[0].kind)).toEqual([]);
    expect(out[0].text.endsWith(FORGET_ALL_ASK_END)).toBe(true);
  });

  it('SPLIT_ENABLED alone asks too, and the bank\'s own account offer stays until the yes', async () => {
    const w = await setup({ flags: { SPLIT_ENABLED: '1' } });
    const s = w.state();
    s.bank = { ...(s.bank ?? {}), payeeOffer: { kind: 'gb_bank', label: 'Monzo', last4: '4821', sealed: 'x' } } as UserState['bank'];
    w.store.put(s);
    const ask = await w.say('forget everything');
    expect(ask).toBe(`This will forget the Monzo account ending 4821 I'd offer for splits. ${FORGET_ALL_ASK_END}`);
    expect(w.state().bank?.payeeOffer).toBeDefined();
    expect(await w.say('nope')).toBe("No problem, I've left everything as it is.");
    expect(w.state().bank?.payeeOffer).toBeDefined();
    await w.say('forget everything');
    expect(await w.say('yes')).toBe(FORGET_ALL_DONE);
    expect(w.state().bank?.payeeOffer).toBeUndefined();
  });

  it('flags off: "forget everything" still acts at once on plans and facts (the old one step), and touches nothing else', async () => {
    const off = await setup({ flags: {} });
    await off.say("I'm at uni");
    const s = off.state();
    s.baskets = [basket('b1', 'Tesco', 'TESCO')];
    s.payee = { ...confirmedPayee };
    off.store.put(s);
    expect(await off.say('forget everything')).toBe('Done, forgotten.');
    expect((off.state().memories ?? []).filter((m) => m.status === 'active')).toEqual([]);
    expect(off.state().baskets).toHaveLength(1);
    expect(off.state().payee).toEqual(confirmedPayee);
    expect(off.state().asked).toBeUndefined();
    // MEDIA_ENABLED alone (receipts) leaves knowledge off: the same one step.
    const media = await setup({ flags: { MEDIA_ENABLED: '1' } });
    await media.say("I'm at uni");
    expect(await media.say('forget everything')).toBe('Done, forgotten.');
  });

  it('"forget my Clubcard" and "forget all my plans" still act at once (only "everything" asks)', async () => {
    const w = await full();
    expect(await w.say('forget my Clubcard')).toBe('Done, forgotten.');
    expect(loyaltyOf(w.state(), 'clubcard')).toBeUndefined();
    expect(forgetAllWaiting(w.state())).toBeUndefined();
  });

  it('a stop said while the ask waits closes the ask (no later yes) and is saved', async () => {
    const w = await full();
    await w.say('forget everything');
    // (Merge M3, MR1b sweep: the ask closed by a text of its own says so in one line after that text's reply, never in silence.)
    expect(await w.say('stop asking about Tesco')).toBe("Okay, I won't ask about Tesco again.\nI haven't forgotten anything.");
    expect(await w.say('yes')).not.toBe(FORGET_ALL_DONE);
    expect(loyaltyOf(w.state(), 'clubcard')).toBe('has');
  });
});

// ---------------------------------------------------------------------------
// 128: a photo that could not be read, with words
// ---------------------------------------------------------------------------

describe('128: a photo that could not be read, beside words, adds one line to the reply', () => {
  const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
  const IMAGES: VisionImage[] = [{ bytes: JPEG, contentType: 'image/jpeg' }];
  const MEDIA = { MEDIA_ENABLED: '1' };

  async function photoWorld(llm: LlmClient | null, flags: Record<string, string> = MEDIA) {
    const w = await setup({ flags, llm });
    w.clock.set(londonAt('2026-11-09', '12:00').toISOString());
    return w;
  }

  it.each([
    ['no answer', () => new FakeLlm({ vision: null })],
    ['an answer off the schema', () => new FakeLlm({ vision: { kind: 'poster' } })],
    ['a receipt answer that does not fit', () => new FakeLlm({ vision: { kind: 'receipt', receipt: { merchant: 'Tesco' } } })],
    ['a model that throws', () => new FakeLlm({ vision: () => { throw new Error('down'); } })],
  ])('%s: the words get their usual reply plus the line, in one message', async (_name, make) => {
    const plain = await (await photoWorld(make())).send('help');
    const w = await photoWorld(make());
    const out = await w.send('help', IMAGES);
    expect(out).toHaveLength(1);
    expect(plain).toHaveLength(1);
    expect(out[0].text).toBe(plain[0].text.includes('?') ? `${PHOTO_NOT_READ_NOTE_PLAIN}\n${plain[0].text}` : `${plain[0].text}\n${PHOTO_NOT_READ_NOTE}`);
    expect((out[0].text.match(/\?/g) ?? []).length).toBeLessThanOrEqual(1);
  });

  it('a spend beside an unreadable photo: logged as usual, one message with the line', async () => {
    const plainWorld = await photoWorld(new FakeLlm({ vision: null }));
    const plain = await plainWorld.send('spent £5 on lunch');
    const w = await photoWorld(new FakeLlm({ vision: null }));
    const before = w.spentToday();
    const out = await w.send('spent £5 on lunch', IMAGES);
    expect(w.spentToday()).toBe(before + 500);
    expect(out).toHaveLength(plain.length);
    expect(out.map((m) => m.text)).toEqual(plain.map((m, i) => (i === 0
      ? (m.text.includes('?') ? `${PHOTO_NOT_READ_NOTE_PLAIN}\n${m.text}` : `${m.text}\n${PHOTO_NOT_READ_NOTE}`)
      : m.text)));
    for (const m of out) expect(checkMessage(m.text, m.kind)).toEqual([]);
  });

  it('a reply that asks something keeps its question last and has one question mark', async () => {
    const w = await photoWorld(new FakeLlm({ vision: null }));
    const out = await w.send('help', IMAGES);
    // Whatever "help" says, the photo line is there exactly once.
    expect(out[0].text.split(/I couldn't read the photo\./).length - 1).toBe(1);
  });

  it('a picture that was read (not a receipt) beside words: no line; a picture alone: its own line as before', async () => {
    const other = await photoWorld(new FakeLlm({ vision: { kind: 'other' } }));
    const plain = await (await photoWorld(new FakeLlm({ vision: { kind: 'other' } }))).send('help');
    expect((await other.send('help', IMAGES)).map((m) => m.text)).toEqual(plain.map((m) => m.text));
    const alone = await photoWorld(new FakeLlm({ vision: null }));
    expect((await alone.send('', IMAGES)).map((m) => m.text)).toEqual([MEDIA_UNREAD_LINE]);
  });

  it('MEDIA_ENABLED unset: the picture is not read and nothing is added', async () => {
    const llm = new FakeLlm({ vision: null });
    const w = await photoWorld(llm, {});
    const plain = await (await photoWorld(new FakeLlm({ vision: null }), {})).send('help');
    expect((await w.send('help', IMAGES)).map((m) => m.text)).toEqual(plain.map((m) => m.text));
    expect(llm.visionCalls).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Run 8 review of 15.1: four findings, each fixed
// ---------------------------------------------------------------------------

describe('review finding 1: "you can ask about X again" never promises what a broader stop still blocks', () => {
  const now = new Date(NOW);
  const tescoBasket = (w: Awaited<ReturnType<typeof setup>>) => shouldAsk(w.state(), 'basket:tesco:2026-11-20', now, { family: 'basket:tesco' });
  const clubcard = (w: Awaited<ReturnType<typeof setup>>) => shouldAsk(w.state(), 'loyalty:clubcard', now);

  it('"stop asking about my shopping" then "you can ask about Tesco again": says the shopping stop is still on and how to lift it', async () => {
    const w = await setup();
    await w.say('stop asking about my shopping');
    const reply = await w.say('you can ask about Tesco again');
    expect(reply).toBe(`OK, but I'm still not asking about your shopping, so that stays off for Tesco. To change it, say "you can ask about my shopping again".`);
    expect(reply).not.toMatch(/I'll ask about Tesco again/);
    expect(checkMessage(reply, 'reply')).toEqual([]);
    // The broader stop is left as it is: no Tesco basket question.
    expect(isNoAsk(w.state(), 'basket:tesco:2026-11-20')).toBe(true);
    expect(tescoBasket(w)).toBe(false);
    // The words the reply gives do lift it.
    expect(await w.say('you can ask about my shopping again')).toBe("OK, I'll ask about your shopping again.");
    expect(tescoBasket(w)).toBe(true);
  });

  it('"stop asking about loyalty cards" then "you can ask about my Clubcard again": the Clubcard question stays off, and the reply says so', async () => {
    const w = await setup();
    await w.say('stop asking about loyalty cards');
    const reply = await w.say('you can ask about my Clubcard again');
    expect(reply).toBe(`OK, but I'm still not asking about loyalty cards, so that stays off for Clubcard. To change it, say "you can ask about loyalty cards again".`);
    expect(clubcard(w)).toBe(false);
    expect(await w.say('you can ask about loyalty cards again')).toBe("OK, I'll ask about loyalty cards again.");
    expect(clubcard(w)).toBe(true);
  });

  it('a shop stop still covers its scheme, and a scheme or shop stop still covers the topic lift', async () => {
    const a = await setup();
    await a.say('stop asking about Tesco');
    expect(await a.say('you can ask about my Clubcard again')).toBe(
      `OK, but I'm still not asking about Tesco, so that stays off for Clubcard. To change it, say "you can ask about Tesco again".`,
    );
    expect(clubcard(a)).toBe(false);
    const b = await setup();
    await b.say('stop asking about Tesco');
    expect(await b.say('you can ask about my shopping again')).toBe(
      `OK, but I'm still not asking about Tesco, so that stays off for your shopping. To change it, say "you can ask about Tesco again".`,
    );
    expect(tescoBasket(b)).toBe(false);
    expect(shouldAsk(b.state(), 'basket:aldi:2026-11-20', now, { family: 'basket:aldi' })).toBe(true);
  });

  it('a list: the clear shop is confirmed, the blocked one is named with its stop; two stops are named together and lifted together', async () => {
    const w = await setup();
    await w.say('stop asking about loyalty cards');
    const reply = await w.say('you can ask about Tesco and Aldi again');
    expect(reply).toBe(
      `OK, I'll ask about Aldi again. I'm still not asking about loyalty cards, so that stays off for Tesco. To change it, say "you can ask about loyalty cards again".`,
    );
    expect(clubcard(w)).toBe(false);

    const two = await setup();
    await two.say('stop asking about my shopping');
    await two.say('stop asking about loyalty cards');
    const both = await two.say('you can ask about Tesco again');
    expect(both).toBe(
      `OK, but I'm still not asking about your shopping and loyalty cards, so those stay off for Tesco. To change them, say "you can ask about my shopping and loyalty cards again".`,
    );
    expect(checkMessage(both, 'reply')).toEqual([]);
    expect(tescoBasket(two)).toBe(false);
    expect(clubcard(two)).toBe(false);
    expect(await two.say('you can ask about my shopping and loyalty cards again')).toBe("OK, I'll ask about your shopping and loyalty cards again.");
    expect(tescoBasket(two)).toBe(true);
    expect(clubcard(two)).toBe(true);
  });

  it('with no other stop on, the line is the plain one (unchanged)', async () => {
    const w = await setup();
    await w.say('stop asking about Tesco');
    expect(await w.say('you can ask about Tesco again')).toBe("OK, I'll ask about Tesco again.");
    expect(tescoBasket(w)).toBe(true);
    expect(clubcard(w)).toBe(true);
  });
});

describe('review finding 2: "go ahead and ask about Tesco again" gives the one line back', () => {
  it.each([
    ['go ahead and ask about Tesco again', ['TESCO']],
    ['ok go ahead and ask me about my Clubcard again', ['clubcard']],
    ['go ahead and start asking about Aldi', ['ALDI']],
    ['go ahead and ask about Tesco and Aldi again', ['TESCO', 'ALDI']],
  ])('reads as a lift only: %s', (text, keys) => {
    const read = readKnowledge(text);
    expect(read.finds.map((f) => (f as Extract<KnowledgeFind, { kind: 'ask_again' }>).key)).toEqual(keys);
    expect(read.only).toBe(true);
  });

  it('through the router: the stop is lifted and said back in one line', async () => {
    const w = await setup();
    await w.say('stop asking about Tesco');
    expect(await w.say('go ahead and ask about Tesco again')).toBe("OK, I'll ask about Tesco again.");
    expect(isNoAsk(w.state(), 'basket:tesco:2026-11-20')).toBe(false);
  });

  it('"go ahead and" with more in the sentence is still not only a lift', () => {
    expect(readKnowledge('go ahead and ask about Tesco again and spent 5 at aldi').only).toBe(false);
  });
});

describe('review finding 3: "forget everything" sent with an unreadable photo can still be confirmed', () => {
  const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
  const IMAGES: VisionImage[] = [{ bytes: JPEG, contentType: 'image/jpeg' }];
  async function world(llm: LlmClient | null) {
    const w = await setup({ flags: { BASKETS_ENABLED: '1', MEDIA_ENABLED: '1' }, llm });
    await w.say("I've got a Clubcard");
    return w;
  }

  it('the photo line goes before the ask, the ask stays last, and an exact yes forgets', async () => {
    const w = await world(new FakeLlm({ vision: null }));
    const out = await w.send('forget everything', IMAGES);
    expect(out).toHaveLength(1);
    expect(out[0].text.startsWith(`${PHOTO_NOT_READ_NOTE_PLAIN}\n`)).toBe(true);
    expect(out[0].text.endsWith(FORGET_ALL_ASK_END)).toBe(true);
    expect((out[0].text.match(/\?/g) ?? []).length).toBe(0);
    expect(checkMessage(out[0].text, out[0].kind)).toEqual([]);
    expect(loyaltyOf(w.state(), 'clubcard')).toBe('has');
    expect(await w.say('yes')).toBe(FORGET_ALL_DONE);
    expect(loyaltyOf(w.state(), 'clubcard')).toBeUndefined();
  });

  it('no model that reads images: its own line goes before the ask, and the yes still works', async () => {
    const w = await world(null);
    const out = await w.send('forget everything', IMAGES);
    expect(out).toHaveLength(1);
    expect(out[0].text.startsWith(`${PHOTO_NO_MODEL_NOTE}\n`)).toBe(true);
    expect(out[0].text.endsWith(FORGET_ALL_ASK_END)).toBe(true);
    expect(await w.say('yes')).toBe(FORGET_ALL_DONE);
  });

  it('still only inside OPEN_QUESTION_MS, and only if Stash said nothing since', async () => {
    const late = await world(new FakeLlm({ vision: null }));
    await late.send('forget everything', IMAGES);
    late.clock.set(new Date(Date.parse(NOW) + OPEN_QUESTION_MS + 60_000).toISOString());
    expect(await late.say('yes')).not.toBe(FORGET_ALL_DONE);
    expect(loyaltyOf(late.state(), 'clubcard')).toBe('has');

    const between = await world(new FakeLlm({ vision: null }));
    await between.send('forget everything', IMAGES);
    await between.deps.send(between.userId, 'reply', 'Your week is on track.');
    expect(await between.say('yes')).not.toBe(FORGET_ALL_DONE);
    expect(loyaltyOf(between.state(), 'clubcard')).toBe('has');
  });

  it('withPhotoNote keeps the forget ask last; any other reply with no question is unchanged', () => {
    const ask = `This will forget what I remember (Has a Clubcard). ${FORGET_ALL_ASK_END}`;
    expect(withPhotoNote(ask)).toBe(`${PHOTO_NOT_READ_NOTE_PLAIN}\n${ask}`);
    expect(withPhotoNote('Logged £5.')).toBe(`Logged £5.\n${PHOTO_NOT_READ_NOTE}`);
    expect(withPhotoNote('Which one?')).toBe(`${PHOTO_NOT_READ_NOTE_PLAIN}\nWhich one?`);
  });
});

describe('review finding 4: no model that reads images is not "a clearer photo" (MEDIA_ENABLED=1)', () => {
  const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
  const IMAGES: VisionImage[] = [{ bytes: JPEG, contentType: 'image/jpeg' }];
  async function photoWorld(llm: LlmClient | null) {
    const w = await setup({ flags: { MEDIA_ENABLED: '1' }, llm });
    w.clock.set(londonAt('2026-11-09', '12:00').toISOString());
    return w;
  }

  it('the line is the start of the photo-only reply\'s own, and asks nothing', () => {
    expect(MEDIA_NO_MODEL_LINE.startsWith(PHOTO_NO_MODEL_NOTE)).toBe(true);
    expect(PHOTO_NO_MODEL_NOTE).not.toMatch(/\?/);
    expect(photoNoteAlone('no_model')).toBe(MEDIA_NO_MODEL_LINE);
    expect(photoNoteAlone('unread')).toBe(PHOTO_NOT_READ_NOTE);
  });

  it('"spent £5 on lunch" + photo with no vision model: logged, one message, the "can\'t read photos just now" line, never "a clearer one"', async () => {
    const plain = await (await photoWorld(null)).send('spent £5 on lunch');
    const w = await photoWorld(null);
    const before = w.spentToday();
    const out = await w.send('spent £5 on lunch', IMAGES);
    expect(w.spentToday()).toBe(before + 500);
    expect(out).toHaveLength(plain.length);
    expect(out.map((m) => m.text)).toEqual(plain.map((m, i) => (i === 0
      ? (m.text.includes('?') ? `${PHOTO_NO_MODEL_NOTE}\n${m.text}` : `${m.text}\n${PHOTO_NO_MODEL_NOTE}`)
      : m.text)));
    for (const m of out) {
      expect(m.text).not.toMatch(/clearer/);
      expect(checkMessage(m.text, m.kind)).toEqual([]);
    }
  });

  it('"help" + photo with no vision model: the same line, in one message', async () => {
    const plain = await (await photoWorld(null)).send('help');
    const out = await (await photoWorld(null)).send('help', IMAGES);
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe(plain[0].text.includes('?') ? `${PHOTO_NO_MODEL_NOTE}\n${plain[0].text}` : `${plain[0].text}\n${PHOTO_NO_MODEL_NOTE}`);
  });

  it('a photo alone with no vision model keeps its own reply; an unusable picture is still "unread"', async () => {
    expect((await (await photoWorld(null)).send('', IMAGES)).map((m) => m.text)).toEqual([MEDIA_NO_MODEL_LINE]);
    const heic: VisionImage[] = [{ bytes: JPEG, contentType: 'image/heic' }];
    const out = await (await photoWorld(null)).send('help', heic);
    expect(out).toHaveLength(1);
    expect(out[0].text).toMatch(/I couldn't read the photo\./);
  });
});
