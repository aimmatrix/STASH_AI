// Owner, 2 Dec 2026: "if a user is talking about something it has context and can remember and doesn't forget … and when I reply to a
// text from earlier it can understand and read what specifically was replied to so it can carry on" (brain/carryOn.ts).
// The model says what a follow-up means as ONE sentence in a known shape; code checks every piece of it against the chat; the sentence
// is then read exactly as if they had typed it. Every send still has its read-back and their YES.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DETAILS, TODAY, world, type World } from './support/sendWorld';
import { handleInbound } from '../src/brain/router';
import { recordInbound } from '../src/transport/outbox';
import { CARRY_PROMPT, CARRY_SESSION_MS, bookedReply, carrySaid, carrySources, checkCarry, isDeadEnd, moveBookedReply, worthCarry } from '../src/brain/carryOn';
import * as replies from '../src/copy/replies';
import type { IsoDay, OutboundMessage, Question } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); });

const ON = { CONVO_MEMORY_ENABLED: '1', SEND_LATER_ENABLED: '1', REQUESTS_ENABLED: '1', SPLIT_ENABLED: '1' };

/** One iMessage text, 30 s after the last; `to`: an inline reply to that Stash message. What Stash said back. */
async function im(w: World, text: string, to?: OutboundMessage): Promise<string> {
  w.deps.clock.set(new Date(w.deps.clock.now().getTime() + 30_000).toISOString());
  const n = w.s().outbox.length;
  recordInbound(w.deps.store, w.deps.clock, w.userId, text, 'imessage', to ? { replyTo: { from: 'stash', id: to.id, at: to.at } } : {});
  await handleInbound(w.deps, { userId: w.userId, text, channel: 'imessage', alreadyRecorded: true });
  await w.flush();
  return w.s().outbox.slice(n).filter((m) => m.delivery?.status !== 'duplicate').map((m) => m.text).join('\n');
}
const bubble = (w: World, has: string): OutboundMessage => [...w.s().outbox].reverse().find((m) => m.text.includes(has))!;
const payments = (w: World) => w.paths('/payment_initiation/payment/create').length;

/** The model for the carry-on read only: `answers` maps their text to the sentence it gives. Every other structured call gets nothing. */
function carryModel(w: World, answers: Record<string, string | null>): { asked: string[] } {
  const asked: string[] = [];
  w.llm.structured = async (system, user) => {
    if (system !== CARRY_PROMPT) return null;
    const message = String((JSON.parse(user) as { message?: string }).message ?? '');
    asked.push(message);
    return { carryOn: answers[message] ?? null };
  };
  return { asked };
}

/** A finished £20 to Jay for dinner (the link is out), Jay saved. */
async function paidJay(env: Record<string, string> = ON): Promise<World> {
  const w = await world({ env });
  await im(w, 'send £20 to Jay for dinner');
  await im(w, DETAILS);
  expect(await im(w, 'YES')).toContain('Tap to approve the £20 to Jay');
  return w;
}

