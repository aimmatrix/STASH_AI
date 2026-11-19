// Cost (19 Nov 2026): the reply request sends each fact group only to the questions that can use it (openChat.ts NEEDS), goals and bills
// once. The guard allows exactly the figures the model is shown: every figure moneyFacts hands the guard is in the facts sent, for every
// question, so a cut never makes the guard refuse a figure the model could see, nor allow one it could not.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import { refresh } from '../src/brain/context';
import { moneyFacts } from '../src/brain/openChat';
import { contextForPrompt } from '../src/brain/prompt';
import { buildChatContext } from '../src/brain/context';
import { formatMoney } from '../src/money';
import { moneyLeft } from '../src/copy/format';

afterEach(() => vi.unstubAllEnvs());

async function person() {
  const w = await chat({ switches: DEMO_SWITCHES });
  const st = w.s();
  seedTwoBanksAndGoals(st, w.clock.now());
  st.txns.push({ id: 'own1', date: '2026-11-09', amount: -5000, description: 'TO OWN ACCOUNT SAVINGS', type: 'transfer_own' });
  const snap = refresh(st, w.clock.now());
  w.store.put(st);
  return { ...w, st, snap };
}

const QUESTIONS = ['why am i always broke by the end of the month', 'what should i cut back on', 'is my spending ok this month',
  'how much do i have in my accounts and is it enough for rent', 'am i spending more than i earn', 'did i spend more on food than last month',
  'what did i spend yesterday', 'did i move money to my savings', 'why is my budget so low', 'and chase?', 'hi'];

/** Every figure the guard is given appears in the facts the model is given (its rounded or exact form, as a whole amount). */
function unseen(prompt: unknown, figures: string[]): string[] {
  const text = JSON.stringify(prompt);
  const shown = (s: string) => new RegExp(`${s.replace(/[.*+?^${}()|[\]\\£]/g, '\\$&')}(?![\\d,.]\\d)`).test(text);
  return figures.map((f) => f.split(' ')[0]).filter((s) => {
    if (shown(s)) return false;
    const m = /^[£₦]([\d,]+)\.(\d\d)$/.exec(s);
    const p = m ? Number(m[1].replace(/,/g, '')) * 100 + Number(m[2]) : NaN;
    return !(m && (shown(formatMoney(p)) || shown(moneyLeft(p))));
  });
}

describe('lean reply facts', () => {
  it.each(QUESTIONS)('%s: every figure the guard allows is in the facts sent', async (q) => {
    const w = await person();
    const f = moneyFacts(w.st, w.snap, { ask: q });
    expect(unseen(f.prompt, f.figures)).toEqual([]);
  });

  it('every group is still sent when unsure (no question given) and to the questions that use it', async () => {
    const w = await person();
    const keys = (ask?: string) => Object.keys(moneyFacts(w.st, w.snap, ask === undefined ? {} : { ask }).prompt);
    expect(keys()).toEqual(expect.arrayContaining(['comparisons', 'dayByDay', 'moneyMovedLastSevenDays', 'bankBalancesAsLastRead', 'bills', 'billsByMonth', 'goals']));
    expect(keys('did i spend more on food than last month')).toContain('comparisons');
    expect(keys('what should i cut back on')).toContain('comparisons');
    expect(keys('what did i spend on thursday')).toContain('dayByDay');
    expect(keys('which day do I spend the most?')).toContain('dayByDay');
    expect(keys('what day of the week is worst')).toContain('dayByDay');
    expect(keys('did i move money to my savings')).toContain('moneyMovedLastSevenDays');
    expect(keys('is it enough for rent')).toContain('bankBalancesAsLastRead');
    expect(keys('and chase?')).toContain('bankBalancesAsLastRead');
  });

  it('a month question gets no day by day, no money moved, no balances', async () => {
    const w = await person();
    const k = Object.keys(moneyFacts(w.st, w.snap, { ask: 'how much did i spend on food in october' }).prompt);
    for (const g of ['dayByDay', 'moneyMovedLastSevenDays', 'bankBalancesAsLastRead']) expect(k).not.toContain(g);
  });

  it('bills once: each bill\'s amount and next day in billsByMonth, how often and the weekly share in bills', async () => {
    const w = await person();
    const p = moneyFacts(w.st, w.snap, {}).prompt as { bills: Record<string, unknown>[]; billsByMonth: Record<string, { what: string }[]> };
    const inMonths = new Set(Object.values(p.billsByMonth).flat().map((b) => b.what));
    for (const b of p.bills) {
      expect(b).toHaveProperty('howOften');
      expect(b).toHaveProperty('perWeek');
      if (inMonths.has(String(b.what))) { expect(b).not.toHaveProperty('amount'); expect(b).not.toHaveProperty('nextDue'); }
      else { expect(b).toHaveProperty('amount'); expect(b).toHaveProperty('nextDue'); }
    }
  });

  it('goals once: with facts, CONTEXT has no top-level goals; every goal figure is in moneyFacts.goals', async () => {
    const w = await person();
    const f = moneyFacts(w.st, w.snap, { ask: 'am i on track for italy' });
    const ctx = buildChatContext(w.st, w.snap, f.figures, 'open');
    const plain = contextForPrompt(ctx);
    expect(plain).toHaveProperty('goals'); // (no facts: as before)
    ctx.ai = { ...(ctx.ai ?? {}), facts: f.prompt };
    const withFacts = contextForPrompt(ctx) as { goals?: unknown; moneyFacts: { goals: { name: string; target: string; saved: string; perWeek: string }[] } };
    expect(withFacts.goals).toBeUndefined();
    for (const g of (plain as { goals: { name: string; target: string; saved: string; perWeek: string }[] }).goals) {
      const twin = withFacts.moneyFacts.goals.find((x) => x.name === g.name)!;
      expect([twin.target, twin.saved, twin.perWeek]).toEqual([g.target, g.saved, g.perWeek]);
    }
  });
});
