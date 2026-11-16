// Terra's local test of run 10 (16 Nov 2026, live e2bdbc47): three defects, each with its failing test first.
//  1. The spend list's header total was rounded to whole pounds and did not equal its lines ("£15 spent today… £15.20 TESCO").
//  2. A photo the model cannot read, sent with "split this with Jay": the photo was silently ignored (no photo line on the split question).
//  3. "undo" after an earlier undo named the wrong item ("Do you mean the £5 on lunch?" for the £5 coffee).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { spendListReply } from '../src/brain/openChat';
import { signUp } from './support/signUp';
import type { Deps, VisionImage } from '../src/types';

const MON = '2026-11-09';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
const IMAGES: VisionImage[] = [{ bytes: JPEG, contentType: 'image/jpeg' }];
afterEach(() => vi.unstubAllEnvs());

async function world(vision: unknown = { kind: 'other', receipt: null, screenshot: null }) {
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const llm = new FakeLlm({ classify: null, vision: () => vision });
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'answered';
  state.txns = state.txns.filter((t) => t.date < addDays(MON, -7));
  refresh(state, clock.now());
  store.put(state);
  clock.set(londonAt(MON, '12:00').toISOString());
  const s = () => store.require(userId);
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  const photo = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator', images: IMAGES })).map((m) => m.text);
  return { store, clock, deps, userId, s, say, photo };
}

describe('1. the spend list header shows the exact total when it is not whole pounds', () => {
  const today = '2026-11-16';
  const list = (txns: object[], spentToday: number) => spendListReply('what did I spend today', { txns } as never,
    { today, plan: { weekStart: '2026-11-16' }, analysis: { txns }, day: { spentBeforeToday: 0, spentToday } } as never)!;

  it('a £15.20 receipt spend: "£15.20 spent today", never "£15"', () => {
    const out = list([{ id: 'c', date: today, amount: -1520, description: 'TESCO', type: 'cash_manual' }], 1520);
    expect(out.split('\n')[0]).toBe('£15.20 spent today, bills included:');
  });
  it('£25 Bank transfer + £12.50 Tesco: "£37.50 spent today", and the counted part exact too', () => {
    const txns = [
      { id: 'b', date: today, amount: -2500, description: 'J SMITH', counterparty: 'J SMITH', type: 'faster_payment', account: 'x' },
      { id: 't', date: today, amount: -1250, description: 'TESCO STORES', type: 'card', account: 'x' },
    ];
    expect(list(txns, 3750).split('\n')[0]).toBe('£37.50 spent today, bills included:');
    expect(list(txns, 1250).split('\n')[0]).toMatch(/^£37\.50 spent today\. £12\.50 of it counts/);
  });
  it('whole pounds stay "£15"; this week\'s list the same', () => {
    expect(list([{ id: 'c', date: today, amount: -1500, description: 'TESCO', type: 'cash_manual' }], 1500).split('\n')[0]).toBe('£15 spent today, bills included:');
    const txns = [{ id: 'c', date: today, amount: -1520, description: 'TESCO', type: 'cash_manual' }];
    const week = spendListReply('what did I spend this week', { txns } as never,
      { today, plan: { weekStart: '2026-11-16' }, analysis: { txns }, day: { spentBeforeToday: 0, spentToday: 1520 } } as never)!;
    expect(week.split('\n')[0]).toBe('£15.20 spent this week, bills included:');
  });
});

describe('3. undo names the item it removes', () => {
  it('"spent £8 on lunch", undo, yes, "spent £5 on coffee", undo: names the coffee', async () => {
    const w = await world();
    const out: string[][] = [];
    for (const t of ['spent £8 on lunch', 'undo', 'yes', 'spent £5 on coffee', 'undo', 'yes']) {
      out.push(await w.say(t));
      // Something else said between the log and the undo (a nudge), so "undo" asks "Do you mean…?", as in Terra's chat.
      if (t.startsWith('spent')) await w.deps.send(w.userId, 'reply', 'A nudge.');
      // The simulator's clock is virtual: it does not move between texts (Terra's local test), so both logs carry the same time.
    }
    expect(out[4].join(' ')).not.toMatch(/lunch/);
    expect(out[5].join(' ')).not.toMatch(/lunch/);
    expect(out[4]).toEqual(['Do you mean the £5 on coffee? Reply yes, or say "undo the £5 on coffee".']);
    expect(out[5][0]).toMatch(/^Removed: £5 on coffee\./);
    expect(w.s().txns.some((t) => t.description === 'COFFEE')).toBe(false);
  });
});

describe('2. a photo read as "other" (not a bill) with "split this with Jay": the photo line rides on the split question', () => {
  const on = () => { vi.stubEnv('MEDIA_ENABLED', '1'); vi.stubEnv('SPLIT_ENABLED', '1'); vi.stubEnv('PHOTO_SPLIT_ENABLED', '1'); };

  it('no recent payments: the photo line, then the split\'s question, in one message', async () => {
    on();
    const w = await world();
    const out = await w.photo('split this with Jay');
    expect(out).toEqual(["I couldn't read the photo. Try a clearer one.\nHow much was it, to split with Jay? Just the amount is fine, like \"£60\"."]);
  });

  it('recent payments: "this" is the unreadable photo, so they are NOT offered: the amount is asked (live check 16 Nov)', async () => {
    on();
    const w = await world();
    const s = w.s();
    s.txns.push({ id: 'tl_boots', date: MON, amount: -1387, description: 'BOOTS 1234', type: 'card' }, { id: 'tl_tesco', date: MON, amount: -359, description: 'TESCO EXTRA', type: 'card' });
    w.store.put(s);
    const out = await w.photo('split this with Jay');
    expect(out).toHaveLength(1);
    expect(out).toEqual(["I couldn't read the photo. Try a clearer one.\nHow much was it, to split with Jay? Just the amount is fine, like \"£60\"."]);
  });

  it('a receipt read a few minutes before (its split declined) is not taken for the unreadable photo (live check S6)', async () => {
    on();
    const w = await world();
    const s = w.s();
    (s.baskets ??= []).push({ id: 'b_orchard', source: 'receipt', shop: 'Orchard Market', totalMinor: 940, at: new Date(w.clock.now().getTime() - 5 * 60_000).toISOString(), items: [] } as never);
    w.store.put(s);
    const out = await w.photo('split this with Jay');
    expect(out).toEqual(["I couldn't read the photo. Try a clearer one.\nHow much was it, to split with Jay? Just the amount is fine, like \"£60\"."]);
    expect(out.join(' ')).not.toMatch(/Orchard|£9\.40/);
  });

  it('PHOTO_SPLIT_ENABLED unset: as before (no photo line for a photo read as "other")', async () => {
    vi.stubEnv('MEDIA_ENABLED', '1'); vi.stubEnv('SPLIT_ENABLED', '1');
    const w = await world();
    expect(await w.photo('split this with Jay')).toEqual(['Which one do you want to split with Jay? Just say the amount, like "£60".']);
  });
});
