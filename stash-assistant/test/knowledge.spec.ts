// Task 9.3: knowledge (loyalty cards, usual shops, "stop asking about", household) and the ask-once ledger.
// Rules only, behind BASKETS_ENABLED / SPLIT_ENABLED: with every flag unset nothing here is reachable.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import { handleInbound } from '../src/brain/router';
import { buildChatContext, MEMORY_LINES_MAX, memoryLinesForPrompt, refresh } from '../src/brain/context';
import { NOTHING_KEPT } from '../src/copy/memory';
import { buildClassifySystemPrompt, buildReplySystemPrompt } from '../src/brain/prompt';
import { createOpenAiClient } from '../src/brain/openai';
import { checkMessage } from '../src/copy/format';
import { rememberedAll } from '../src/copy/knowledge';
import {
  ASK_IGNORED_AFTER_MS, IGNORES_TO_STOP, activeKnowledge, contactSplit, getKnowledge, householdOf, isNoAsk, knowledgeLinesForPrompt,
  knowledgeOn, loyaltyOf, readKnowledge, recordAsk, setContact, setKnowledge, setLoyalty, setNoAsk, setUsualBasket, settleAsk, shopKeyFromWords,
  shouldAsk, usualBasket, usualShops, type KnowledgeFind,
} from '../src/brain/knowledge';
import { shopKeyOf } from '../src/prices/book';
import type { Deps, LlmClient, PayeeDetails, UserState } from '../src/types';

const NOW = '2026-11-09T10:00:00Z';

