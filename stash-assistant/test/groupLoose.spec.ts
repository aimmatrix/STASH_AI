// A group link however you say it (owner, 2 Dec 2026; brain/groupLoose.ts): the pieces of a group link are read wherever they sit, the
// answer to Stash's own question is joined to what was said, and so is what was said in the messages just before. No network, no model.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHATS, HOLDOUT, SWITCHES, groupWorld, runChat } from './support/groupChats';
import { groupFixOf, groupPieces, groupReadOf, groupSentence, liveGroupTwin, looseGroup, readGroupSentence } from '../src/brain/groupLoose';
import { parseGroupAsk } from '../src/brain/groupRequestTurn';
import { CARRY_PROMPT, checkCarry } from '../src/brain/carryOn';
import { checkMessage } from '../src/copy/format';
import * as copy from '../src/copy/groupRequest';
import type { OutboundMessage, PayRequest, UserState } from '../src/types';

beforeEach(() => { for (const k of SWITCHES) vi.stubEnv(k, '1'); });
afterEach(() => vi.unstubAllEnvs());

const all = (out: OutboundMessage[]) => out.map((m) => m.text).join('\n');
const groups = (s: UserState): PayRequest[] => (s.requests ?? []).filter((r) => r.group && r.status === 'open');
const none = { inbox: [], requests: [] } as unknown as Pick<UserState, 'inbox' | 'requests'>;
const NOW = new Date('2026-12-02T12:00:00Z');
const sentence = (t: string) => { const r = looseGroup(t, none, 'GBP', { now: NOW, strict: parseGroupAsk(t, 'GBP') }); return r?.kind === 'sentence' ? r.sentence : r?.kind ?? null; };

describe('everyday asks through the real router', () => {
  // (Before this reader, 26 of these 69 left what they should: scripts/probe-group.ts prints each one.)
  for (const chat of CHATS) {
    it(`${chat.id}: ${chat.steps.join(' / ')}`, async () => {
      const r = await runChat(null, chat);
      expect(r.why, r.replies.join('\n---\n')).toBe('');
      expect(r.style).toEqual([]);
    });
  }
});

describe('wordings written after the reader, without its word lists', () => {
  for (const chat of HOLDOUT) {
    it(`${chat.id}: ${chat.steps.join(' / ')}`, async () => {
      const r = await runChat(null, chat);
      expect(r.why, r.replies.join('\n---\n')).toBe('');
      expect(r.style).toEqual([]);
    });
  }
});

