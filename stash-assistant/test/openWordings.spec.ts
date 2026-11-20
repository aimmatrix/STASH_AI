// Open wordings (20 Nov 2026): what PR #374 left open.
//   "remind jay to pay me", "nudge jay", "chase jay for the money" -> what Jay owes and one message to forward (brain/remindTurn.ts)
//   "remove the holiday", "get rid of my holiday"                   -> "Cancel your Holiday goal?" once no holiday spend is found
//   "stop holiday", "close holiday"                                 -> the same question (goals cannot be paused)
//   "stop the holiday" straight after the goals list                -> the same question; with no list it stays ordinary English
// Every test here runs with no real model.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { parseRemindAsk } from '../src/brain/remindTurn';
import { parseGoalCancel, parseGoalCancelAfterList, parseGoalRemoveThe } from '../src/brain/goalCancel';
import { checkMessage } from '../src/copy/format';
import * as remind from '../src/copy/remind';

const SWITCHES = [...DEMO_SWITCHES, 'REQUESTS_ENABLED'];
const DETAILS = ['04-00-04 12345678 Sam Carter', 'yes'];

afterEach(() => { vi.unstubAllEnvs(); });

type Chat = Awaited<ReturnType<typeof chat>>;
/** Sam has split £60 for dinner with Jay (Jay owes £30) and saved pay-back details. */
async function owedDinner(switches = SWITCHES): Promise<Chat> {
  const w = await chat({ switches });
  await w.say('split £60 dinner with Jay');
  await w.say('yes');
  for (const d of DETAILS) await w.say(d);
  return w;
}
const later = (w: Chat) => w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString());

describe('reading "remind Jay to pay me" (parseRemindAsk)', () => {
  it.each([
    ['remind jay to pay me', { name: 'jay', sure: true }],
    ['remind jay to pay me back', { name: 'jay', sure: true }],
    ['Can you remind Jay to pay me back please?', { name: 'jay', sure: true }],
    ['remind jay to pay me 20', { name: 'jay', amountMinor: 2000, sure: true }],
    ['remind jay he owes me', { name: 'jay', sure: true }],
    ['remind jay that she still owes me £30 for dinner', { name: 'jay', amountMinor: 3000, label: 'dinner', sure: true }],
    ['nudge jay', { name: 'jay', sure: false }],
    ['chase jay', { name: 'jay', sure: false }],
    ['chase up jay', { name: 'jay', sure: false }],
    ['chase jay up', { name: 'jay', sure: false }],
    ['poke jay', { name: 'jay', sure: false }],
    ['remind jay', { name: 'jay', sure: false }],
    ['chase jay for the money', { name: 'jay', sure: true }],
    ['chase jay for the £30', { name: 'jay', amountMinor: 3000, sure: true }],
    ['remind jay about dinner', { name: 'jay', label: 'dinner', sure: false }],
    ['remind jay about the dinner money', { name: 'jay', label: 'dinner', sure: true }],
    ['send jay a reminder', { name: 'jay', sure: false }],
    ['give jay a nudge about the tickets', { name: 'jay', label: 'tickets', sure: false }],
    ['send a reminder to jay', { name: 'jay', sure: false }],
    ['tell jay to pay me back', { name: 'jay', sure: true }],
    ['ask jay to pay me', { name: 'jay', sure: true }],
  ])('"%s"', (t, want) => {
    expect(parseRemindAsk(t)).toEqual(want);
  });

  it.each([
    'remind me to pay jay', 'remind me', 'nudge me tomorrow', 'chase my refund', 'chase the bank', 'chase it', 'remind them',
    'remind jay about the party on saturday night at 8', 'remind everyone', 'chase payment', 'remind jay to bring the cake',
    'jay owes me £20', 'ask jay for £20', 'what does jay owe me', 'remind me what jay owes me', 'tell jay i said hi',
  ])('"%s" is not read', (t) => {
    expect(parseRemindAsk(t)).toBeNull();
  });
});