async function setup(o: { flags?: Record<string, string>; llm?: LlmClient | null } = {}) {
  // The flags are process-wide: each world puts its own back before every text, so two worlds in one test never share them.
  const useFlags = () => {
    vi.unstubAllEnvs();
    for (const [k, v] of Object.entries(o.flags ?? { BASKETS_ENABLED: '1' })) vi.stubEnv(k, v);
  };
  useFlags();
  const store = createStore();
  const clock = createClock(NOW);
  const deps: Deps = { store, clock, llm: o.llm ?? null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam Smith', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'skipped';
  const say = async (text: string) => {
    useFlags();
    return (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text).join('\n');
  };
  return { deps, store, clock, userId, state: () => store.require(userId), say, useFlags };
}

afterEach(() => { vi.unstubAllEnvs(); });

const at = (iso: string) => new Date(iso);
const confirmedPayee: PayeeDetails = {
  kind: 'gb_bank', accountName: 'Sam Smith', sortCode: '112233', accountNumber: '12344821', source: 'typed',
  savedAt: '2026-11-09T09:00:00.000Z', confirmedAt: '2026-11-09T09:01:00.000Z',
};

// ---------------------------------------------------------------------------
// The sentence table
// ---------------------------------------------------------------------------

const SAVES: [string, KnowledgeFind[]][] = [
  ["I've got a Clubcard", [{ kind: 'loyalty', scheme: 'clubcard', value: 'has' }]],
  ['I have a Tesco Clubcard', [{ kind: 'loyalty', scheme: 'clubcard', value: 'has' }]],
  ["yes I've got a Nectar card", [{ kind: 'loyalty', scheme: 'nectar', value: 'has' }]],
  ['I use Lidl Plus', [{ kind: 'loyalty', scheme: 'lidl_plus', value: 'has' }]],
  ["I've got Lidl+", [{ kind: 'loyalty', scheme: 'lidl_plus', value: 'has' }]],
  ['got an Asda Rewards card', [{ kind: 'loyalty', scheme: 'asda_rewards', value: 'has' }]],
  ["I've got a More card", [{ kind: 'loyalty', scheme: 'more', value: 'has' }]],
  ["I don't have a Nectar card", [{ kind: 'loyalty', scheme: 'nectar', value: 'has_not' }]],
  ["I haven't got a Clubcard", [{ kind: 'loyalty', scheme: 'clubcard', value: 'has_not' }]],
  ['no clubcard', [{ kind: 'loyalty', scheme: 'clubcard', value: 'has_not' }]],
  ['I usually shop at Aldi', [{ kind: 'usual_shop', shopKey: 'ALDI' }]],
  ['I do my weekly shop at Lidl', [{ kind: 'usual_shop', shopKey: 'LIDL' }]],
  ["Sainsbury's is my usual supermarket", [{ kind: 'usual_shop', shopKey: 'SAINSBURYS' }]],
  ['I mostly shop at Aldi and Lidl', [{ kind: 'usual_shop', shopKey: 'ALDI' }, { kind: 'usual_shop', shopKey: 'LIDL' }]],
  ['I normally go to Tescos', [{ kind: 'usual_shop', shopKey: 'TESCO' }]],
  ['I usually shop at Marks and Spencer or the Co-op', [{ kind: 'usual_shop', shopKey: 'M&S' }, { kind: 'usual_shop', shopKey: 'CO-OP' }]],
  ['stop asking about Tesco', [{ kind: 'no_ask', key: 'TESCO', label: 'Tesco' }]],
  ["please don't ask me about my shopping anymore", [{ kind: 'no_ask', key: 'basket', label: 'your shopping' }]],
  ["it's just me", [{ kind: 'household', value: 'just_me' }]],
  ['I live on my own', [{ kind: 'household', value: 'just_me' }]],
  ["we're a family of four", [{ kind: 'household', value: 'four' }]],
  ["there's two of us", [{ kind: 'household', value: 'two' }]],
];

const SAVES_NOTHING: string[] = [
  'do you have a clubcard?', // a question
  'have I got a nectar card?', // a question
  'I usually shop at Aldi?', // a question
  'my mum has a Clubcard', // someone else
  'my sister usually shops at Aldi', // someone else
  'I used to have a Clubcard', // the past
  'I used to shop at Aldi', // the past
  'I lost my Clubcard', // the past
  "I think I've got a Clubcard", // a hedge
  'I might shop at Aldi', // a hedge
  'maybe just me', // a hedge
  "I don't have a clue about Clubcard prices", // a negation of something else
  "I haven't got my Clubcard on me", // a negation of something else (they do have one)
  "I don't usually shop at Aldi", // a negation of the habit, not a statement of one
  'just me', // too bare to be about who lives at home
  "it's just me and my partner", // relationships: no pattern
  "it's just me, my partner and the kids", // not "just me"
  'stop asking about my rent', // a target Stash does not know
  'I usually shop at the corner shop', // a shop Stash does not know
  "I'm vegan", // diet: no pattern
  "I'm Muslim", // religion: no pattern
  "I've got diabetes", // health: no pattern
  'the Clubcard price was £2', // a price, not a card
  "I've got £50 in cash", // money they have
];

describe('the sentence table (rules only)', () => {
  it('has at least 12 that save and 12 that save nothing', () => {
    expect(SAVES.length).toBeGreaterThanOrEqual(12);
    expect(SAVES_NOTHING.length).toBeGreaterThanOrEqual(12);
  });

  it.each(SAVES)('saves: %s', (text, finds) => {
    const read = readKnowledge(text);
    expect(read.finds).toEqual(finds);
    expect(read.only).toBe(true);
  });

  it.each(SAVES_NOTHING.map((t) => [t]))('saves nothing: %s', (text) => {
    expect(readKnowledge(text).finds).toEqual([]);
  });

  it('keeps shop keys the same as the price book (prices/book.ts shopKeyOf)', () => {
    expect(shopKeyFromWords('tescos')).toBe(shopKeyOf('Tesco'));
    expect(shopKeyFromWords("sainsbury's")).toBe(shopKeyOf('SAINSBURYS 1234'));
    expect(shopKeyFromWords('m&s')).toBe('M&S');
    expect(shopKeyFromWords('the corner shop')).toBeNull();
  });
});

describe('capture through the chat, with BASKETS_ENABLED=1', () => {
  it.each(SAVES)('saves and answers in one short line: %s', async (text, finds) => {
    const w = await setup();
    const reply = await w.say(text);
    expect(checkMessage(reply, 'reply')).toEqual([]);
    expect(reply).not.toContain('?');
    expect(reply.length).toBeLessThan(80);
    expect(reply).not.toMatch(/not sure what you mean/);
    const kinds = activeKnowledge(w.state()).map((k) => `${k.kind}:${k.key}`);
    for (const f of finds) {
      const key = f.kind === 'loyalty' ? `loyalty:${f.scheme}` : f.kind === 'usual_shop' ? `usual_shop:${f.shopKey}` : f.kind === 'no_ask' ? `no_ask:${f.key}` : 'household:household';
      expect(kinds).toContain(key);
    }
  });

  it.each(SAVES_NOTHING.map((t) => [t]))('saves nothing in the chat: %s', async (text) => {
    const w = await setup();
    await w.say(text);
    expect(activeKnowledge(w.state())).toEqual([]);
  });

  it('works with SPLIT_ENABLED=1 too, and is off for any other value', async () => {
    expect(knowledgeOn({ SPLIT_ENABLED: '1' })).toBe(true);
    expect(knowledgeOn({ BASKETS_ENABLED: '1' })).toBe(true);
    expect(knowledgeOn({})).toBe(false);
    expect(knowledgeOn({ BASKETS_ENABLED: 'true', SPLIT_ENABLED: 'yes', SEARCH_ENABLED: '1', MEDIA_ENABLED: '1' })).toBe(false);
    const w = await setup({ flags: { SPLIT_ENABLED: '1' } });
    expect(await w.say("I've got a Clubcard")).toBe("Got it, you've got a Clubcard.");
    expect(loyaltyOf(w.state(), 'clubcard')).toBe('has');
  });

  it('never swallows a spend: "got a clubcard, spent £12 at tesco" logs £12 and keeps the card quietly', async () => {
    const off = await setup({ flags: {} });
    const offReply = await off.say('got a clubcard, spent £12 at tesco');
    const on = await setup();
    const before = on.state().txns.length;
    const reply = await on.say('got a clubcard, spent £12 at tesco');
    expect(reply).toBe(offReply); // the same spend reply as with the flag off
    expect(reply).toMatch(/£12/);
    const added = on.state().txns.slice(before);
    expect(added).toHaveLength(1);
    expect(added[0].amount).toBe(-1200);
    expect(loyaltyOf(on.state(), 'clubcard')).toBe('has');
  });

  it('a spend with a usual shop in it still logs: "I usually shop at Aldi and spent £30 there today"', async () => {
    const w = await setup();
    const before = w.state().txns.length;
    const reply = await w.say('I usually shop at Aldi, spent £30 there today');
    expect(reply).toMatch(/£30/);
    expect(w.state().txns.slice(before).map((t) => t.amount)).toEqual([-3000]);
    expect(usualShops(w.state())).toEqual(['ALDI']);
  });

  it('keeps only a "stop asking" while a question is waiting (the text is most likely its answer)', async () => {
    const w = await setup();
    const s = w.state();
    // One of the persona's own questions, asked just now and waiting.
    expect(s.questions.length).toBeGreaterThan(0);
    Object.assign(s.questions[0], { status: 'asked', askedAt: NOW });
    await w.say("it's just me");
    expect(householdOf(w.state())).toBeUndefined();
    recordAsk(w.state(), 'basket:tesco:2026-11-09', 'asked', at(NOW));
    await w.say('stop asking about Tesco');
    expect(isNoAsk(w.state(), 'basket:tesco:2026-11-09')).toBe(true);
    expect(w.state().asked?.find((e) => e.key === 'basket:tesco:2026-11-09')?.outcome).toBe('declined');
  });

  // Hardening round 4 (item 1) changed this: a flow takes only a plain answer to what it asked, so "I've got a Clubcard" while the goal
  // waits for 1, 2 or 3 is handled as itself (kept as knowledge), and the goal waits, offered again, with nothing about it changed.
  it('a fact told while a flow waits is kept as itself; the flow still waits for its answer', async () => {
    const w = await setup();
    await w.say('save £400 for a holiday by March'); // a goal flow asks to confirm
    expect(w.state().flow).toBeDefined();
    const out = await w.say("I've got a Clubcard");
    expect(loyaltyOf(w.state(), 'clubcard')).toBeDefined();
    expect(out.split('\n').at(-1)).toMatch(/^Still want the Holiday goal\?/);
    expect(w.state().flow).toMatchObject({ type: 'goal', awaiting: 'confirm' });
    expect(w.state().goals).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// The ask-once ledger
// ---------------------------------------------------------------------------

function bare(): UserState {
  return { profile: {}, txns: [], rules: [], questions: [], goals: [], outbox: [], inbox: [], flags: {}, guardLog: [] } as unknown as UserState;
}

describe('the ask-once ledger', () => {
  const t0 = at('2026-11-09T10:00:00Z');
  const later = (h: number) => new Date(t0.getTime() + h * 3_600_000);

  it('asks a new question once, and not again while it waits', () => {
    const s = bare();
    expect(shouldAsk(s, 'loyalty:clubcard', t0)).toBe(true);
    recordAsk(s, 'loyalty:clubcard', 'asked', t0);
    expect(shouldAsk(s, 'loyalty:clubcard', later(1))).toBe(false);
  });

  it('an answered ask is never asked again', () => {
    const s = bare();
    recordAsk(s, 'loyalty:clubcard', 'asked', t0);
    settleAsk(s, 'loyalty:clubcard', 'answered', later(1));
    for (const h of [2, 48, 24 * 400]) expect(shouldAsk(s, 'loyalty:clubcard', later(h))).toBe(false);
    expect(s.asked).toEqual([{ key: 'loyalty:clubcard', at: t0.toISOString(), outcome: 'answered' }]);
  });

  it('a declined ask is never asked again, and a decline stops its whole family', () => {
    const s = bare();
    recordAsk(s, 'basket:tesco:2026-11-09', 'asked', t0);
    settleAsk(s, 'basket:tesco:2026-11-09', 'declined', later(1));
    expect(shouldAsk(s, 'basket:tesco:2026-11-09', later(24 * 30))).toBe(false);
    expect(shouldAsk(s, 'basket:tesco:2026-11-30', later(24 * 30), { family: 'basket:tesco' })).toBe(false);
    expect(shouldAsk(s, 'basket:aldi:2026-11-30', later(24 * 30), { family: 'basket:aldi' })).toBe(true);
  });

  it(`two ignores stop it (IGNORES_TO_STOP = ${IGNORES_TO_STOP}), counted across the family`, () => {
    expect(IGNORES_TO_STOP).toBe(2);
    const s = bare();
    const opts = { family: 'basket:tesco' };
    recordAsk(s, 'basket:tesco:2026-11-09', 'asked', t0);
    settleAsk(s, 'basket:tesco:2026-11-09', 'ignored', later(25));
    expect(shouldAsk(s, 'basket:tesco:2026-11-23', later(24 * 14), opts)).toBe(true);
    recordAsk(s, 'basket:tesco:2026-11-23', 'asked', later(24 * 14));
    // Never settled: still waiting after ASK_IGNORED_AFTER_MS counts as the second ignore.
    const after = new Date(later(24 * 14).getTime() + ASK_IGNORED_AFTER_MS + 1);
    expect(shouldAsk(s, 'basket:tesco:2026-12-07', after, opts)).toBe(false);
    expect(shouldAsk(s, 'basket:tesco:2027-03-01', later(24 * 120), opts)).toBe(false);
  });

  it('a question asked again after its waiting entry ran out counts the old one as ignored', () => {
    const s = bare();
    recordAsk(s, 'find:air fryer', 'asked', t0);
    recordAsk(s, 'find:air fryer', 'asked', later(30));
    expect(s.asked?.map((e) => e.outcome)).toEqual(['ignored', undefined]);
    settleAsk(s, 'find:air fryer', 'ignored', later(60));
    expect(shouldAsk(s, 'find:air fryer', later(90))).toBe(false);
  });

  it('respects a later task\'s own spacing (minGapMs)', () => {
    const s = bare();
    const gap = 14 * 24 * 3_600_000;
    recordAsk(s, 'basket:tesco:2026-11-09', 'answered', t0);
    expect(shouldAsk(s, 'basket:tesco:2026-11-12', later(72), { family: 'basket:tesco', minGapMs: gap })).toBe(false);
    expect(shouldAsk(s, 'basket:tesco:2026-11-24', later(24 * 15), { family: 'basket:tesco', minGapMs: gap })).toBe(true);
  });

  it('"stop asking about Tesco" stops every Tesco question and the Clubcard question; keys compare without case', () => {
    const s = bare();
    setNoAsk(s, 'TESCO', t0);
    expect(shouldAsk(s, 'basket:tesco:2026-11-09', t0)).toBe(false);
    expect(shouldAsk(s, 'Loyalty:Clubcard', t0)).toBe(false);
    expect(shouldAsk(s, 'loyalty:nectar', t0)).toBe(true);
    expect(shouldAsk(s, 'basket:aldi:2026-11-09', t0)).toBe(true);
    setNoAsk(s, 'basket', t0);
    expect(shouldAsk(s, 'basket:aldi:2026-11-09', t0)).toBe(false);
  });

  it('a forgotten no_ask is not used, and an empty key is never asked', () => {
    const s = bare();
    setNoAsk(s, 'ALDI', t0);
    s.knowledge![0].status = 'forgotten';
    expect(shouldAsk(s, 'basket:aldi:x', t0)).toBe(true);
    expect(shouldAsk(s, '  ', t0)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Setters later tasks use
// ---------------------------------------------------------------------------

describe('setters and getters for later tasks', () => {
  const t0 = at(NOW);
  it('usual basket: shop -> item list', () => {
    const s = bare();
    expect(usualBasket(s, 'TESCO')).toBeNull();
    setUsualBasket(s, 'TESCO', ['milk', 'bread', ' chicken '], 'receipt', t0);
    expect(usualBasket(s, 'tesco')).toEqual(['milk', 'bread', 'chicken']);
    setUsualBasket(s, 'TESCO', ['milk'], 'receipt', t0);
    expect(usualBasket(s, 'TESCO')).toEqual(['milk']);
    expect(activeKnowledge(s, 'usual_basket')).toHaveLength(1);
    expect(setUsualBasket(s, 'ALDI', ['', '  '], 'said', t0)).toBeNull();
  });

  it('contact: first name only -> the last split', () => {
    const s = bare();
    setContact(s, 'Jay Patel', 'split_1', t0);
    setContact(s, 'jay', 'split_2', t0);
    expect(contactSplit(s, 'Jay')).toBe('split_2');
    expect(getKnowledge(s, 'contact', 'jay')?.key).toBe('jay');
    expect(JSON.stringify(s.knowledge)).not.toContain('Patel');
    expect(setContact(s, '07700 900123', 'split_3', t0)).toBeNull();
  });

  it('loyalty: one active item per scheme, the newest answer wins', () => {
    const s = bare();
    setLoyalty(s, 'clubcard', 'has_not', 'said', t0);
    setLoyalty(s, 'clubcard', 'has', 'answer', t0);
    expect(loyaltyOf(s, 'clubcard')).toBe('has');
    expect(activeKnowledge(s, 'loyalty')).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// "what do you remember" and "forget"
// ---------------------------------------------------------------------------

describe('"what do you remember" and "forget", with BASKETS_ENABLED=1', () => {
  it('lists memories and knowledge together, bank details masked to the last four', async () => {
    const w = await setup();
    await w.say("I'm at uni");
    await w.say("I've got a Clubcard");
    await w.say('I usually shop at Aldi');
    w.state().payee = confirmedPayee;
    const reply = await w.say('what do you remember');
    expect(reply).toMatch(/^Here's what I know:\n\n• University student/); // (quality push: the shared list layout)
    expect(reply).toContain('Has a Clubcard');
    expect(reply).toContain('Shops at Aldi');
    expect(reply).toMatch(/your pay-back details ending 4821/i);
    expect(reply).not.toContain('12344821');
    expect(reply).not.toContain('112233');
    expect(checkMessage(reply, 'reply')).toEqual([]);
  });

  it('an unconfirmed payee draft is not listed', async () => {
    const w = await setup();
    w.state().payee = { ...confirmedPayee, confirmedAt: undefined };
    expect(await w.say('what do you remember')).not.toMatch(/bank details/);
  });

  it('stays inside 600 characters however much is kept', () => {
    const parts = Array.from({ length: 80 }, (_, i) => `Something kept number ${i}`);
    const text = rememberedAll(parts);
    expect(text.length).toBeLessThanOrEqual(600);
    expect(text).toMatch(/\(and \d+ more\)\n\nTo remove one, say forget and what it is\.$/); // (quality push: list layout)
    expect(checkMessage(text, 'reply')).toEqual([]);
  });

  it('"forget my Clubcard", "forget Tesco" and "forget my bank details" each remove one', async () => {
    const w = await setup();
    await w.say("I've got a Clubcard");
    await w.say('I usually shop at Tesco');
    await w.say('I usually shop at Aldi');
    w.state().payee = confirmedPayee;

    expect(await w.say('forget my Clubcard')).toBe('Done, forgotten.');
    expect(loyaltyOf(w.state(), 'clubcard')).toBeUndefined();
    expect(usualShops(w.state())).toEqual(['TESCO', 'ALDI']);

    expect(await w.say('forget Tesco')).toBe('Done, forgotten.');
    expect(usualShops(w.state())).toEqual(['ALDI']);
    expect(w.state().payee).toEqual(confirmedPayee);

    expect(await w.say('forget my bank details')).toBe("Done, I've removed your pay-back details.");
    expect(w.state().payee).toBeUndefined();
    expect(usualShops(w.state())).toEqual(['ALDI']);
    expect(await w.say('forget my bank details')).toBe("I don't have that saved.");
  });

  it('"forget everything" clears memories, knowledge and bank details, but keeps "stop asking about Tesco"', async () => {
    const w = await setup();
    await w.say("I'm at uni");
    await w.say("I've got a Clubcard");
    await w.say('stop asking about Tesco');
    w.state().payee = confirmedPayee;
    // Run 8 task 15.1 (question 122): it asks first, then an exact yes does it.
    expect(await w.say('forget everything')).toMatch(/Reply yes to forget all of it\.$/);
    expect(await w.say('yes')).toBe("Done, I've forgotten all of it.");
    expect(activeKnowledge(w.state()).map((k) => k.kind)).toEqual(['no_ask']);
    expect(w.state().payee).toBeUndefined();
    expect((w.state().memories ?? []).filter((m) => m.status === 'active')).toEqual([]);
  });

  it('a bare "forget it" still deletes nothing', async () => {
    const w = await setup();
    await w.say("I've got a Clubcard");
    expect(await w.say('forget it')).toBe("No problem, I've left everything as it is.");
    expect(loyaltyOf(w.state(), 'clubcard')).toBe('has');
  });
});

// ---------------------------------------------------------------------------
// Rework round 1: a forget never swallows a spend or a question
// ---------------------------------------------------------------------------

describe('a forget with anything else in it carries on exactly as with the flags off', () => {
  const MIXED = ['forget all that, I spent £10 on lunch', 'forget all that. spent £10 on lunch', 'forget all that, what can I spend today'];

  it.each(MIXED.map((t) => [t]))('fresh person, nothing saved: %s', async (text) => {
    const off = await setup({ flags: {} });
    const offBefore = off.state().txns.length;
    const offReply = await off.say(text);
    const offAdded = off.state().txns.slice(offBefore).map((t) => t.amount);
    const on = await setup();
    const before = on.state().txns.length;
    const reply = await on.say(text);
    expect(reply).toBe(offReply);
    expect(reply).not.toBe("I don't have that saved.");
    expect(on.state().txns.slice(before).map((t) => t.amount)).toEqual(offAdded);
  });

  it('"forget all that, I spent £10 on lunch" logs -1000 with the flag on', async () => {
    const w = await setup();
    const before = w.state().txns.length;
    await w.say('forget all that, I spent £10 on lunch');
    expect(w.state().txns.slice(before).map((t) => t.amount)).toEqual([-1000]);
  });

  it('"forget tesco, spent £20 at aldi" with Tesco saved logs -2000 and keeps Tesco', async () => {
    const w = await setup();
    await w.say('I usually shop at Tesco');
    const before = w.state().txns.length;
    const reply = await w.say('forget tesco, spent £20 at aldi');
    expect(reply).toMatch(/£20/);
    expect(w.state().txns.slice(before).map((t) => t.amount)).toEqual([-2000]);
    expect(usualShops(w.state())).toEqual(['TESCO']);
  });

  it('"forget all my plans" leaves the loyalty card and the bank details (memory forgets its plans as before)', async () => {
    const w = await setup();
    await w.say('going out for drinks on Friday');
    await w.say("I've got a Clubcard");
    w.state().payee = confirmedPayee;
    const off = await setup({ flags: {} });
    await off.say('going out for drinks on Friday');
    const offReply = await off.say('forget all my plans');
    expect(await w.say('forget all my plans')).toBe(offReply);
    expect(loyaltyOf(w.state(), 'clubcard')).toBe('has');
    expect(w.state().payee).toEqual(confirmedPayee);
    expect((w.state().memories ?? []).filter((m) => m.status === 'active')).toEqual([]);
  });

  it('only the whole phrases "forget everything", "forget it all", "forget all of it" mean everything', async () => {
    for (const text of ['forget everything', 'forget it all', 'forget all of it']) {
      const w = await setup();
      await w.say("I've got a Clubcard");
      w.state().payee = confirmedPayee;
      // Run 8 task 15.1 (question 122): it asks first, then an exact yes does it.
      expect(await w.say(text)).toMatch(/Reply yes to forget all of it\.$/);
      expect(await w.say('yes')).toBe("Done, I've forgotten all of it.");
      expect(loyaltyOf(w.state(), 'clubcard')).toBeUndefined();
      expect(w.state().payee).toBeUndefined();
    }
  });

  it('a forget that removes nothing is not answered by knowledge (routing carries on)', async () => {
    const w = await setup();
    const off = await setup({ flags: {} });
    for (const text of ['forget everything', 'forget my clubcard', 'forget tesco']) expect(await w.say(text)).toBe(await off.say(text));
  });

  it('"forget the family dinner" does not delete who lives at home', async () => {
    const w = await setup();
    await w.say("we're a family of four");
    await w.say('forget the family dinner');
    expect(householdOf(w.state())).toBe('four');
    expect(await w.say('forget the household')).toBe('Done, forgotten.');
    expect(householdOf(w.state())).toBeUndefined();
  });

  it('"there are N of us" is who lives at home only when the text has no amount, or says "at home"', () => {
    expect(readKnowledge('there are 4 of us. dinner was 80').finds).toEqual([]);
    expect(readKnowledge("there's two of us. spent £30 on dinner").finds).toEqual([]);
    expect(readKnowledge("it's the three of us. the bill was 45 quid").finds).toEqual([]);
    expect(readKnowledge('there are 4 of us at home. spent £30 on dinner').finds).toEqual([{ kind: 'household', value: 'four' }]);
    expect(readKnowledge('there are 4 of us').finds).toEqual([{ kind: 'household', value: 'four' }]);
  });
});

// ---------------------------------------------------------------------------
// Delete
// ---------------------------------------------------------------------------

describe('delete removes everything', () => {
  it('"delete my data" + DELETE leaves no knowledge, ledger or payee for the person', async () => {
    const w = await setup();
    await w.say("I've got a Clubcard");
    await w.say('stop asking about Tesco');
    const s = w.state();
    recordAsk(s, 'loyalty:nectar', 'answered', at(NOW));
    setContact(s, 'Jay', 'split_1', at(NOW));
    s.payee = confirmedPayee;
    w.store.put(s);
    await w.say('delete my data');
    await w.say('DELETE');
    expect(w.store.get(w.userId)).toBeUndefined();
    const everything = JSON.stringify(w.store.list());
    for (const word of ['clubcard', 'TESCO', 'loyalty:nectar', 'split_1', '12344821']) expect(everything).not.toContain(word);
    // Signing up again with the same number starts empty.
    const again = await signUp(w.deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    const fresh = w.store.require(again.userId);
    expect(fresh.knowledge ?? []).toEqual([]);
    expect(fresh.asked ?? []).toEqual([]);
    expect(fresh.payee).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// What a model sees
// ---------------------------------------------------------------------------

function fullState(s: UserState): void {
  const t = at(NOW);
  setLoyalty(s, 'clubcard', 'has', 'said', t);
  setLoyalty(s, 'nectar', 'has_not', 'said', t);
  setKnowledge(s, { kind: 'usual_shop', key: 'ALDI', value: 'Aldi', source: 'said' }, t);
  setKnowledge(s, { kind: 'household', key: 'household', value: 'just_me', source: 'said' }, t);
  setContact(s, 'Jaydon', 'split_77', t);
  setNoAsk(s, 'WAITROSE', t);
  setUsualBasket(s, 'ALDI', ['halloumi', 'oat milk'], 'receipt', t);
  s.payee = confirmedPayee;
}

describe('the masked context: contacts and payee details never reach a prompt', () => {
  const FORBIDDEN = ['Jaydon', 'jaydon', 'split_77', '12344821', '4821', '112233', '11-22-33', 'Waitrose', 'WAITROSE', 'halloumi', 'Sam Smith'];

  it('knownAboutUser carries loyalty, usual shops and household only, in every prompt', async () => {
    const w = await setup();
    fullState(w.state());
    const snap = refresh(w.state(), at(NOW));
    expect(knowledgeLinesForPrompt(w.state())).toEqual(['Has a Clubcard', 'No Nectar card', 'Usually shops at Aldi', 'Lives alone']);
    for (const topic of [undefined, 'open', 'afford', 'classify', 'log'] as const) {
      const ctx = buildChatContext(w.state(), snap, [], topic);
      expect(ctx.memory).toEqual(['Has a Clubcard', 'No Nectar card', 'Usually shops at Aldi', 'Lives alone']);
      const prompts = [buildReplySystemPrompt(ctx), buildClassifySystemPrompt(ctx)];
      for (const p of prompts) {
        expect(p).toContain('Has a Clubcard');
        expect(p).toContain('Usually shops at Aldi');
        for (const word of FORBIDDEN) expect(p).not.toContain(word);
      }
    }
  });

  it('what actually leaves for the provider (a mocked OpenAI call) holds no contact or bank details', async () => {
    const bodies: string[] = [];
    const fetchImpl = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      bodies.push(String(init?.body ?? ''));
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"intent":{"type":"unknown"},"confidence":0.1}' }, finish_reason: 'stop' }] }), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
    const llm = createOpenAiClient({ apiKey: 'k', model: 'gpt-4o-mini', fetchImpl });
    const w = await setup({ llm });
    fullState(w.state());
    await w.say('hmm what about the thing with the stuff');
    await w.say('should I be worried about money this month');
    expect(bodies.length).toBeGreaterThan(0);
    for (const b of bodies) {
      expect(b).toContain('Has a Clubcard');
      for (const word of FORBIDDEN) expect(b).not.toContain(word);
    }
  });

  // Quality push (17 Nov 2026): the cap is MEMORY_LINES_MAX (14 now: notes the person asked Stash to keep need room too).
  it('knowledge sits under the cap (MEMORY_LINES_MAX), after plans and facts', () => {
    const facts = Array.from({ length: MEMORY_LINES_MAX - 1 }, (_, i) => ({ id: `m${i}`, kind: 'fact' as const, key: `fact:${i}`, label: `Fact ${i}`, at: NOW, status: 'active' as const }));
    expect(memoryLinesForPrompt(facts, '2026-11-09', ['Has a Clubcard', 'Lives alone'])).toEqual([...facts.map((f) => f.label), 'Has a Clubcard']);
    expect(memoryLinesForPrompt([], '2026-11-09', ['Has a Clubcard'])).toEqual(['Has a Clubcard']);
  });

  it('with every flag unset a model sees no knowledge lines, even from an older save', async () => {
    const w = await setup({ flags: {} });
    fullState(w.state());
    const ctx = buildChatContext(w.state(), refresh(w.state(), at(NOW)));
    expect(ctx.memory).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Flags unset: unchanged
// ---------------------------------------------------------------------------

describe('with every flag unset nothing changes', () => {
  const TEXTS = [...SAVES.map(([t]) => t), ...SAVES_NOTHING, 'what do you remember', 'forget my Clubcard', 'forget Tesco', 'forget my bank details', 'got a clubcard, spent £12 at tesco'];

  it('saves no knowledge and writes no ledger for any of the table sentences', async () => {
    const w = await setup({ flags: {} });
    for (const t of TEXTS) await w.say(t);
    expect(w.state().knowledge).toBeUndefined();
    expect(w.state().asked).toBeUndefined();
  });

  it('replies exactly as before the task (the old memory replies, the not-sure line)', async () => {
    const w = await setup({ flags: {} });
    expect(await w.say("I've got a Clubcard")).toBe('I\'m not sure what you mean. Try "I spent £12 on lunch" or "what can I spend today".');
    expect(await w.say('stop asking about Tesco')).toBe('I\'m not sure what you mean. Try "I spent £12 on lunch" or "what can I spend today".');
    // (Terra test, 20 Nov 2026: with nothing noted, what Stash keeps anyway is said, never "Nothing yet.": copy/memory.ts keptBasics.)
    expect(await w.say('what do you remember')).toMatch(/^Here's what I keep:\n\n• Your name: /);
    w.state().payee = confirmedPayee;
    expect(await w.say('forget my bank details')).toBe('I\'m not sure what you mean. Try "I spent £12 on lunch" or "what can I spend today".');
    expect(w.state().payee).toEqual(confirmedPayee);
  });
});
