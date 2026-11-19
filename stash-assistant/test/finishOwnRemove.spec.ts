import { describe, expect, it } from 'vitest';
import { person } from './support/reviewX4';
import { appliedSig } from './support/m7Tables';
import { addDays, toLocalIsoDay } from '../src/clock';
import { timeZoneFor } from '../src/bank/countries';
import { day } from '../src/copy/format';

type W = Awaited<ReturnType<typeof person>>;
const lunches = (w: W) => w.s().txns.filter((t) => t.type === 'cash_manual' && t.amount === -1200);
const today = (w: W) => toLocalIsoDay(w.clock.now(), timeZoneFor(w.s().profile));

/** The live case: lunch logged, then more than six other changes, so the undo list no longer holds it. */
async function movedOn(): Promise<W> {
  const w = await person();
  await w.ask('spent 12 on lunch');
  for (const n of [3, 4, 5, 6, 7, 8, 9]) await w.ask(`spent ${n} on coffee`);
  return w;
}

describe('remove a spend they logged themselves after the undo list moved on', () => {
  it('asks one yes/no naming it with its day; only a yes removes it, and "undo" puts it back', async () => {
    const w = await movedOn();
    expect(w.s().undo?.some((r) => r.change.kind === 'spend' && r.change.txn.amount === -1200)).toBe(false);
    const before = appliedSig(w.s());
    expect(await w.ask('undo the £12 on lunch')).toBe(`Remove the £12 on lunch from ${day(today(w))}? Reply yes or no.`);
    expect(appliedSig(w.s())).toBe(before);
    const out = await w.ask('yes');
    expect(out).toMatch(/^Removed: £12 on lunch\. /);
    expect(lunches(w)).toHaveLength(0);
    expect(await w.ask('undo')).toMatch(/^Put back: £12 on lunch\. /);
    expect(lunches(w)).toHaveLength(1);
    expect(appliedSig(w.s())).toBe(before);
  });

  it('no, anything unclear, or a yes after the question has gone quiet changes nothing', async () => {
    for (const reply of ['no', 'hmm not sure', 'yes but wait', 'what can i spend today', 'yes 👍 🤔']) {
      const w = await movedOn();
      const before = appliedSig(w.s());
      await w.ask('undo the £12 on lunch');
      await w.ask(reply);
      expect(lunches(w), reply).toHaveLength(1);
      expect(appliedSig(w.s()), reply).toBe(before);
    }
    const w = await movedOn();
    await w.ask('undo the £12 on lunch');
    w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString());
    await w.ask('yes');
    expect(lunches(w)).toHaveLength(1);
  });

  it('works by label too ("remove the lunch"), and names the day for an older one', async () => {
    const w = await movedOn();
    expect(await w.ask('remove the lunch')).toMatch(/^Remove the £12 on lunch from .+\? Reply yes or no\.$/);
    const o = await person();
    o.edit((st) => { st.txns.push({ id: `cash_${(o.clock.now().getTime() - 3 * 864e5).toString(36)}_1`, date: addDays(today(o), -3), amount: -1200, description: 'LUNCH', type: 'cash_manual', category: 'Food' }); });
    expect(await o.ask('undo the £12 on lunch')).toBe(`Remove the £12 on lunch from ${day(addDays(today(o), -3))}? Reply yes or no.`);
    expect(await o.ask('yes')).toMatch(/^Removed: £12 on lunch\./);
    expect(lunches(o)).toHaveLength(0);
  });

  it('several fit: asks which by day and never guesses; naming the day then asks about that one', async () => {
    const w = await person();
    const d3 = addDays(today(w), -3);
    w.edit((st) => { st.txns.push({ id: `cash_${(w.clock.now().getTime() - 3 * 864e5).toString(36)}_1`, date: d3, amount: -1200, description: 'LUNCH', type: 'cash_manual', category: 'Food' }); });
    await w.ask('spent 12 on lunch');
    w.edit((st) => { st.undo = []; });
    const before = appliedSig(w.s());
    const out = await w.ask('undo the £12 on lunch');
    expect(out).toBe(`Which one: the £12 on lunch from ${day(today(w))} or the £12 on lunch from ${day(d3)}? Say it with the day, like "remove the £12 on lunch from ${day(today(w))}".`);
    expect(appliedSig(w.s())).toBe(before);
    expect(await w.ask(`remove the £12 on lunch from ${day(d3)}`)).toBe(`Remove the £12 on lunch from ${day(d3)}? Reply yes or no.`);
    await w.ask('yes');
    expect(lunches(w).map((t) => t.date)).toEqual([today(w)]);
  });

  it('never a bank payment, a split\'s spend, a receipt\'s spend, one over 14 days old, or one from before the Sunday review', async () => {
    const bank = await person();
    bank.edit((st) => { st.txns.push({ id: 'tl_pret', date: today(bank), amount: -1200, description: 'PRET A MANGER', type: 'card', category: 'Food', account: 'acc_chase_cur' }); });
    const b0 = appliedSig(bank.s());
    expect(await bank.ask('undo the £12 on pret')).toBe("I can't find that to undo, so I haven't changed anything.");
    expect(appliedSig(bank.s())).toBe(b0);

    const owned = async (own: (w: W, id: string) => void) => {
      const w = await movedOn();
      const id = lunches(w)[0].id;
      w.edit((st) => own(w, id) ?? st);
      const s0 = appliedSig(w.s());
      expect(await w.ask('undo the £12 on lunch')).toBe("I can't find that to undo, so I haven't changed anything.");
      expect(appliedSig(w.s())).toBe(s0);
    };
    await owned((w, id) => { const st = w.s(); st.splits = [{ id: 'sp', label: 'lunch', currency: 'GBP', totalMinor: 1200, ownShareMinor: 600, people: [{ name: 'Jay', owedMinor: 600, status: 'open', ref: 'STASH-AAAA' }], token: 't', tokenAt: w.clock.now().toISOString(), createdDay: today(w), createdAt: w.clock.now().toISOString(), spendTxnId: id } as never]; w.store.put(st); });
    await owned((w, id) => { const st = w.s(); st.baskets = [{ id: 'bk', shop: 'Pret', shopKey: 'pret', day: today(w), currency: 'GBP', source: 'receipt', items: [], txnId: id, at: w.clock.now().toISOString() } as never]; w.store.put(st); });

    const old = await person();
    old.edit((st) => { st.txns.push({ id: `cash_${(old.clock.now().getTime() - 15 * 864e5).toString(36)}_1`, date: addDays(today(old), -15), amount: -1200, description: 'LUNCH', type: 'cash_manual', category: 'Food' }); });
    expect(await old.ask('undo the £12 on lunch')).toBe("I can't find that to undo, so I haven't changed anything.");

    const rev = await person();
    rev.edit((st) => {
      st.txns.push({ id: `cash_${(rev.clock.now().getTime() - 2 * 864e5).toString(36)}_1`, date: addDays(today(rev), -2), amount: -1200, description: 'LUNCH', type: 'cash_manual', category: 'Food' });
      st.outbox.push({ id: 'o_rev', kind: 'weekly_review', text: 'Your week.', at: new Date(rev.clock.now().getTime() - 864e5).toISOString() } as never);
    });
    expect(await rev.ask('undo the £12 on lunch')).toBe("That was before your Sunday review, so I've left it as it is.");
    expect(lunches(rev)).toHaveLength(1);
  });

  it('the newest change still undoes at once, exactly as before (no new question)', async () => {
    const w = await person();
    await w.ask('spent 12 on lunch');
    expect(await w.ask('undo the £12 on lunch')).toMatch(/^Removed: £12 on lunch\./);
  });
});

