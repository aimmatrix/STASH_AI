// Live findings L4 (19 Nov 2026, real iMessage): "when do i get paid" on an account with several incomes went to the model, which read it
// as `explain` and sent "Here's how I got £1,410 for your week". A pay-day question is now the code's own for every account, before any
// model: the soonest pay first, the other incomes by name with their next day, or plainly that none is seen and what would help.
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import { refresh } from '../src/brain/context';
import { addDays } from '../src/clock';
import type { IntentResult, UserState } from '../src/types';

const EXPLAIN: IntentResult = { intent: { type: 'explain' }, confidence: 0.95, source: 'llm' };

/** The fixture with a second employer paying every two weeks (two incomes the engine expects). */
async function twoIncomes(o: { noIncome?: boolean } = {}) {
  const llm = new FakeLlm({ classify: EXPLAIN, reply: "Here's how I got £1,410 for your week." });
  const w = await chat({ switches: DEMO_SWITCHES, llm });
  const st = w.s();
  seedTwoBanksAndGoals(st, w.clock.now());
  const today = refresh(st, w.clock.now()).today;
  if (o.noIncome) st.txns = st.txns.filter((t) => t.amount < 0);
  else for (let k = 1; k <= 6; k += 1) st.txns.push({ id: `sg_${k}`, date: addDays(today, -14 * k + 3), amount: 61_000, description: 'SWEETGREEN INC PAYROLL', counterparty: 'SWEETGREEN INC', type: 'bacs', account: 'acc_chase_cur' } as UserState['txns'][number]);
  refresh(st, w.clock.now());
  w.store.put(st);
  const ask = async (text: string) => { w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString()); return (await w.say(text)).join('\n//\n'); };
  return { ...w, llm, ask };
}

describe('when do I get paid: the code answers, for every account', () => {
  it('two incomes: the soonest first, the other by name with its day; the model is never asked', async () => {
    const w = await twoIncomes();
    const incomes = refresh(w.s(), w.clock.now()).analysis.incomes.filter((x) => x.status !== 'excluded' && x.nextExpected);
    expect(incomes.length).toBeGreaterThanOrEqual(2);
    for (const t of ['when do i get paid', 'when is payday', 'when am i paid next', 'whens my next pay', "when's my next pay?", 'when do i get paid again']) {
      const out = await w.ask(t);
      expect(out, t).toMatch(/^\*Your next pay is due \w{3} \d{1,2} \w{3}\* \(\d+ days?\): .+\. After that, .+ on \w{3} \d{1,2} \w{3}/);
      expect(out, t).toMatch(/SWEETGREEN/i);
      expect(out, t).not.toMatch(/Here's how I got/);
    }
    expect(w.llm.classifyCalls.length + w.llm.replyCalls.length).toBe(0);
  });

  it('no regular pay seen: says so plainly and what would help', async () => {
    const w = await twoIncomes({ noIncome: true });
    const out = await w.ask('when do i get paid');
    expect(out).toBe('I can\'t see a regular pay coming in yet, so I can\'t say when it lands. If it goes into an account you haven\'t linked, text "link bank" to add it.');
    expect(w.llm.classifyCalls.length + w.llm.replyCalls.length).toBe(0);
  });
});