describe('the pieces', () => {
  it('reads the amount as each, as the whole cost, or as a cost a head count settles', () => {
    expect(groupPieces('football link, fiver a man')).toMatchObject({ link: true, eachMinor: 500, eachSaid: true, label: 'football' });
    expect(groupPieces('make a group link, £70 total between 14 for football')).toMatchObject({ groupWord: true, totalMinor: 7000, count: 14, label: 'football' });
    expect(groupPieces('pitch was £70, 14 of us, make a link')).toMatchObject({ costMinor: 7000, count: 14, label: 'the pitch', weakLabel: true });
    expect(groupPieces('link for the group. £5. football')).toMatchObject({ crowd: true, amountMinor: 500, label: 'football' });
    expect(groupPieces('everyone needs to pay me 5 for football')).toMatchObject({ ask: true, link: false, eachMinor: 500 });
  });

  it('a whole cost is shared by the head count, rounded up to the penny; a share under £1 means the cost was each person\'s', () => {
    expect(groupReadOf({ totalMinor: 7000, count: 14 })).toEqual({ kind: 'make', eachMinor: 500, totalMinor: 7000, count: 14 });
    expect(groupReadOf({ totalMinor: 10000, count: 3 })).toMatchObject({ eachMinor: 3334 });
    expect(groupReadOf({ costMinor: 500, count: 14 })).toEqual({ kind: 'make', eachMinor: 500, count: 14 });
    expect(groupReadOf({ costMinor: 7000 })).toEqual({ kind: 'ask_count', totalMinor: 7000 });
    expect(groupReadOf({ label: 'football' })).toEqual({ kind: 'ask_amount', label: 'football' });
  });

  it('"5 a side" is what it is for, never £5', () => {
    expect(groupPieces('can i get a link to drop in the group chat? £6 each for 5 a side')).toMatchObject({ eachMinor: 600, label: '5 a side' });
    expect(groupPieces('5-a-side link, 14 of us')).toMatchObject({ label: '5 a side', count: 14 });
  });

  it('FAIL-SAFE: one word it does not know, and the text is not read at all', () => {
    for (const t of [
      'send jay a link to that football video', 'i spent £5 each on coffees for the lads', "dont make a link for football",
      'what if i made a link for football at £5 each', 'do i need a link to pay for football?', 'everyone paid me £5 for football',
      'pay £5 each way on the 3.30 at ascot', 'i owe the football group £5', 'link my bank', 'everyone owes jay £5',
      'make a link for football at the park', 'football link https://x.test/a', 'make a link 12-34-56 12345678', 'link for football $5 each',
      "the group link isnt right", 'make a link for football £5 each and £6 for the kids',
    ]) expect(groupPieces(t) === null || sentence(t) === null, t).toBe(true);
  });

  it('never a group link with no word for a link and no ask that everyone pays, or with no group, "each", head count or team game', () => {
    for (const t of ['football cost me £5 tonight', '£5 each', 'send £5 to each of the lads', 'pay the lads £5 each', 'make a link for £20',
      'make a link for jay to pay me £20', 'make a link for dinner', 'link', 'got the link thanks']) expect(sentence(t), t).toBeNull();
  });

  it('what the stricter reader already takes is left to it', () => {
    for (const t of ['request £5 each for football', 'collect a fiver each from 14 people', "who's paid", 'football again', 'cancel the football link',
      'take jay off football', 'get everyone to pay me £6 for footy']) expect(sentence(t), t).toBeNull();
  });

  it('pound accounts only', () => {
    expect(looseGroup('football link, fiver a man', none, 'NGN', { now: NOW, strict: null })).toBeNull();
  });

  it('the plain sentence reads back exactly, and nothing looser is taken for it', () => {
    for (const r of [
      { kind: 'make' as const, eachMinor: 500, count: 14, label: 'football' }, { kind: 'make' as const, eachMinor: 450 },
      { kind: 'make' as const, eachMinor: 500, totalMinor: 7000, count: 14, label: '5 a side' }, { kind: 'ask_amount' as const, label: 'football' },
      { kind: 'ask_count' as const, totalMinor: 123456, label: 'the pitch' },
    ]) expect(readGroupSentence(groupSentence(r)), groupSentence(r)).not.toBeNull();
    expect(groupSentence({ kind: 'make', eachMinor: 500, totalMinor: 7000, count: 14, label: 'football' })).toBe('group link £70 total between 14 people for football');
    expect(readGroupSentence('group link £70 total between 14 people for football')).toEqual({ amountMinor: 7000, of: 'total', count: 14, label: 'football' });
    expect(readGroupSentence('group link for football, 60 quid split 12 ways')).toBeNull();
    expect(readGroupSentence('group link £5 each for football and send £20 to jay 12345678')).toBeNull();
    expect(readGroupSentence('Group link £5 each')).toBeNull();
  });
});