describe('"remind Jay to pay me" in the chat (brain/remindTurn.ts)', () => {
  it('gives what Jay owes and one message to forward with Jay\'s own link; nothing changes', async () => {
    const w = await owedDinner();
    later(w);
    const before = JSON.stringify({ splits: w.s().splits, txns: w.s().txns.length, requests: w.s().requests ?? [] });
    for (const t of ['remind jay to pay me', 'nudge jay', 'chase jay for the money', 'can you remind jay he owes me', 'send jay a reminder', 'poke jay']) {
      const out = await w.say(t);
      expect(out).toHaveLength(2);
      expect(out[0]).toBe("Jay owes you £30 for dinner. I can't message Jay myself, so forward the next message to them.");
      const ref = w.s().splits![0].people[0].ref;
      expect(out[1]).toMatch(new RegExp(`^Hi Jay, just a reminder about the £30 for dinner\\. You can pay me here: http://\\S+/s/\\S+/${ref}$`));
    }
    expect(JSON.stringify({ splits: w.s().splits, txns: w.s().txns.length, requests: w.s().requests ?? [] })).toBe(before);
    expect(w.s().flow).toBeUndefined();
  });

  it('a share Jay marked as paid is said so', async () => {
    const w = await owedDinner();
    const st = w.s();
    st.splits![0].people[0].status = 'claimed';
    w.store.put(st);
    later(w);
    const out = await w.say('remind jay to pay me');
    expect(out[0]).toBe("Jay marked the £30 for dinner as paid. If it hasn't come in, forward the next message to them as a reminder.");
    expect(out[1]).toMatch(/^Hi Jay, just a reminder about the £30 for dinner\. You can pay me here: /);
  });

  it('a pay request with Jay\'s name, and both together; "about the tickets" picks one', async () => {
    const w = await owedDinner();
    await w.say('request £15 from Jay for tickets');
    later(w);
    const both = await w.say('remind jay to pay me');
    expect(both[0]).toBe("Jay owes you £45: £30 for dinner and £15 for the tickets. I can't message Jay myself, so forward the next message to them.");
    expect(both[1]).toMatch(/^Hi Jay, just a reminder about what's still to pay me:\n£30 for dinner: http:\/\/\S+\/s\/\S+\n£15 for the tickets: http:\/\/\S+\/r\/\S+$/);
    expect((await w.say('remind jay about the tickets'))[0]).toMatch(/^Jay owes you £15 for the tickets\./);
    expect((await w.say('chase jay for the £30'))[0]).toMatch(/^Jay owes you £30 for dinner\./);
    // (Nothing matches what was said: everything Jay owes, each said plainly.)
    expect((await w.say('remind jay about the taxi'))[0]).toMatch(/^Jay owes you £45:/);
  });

  it('"ask Jay to pay me back" and "remind Jay to pay me 20" remind while Jay owes: never a second request', async () => {
    const w = await owedDinner();
    later(w);
    for (const t of ['ask jay to pay me back', 'remind jay to pay me 20', 'tell jay to pay me back']) {
      expect((await w.say(t))[0]).toMatch(/^Jay owes you £30 for dinner\./);
    }
    expect(w.s().requests ?? []).toHaveLength(0);
  });

  it('with nothing open: a plain line for a sure ask; "nudge jay" about someone unknown is read as before', async () => {
    const w = await chat({ switches: SWITCHES });
    const txns = w.s().txns.length;
    expect(await w.say('remind jay to pay me')).toEqual(['I can\'t see anything Jay owes you. To ask Jay for money, say "request £20 from Jay".']);
    expect(await w.say('nudge jay')).not.toContainEqual(expect.stringMatching(/owes you/));
    expect(w.s().txns).toHaveLength(txns);
    // ("remind jay to pay me 20" with nothing open is the request it was before.)
    expect((await w.say('remind jay to pay me 20')).join(' ')).toMatch(/£20 request/);
  });

  it('Jay has paid: "nudge jay" says nothing is open', async () => {
    const w = await owedDinner();
    await w.say('jay paid me');
    later(w);
    expect(await w.say('nudge jay')).toEqual(['I can\'t see anything Jay owes you. To ask Jay for money, say "request £20 from Jay".']);
  });

  it('switched off with SPLIT_ENABLED unset, and never while a question\'s flow is open', async () => {
    const off = await chat({ switches: SWITCHES.filter((s) => s !== 'SPLIT_ENABLED' && s !== 'REQUESTS_ENABLED') });
    expect((await off.say('remind jay to pay me')).join(' ')).not.toMatch(/owes you|forward/);
    const w = await chat({ switches: SWITCHES });
    await w.say('split £60 dinner with Jay');
    expect(w.s().flow).toBeTruthy();
    expect((await w.say('remind jay to pay me')).join(' ')).not.toMatch(/forward the next message/);
  });

  it('every line passes the message checks', () => {
    const items: remind.RemindItem[] = [
      { leftMinor: 3000, currency: 'GBP', label: 'dinner', claimed: false, link: 'https://x.test/s/abc/STASH-1' },
      { leftMinor: 1500, currency: 'GBP', label: 'tickets', claimed: false, link: 'https://x.test/r/def' },
      { leftMinor: 999, currency: 'GBP', claimed: false },
    ];
    const lines = [
      remind.remindLine('Jay', items.slice(0, 1)), remind.remindLine('Jay', items), remind.remindLine('Jay', items, 2),
      remind.remindLine('Jay', [{ ...items[0], claimed: true }]), remind.remindForward('Jay', items.slice(0, 1)),
      remind.remindForward('Jay', items), remind.remindForward('Jay', items.slice(2)), remind.nothingOwed('Jay', true), remind.nothingOwed('Jay', false),
    ];
    for (const l of lines) expect(checkMessage(l, 'reply')).toEqual([]);
  });
});

describe('"remove the holiday", "stop holiday" (brain/goalCancel.ts)', () => {
  async function holiday(): Promise<Chat> {
    const w = await chat({ switches: SWITCHES });
    await w.say('save £600 for holiday by 1 March');
    await w.say('yes');
    later(w);
    return w;
  }
  const ASK = /^Cancel your Holiday .*goal\? Reply yes or no\.$/;

  it.each(['remove the holiday', 'remove my holiday', 'get rid of the holiday', 'stop holiday', 'close holiday', 'please remove the holiday'])(
    '"%s" asks yes or no first; yes cancels', async (t) => {
      const w = await holiday();
      expect((await w.say(t)).join(' ')).toMatch(ASK);
      expect(w.s().goals.filter((g) => g.status === 'active')).toHaveLength(1);
      expect((await w.say('yes')).join(' ')).toMatch(/dropped Holiday/);
      expect(w.s().goals.filter((g) => g.status === 'active')).toHaveLength(0);
    });

  it('"remove the holiday" with a holiday spend logged still removes the spend; the goal stays', async () => {
    const w = await holiday();
    await w.say('spent 300 on holiday');
    later(w);
    expect((await w.say('remove the holiday')).join(' ')).toMatch(/^Removed: £300 on holiday\./);
    expect(w.s().goals.filter((g) => g.status === 'active')).toHaveLength(1);
  });

  it('"no" leaves the goal', async () => {
    const w = await holiday();
    await w.say('stop holiday');
    await w.say('no');
    expect(w.s().goals.filter((g) => g.status === 'active')).toHaveLength(1);
  });

  it('straight after the goals list, "stop the holiday" and "close the holiday" ask too; with no list they stay ordinary English', async () => {
    for (const t of ['stop the holiday', 'close the holiday', 'ditch my holiday']) {
      const cold = await holiday();
      expect((await cold.say(t)).join(' ')).not.toMatch(/Cancel your/);
      const listed = await holiday();
      expect((await listed.say('my goals'))[0]).toMatch(/^Your goals:/);
      expect((await listed.say(t)).join(' ')).toMatch(ASK);
    }
  });

  it('the readers: whole names only, never people', () => {
    const goals = ['Holiday', 'Kids', 'Car', 'House deposit'];
    expect(parseGoalRemoveThe('remove the holiday', goals)).toEqual({ name: 'holiday', all: false, explicit: false });
    expect(parseGoalRemoveThe('get rid of my house deposit', goals)).toEqual({ name: 'house deposit', all: false, explicit: false });
    for (const t of ['remove the kids', 'remove the car seat', 'remove the holiday photos', "don't remove the holiday", 'what if i remove the holiday', 'remove holiday']) {
      expect(parseGoalRemoveThe(t, goals)).toBeNull();
    }
    expect(parseGoalCancelAfterList('stop the holiday', goals)).toEqual({ name: 'holiday', all: false, explicit: false });
    expect(parseGoalCancelAfterList('drop the house one', goals)).toEqual({ name: 'house', all: false, explicit: false });
    for (const t of ['stop the first one', 'stop the car alarm', 'stop talking']) expect(parseGoalCancelAfterList(t, goals)).toBeNull();
    // ("stop the car", "end the holiday", "remove the kids" stay null for parseGoalCancel itself: test/understandFix1.spec.ts.)
    expect(parseGoalCancel('stop holiday', goals)).toEqual({ name: 'holiday', all: false, explicit: false });
    expect(parseGoalCancel('close holiday', goals)).toEqual({ name: 'holiday', all: false, explicit: false });
    expect(parseGoalCancel('stop the car', goals)).toBeNull();
  });

  it('"remove the kids" with a Kids goal is not asked about', async () => {
    const w = await chat({ switches: SWITCHES });
    await w.say('save £600 for kids by 1 March');
    await w.say('yes');
    later(w);
    expect((await w.say('remove the kids')).join(' ')).not.toMatch(/Cancel your/);
  });
});