describe('the removal question has its own clock (hunt table)', () => {
  it('40 minutes on, "yes, and £48 dinner" logs the dinner and removes nothing', async () => {
    const w = await movedOn();
    await w.ask('undo the £12 on lunch');
    w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString());
    await w.ask('yes, and £48 dinner');
    expect(lunches(w)).toHaveLength(1);
  });
  it('straight away, the same text is a yes plus a separate spend, as at every other undo question', async () => {
    const w = await movedOn();
    await w.ask('undo the £12 on lunch');
    expect(await w.ask('yes, and £48 dinner')).toMatch(/^Removed: £12 on lunch\./);
    expect(lunches(w)).toHaveLength(0);
    expect(w.s().txns.some((t) => t.type === 'cash_manual' && t.amount === -4800)).toBe(true);
  });
});

describe('every undo question has its own clock (found by the hunt, on base too)', () => {
  it('"Undo the £12 on lunch?" answered 40 minutes on by "yes, and £48 dinner" undoes nothing', async () => {
    const w = await person();
    await w.ask('spent 12 on lunch');
    w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString());
    await w.ask('what can i spend today');
    expect(await w.ask('undo')).toBe('Undo the £12 on lunch? Reply yes or no.');
    w.clock.set(new Date(w.clock.now().getTime() + 40 * 60_000).toISOString());
    await w.ask('yes, and £48 dinner');
    expect(lunches(w)).toHaveLength(1);
  });
});
