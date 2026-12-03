// Live, 3 Dec 2026 (the owner's own account, £37.83 in it): "any tips for making the money last" said "You've got £485 left this week",
// and the morning text, the evening note and the "gone over" note could say the same. Every one of them now says what an answer says:
// never more than the money in their current accounts (engine/balanceCap.ts), and that it is going by the account.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import * as copy from '../src/copy/messages';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { completeLink } from '../src/brain/linking';
import { afterNewTxns } from '../src/brain/events';
import { refresh } from '../src/brain/context';
import { capByBalance, sentDay, tomorrowByBalance } from '../src/engine/balanceCap';
import { tomorrowDaily } from '../src/engine/day';
import { createDemoBank } from '../src/bank';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { advanceTo } from '../src/scheduler/scheduler';
import type { Deps, OutboundMessage, Txn } from '../src/types';

const PHONE = '+447700900123';
const FRI = '2026-11-13T09:00:00Z';
const BY = "I'm going by what's in your account right now.";

afterEach(() => vi.unstubAllEnvs());

function expectClean(m: { kind: OutboundMessage['kind']; text: string }): void {
  expect(checkMessage(m.text, m.kind), `${m.kind}: ${m.text}`).toEqual([]);
  expect(m.text, m.kind).not.toMatch(/[—–]/);
}

/** Sam signs up on Friday 13 Nov with a bank (the week from Monday 16 Nov is £230, £32 a day). `reminders`: the morning text is on. */
async function sam(o: { reminders?: boolean } = {}) {
  vi.stubEnv('CORE_THREE_ENABLED', '1');
  vi.stubEnv('SAFE_TO_SPEND_ENABLED', '1');
  const store = createStore();
  const clock = createClock(FRI);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: 'https://stash.test' };
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: PHONE, personaId: 'bank', consent: true, email: 'sam@example.com' });
  const linked = await createDemoBank(() => new Date(FRI)).finish({ token: 't', callbackUrl: 'x', query: { persona: 'sam' } });
  await completeLink(deps, store.require(userId), linked, { personaId: 'sam' });
  const s = () => store.require(userId);
  if (o.reminders) { const st = s(); st.profile.dailyReminders = true; store.put(st); }
  const reply = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  const to = async (day: string, hhmm: string) => {
    const n = s().outbox.length;
    await advanceTo(deps, londonAt(day, hhmm), { everyday: false });
    return s().outbox.slice(n);
  };
  /** Their current account holds `pence` (BALANCE_ENABLED=1). */
  const holds = (pence: number) => {
    vi.stubEnv('BALANCE_ENABLED', '1');
    const st = s();
    st.bank = {
      provider: 'truelayer', status: 'ok', ownNames: [], lastSyncAt: clock.now().toISOString(), balanceAt: clock.now().toISOString(),
      accounts: [{ id: 'a1', type: 'TRANSACTION', name: 'Current', balance: pence, currency: 'GBP' }],
    } as unknown as typeof st.bank;
    store.put(st);
  };
  return { store, clock, deps, userId, s, reply, to, holds };
}

describe('written tips that say what is left this week', () => {
  it('"making the money last": the lowered figure, and why', async () => {
    const w = await sam();
    await w.to('2026-11-16', '12:00');
    const plain = (await w.reply('any tips for making the money last till sunday'))[0];
    expect(plain).toContain("You've got £230 left this week.");
    expect(plain).not.toContain('current accounts');
    w.holds(3783);
    const capped = (await w.reply('any tips for making the money last till sunday'))[0];
    expect(capped).toContain("You've got £37 left this week.");
    expect(capped).not.toContain('£230 left');
    expect(capped.endsWith("\nYour current accounts have £37.83, so I've kept to that.")).toBe(true);
  });

  it('the other tips with the figure in them: the same', async () => {
    const w = await sam();
    await w.to('2026-11-16', '12:00');
    w.holds(3783);
    let withFigure = 0;
    for (const ask of ['should i get a credit card', 'should i buy it', 'should i save or spend']) {
      const said = (await w.reply(ask))[0];
      withFigure += 1;
      expect(said, ask).toContain('£37');
      expect(said, ask).not.toContain('£230');
      expect(said.endsWith("Your current accounts have £37.83, so I've kept to that."), ask).toBe(true);
    }
    expect(withFigure).toBe(3);
  });

  it('plenty in the account, or nothing at all in it: no cap line', async () => {
    const w = await sam();
    await w.to('2026-11-16', '12:00');
    w.holds(900_000);
    expect((await w.reply('any tips for making the money last till sunday'))[0]).toContain("You've got £230 left this week.");
    w.holds(0);
    const empty = (await w.reply('any tips for making the money last till sunday'))[0];
    expect(empty).not.toMatch(/left this week|current accounts/);
  });
});