describe('a follow-up that leans on the chat', () => {
  it('"it was 12" after "I need to pay Jay back for the cinema" is read back as a £12 send, and nothing moves before YES', async () => {
    const w = await paidJay();
    const model = carryModel(w, { 'it was 12': 'send £12 to jay for the cinema' });
    expect(await im(w, 'i need to pay jay back for the cinema')).toMatch(/^How much do you want to send Jay\?/);
    const out = await im(w, 'it was 12');
    expect(out).toMatch(/^Send £12 to Jay \(account ending 7729\) for the cinema\? Reply YES/);
    expect(model.asked).toEqual(['it was 12']);
    expect(payments(w)).toBe(1);
    expect(await im(w, 'YES')).toContain('Tap to approve the £12 to Jay');
    expect(payments(w)).toBe(2);
  });

  it('a carried send to a saved person keeps "Reply YES" even when saved people skip it', async () => {
    const w = await paidJay({ ...ON, SEND_QUICK_ENABLED: '1' });
    carryModel(w, { 'it was 12': 'send £12 to jay for the cinema' });
    await im(w, 'i need to pay jay back for the cinema');
    expect(await im(w, 'it was 12')).toMatch(/^Send £12 to Jay .*Reply YES/);
    expect(payments(w)).toBe(1);
  });

  // A real account often has a set-up question still waiting (Apple Music / Spotify on the owner's): the memory works beside it.
  it('a set-up question still waiting does not switch the memory off', async () => {
    const w = await paidJay();
    const st = w.s();
    st.questions.push({ id: 'q-subs', kind: 'p2p_out', subjectId: 'R JONES', prompt: "What's the £650 to R JONES each month?", options: [{ key: '1', label: 'Rent or bills' }, { key: '2', label: 'Paying someone back' }], allowFreeText: false, impactWeekly: 0, status: 'asked', askedAt: w.deps.clock.now().toISOString() } as unknown as Question);
    w.deps.store.put(st);
    const model = carryModel(w, { 'it was 12': 'send £12 to jay for the cinema' });
    expect(await im(w, 'i need to pay jay back for the cinema')).toMatch(/^How much do you want to send Jay\?/);
    expect(await im(w, 'it was 12')).toMatch(/^Send £12 to Jay \(account ending 7729\) for the cinema\? Reply YES/);
    expect(model.asked).toEqual(['it was 12']);
    expect(w.s().questions.find((x) => x.id === 'q-subs')?.status).toBe('asked');
    expect(payments(w)).toBe(1);
  });

  // Live on the demo, 2 Dec 2026: the owner pays Sam, so Sam is in the bank history, and a person in the bank history (or on an owe
  // note) is never named to a model (context.ts namesToRedact: 'someone'). The model said "send £7 to someone" and it was dropped.
  it('someone whose name is hidden from the model is still carried: the model sees a stand-in, never the name', async () => {
    const w = await paidJay();
    const st = w.s();
    st.owes = [...(st.owes ?? []), { id: 'o1', name: 'Jay', amountMinor: 500, currency: 'GBP', direction: 'i_owe', status: 'open', at: w.deps.clock.now().toISOString() }] as unknown as typeof st.owes;
    w.deps.store.put(st);
    const seen: string[] = [];
    // A model that copies the name exactly as it was shown it, like the real one.
    w.llm.structured = async (system, user) => {
      if (system !== CARRY_PROMPT) return null;
      seen.push(user);
      const who = /pay (\S+) back for the cinema/.exec(user)?.[1];
      return who ? { carryOn: `send £12 to ${who} for the cinema` } : { carryOn: null };
    };
    await im(w, 'i need to pay jay back for the cinema');
    expect(await im(w, 'it was 12')).toMatch(/^Send £12 to Jay \(account ending 7729\) for the cinema\? Reply YES/);
    expect(seen).toHaveLength(1);
    expect(seen[0]).not.toMatch(/\bjay\b/i);
    expect(payments(w)).toBe(1);
  });

  it('a read that is not tried says why in the log (by name only)', async () => {
    const w = await paidJay();
    const model = carryModel(w, { 'it was 12': 'send £12 to jay for the cinema' });
    const st = w.s();
    st.profile.paused = true;
    w.deps.store.put(st);
    await im(w, 'it was 12');
    expect(model.asked).toEqual([]);
    const lines = w.logs.filter((l) => l.startsWith('carry-on skipped'));
    if (lines.length > 0) expect(lines[0]).toMatch(/^carry-on skipped \((?:paused|already replied|something was sent)\) for u_/);
    expect(w.logs.join('\n')).not.toMatch(/it was 12/);
  });

  it('a sentence the chat does not back is dropped: an invented amount, an invented name', async () => {
    const w = await paidJay();
    carryModel(w, { 'it was 12': 'send £120 to jay for the cinema', 'and the other one': 'send £20 to maya' });
    await im(w, 'i need to pay jay back for the cinema');
    const a = await im(w, 'it was 12');
    expect(a).not.toMatch(/£120/);
    const b = await im(w, 'and the other one');
    expect(b).not.toMatch(/maya/i);
    expect(payments(w)).toBe(1);
  });

  it('a "no", a what-if and bank details are never carried', async () => {
    const w = await paidJay();
    const state = w.s();
    const c = { state, now: w.deps.clock.now(), today: TODAY as IsoDay };
    const sources = carrySources(state, c.now);
    expect(checkCarry('send £20 to jay', 'send it again', sources, c)).toEqual({ kind: 'send', sentence: 'send £20 to jay' });
    expect(checkCarry('send £20 to jay', "don't send him anything else", sources, c)).toBeNull();
    expect(checkCarry('send £20 to jay', 'what if i send him 20 more', sources, c)).toBeNull();
    expect(checkCarry('send £20 to jay', '40-47-84 31927729 again', sources, c)).toBeNull();
    expect(checkCarry('send £25 to jay', 'send it again', sources, c)).toBeNull();
    expect(checkCarry('send £20 to bob', 'send it again', sources, c)).toBeNull();
    expect(checkCarry('wire £20 to jay right now', 'send it again', sources, c)).toBeNull();
    expect(checkCarry({ carryOn: 'send £20 to jay' }, 'send it again', sources, c)).toBeNull();
  });

  it('the model is not asked about a text the rules already read', async () => {
    const w = await paidJay();
    const model = carryModel(w, {});
    await im(w, 'send £5 to Jay');
    await im(w, 'no');
    expect(model.asked).toEqual([]);
  });

  it('with the switch off nothing changes: the model is never asked', async () => {
    const off = await paidJay({ SEND_LATER_ENABLED: '1' });
    const offModel = carryModel(off, { 'it was 12': 'send £12 to jay for the cinema' });
    await im(off, 'i need to pay jay back for the cinema');
    await im(off, 'it was 12');
    expect(offModel.asked).toEqual([]);
    expect(payments(off)).toBe(1);
  });

  it('a dead end that is carried leaves no trace of the first try: one reply, state as it was', async () => {
    const w = await paidJay();
    carryModel(w, { 'it was 12 actually': 'send £12 to jay' });
    const before = w.s().outbox.length;
    const out = await im(w, 'it was 12 actually');
    expect(out).toMatch(/^Send £12 to Jay/);
    expect(out).not.toContain(replies.notSure());
    expect(w.s().outbox.length - before).toBe(1);
    expect(w.s().inbox.filter((m) => m.text === 'it was 12 actually')).toHaveLength(1);
  });

  it('nothing older than the session is leaned on', async () => {
    const w = await paidJay();
    const later = new Date(w.deps.clock.now().getTime() + CARRY_SESSION_MS + 60_000);
    expect(carrySources(w.s(), later)).toEqual([]);
    expect(carrySources(w.s(), later, 'Booked. £5 to Jay')).toEqual(['Booked. £5 to Jay']);
  });
});

