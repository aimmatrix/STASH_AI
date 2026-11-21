// Task 11.1 end to end: splitting a bill through the real router (brain/router.ts -> brain/splitTurn.ts). SPLIT_ENABLED=1 unless a
// test says otherwise. Demo persona Sam (no linked bank), Monday 9 Nov 2026 at noon London.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { getKnowledge } from '../src/brain/knowledge';
import { splitOn, splitTurn, splitTxn, splitUndoRef } from '../src/brain/splitTurn';
import { mergeFetched } from '../src/bank/sync';
import { findSplitByToken, SPLIT_TOKEN_RE } from '../src/split/token';
import { SPLITS_PER_DAY } from '../src/engine/split';
import * as copy from '../src/copy/split';
import { signUp } from './support/signUp';
import type { Basket, Deps, OutboundMessage, Txn, UserState } from '../src/types';

const MON = '2026-11-09';
const BASE = 'https://stash.example';

afterEach(() => vi.unstubAllEnvs());

async function world(o: { flag?: string | null } = {}) {
  if (o.flag !== null) vi.stubEnv('SPLIT_ENABLED', o.flag ?? '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: BASE };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt(MON, '12:00').toISOString());
  const s = () => store.require(userId);
  const all: OutboundMessage[] = [];
  const say = async (text: string) => { const out = await handleInbound(deps, { userId, text, channel: 'simulator' }); all.push(...out); return out; };
  const spent = () => refresh(s(), clock.now()).day.spentToday;
  const later = (minutes: number) => clock.set(new Date(clock.now().getTime() + minutes * 60_000).toISOString());
  return { store, clock, deps, userId, s, say, spent, all, later };
}

function clean(messages: OutboundMessage[]) {
  for (const m of messages) {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
  }
}

const texts = (out: OutboundMessage[]) => out.map((m) => m.text);
/** The parts of the state a split or its undo may touch. */
const touched = (s: UserState) => structuredClone({ splits: s.splits, txns: s.txns, knowledge: s.knowledge, flow: s.flow, goals: s.goals });

describe('the flag', () => {
  it('off unless exactly "1"', () => {
    for (const v of [undefined, '', '0', 'true', 'yes', ' 1']) expect(splitOn({ SPLIT_ENABLED: v })).toBe(false);
    expect(splitOn({ SPLIT_ENABLED: '1' })).toBe(true);
  });

  it('unset: splitTurn reads nothing and changes nothing', async () => {
    const w = await world({ flag: null });
    const before = structuredClone(w.s());
    const said: string[] = [];
    const used = await splitTurn(w.s(), 'split £60 dinner with Jay and Priya', {
      deps: w.deps, userId: w.userId, snap: refresh(w.s(), w.clock.now()), now: w.clock.now(), say: async (_k, t) => { said.push(t); }, remember: () => { throw new Error('no'); },
    });
    expect(used).toBe(false);
    expect(said).toEqual([]);
    expect(w.s()).toEqual(before);
  });

  it('unset: split sentences are read exactly as before (no split saved, no split words)', async () => {
    const w = await world({ flag: null });
    for (const t of ['split £60 dinner with Jay and Priya', 'who owes me', 'Jay owes me 25 for the gig', 'I owe Jay £20', 'cancel the dinner split']) {
      const out = await w.say(t);
      for (const m of out) expect(m.text, t).not.toMatch(/Split saved|Shall I save it|Pay me here|owes you|Owed to you|keep track of money people owe/);
    }
    expect(w.s().splits).toBeUndefined();
    expect(w.s().flow?.type).not.toBe('split');
  });
});

describe('a new split, read back and saved on a yes', () => {
  it('"split £60 dinner with Jay and Priya": three ways, one line of shares, one question; yes saves it and gives one message to forward', async () => {
    const w = await world();
    const ask = await w.say('split £60 dinner with Jay and Priya');
    expect(texts(ask)).toEqual(['Split £60 for dinner: £20 each for you, Jay and Priya. Shall I save it?']);
    expect(w.s().splits).toBeUndefined(); // nothing saved before the yes
    const spentBefore = w.spent();
    const out = await w.say('yes');
    clean([...ask, ...out]);
    expect(out).toHaveLength(3);
    const split = w.s().splits![0];
    expect(split).toMatchObject({
      label: 'dinner', currency: 'GBP', totalMinor: 6000, ownShareMinor: 2000, createdDay: MON, createdAt: w.clock.now().toISOString(), tokenAt: w.clock.now().toISOString(),
      people: [{ name: 'Jay', owedMinor: 2000, status: 'open' }, { name: 'Priya', owedMinor: 2000, status: 'open' }],
    });
    expect(split.token).toMatch(SPLIT_TOKEN_RE);
    for (const p of split.people) expect(p.ref).toMatch(/^STASH-[A-HJ-NP-Z2-9]{4}$/);
    expect(new Set(split.people.map((p) => p.ref)).size).toBe(2);
    // The whole £60 is spending (logged once, the split belongs to it); the person's £20 share is in it, nothing is taken off.
    expect(w.spent() - spentBefore).toBe(6000);
    const txn = w.s().txns.find((t) => t.id === split.spendTxnId)!;
    expect(txn.amount).toBe(-6000);
    expect(w.s().txns.filter((t) => t.amount === -6000)).toHaveLength(1);
    // (task 11.2 filled the PAYEE_HOOK: with no details saved, the first split asks how to be paid, once. Rehearsal fix 3: what was
    // saved, then the message to forward, then the question last, whole, in a message of its own.)
    expect(out[0].text).toMatch(/^Got it, £60 on dinner\. .*\n\nSplit saved: Jay and Priya owe you £20 each\.\n\nForward the next message and its link to them\.$/);
    expect(out[1].text).toBe(`Dinner, £20 each. Pay me here: ${BASE}/s/${split.token}`);
    expect(out[2]).toMatchObject({ kind: 'question', text: 'How should people pay you back? Send your Monzo, PayPal, Revolut or Wise pay link, or your sort code, account number and the name on the account.' });
    // 11.3's page finds it by that token.
    expect(findSplitByToken(w.store, split.token, w.clock.now())?.split.id).toBe(split.id);
  });

  it('"split 45 between me and Sam": two ways', async () => {
    const w = await world();
    expect(texts(await w.say('split 45 between me and Sam'))).toEqual(['Split £45: £22.50 each for you and Sam. Shall I save it?']);
    await w.say('yes');
    expect(w.s().splits![0]).toMatchObject({ totalMinor: 4500, ownShareMinor: 2250, people: [{ name: 'Sam', owedMinor: 2250 }] });
  });

  it('the odd penny stays with the person, and the shares sum to the total', async () => {
    const w = await world();
    expect(texts(await w.say('split £10 taxi with Jay and Priya'))).toEqual(['Split £10 for the taxi: £3.33 each for Jay and Priya, and £3.34 for you. Shall I save it?']);
    const out = await w.say('yes');
    const sp = w.s().splits![0];
    expect(sp.ownShareMinor + sp.people.reduce((a, p) => a + p.owedMinor, 0)).toBe(1000);
    expect(out[1].text).toBe(`Taxi, £3.33 each. Pay me here: ${BASE}/s/${sp.token}`);
  });

  it('first names only: "Jay Vandersloot" is saved, shown and remembered as Jay', async () => {
    const w = await world();
    const ask = await w.say('split £60 with Jay Vandersloot and Priya Quixley');
    await w.say('yes');
    // (the person's own message stays in their inbox, as every text does; nothing Stash keeps from it holds the surname)
    const s = w.s();
    const blob = JSON.stringify({ splits: s.splits, knowledge: s.knowledge, txns: s.txns, undo: s.undo, flow: s.flow, memories: s.memories, outbox: s.outbox });
    expect(blob).not.toMatch(/Vandersloot|Quixley/);
    expect(w.s().splits![0].people.map((p) => p.name)).toEqual(['Jay', 'Priya']);
    expect(getKnowledge(w.s(), 'contact', 'jay')?.value).toBe(w.s().splits![0].id);
    expect(getKnowledge(w.s(), 'contact', 'priya')?.value).toBe(w.s().splits![0].id);
    for (const m of [...ask, ...w.all]) expect(m.text).not.toMatch(/Vandersloot|Quixley/);
  });

  it('no, cancel, or something else: nothing saved, nothing logged', async () => {
    for (const answer of ['no', 'cancel', 'never mind']) {
      const w = await world();
      const before = touched(w.s());
      await w.say('split £60 dinner with Jay and Priya');
      expect(texts(await w.say(answer))).toEqual([copy.notSaved()]);
      expect(touched(w.s())).toEqual({ ...before, flow: undefined });
    }
    const w = await world();
    await w.say('split £60 dinner with Jay and Priya');
    await w.say('what can I spend today');
    expect(w.s().splits).toBeUndefined();
    expect(w.s().flow).toBeUndefined();
  });

// (Owner test, 21 Nov 2026, brain/shelf.ts: a late answer to the question that is still the last thing said answers it, up to SHELF_KEEP_MS.)
  it('a yes after 30 minutes, nothing said since, still saves it', async () => {
    const w = await world();
    await w.say('split £60 dinner with Jay and Priya');
    w.later(31);
    await w.say('yes');
    expect(w.s().splits).toHaveLength(1);
  });
});

describe('a split never logs a spend twice', () => {
  it('"split that with Jay" straight after a logged spend uses that spend', async () => {
    const w = await world();
    await w.say('spent £24.50 on a taxi');
    const n = w.s().txns.length;
    expect(texts(await w.say('split that with Jay'))).toEqual(['Split £24.50 for the taxi: £12.25 each for you and Jay. Shall I save it?']);
    const out = await w.say('yes');
    expect(w.s().txns.length).toBe(n);
    const logged = w.s().txns.find((t) => t.amount === -2450)!;
    expect(w.s().splits![0].spendTxnId).toBe(logged.id);
    expect(out[0].text).toMatch(/^Split saved: Jay owes you £12\.25\.\n\nForward the next message and its link to Jay\./);
  });

  it('a typed amount that matches the spend just logged uses it ("spent £60 on dinner", then "split £60 dinner with Jay")', async () => {
    const w = await world();
    await w.say('spent £60 on dinner');
    const n = w.s().txns.length;
    const spent = w.spent();
    await w.say('split £60 dinner with Jay');
    await w.say('yes');
    expect(w.s().txns.length).toBe(n);
    expect(w.spent()).toBe(spent);
    expect(w.s().splits![0].spendTxnId).toBe(w.s().txns.find((t) => t.amount === -6000)!.id);
  });

  it('a text log earlier with the same amount and the same word is used', async () => {
    const w = await world();
    await w.say('spent £60 on dinner');
    w.later(90);
    await w.say('split £60 dinner with Jay');
    await w.say('yes');
    expect(w.s().txns.filter((t) => t.amount === -6000)).toHaveLength(1);
  });

  // Rework round 1, finding 1: a same-amount log in other words may be the same bill. It is asked about, never skipped (skipping it
  // logged the dinner a second time on the yes). Yes: one £60. No: a new spend, two £60.
  it('a same-amount log in other words ("food", "at Dishoom", "a meal out", "a taxi") is asked about: yes keeps one £60, no makes two', async () => {
    for (const logged of ['spent £60 on food', 'spent £60 at Dishoom', 'spent £60 on a meal out', 'spent £60 on a taxi']) {
      for (const gap of [0, 90]) {
        for (const answer of ['yes', 'no'] as const) {
          const w = await world();
          await w.say(logged);
          const words = w.s().txns.find((t) => t.amount === -6000)!.description.toLowerCase();
          w.later(gap);
          const ask = await w.say('split £60 dinner with Jay');
          expect(texts(ask), `${logged} +${gap}m`).toEqual([`Split £60 for dinner: £30 each for you and Jay. Is this the £60 you logged for ${words}?`]);
          clean(ask);
          const first = await w.say(answer);
          if (answer === 'no') {
            // Owner, 15 Nov 2026: "no" asks once more before a new spend is logged; nothing is saved yet.
            expect(texts(first)).toEqual(['OK, not that one. Add £60 for dinner to your spending and save the split?']);
            expect(w.s().splits ?? []).toHaveLength(0);
            await w.say('yes');
          }
          const sixties = w.s().txns.filter((t) => t.amount === -6000);
          expect(sixties, `${logged} +${gap}m ${answer}`).toHaveLength(answer === 'yes' ? 1 : 2);
          expect(w.s().splits).toHaveLength(1);
          expect(sixties.map((t) => t.id)).toContain(w.s().splits![0].spendTxnId);
        }
      }
    }
  });

  it('a bank payment with the same amount is asked about once: yes uses it, no logs the dinner', async () => {
    for (const answer of ['yes', 'no'] as const) {
      const w = await world();
      const bank: Txn = { id: 'bank_dishoom', date: MON, amount: -6000, description: 'DISHOOM LONDON 4821', counterparty: 'Dishoom', type: 'card', account: 'acc_1' } as Txn;
      w.s().txns.push(bank);
      const ask = await w.say('split £60 dinner with Jay and Priya');
      expect(texts(ask)).toEqual(['Split £60 for dinner: £20 each for you, Jay and Priya. Is this the £60 Dishoom payment already in your spending?']);
      clean(ask);
      const spent = w.spent();
      const first = await w.say(answer);
      if (answer === 'no') {
        expect(texts(first)).toEqual(['OK, not that one. Add £60 for dinner to your spending and save the split?']);
        expect(w.s().splits ?? []).toHaveLength(0);
        expect(w.spent()).toBe(spent);
        await w.say('yes');
      }
      const sp = w.s().splits![0];
      if (answer === 'yes') {
        expect(sp.spendTxnId).toBe('bank_dishoom');
        expect(w.spent()).toBe(spent);
      } else {
        expect(sp.spendTxnId).not.toBe('bank_dishoom');
        expect(w.spent() - spent).toBe(6000); // FAIL-SAFE (money out): not that payment, so the dinner is counted
      }
    }
  });

  it('after "no" to "Is this the £60 Dishoom payment…", the new log is not asked about that payment again', async () => {
    const w = await world();
    w.s().bank = { provider: 'truelayer', accounts: [{ id: 'acc1', type: 'TRANSACTION', name: 'Current' }], ownNames: [], status: 'ok' } as UserState['bank'];
    w.s().txns.push({ id: 'bank_dishoom', date: MON, amount: -6000, description: 'DISHOOM LONDON 4821', counterparty: 'Dishoom', type: 'card', account: 'acc1' } as Txn);
    await w.say('split £60 dinner with Jay and Priya');
    await w.say('no');
    const out = await w.say('yes');
    clean(out);
    // (task 11.2: the message's one question is now the first split's "How should people pay you back?"; the same-payment question
    // about the Dishoom payment is still not asked)
    expect(out.at(-1)!.kind).toBe('question');
    expect(out.map((m) => m.text).join(' ')).not.toMatch(/from your bank\?|Dishoom/);
    expect(out.at(-1)!.text).toMatch(/^How should people pay you back\? [^?]*$/);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().txns.filter((t) => t.amount === -6000)).toHaveLength(2);
    // (an ordinary typed £60 still gets the same-payment question: only that one log skips it)
    const v = await world();
    v.s().bank = { provider: 'truelayer', accounts: [{ id: 'acc1', type: 'TRANSACTION', name: 'Current' }], ownNames: [], status: 'ok' } as UserState['bank'];
    v.s().txns.push({ id: 'bank_dishoom', date: MON, amount: -6000, description: 'DISHOOM LONDON 4821', counterparty: 'Dishoom', type: 'card', account: 'acc1' } as Txn);
    await v.say('spent £60 on dinner');
    expect(v.s().flow?.type).toBe('same_payment');
  });

  // Rework round 1, finding 2: the split keeps its text log's id; a sync that merges the log into the bank payment deletes the log.
  // The bank payment it became still counts as split (read-side fallback, as receipts do).
  it('a split whose log a sync merged into the bank payment still holds that payment: splitting it again is already split', async () => {
    const w = await world();
    await w.say('split £60 dinner with Jay');
    await w.say('yes');
    const logId = w.s().splits![0].spendTxnId!;
    const bank = { id: 'tl_dishoom', date: MON, amount: -6000, description: 'DISHOOM LONDON 4821', counterparty: 'Dishoom', type: 'card', account: 'acc1' } as Txn;
    const m = mergeFetched(w.s().txns, [bank], { pendingComplete: true, mergeCash: true });
    expect(m.merged).toBe(1);
    w.s().txns = [...m.kept, ...m.added];
    expect(w.s().txns.some((t) => t.id === logId)).toBe(false);
    expect(splitTxn(w.s(), w.s().splits![0])?.id).toBe('tl_dishoom');
    w.later(60);
    expect(texts(await w.say('split £60 dinner with Jay'))).toEqual(['Split £60 for dinner: £30 each for you and Jay. Is this the £60 Dishoom payment already in your spending?']);
    expect(texts(await w.say('yes'))).toEqual([copy.alreadySplit()]);
    expect(w.s().splits).toHaveLength(1);
    expect(texts(await w.say('who owes me'))).toEqual(['Owed to you: Jay £30 for dinner.']);
  });

  it('"split that with Jay" straight after a receipt uses the receipt\'s payment (the bank\'s amount)', async () => {
    const w = await world();
    const pay: Txn = { id: 'bank_tesco', date: MON, amount: -1520, description: 'TESCO STORES 2041', type: 'card', account: 'acc_1' } as Txn;
    const basket: Basket = { id: 'b1', shop: 'Tesco', shopKey: 'TESCO', day: MON, currency: 'GBP', source: 'receipt', totalMinor: 1520, items: [], txnId: 'bank_tesco', at: w.clock.now().toISOString() };
    w.s().txns.push(pay);
    w.s().baskets = [basket];
    w.later(2);
    const n = w.s().txns.length;
    expect(texts(await w.say('split that with Jay'))).toEqual(['Split £15.20 for Tesco: £7.60 each for you and Jay. Shall I save it?']); // 16 Nov 2026: the receipt's shop is named
    await w.say('yes');
    expect(w.s().txns.length).toBe(n);
    expect(w.s().splits![0].spendTxnId).toBe('bank_tesco');
  });

  it('a same-amount payment another split holds is asked about: yes saves nothing (already split), no logs a new spend', async () => {
    for (const answer of ['yes', 'no'] as const) {
      const w = await world();
      await w.say('spent £60 on dinner');
      await w.say('split that with Jay');
      await w.say('yes');
      w.later(5);
      const spent = w.spent();
      expect(texts(await w.say('split £60 dinner with Priya'))).toEqual(['Split £60 for dinner: £30 each for you and Priya. Is this the £60 you logged for dinner?']);
      const out = await w.say(answer);
      if (answer === 'no') await w.say('yes');
      if (answer === 'yes') {
        expect(texts(out)).toEqual([copy.alreadySplit()]);
        expect(w.s().splits).toHaveLength(1);
        expect(w.spent()).toBe(spent);
      } else {
        expect(w.s().splits).toHaveLength(2);
        expect(w.spent() - spent).toBe(6000);
      }
    }
  });

  it('a read-back left from when the flag was on is dropped once it is off: a yes saves nothing', async () => {
    const w = await world();
    await w.say('split £60 dinner with Jay and Priya');
    vi.unstubAllEnvs();
    const before = touched(w.s());
    await w.say('yes');
    expect(w.s().splits).toBeUndefined();
    expect(w.s().txns).toEqual(before.txns);
    expect(w.s().flow).toBeUndefined();
  });

  it('"split that" with nothing just logged asks which, and saves nothing', async () => {
    const w = await world();
    expect(texts(await w.say('split that with Jay'))).toEqual(['Which one do you want to split with Jay? Just say the amount, like "£39.80" for Asos or "£6.82" for Tfl Travel Ch.']);
    expect(w.s().flow).toBeUndefined();
  });

  it('a payment already split is not split again', async () => {
    const w = await world();
    await w.say('spent £20 on lunch');
    await w.say('split that with Jay');
    await w.say('yes');
    w.later(1);
    expect(texts(await w.say('split that with Priya'))).toEqual(['Which one do you want to split with Priya? Just say the amount, like "£39.80" for Asos or "£6.82" for Tfl Travel Ch.']); // the newest change is now the split, not a spend
    expect(texts(await w.say('split the lunch with Priya'))).toEqual([copy.askAmount(['Priya'], 'lunch')]);
    expect(w.s().splits).toHaveLength(1);
  });
});