describe("Stash's own question is answered by the next message", () => {
  it('the amount alone, then the link, with what was already said kept', async () => {
    const w = await groupWorld();
    const q = await w.say('need a link for football for the lads, 14 of us');
    expect(all(q)).toBe('How much should each person pay for football? Just the amount is fine, like "£5".');
    expect(w.s().groupAsk).toMatchObject({ need: 'amount', label: 'football', expected: 14 });
    const out = await w.say('a fiver');
    expect(all(out)).toMatch(/^Here's your £5 each link for football:\n/);
    expect(groups(w.s())[0]).toMatchObject({ amountMinor: 500, expected: 14, label: 'football' });
    expect(w.s().groupAsk).toBeUndefined();
  });

  it('a whole cost asks how many; the number alone shares it out, and says the sum', async () => {
    const w = await groupWorld();
    const q = await w.say('the pitch was £84, make a link for the lads');
    expect(all(q)).toBe('How many people are splitting the £84 for the pitch? Just the number is fine. If £84 is what each person pays, say "each".');
    expect(groups(w.s())).toHaveLength(0);
    const out = await w.say('12');
    expect(all(out)).toMatch(/^£84 split 12 ways is £7 each\.\nHere's your £7 each link for the pitch:\n/);
    expect(groups(w.s())[0]).toMatchObject({ amountMinor: 700, expected: 12 });
  });

  it('a share that does not divide is rounded up, and says so', async () => {
    const w = await groupWorld();
    const out = await w.say('make a group link, £100 total between 3 for the taxi');
    expect(all(out)).toMatch(/^£100 split 3 ways is £33\.34 each, rounded up to the penny\.\n/);
  });

  it('"never mind" lets it go in one line; any other text is read as itself, and the question is not kept', async () => {
    const a = await groupWorld();
    await a.say('group link for football');
    expect(all(await a.say('actually never mind'))).toBe(copy.GROUP_ASK_DROPPED);
    expect(a.s().groupAsk).toBeUndefined();
    expect(groups(a.s())).toHaveLength(0);
    const b = await groupWorld();
    await b.say('group link for football');
    await b.say('what can i spend today');
    expect(b.s().groupAsk).toBeUndefined();
    // ("5" now answers nothing: it is no longer the next message.)
    await b.say('5');
    expect(groups(b.s())).toHaveLength(0);
  });

  it('asked at most twice: a second answer with no amount lets it go', async () => {
    const w = await groupWorld();
    await w.say('i need a link for the group chat');
    const again = await w.say('football');
    expect(all(again)).toBe('How much should each person pay for football? Just the amount is fine, like "£5".');
    expect(w.s().groupAsk).toMatchObject({ again: true });
    await w.say('tennis');
    expect(w.s().groupAsk).toBeUndefined();
    expect(groups(w.s())).toHaveLength(0);
  });

  it('an answer that is really a new ask about someone is not taken as the amount', async () => {
    const w = await groupWorld();
    await w.say('group link for football');
    await w.say('send jay £5');
    expect(groups(w.s())).toHaveLength(0);
    expect((w.s().requests ?? [])).toHaveLength(0);
  });

  it('an amount over the limit, or a head count out of range: one line, nothing made', async () => {
    const w = await groupWorld();
    expect(all(await w.say('make a link for the lads, £20000 each'))).toMatch(/requests up to £10,000/);
    expect(all(await w.say('football link, £5 each, 80 of us'))).toMatch(/A group link can count 2 to 50 people/);
    expect(groups(w.s())).toHaveLength(0);
  });
});

describe('what was said just before the ask', () => {
  it('the cost and the head count from earlier messages complete "make me a link"', async () => {
    const w = await groupWorld();
    await w.say('football tonight was £70 for the pitch');
    await w.say('there were 14 of us');
    const out = await w.say('make me a link so they can pay me');
    expect(all(out)).toMatch(/^£70 split 14 ways is £5 each\.\nHere's your £5 each link for football:\n/);
  });

  it('only the last half hour, only since the last link, and never a text about something else', async () => {
    const late = await groupWorld();
    await late.say('we played football tonight, a fiver each');
    expect(all(await late.say('can you make a link for the group', 31 * 60_000))).toMatch(/^How much should each person pay\?/);
    const used = await groupWorld();
    await used.say('we played football tonight, a fiver each');
    await used.say('can you make a link for the group');
    await used.say('whats my balance');
    // (The fiver made the football link; a new ask with a name of its own starts again.)
    expect(all(await used.say('make a link for the lads for the curry'))).toMatch(/^How much should each person pay for curry\?/);
    const other = await groupWorld();
    await other.say('the cinema was £9 each');
    expect(all(await other.say('make a link for football'))).toMatch(/^How much should each person pay for football\?/);
  });

  it('"football link" the same day hands back the same link; later, or "new", makes another at the same price; long ago asks', async () => {
    const w = await groupWorld();
    await w.say('request £5 each from 14 people for football');
    const token = groups(w.s())[0].token;
    await w.say('whats my balance');
    const same = await w.say('football link please');
    expect(all(same)).toBe(`Here's your £5 each link for football from earlier:\nhttps://stash.test/r/${token}\nFor a fresh one, say "new football link".`);
    expect(checkMessage(same[0].text, same[0].kind)).toEqual([]);
    expect(groups(w.s())).toHaveLength(1);
    const fresh = await w.say('new football link');
    expect(all(fresh)).toMatch(/^Here's your £5 each link for football:\n/);
    expect(groups(w.s())).toHaveLength(2);
    expect(groups(w.s())[1]).toMatchObject({ amountMinor: 500, expected: 14 });
    const week = await groupWorld();
    await week.say('request £5 each from 14 people for football');
    expect(all(await week.say('football link for tonight', 7 * 24 * 60 * 60_000))).toMatch(/^Here's your £5 each link for football:\n/);
    expect((week.s().requests ?? []).filter((r) => r.group)).toHaveLength(2);
    const old = await groupWorld();
    await old.say('request £5 each for football');
    expect(all(await old.say('football link please', 61 * 24 * 60 * 60_000))).toMatch(/^How much should each person pay for football\?/);
  });
});

describe('changing the link just made', () => {
  it('how many, what for, and the whole cost with its head count: the same link', async () => {
    const w = await groupWorld();
    const made = await w.say('request £5 each');
    const token = groups(w.s())[0].token;
    const count = await w.say("there's 14 of us");
    expect(all(count)).toBe(`Got it, 14 people. Your £5 each link is the same one:\nhttps://stash.test/r/${token}`);
    const named = await w.say("it's for football");
    expect(all(named)).toBe(`Done. Your £5 each link is now for football. It's the same link:\nhttps://stash.test/r/${token}`);
    const sum = await w.say('actually the pitch was 84 and theres 12 of us');
    expect(all(sum)).toBe(`£84 split 12 ways is £7 each. Your £7 each link for football is the same one:\nhttps://stash.test/r/${token}`);
    expect(groups(w.s())).toHaveLength(1);
    expect(groups(w.s())[0]).toMatchObject({ amountMinor: 700, expected: 12, label: 'football', token });
    for (const m of [...made, ...count, ...named, ...sum]) expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
  });

  it('not once anything else was said, not after ten minutes, not once someone is on it, never a list link', async () => {
    const said = await groupWorld();
    await said.say('request £5 each for football');
    await said.say('whats my balance');
    await said.say("there's 14 of us");
    expect(groups(said.s())[0].expected).toBeUndefined();
    const late = await groupWorld();
    await late.say('request £5 each for football');
    await late.say("there's 14 of us", 11 * 60_000);
    expect(groups(late.s())[0].expected).toBeUndefined();
    const paid = await groupWorld();
    await paid.say('request £5 each for football');
    const st = paid.s();
    st.requests![0].payers = [{ name: 'Jay', at: paid.clock.now().toISOString() }] as PayRequest['payers'];
    paid.deps.store.put(st);
    await paid.say("it's for thursday football");
    expect(groups(paid.s())[0].label).toBe('football');
  });

  it('a link that shares out a whole cost is shared again by a new cost or a new head count', async () => {
    // (Live test, 2 Dec 2026: "£60 split 10 ways is £6 each", then "actually it was £72", made a £72 each link.)
    const w = await groupWorld();
    await w.say('group link £60 total between 10 people for badminton');
    const token = groups(w.s())[0].token;
    expect(groups(w.s())[0]).toMatchObject({ amountMinor: 600, expected: 10, sharedMinor: 6000 });
    const cost = await w.say('actually it was £72');
    expect(all(cost)).toBe(`£72 split 10 ways is £7.20 each. Your £7.20 each link for badminton is the same one:\nhttps://stash.test/r/${token}`);
    expect(groups(w.s())[0]).toMatchObject({ amountMinor: 720, expected: 10, sharedMinor: 7200, token });
    const count = await w.say("there's 12 of us");
    expect(all(count)).toBe(`£72 split 12 ways is £6 each. Your £6 each link for badminton is the same one:\nhttps://stash.test/r/${token}`);
    expect(groups(w.s())[0]).toMatchObject({ amountMinor: 600, expected: 12, sharedMinor: 7200 });
    // ("each" said: that is what one person pays, and the link no longer shares a cost out.)
    const each = await w.say('make it £7 each');
    expect(all(each)).toContain('£7 each link for badminton');
    expect(groups(w.s())[0]).toMatchObject({ amountMinor: 700, expected: 12 });
    expect(groups(w.s())[0].sharedMinor).toBeUndefined();
    expect(groups(w.s())).toHaveLength(1);
    for (const m of [...cost, ...count, ...each]) expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
  });

  it('a link made at so much each keeps a new figure as each, and a new head count changes only the count', async () => {
    const w = await groupWorld();
    await w.say('request £5 each for football');
    await w.say('actually £6');
    expect(groups(w.s())[0]).toMatchObject({ amountMinor: 600 });
    await w.say("there's 14 of us");
    expect(groups(w.s())[0]).toMatchObject({ amountMinor: 600, expected: 14 });
    expect(groups(w.s())[0].sharedMinor).toBeUndefined();
  });

  it('reads only a change', () => {
    expect(groupFixOf("there's 14 of us")).toEqual({ count: 14 });
    expect(groupFixOf('actually 12 people not 14')).toEqual({ count: 12 });
    expect(groupFixOf('call it thursday football')).toEqual({ label: 'thursday football' });
    expect(groupFixOf('its for 5 a side')).toEqual({ label: '5 a side' });
    for (const t of ['football', 'for real', 'is it for football?', 'its for me', 'make a link for the lads', 'thanks', '14', 'there are 80 of us', "it's for the lads at the park"]) expect(groupFixOf(t), t).toBeNull();
  });
});

describe('the switch', () => {
  it('GROUP_REQUEST_ENABLED unset: nothing here is read, and no question is kept', async () => {
    vi.stubEnv('GROUP_REQUEST_ENABLED', '');
    const w = await groupWorld();
    await w.say('football link, fiver a man');
    await w.say('group link for football');
    expect(w.s().groupAsk).toBeUndefined();
    expect(groups(w.s())).toHaveLength(0);
  });
});

describe('the conversation memory can say a group link', () => {
  const state = { goals: [], accounts: [], profile: { name: 'Sam Carter' } } as unknown as UserState;
  const c = { state, now: NOW, today: '2026-12-02' as const };
  const chat = ['the pitch came to 70 quid for football', 'fourteen of us played, 14 in all'];

  it('each, or the whole cost with a head count: every figure and word from the chat, shared out in code', () => {
    expect(checkCarry('group link £70 total between 14 people for football', 'sort the usual thing for the lads', chat, c))
      .toEqual({ kind: 'group', sentence: 'group link £70 total between 14 people for football' });
    expect(checkCarry('group link £5 each for football', 'do the usual for the lads', ['football is £5 a head'], c))
      .toEqual({ kind: 'group', sentence: 'group link £5 each for football' });
  });

  it('never an amount, a head count or a name that is not in the chat; never a whole cost with no head count', () => {
    expect(checkCarry('group link £5 each for football', 'sort the usual thing for the lads', chat, c)).toBeNull(); // 70 / 14 worked out by the model
    expect(checkCarry('group link £70 total between 12 people for football', 'sort the usual thing', chat, c)).toBeNull();
    expect(checkCarry('group link £70 total for football', 'sort the usual thing', chat, c)).toBeNull();
    expect(checkCarry('group link £70 total between 14 people for cricket', 'sort the usual thing', chat, c)).toBeNull();
  });

  it('only when the text itself asks: telling a cost or a head count never makes a link', () => {
    for (const told of ['there were 14 of us', 'there are 14 of us playing', 'we played football tonight, a fiver each', 'football tonight was £70 for the pitch']) {
      expect(checkCarry('group link £70 total between 14 people for football', told, chat, c), told).toBeNull();
    }
    expect(checkCarry('group link £70 total between 14 people for football', 'can you sort something for the group chat', chat, c)?.kind).toBe('group');
  });

  it('a sentence that would only make the live link again is that link; "another" is a new one', () => {
    const made = { token: 't1', group: true, currency: 'GBP', amountMinor: 500, label: 'football', status: 'open', createdAt: '2026-12-02T11:50:00Z', tokenAt: '2026-12-02T11:50:00Z' } as unknown as PayRequest;
    const st = { requests: [made] } as unknown as Pick<UserState, 'requests'>;
    expect(liveGroupTwin(st, 'group link £5 each for football', 'can you make a link for the group', 'GBP', NOW)?.token).toBe('t1');
    expect(liveGroupTwin(st, 'group link £70 total between 14 people for football', 'sort a link', 'GBP', NOW)?.token).toBe('t1');
    expect(liveGroupTwin(st, 'group link £5 each', 'make a link', 'GBP', NOW)?.token).toBe('t1');
    expect(liveGroupTwin(st, 'group link £5 each for football', 'do another one for thursday', 'GBP', NOW)).toBeUndefined();
    expect(liveGroupTwin(st, 'group link £6 each for football', 'make a link', 'GBP', NOW)).toBeUndefined();
    expect(liveGroupTwin(st, 'group link £5 each for curry', 'make a link', 'GBP', NOW)).toBeUndefined();
    expect(liveGroupTwin({ requests: [{ ...made, status: 'cancelled' } as PayRequest] }, 'group link £5 each for football', 'make a link', 'GBP', NOW)).toBeUndefined();
    expect(liveGroupTwin({ requests: [{ ...made, createdAt: '2026-11-30T11:50:00Z' } as PayRequest] }, 'group link £5 each for football', 'make a link', 'GBP', NOW)).toBeUndefined();
  });

  it('off with the group switch; the prompt names the shape', () => {
    expect(CARRY_PROMPT).toMatch(/group link \{amount\} each/);
    vi.stubEnv('GROUP_REQUEST_ENABLED', '');
    expect(checkCarry('group link £5 each for football', 'do the usual for the lads', ['football is £5 a head'], c)).toBeNull();
  });
});

describe('the words', () => {
  it('one question mark at most, plain words', () => {
    const r = { amountMinor: 500, currency: 'GBP' as const, label: 'football', expected: 14 };
    for (const [kind, text] of [
      ['question', copy.groupNoAmountLine('football')], ['question', copy.groupNoAmountLine()], ['question', copy.groupCountLine({ amountMinor: 7000, currency: 'GBP' }, 'the pitch')],
      ['reply', copy.GROUP_ASK_DROPPED], ['reply', copy.groupSumLead({ totalMinor: 7000, ways: 14, amountMinor: 500, currency: 'GBP' })],
      ['reply', copy.groupChanged(r, 'https://stash.test/r/x', 'count')], ['reply', copy.groupChanged(r, 'https://stash.test/r/x', 'label')],
    ] as const) {
      expect(checkMessage(text, kind), text).toEqual([]);
      expect(text).not.toMatch(/[—–]/);
    }
  });
});
