// Say it how you like, part 2 (20 Nov 2026): the wordings PR #364 left open.
//   "pay jay 20 next week", "schedule £20 to Jay on the 1st"  -> booked for that day (brain/sendWhen.ts reads the wider days)
//   "cancel the payment to jay" with nothing booked           -> said plainly (brain/sendLater.ts), never logged as £20 "on cancel"
//   "who have i paid before"                                  -> the saved payees (brain/actionWords.ts)
//   "oops wrong amount"                                       -> the same as "that's wrong" (brain/actionWords.ts)
//   "remove holiday"                                          -> "Cancel your Holiday goal? Reply yes or no." (brain/goalCancel.ts)
//   "how do people pay me"                                    -> the pay-back details answer (brain/payeeTurn.ts)
// Every test here runs with no real model.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { DETAILS, sendJay, TODAY, world, type World } from './support/sendWorld';
import { readWhen, whenWords } from '../src/brain/sendWhen';
import { readSendSentence } from '../src/brain/sendMoneyTurn';
import { cancelNothingBookedReply, stopSendLaterTimer } from '../src/brain/sendLater';
import { readActionWords } from '../src/brain/actionWords';
import { parseGoalCancel } from '../src/brain/goalCancel';
import { plain } from '../src/brain/stop';
import { localAt } from '../src/clock';
import * as later from '../src/copy/sendLater';
import { PENDING_NOTHING_MOVES } from '../src/copy/sendMoney';

const SWITCHES = [...DEMO_SWITCHES, 'REQUESTS_ENABLED', 'SEND_LATER_ENABLED', 'CATEGORY_PLAN_ENABLED'];
const LATER = { SEND_LATER_ENABLED: '1' };

afterEach(() => { stopSendLaterTimer(); vi.unstubAllEnvs(); });

const creates = (w: World) => w.calls.filter((c) => c.path === '/payment_initiation/payment/create').length;

describe('the wider days a payment can be booked for (brain/sendWhen.ts)', () => {
  const tz = 'Europe/London';
  const isSend = (r: string) => !!readSendSentence(r);
  const monday = localAt('2026-11-16', '12:00');
  const at = (t: string, now = monday) => {
    const w = readWhen(t, now, tz, isSend);
    return w && typeof w === 'object' ? { rest: w.rest, when: whenWords(w.dueAt, now, tz) } : w;
  };

  it.each([
    ['send £20 to Jay next week', 'on Mon 23 Nov at 9am'],
    ['next week send £20 to Jay', 'on Mon 23 Nov at 9am'],
    ['send £20 to Jay on the 1st', 'on Tue 1 Dec at 9am'],
    ['send £20 to Jay on the 15th', 'on Tue 15 Dec at 9am'], // the 15th has gone this month: next month's
    ['send £20 to Jay on the 30th', 'on Mon 30 Nov at 9am'],
    ['send £20 to Jay on the 17th at 3pm', 'tomorrow at 3pm'],
    ['send £20 to Jay on 1 december', 'on Tue 1 Dec at 9am'],
    ['send £20 to Jay on the 1st of December', 'on Tue 1 Dec at 9am'],
    ['send £20 to Jay on December 1st', 'on Tue 1 Dec at 9am'],
    ['send £20 to Jay on dec 5', 'on Sat 5 Dec at 9am'],
    ['send £20 to Jay at the weekend', 'on Saturday at 9am'],
    ['send £20 to Jay this weekend', 'on Saturday at 9am'],
    ['send £20 to Jay over the weekend', 'on Saturday at 9am'],
    ['send £20 to Jay at the end of the month', 'on Mon 30 Nov at 9am'],
    ['send £20 to Jay end of the month', 'on Mon 30 Nov at 9am'],
  ])('%s -> %s', (text, when) => {
    expect(at(text)).toEqual({ rest: 'send £20 to Jay', when });
  });

  it('today with no time is an ordinary send now; too far is refused; a day the month lacks is never guessed', () => {
    const today = readWhen('send £20 to Jay on the 16th', monday, tz, isSend);
    expect(today && typeof today === 'object' && today.dueAt.getTime()).toBe(monday.getTime());
    const saturday = localAt('2026-11-21', '15:00');
    const weekend = readWhen('send £20 to Jay at the weekend', saturday, tz, isSend);
    expect(weekend && typeof weekend === 'object' && weekend.dueAt.getTime()).toBe(saturday.getTime());
    expect(at('send £20 to Jay on 2nd jan')).toBe('too_far');
    expect(at('send £20 to Jay on the 1st of january')).toBe('too_far');
    expect(at('send £20 to Jay on the 31st')).toBeNull(); // (no 31 November; nothing is guessed)
    expect(at('send £20 to Jay on the 16th at 9am')).toBe('past');
  });

  it('the older days read exactly as before', () => {
    expect(at('send £20 to Jay on friday')).toEqual({ rest: 'send £20 to Jay', when: 'on Friday at 9am' });
    expect(at('send £20 to Jay tomorrow')).toEqual({ rest: 'send £20 to Jay', when: 'tomorrow at 9am' });
    expect(at('send £20 to Jay')).toBeNull();
    expect(at('what did i spend on the 1st')).toBeNull(); // not a send: never ours
  });
});