describe('money owed to the person, and money they owe', () => {
  it('"Jay owes me 25 for the gig": saved on a yes, nothing logged', async () => {
    const w = await world();
    const n = w.s().txns.length;
    expect(texts(await w.say('Jay owes me 25 for the gig'))).toEqual(['Jay owes you £25 for the gig. Shall I save it?']);
    const out = await w.say('yes');
    expect(w.s().txns.length).toBe(n);
    expect(w.s().splits![0]).toMatchObject({ label: 'gig', totalMinor: 2500, ownShareMinor: 0, people: [{ name: 'Jay', owedMinor: 2500, status: 'open' }] });
    expect(out[1].text).toBe(`Gig, £25. Pay me here: ${BASE}/s/${w.s().splits![0].token}`);
  });

  it('owed against a logged spend: linked when it fits, refused when the share is more than the spend', async () => {
    const w = await world();
    await w.say('spent £40 on gig tickets');
    w.later(60);
    expect(texts(await w.say('Jay owes me 25 for the gig'))).toEqual(['Jay owes you £25 of the £40 for the gig. Shall I save it?']);
    await w.say('yes');
    expect(w.s().splits![0]).toMatchObject({ totalMinor: 4000, ownShareMinor: 1500 });
    const v = await world();
    await v.say('spent £20 on gig tickets');
    v.later(60);
    expect(texts(await v.say('Jay owes me 25 for the gig'))).toEqual(["Jay's share can't be more than the £20 it was."]);
    expect(v.s().flow).toBeUndefined();
  });

  it('"I owe Jay £20": one line, nothing saved', async () => {
    const w = await world();
    const before = touched(w.s());
    expect(texts(await w.say('I owe Jay £20'))).toEqual([copy.iOwe()]);
    expect(touched(w.s())).toEqual(before);
  });
});