describe('a reply to an earlier message', () => {
  it('"did this go through?" on the £20 link answers about the £20, not the newest payment', async () => {
    const w = await paidJay();
    const link = bubble(w, 'Tap to approve the £20 to Jay');
    await im(w, 'send £5 to Jay');
    await im(w, 'YES');
    carryModel(w, { 'did this go through?': 'did the £20 to jay go through' });
    const out = await im(w, 'did this go through?', link);
    expect(out).toContain('£20 to Jay');
    expect(out).not.toContain('£5');
  });

  it('"send this again" on a link is read back, never sent on the reply alone', async () => {
    const w = await paidJay();
    carryModel(w, { 'send this again': 'send £20 to jay for dinner' });
    const out = await im(w, 'send this again', bubble(w, 'Tap to approve the £20 to Jay'));
    expect(out).toMatch(/^Send £20 to Jay .*Reply YES/);
    expect(payments(w)).toBe(1);
  });

  it('"cancel this one" on a Booked message cancels that booking and leaves the other', async () => {
    const w = await paidJay();
    await im(w, 'send jay £5 tomorrow at 9am');
    expect(await im(w, 'YES')).toMatch(/^Booked\./);
    await im(w, 'send jay £7 on friday');
    expect(await im(w, 'YES')).toMatch(/^Booked\./);
    carryModel(w, { 'cancel this one': 'cancel the £5 to jay' });
    expect(await im(w, 'cancel this one', bubble(w, 'the link for £5 to Jay'))).toMatch(/^Done\. The £5 to Jay is cancelled/);
    const left = await im(w, 'scheduled payments');
    expect(left).toContain('£7 to Jay');
    expect(left).not.toContain('£5');
  });

  it('"move this to saturday" on a Booked message never books a second payment', async () => {
    const w = await paidJay();
    await im(w, 'send jay £7 on friday');
    expect(await im(w, 'YES')).toMatch(/^Booked\./);
    carryModel(w, { 'move this to saturday': 'move the £7 to jay' });
    expect(await im(w, 'move this to saturday', bubble(w, 'the link for £7 to Jay')))
      .toBe('I can\'t move a booked payment. Say "cancel the £7 to Jay", then book it again for the new day.');
    const left = await im(w, 'scheduled payments');
    expect(left).toContain('on Friday');
    expect(left).not.toMatch(/Saturday/);
  });

  it('replies to a Booked message are read in code, with no model at all', async () => {
    const w = await paidJay();
    await im(w, 'send jay £5 tomorrow at 9am');
    expect(await im(w, 'YES')).toMatch(/^Booked\./);
    await im(w, 'send jay £7 on friday');
    expect(await im(w, 'YES')).toMatch(/^Booked\./);
    const model = carryModel(w, {});
    const five = bubble(w, 'the link for £5 to Jay');
    const seven = bubble(w, 'the link for £7 to Jay');
    expect(await im(w, 'what time is this going', five)).toMatch(/£5 to Jay.*tomorrow/s);
    expect(await im(w, 'can you move this to saturday', seven)).toBe('I can\'t move a booked payment. Say "cancel the £7 to Jay", then book it again for the new day.');
    expect(await im(w, 'cancel this one', five)).toMatch(/^Done\. The £5 to Jay is cancelled/);
    expect(model.asked).toEqual([]);
    expect(await im(w, 'scheduled payments')).not.toContain('£5');
    // Anything it cannot place for sure is left to the model read: an amount, "again", a what-if.
    expect(bookedReply(five.text, 'make this 15')).toBeNull();
    expect(bookedReply(five.text, 'do this again on monday')).toBeNull();
    expect(bookedReply(five.text, 'what if i cancel this')).toBeNull();
    expect(bookedReply('Tap to approve the £20 to Jay in your bank', 'cancel this')).toBeNull();
    expect(bookedReply(five.text, 'cancel this')).toEqual({ kind: 'cancel_booked', sentence: 'cancel the £5 to jay' });
    expect(bookedReply(five.text, "don't send this one")).toEqual({ kind: 'cancel_booked', sentence: 'cancel the £5 to jay' });
  });

  it('the amount is the replied-to message\'s own: "same to maya" on "request 8 from tom" is £8 whatever came after', async () => {
    const w = await paidJay();
    const c = { state: w.s(), now: w.deps.clock.now(), today: TODAY as IsoDay };
    const tom = 'request 8 from tom';
    const sources = [tom, 'request 9 from tom', 'same to maya'];
    expect(checkCarry('request £9 from maya', 'same to maya', sources, { ...c, repliedTo: tom })).toEqual({ kind: 'request', sentence: 'request £8 from maya' });
    // Their own amount in the reply wins over the bubble's.
    expect(checkCarry('request £9 from tom', 'actually 9', [tom, 'actually 9'], { ...c, repliedTo: tom })).toEqual({ kind: 'request', sentence: 'request £9 from tom' });
  });

  it('a reply the model has nothing for goes on as before', async () => {
    const w = await paidJay();
    const model = carryModel(w, {});
    const out = await im(w, 'thanks', bubble(w, 'Tap to approve the £20 to Jay'));
    expect(model.asked).toEqual(['thanks']);
    expect(out).not.toMatch(/Reply YES/);
    expect(payments(w)).toBe(1);
  });
});