describe('booking by everyday wording, with a linked UK bank (test/support/sendWorld)', () => {
  it('"pay jay 20 next week" reads back the day and the time, and YES books it (nothing at Plaid)', async () => {
    const w = await world({ env: LATER });
    await sendJay(w);
    const before = creates(w);
    const back = await w.say('pay jay 20 next week');
    expect(back).toMatch(/^Send £20 to Jay Smith \(account ending 7729\) on Mon 23 Nov at 9am\? Reply YES/);
    expect(await w.say('YES')).toBe(later.booked('£20', 'Jay', 'on Mon 23 Nov at 9am'));
    expect(creates(w)).toBe(before);
    expect(w.s().scheduledSends?.filter((b) => b.status === 'waiting')).toHaveLength(1);
  });

  it('"schedule £20 to Jay on the 1st" is the same read-back as "send £20 to Jay on the 1st"', async () => {
    const a = await world({ env: LATER });
    await sendJay(a);
    const b = await world({ env: LATER });
    await sendJay(b);
    expect(await a.say('schedule £20 to Jay on the 1st')).toBe(await b.say('send £20 to Jay on the 1st'));
  });

  it('a date that is today sends now, as an ordinary send', async () => {
    const w = await world({ env: LATER });
    await sendJay(w);
    expect(await w.say(`send £20 to Jay on the ${Number(TODAY.slice(8))}th`)).toMatch(/^Send £20 to Jay Smith \(account ending 7729\)\? Reply YES and I'll send you a link/);
  });
});

describe('"cancel the payment to Jay" with nothing booked (brain/sendLater.ts)', () => {
  it('says so plainly, and never logs a spend', async () => {
    const w = await world({ env: LATER });
    const txns = w.s().txns.length;
    for (const t of ['cancel the payment to jay', 'cancel my payment to Jay', 'stop the payment to jay', 'cancel the £20 to jay']) {
      expect(await w.say(t)).toBe(later.noneTo('Jay'));
    }
    expect(w.s().txns.length).toBe(txns);
  });

  it('a booked one is still cancelled; another name booked is not touched', async () => {
    const w = await world({ env: LATER });
    await sendJay(w);
    await w.say('send £15 to jay tomorrow');
    await w.say('YES');
    expect(await w.say('cancel the payment to sam')).toBe(later.noneTo('Sam'));
    expect(w.s().scheduledSends?.filter((b) => b.status === 'waiting')).toHaveLength(1);
    expect(await w.say('cancel the payment to jay')).toBe(later.cancelled('£15', 'Jay'));
  });

  it('with an approval link out, the truth about the link', async () => {
    const w = await world({ env: LATER });
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    await w.say('YES');
    expect(await w.say('cancel the payment to jay')).toBe(PENDING_NOTHING_MOVES);
  });

  it('a shop or a subscription is not read here', async () => {
    vi.stubEnv('SEND_MONEY_ENABLED', '1');
    const w = await chat({ switches: SWITCHES });
    expect(cancelNothingBookedReply(w.s(), plain('cancel my payment to netflix'), new Date())).toBeNull();
    expect(cancelNothingBookedReply(w.s(), plain('cancel the payment to the gym'), new Date())).toBeNull();
    expect(cancelNothingBookedReply(w.s(), plain('cancel my subscription'), new Date())).toBeNull();
  });
});

describe('"who have i paid before" (brain/actionWords.ts)', () => {
  it('is the saved payees list, the same as "my payees"', async () => {
    const w = await world({ env: LATER });
    await sendJay(w);
    const list = await w.say('my payees');
    for (const t of ['who have i paid before', 'who have I sent money to?', 'who did i pay before', 'people ive paid', 'who have i paid']) {
      expect(await w.say(t)).toBe(list);
    }
  });

  it('a spending question is not the payees list', async () => {
    const w = await chat({ switches: SWITCHES });
    const s = w.s();
    const read = (t: string) => readActionWords(t, { state: s, now: new Date('2026-11-10T12:00:00Z'), today: '2026-11-10' });
    expect(read('who have i paid before')?.sentence).toBe('my payees');
    expect(read('who did i pay the most')).toBeNull();
    expect(read('who have i paid this week')).toBeNull();
  });
});

describe('"oops wrong amount" (brain/actionWords.ts)', () => {
  it.each(['oops wrong amount', 'wrong amount', "that's the wrong amount", 'i put the wrong amount', 'wrong price', 'the amount is wrong'])(
    '"%s" is the same as "that\'s wrong"', async (t) => {
      const a = await chat({ switches: SWITCHES });
      await a.say('spent 12 on lunch');
      const b = await chat({ switches: SWITCHES });
      await b.say('spent 12 on lunch');
      const said = await a.say(t);
      expect(said).toEqual(await b.say("that's wrong"));
      expect(said.join(' ')).toMatch(/What should it be\?/);
      // The next amount is the right one.
      expect((await a.say('14')).join(' ')).toMatch(/£14/);
    });

  it('never while something is open (a send read-back reads its own replies)', async () => {
    const w = await chat({ switches: SWITCHES });
    const s = w.s();
    s.flow = { type: 'redo', at: new Date().toISOString() } as never;
    expect(readActionWords('oops wrong amount', { state: s, now: new Date(), today: '2026-11-10' })).toBeNull();
  });
});

describe('"remove holiday" (brain/goalCancel.ts)', () => {
  it('asks yes or no first, and only for the goal\'s whole name', async () => {
    const w = await chat({ switches: SWITCHES });
    await w.say('save £600 for holiday by 1 March');
    await w.say('yes');
    for (const t of ['remove holiday', 'get rid of holiday']) {
      expect((await w.say(t)).join(' ')).toMatch(/^Cancel your Holiday .*goal\? Reply yes or no\.$/);
      expect(w.s().goals.filter((g) => g.status === 'active')).toHaveLength(1);
      await w.say('no');
    }
    expect(await w.say('remove holiday')).toBeTruthy();
    expect((await w.say('yes')).join(' ')).toMatch(/dropped Holiday/);
  });

  it('ordinary English stays ordinary', () => {
    const goals = ['Holiday', 'Kids', 'Car', 'House deposit'];
    expect(parseGoalCancel('get rid of house deposit', goals)).toMatchObject({ name: 'house deposit', explicit: false });
    expect(parseGoalCancel('remove car', goals)).toMatchObject({ name: 'car', explicit: false }); // (asked about, never done at once)
    for (const t of ['remove the kids', 'remove the car seat', 'remove holiday photos', 'get rid of the car', 'remove my car', 'ditch the kids']) {
      expect(parseGoalCancel(t, goals)).toBeNull();
    }
  });
});

describe('"how do people pay me" (brain/payeeTurn.ts)', () => {
  it('is the pay-back details answer, the same as "how do people pay me back"', async () => {
    const w = await chat({ switches: SWITCHES });
    const back = await w.say('how do people pay me back');
    for (const t of ['how do people pay me', 'how can someone pay me?', 'how do my friends pay me', 'how can people send me money']) {
      expect(await w.say(t)).toEqual(back);
    }
  });
});