describe('who owes me, Jay paid, cancel, and undo for each', () => {
  async function withDinner() {
    const w = await world();
    await w.say('split £60 dinner with Jay and Priya');
    await w.say('yes');
    return w;
  }

  it('who owes me', async () => {
    const w = await world();
    expect(texts(await w.say('who owes me'))).toEqual(['Nobody owes you anything right now.']);
    const d = await withDinner();
    expect(texts(await d.say('who owes me'))).toEqual(['Owed to you: Jay £20 for dinner, Priya £20 for dinner.']);
  });

  it('"Jay paid 10" is a part payment and says what is left; "Jay paid me" settles it; undo puts each back exactly', async () => {
    const w = await withDinner();
    const before = touched(w.s());
    expect(texts(await w.say('Jay paid 10'))).toEqual(['Got it, Jay paid £10. £10 left for dinner.']);
    expect(w.s().splits![0].people[0]).toMatchObject({ status: 'open', paidMinor: 1000 });
    const mid = touched(w.s());
    expect(texts(await w.say('Jay paid me'))).toEqual(['Got it, Jay has paid the £20 for dinner.']);
    expect(w.s().splits![0].people[0]).toMatchObject({ status: 'paid', paidMinor: 2000, paidAt: w.clock.now().toISOString() });
    expect(texts(await w.say('undo'))).toEqual(['Jay owes £10 for dinner again.']);
    expect(touched(w.s())).toEqual(mid);
    expect(texts(await w.say('undo the one before'))).toEqual(['Jay owes £20 for dinner again.']);
    expect(touched(w.s())).toEqual(before);
  });

  it('a payment marks nothing as income and takes nothing off spending', async () => {
    const w = await withDinner();
    const spent = w.spent();
    const week = refresh(w.s(), w.clock.now()).day.remainingWeek;
    await w.say('Jay paid me');
    await w.say('Priya paid me');
    expect(w.spent()).toBe(spent);
    expect(refresh(w.s(), w.clock.now()).day.remainingWeek).toBe(week);
  });

  it('more than Jay owes is refused; a name with no open share is read as before', async () => {
    const w = await withDinner();
    expect(texts(await w.say('Jay paid 30'))).toEqual(['Jay only owes £20 for dinner, so I haven\'t changed it.']);
    expect(w.s().splits![0].people[0].status).toBe('open');
    // "Tom paid 10": Tom is on no split, so the router reads it exactly as with the flag off. Hardening C17 (rig T2 SPLIT-5) changed what
    // that is: it used to log £10 "tom" as a spend; now it asks whether Tom paid them back, and logs nothing, flag on or off.
    const off = await world({ flag: null });
    const offOut = texts(await off.say('Tom paid 10'));
    expect(offOut[0]).toMatch(/^Did Tom pay you back £10\?/);
    const on = await withDinner();
    const n = on.s().txns.length;
    expect(texts(await on.say('Tom paid 10'))[0]).toMatch(/^Did Tom pay you back £10\?/);
    expect(on.s().txns.length).toBe(n);
  });

  it('Jay on two splits: "Jay paid me" asks which; the amount or the label picks one', async () => {
    const w = await withDinner();
    await w.say('split £30 taxi with Jay');
    await w.say('yes');
    expect(texts(await w.say('Jay paid me'))).toEqual(['Jay is on 2 splits: dinner and taxi. Say which, like "Jay paid me for dinner".']);
    expect(texts(await w.say('Jay paid me for the taxi'))).toEqual(["Got it, Jay has paid the £15 for the taxi. That's everyone for the taxi."]);
    await w.say('split £20 lunch with Jay');
    await w.say('yes');
    await w.say('split £40 drinks with Jay');
    await w.say('yes');
    // Jay owes £20 for dinner, £10 for lunch and £20 for drinks: "Jay paid 10" names lunch by its amount; "Jay paid 20" fits two, so it asks.
    expect(texts(await w.say('Jay paid 10'))).toEqual(["Got it, Jay has paid the £10 for lunch. That's everyone for lunch."]);
    expect(texts(await w.say('Jay paid 20'))).toEqual(['Jay is on 2 splits: dinner and drinks. Say which, like "Jay paid me for dinner".']);
  });

  it('cancel the dinner split, and undo it', async () => {
    const w = await withDinner();
    const before = touched(w.s());
    expect(texts(await w.say('cancel the dinner split'))).toEqual(["Cancelled the dinner split. Its page won't work any more, and the payment stays in your spending."]);
    const sp = w.s().splits![0];
    expect(sp.cancelledAt).toBe(w.clock.now().toISOString());
    expect(sp.people.every((p) => p.status === 'cancelled')).toBe(true);
    expect(findSplitByToken(w.store, sp.token, w.clock.now())).toBeUndefined();
    expect(w.s().txns.some((t) => t.amount === -6000)).toBe(true); // the spend stays
    expect(texts(await w.say('undo'))).toEqual(['The dinner split is open again.']);
    expect(touched(w.s())).toEqual(before);
    expect(texts(await w.say('cancel the gig split'))).toEqual([copy.cancelNone()]);
  });

  it('undo after the yes takes back the split AND the spend that yes logged, exactly', async () => {
    const w = await world();
    const before = touched(w.s());
    const spent = w.spent();
    await w.say('split £60 dinner with Jay and Priya');
    await w.say('yes');
    const out = await w.say('undo');
    expect(out[0].text).toMatch(/^Removed the dinner split and the £60 on dinner\. /);
    expect(touched(w.s())).toEqual({ ...before, flow: undefined });
    expect(w.spent()).toBe(spent);
  });

  it('undo of a split on a spend already there leaves the spend, and puts contacts back as they were', async () => {
    const w = await world();
    await w.say('split £20 lunch with Jay');
    await w.say('yes');
    w.later(60);
    await w.say('spent £30 on drinks');
    const before = touched(w.s());
    await w.say('split that with Jay');
    await w.say('yes');
    expect(getKnowledge(w.s(), 'contact', 'jay')?.value).toBe(w.s().splits![1].id);
    expect(texts(await w.say('undo'))).toEqual(['Removed the drinks split.']);
    expect(touched(w.s())).toEqual({ ...before, flow: undefined });
  });

  it('"undo the dinner split" names it even when something happened since; with the flag unset it is not read as an undo', async () => {
    const w = await withDinner();
    await w.say('what can I spend today');
    const out = await w.say('undo the dinner split');
    expect(out[0].text).toMatch(/^Removed the dinner split and the £60 on dinner\. /);
    expect(w.s().splits).toBeUndefined();
    const v = await withDinner();
    await v.say('Jay paid me');
    await v.say('what can I spend today');
    expect(texts(await v.say("undo Jay's payment"))).toEqual(['Jay owes £20 for dinner again.']);
    vi.unstubAllEnvs();
    expect(splitUndoRef('undo the dinner split')).toBeNull();
  });
});