describe('the pieces', () => {
  it('only a string under carryOn is an answer', () => {
    expect(carrySaid({ carryOn: 'send £5 to jay' })).toBe('send £5 to jay');
    for (const bad of [null, 'send £5 to jay', {}, { carryOn: null }, { carryOn: 5 }, { carryOn: '' }]) expect(carrySaid(bad)).toBeNull();
  });

  it('a dead end is one of the "I didn\'t follow" lines, and nothing else', () => {
    for (const line of [replies.notSure(), replies.nothingToUndo(), replies.nothingToChange(), replies.wrongNothing()]) expect(isDeadEnd(line)).toBe(true);
    expect(isDeadEnd('Send £12 to Jay? Reply YES.')).toBe(false);
    expect(isDeadEnd('Okay 👍')).toBe(false);
  });

  it('short texts and ones that lean on something are worth a read; a long stand-alone question is not', () => {
    expect(worthCarry('it was 12')).toBe(true);
    expect(worthCarry('actually make it 15')).toBe(true);
    expect(worthCarry('what is a sensible amount for someone on a weekly wage to keep aside for bills')).toBe(false);
  });

  it('the move line names the payment, or is nothing', () => {
    expect(moveBookedReply('move the £7 to jay smith')).toBe('I can\'t move a booked payment. Say "cancel the £7 to Jay Smith", then book it again for the new day.');
    expect(moveBookedReply('send £7 to jay')).toBeNull();
  });
});

describe('a send said in everyday words with what it is for', () => {
  it('"pay jay back for the cinema" asks how much (no amount is borrowed from the dinner)', async () => {
    const w = await paidJay({});
    expect(await w.say('pay jay back for the cinema')).toMatch(/^How much do you want to send Jay\?/);
    expect(await w.say('no')).toBeTruthy();
    expect(await w.say('need to send jay some money for the cinema')).toMatch(/^How much do you want to send Jay\?/);
    expect(payments(w)).toBe(1);
  });

  it('"wait whats my balance first" at a read-back answers and keeps the payment open', async () => {
    const w = await paidJay({ BALANCE_ENABLED: '1' });
    expect(await im(w, 'send £15 to Jay')).toMatch(/Reply YES/);
    const out = await im(w, 'wait whats my balance first');
    expect(out).toMatch(/£1,000\.00/);
    expect(out).toContain('Reply YES to send the £15 to Jay');
  });
});