describe('the morning text', () => {
  it('says the lowered figures and that it is going by the account', async () => {
    const w = await sam({ reminders: true });
    await w.to('2026-11-16', '22:00');
    w.holds(3783);
    const morning = (await w.to('2026-11-17', '08:45')).find((m) => m.kind === 'daily_reminder')!;
    expect(morning.text.split('\n')[0]).toBe(`Morning Sam ☀️ *£37 to spend today.* £37 left this week. ${BY}`);
    expectClean(morning);
  });

  it('plenty in the account: exactly as before', async () => {
    const w = await sam({ reminders: true });
    await w.to('2026-11-16', '22:00');
    w.holds(900_000);
    const morning = (await w.to('2026-11-17', '08:45')).find((m) => m.kind === 'daily_reminder')!;
    expect(morning.text.split('\n')[0]).toBe('Morning Sam ☀️ *£38 to spend today.* £230 left this week.');
  });
});

describe('the evening note', () => {
  it('the new daily amount is worked from what they hold', async () => {
    const w = await sam();
    await w.to('2026-11-17', '12:00');
    // (The morning text turned on after this morning's would have gone, so tonight's note is the day's one message.)
    const st = w.s(); st.profile.dailyReminders = true; w.store.put(st);
    w.holds(3000);
    const eod = (await w.to('2026-11-17', '20:45')).find((m) => m.kind === 'eod_rebalance')!;
    expect(eod.text.split('\n')[0]).toBe(`Today: £0. Your new daily amount is *£6* for the next 5 days. ${BY}`);
    expectClean(eod);
  });

  it('the words: the last day, and nothing in the account', () => {
    expect(copy.eodRebalance({ spentToday: 1200, tomorrow: null, remainingWeek: 3000, overWeek: false, capped: true })).toBe(`Today: £12. That's your week done, with *£30* left. ${BY}`);
    expect(copy.eodRebalance({ spentToday: 1200, tomorrow: { amount: 0, days: 3 }, remainingWeek: 0, overWeek: false, capped: true }))
      .toBe("Today: £12. There's nothing in your account right now, so nothing more to spend until money comes in.");
    // Not capped: word for word as before.
    expect(copy.eodRebalance({ spentToday: 1200, tomorrow: { amount: 0, days: 3 }, remainingWeek: 0, overWeek: false })).toBe("Today: £12. That's all of this week's amount. Next week starts fresh on Monday.");
    expect(copy.eodRebalance({ spentToday: 1200, tomorrow: { amount: 3000, days: 3 }, remainingWeek: 9000, overWeek: false })).toBe('Today: £12. Your new daily amount is *£30* for the next 3 days.');
  });
});

describe('the "gone over today" note', () => {
  const card = (pounds: number): Txn => ({ id: `o_${pounds}`, date: '2026-11-16', amount: -Math.round(pounds * 100), description: 'ZARA UK', type: 'card', category: 'Shopping' });

  it('what is left for the week is what they hold', async () => {
    const w = await sam();
    await w.to('2026-11-16', '12:00');
    w.holds(2000);
    const sent = await afterNewTxns(w.deps, w.userId, [card(47)]);
    expect(sent.map((m) => m.text)).toEqual([[
      "Heads up, you're £15 over today's £32. It happens.",
      'That leaves £20 for the week, about £3 a day from tomorrow. Text me if you want a hand making it work.',
      BY,
    ].join('\n')]);
    expectClean(sent[0]);
  });

  it('plenty in the account: exactly as before', async () => {
    const w = await sam();
    await w.to('2026-11-16', '12:00');
    w.holds(900_000);
    const sent = await afterNewTxns(w.deps, w.userId, [card(47)]);
    expect(sent[0].text).toBe("Heads up, you're £15 over today's £32, and that's fine.\nI've spread it over the rest of the week: about £30 a day from tomorrow, so you're still on track.");
  });
});

describe('the figures', () => {
  it('tomorrow is never more than the balance spread over the days left; private mode is left as it was', async () => {
    const w = await sam();
    await w.to('2026-11-16', '12:00');
    const snap = refresh(w.s(), w.clock.now());
    const plain = tomorrowDaily(snap.plan, snap.day);
    expect(tomorrowByBalance(snap.plan, snap.day, capByBalance(w.s(), snap.day))).toEqual(plain); // no balance known
    w.holds(3000);
    expect(tomorrowByBalance(snap.plan, snap.day, capByBalance(w.s(), snap.day))).toEqual({ amount: 500, days: 6 });
    w.holds(900_000);
    expect(tomorrowByBalance(snap.plan, snap.day, capByBalance(w.s(), snap.day))).toEqual(plain);
    // Private mode: a message Stash sends first never says a figure worked from the balance.
    w.holds(3000);
    const st = w.s();
    st.lock = { ...(st.lock ?? {}), privateSince: w.clock.now().toISOString() } as typeof st.lock;
    expect(sentDay(st, snap.day, { BALANCE_ENABLED: '1', PASSKEY_ENABLED: '1' })).toEqual({ day: snap.day });
    expect(sentDay(st, snap.day, { BALANCE_ENABLED: '1' }).cap).toBe(3000);
  });
});