describe('limits', () => {
  it(`${SPLITS_PER_DAY} splits a day; the next is refused before anything is asked`, async () => {
    const w = await world();
    for (let i = 0; i < SPLITS_PER_DAY; i++) {
      await w.say(`Jay owes me ${10 + i} for the gig`);
      await w.say('yes');
    }
    expect(w.s().splits).toHaveLength(SPLITS_PER_DAY);
    expect(texts(await w.say('split £60 dinner with Priya'))).toEqual([copy.tooManyToday()]);
    expect(w.s().flow).toBeUndefined();
  });

  it('more than 10 people, more than £2,000, a share of zero, two of the same name: one line, nothing saved', async () => {
    const w = await world();
    const ten = 'Al, Bo, Cy, Di, Ed, Flo, Gus, Hal, Ivy and Jo';
    expect(texts(await w.say(`split £100 with ${ten}`))).toEqual([copy.tooManyPeople()]);
    expect(texts(await w.say('split £2,000.01 with Jay'))).toEqual([copy.tooBig('GBP')]);
    expect(texts(await w.say('split £0.05 with Al, Bo, Cy, Di, Ed and Flo'))).toEqual([copy.shareZero()]);
    expect(texts(await w.say('split £60 with Jay and Jay'))).toEqual([copy.sameName()]);
    expect(w.s().splits).toBeUndefined();
    expect(w.s().flow).toBeUndefined();
    const nine = 'Al, Bo, Cy, Di, Ed, Flo, Gus, Hal and Ivy';
    expect(texts(await w.say(`split £100 with ${nine}`))[0]).toMatch(/^Split £100: £10 each for you, Al, .* Shall I save it\?$/);
    expect(texts(await w.say('split £2,000 with Jay'))[0]).toBe('Split £2,000: £1,000 each for you and Jay. Shall I save it?');
  });

  it('who with is not said: one question, nothing saved', async () => {
    const w = await world();
    expect(texts(await w.say('split £90 three ways'))).toEqual([copy.askWho(9000, 'GBP', undefined, 3)]); // (Terra round 2, R3: with the shares)
    expect(texts(await w.say('split £60 between us'))).toEqual([copy.askWho(6000, 'GBP')]);
    expect(w.s().flow).toBeUndefined();
  });
});

describe('every message', () => {
  beforeEach(() => vi.stubEnv('SPLIT_ENABLED', '1'));
  it('passes checkMessage and has at most one question', async () => {
    const w = await world();
    for (const t of ['split £60 dinner with Jay and Priya', 'yes', 'who owes me', 'Jay paid 10', 'Jay paid me', 'undo', 'cancel the dinner split', 'undo',
      'Jay owes me 25 for the gig', 'yes', 'I owe Jay £20', 'split £90 three ways', 'split that with Jay', 'split £3,000 with Jay']) await w.say(t);
    clean(w.all);
  });
});

describe('Terra round 6 (15 Nov 2026)', () => {
  it('the split\'s new spend is never asked about as a same-amount direct debit (Three Mobile)', async () => {
    const w = await world();
    w.s().bank = { provider: 'truelayer', accounts: [{ id: 'acc1', type: 'TRANSACTION', name: 'Current' }], ownNames: [], status: 'ok' } as UserState['bank'];
    w.s().txns.push({ id: 'dd_three', date: MON, amount: -1800, description: 'THREE MOBILE', counterparty: 'Three', type: 'direct_debit', account: 'acc1' } as Txn);
    expect(texts(await w.say('split £18 pizza with Jay'))).toEqual(['Split £18 for the pizza: £9 each for you and Jay. Shall I save it?']);
    const out = texts(await w.say('yes')).join(' ');
    expect(out).not.toMatch(/Three/);
    expect(w.s().flow?.type).not.toBe('same_payment');
    expect(w.s().splits).toHaveLength(1);
  });

  it('cancel, undo (split back), then "undo the pizza split" removes the split and its £18', async () => {
    const w = await world();
    await w.say('split £18 pizza with Jay');
    await w.say('yes');
    const n = w.s().txns.length;
    await w.say('cancel the pizza split');
    await w.say('undo');
    expect(w.s().splits![0].cancelledAt).toBeUndefined();
    const out = texts(await w.say('undo the pizza split')).join(' ');
    expect(out).not.toMatch(/already undone/);
    expect(w.s().splits ?? []).toHaveLength(0);
    expect(w.s().txns.length).toBe(n - 1);
  });
});

describe('Terra round 7 (15 Nov 2026)', () => {
  it('answering "Which one…" with an offered amount reads that payment back by name, without asking if it is already in spending', async () => {
    const w = await world();
    w.s().txns.push({ id: 'b_ebay', date: MON, amount: -1000, description: 'PAYPAL EBAY', type: 'card', account: 'acc1' } as Txn);
    w.s().txns.push({ id: 'b_tesco', date: MON, amount: -359, description: 'TESCO EXTRA', type: 'card', account: 'acc1' } as Txn);
    const ask = texts(await w.say('split that bill with Jay'))[0];
    expect(ask).toMatch(/^Which one do you want to split with Jay\?/);
    expect(texts(await w.say('£3.59'))).toEqual(['Split £3.59 for Tesco Extra: £1.79 for Jay, and £1.80 for you. Shall I save it?']);
    await w.say('yes');
    expect(w.s().splits![0].spendTxnId).toBe('b_tesco');
  });
});

describe('owner test, 16 Nov 2026: "no" to money owed does not talk about a split', () => {
  it('"Jay owes me £20" then no: "OK, I haven\'t saved it."', async () => {
    const w = await world();
    expect(texts(await w.say('Jay owes me £20'))).toEqual(['Jay owes you £20. Shall I save it?']);
    expect(texts(await w.say('no'))).toEqual(["OK, I haven't saved it."]);
    expect(w.s().splits ?? []).toHaveLength(0);
    await w.say('split £60 dinner with Jay');
    expect(texts(await w.say('no'))).toEqual(["OK, I haven't split it. Nothing's saved."]);
  });
});
