// Second review (17 Nov 2026): a person with ten goals (Holiday, Car, House deposit, Christmas, Emergency fund, Gym, Kids, Wedding, Bike,
// Phone) and two linked banks, and a hostile model. Shared by test/understandFix2.spec.ts and test/understandSweep80.spec.ts.
import { chat, DEMO_SWITCHES } from './chat';
import { FakeLlm } from '../../src/brain/llm';
import { seedTwoBanksAndGoals } from '../../src/fixtures/twoBanks';
import type { Goal, IntentResult, UserState } from '../../src/types';

const SWITCHES = [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'];
export const TEN = ['Holiday', 'Car', 'House deposit', 'Christmas', 'Emergency fund', 'Gym', 'Kids', 'Wedding', 'Bike', 'Phone'];

const goalOf = (name: string, i: number): Goal => ({ id: `g${i}`, name, target: 50000, saved: 5000, weeklyContribution: 1500, status: 'active', createdAt: '2026-11-01T00:00:00Z' });

/** A model that always reads the text as this catalogue command, sure of it (0.95), and never answers in words. */
export const hostile = (command: string | ((t: string) => string)) => new FakeLlm({
  classify: ((t: string): IntentResult => ({ intent: { type: 'unknown' }, confidence: 0.95, source: 'llm', command: typeof command === 'function' ? command(t) : command })) as never,
  reply: null, structured: null,
});

export async function person(o: { goals?: string[]; llm?: FakeLlm | null } = {}) {
  const w = await chat({ switches: SWITCHES, llm: o.llm ?? null });
  const st = w.s();
  seedTwoBanksAndGoals(st, w.clock.now());
  st.goals = (o.goals ?? TEN).map(goalOf);
  w.store.put(st);
  const step = (ms = 60_000) => w.clock.set(new Date(w.clock.now().getTime() + ms).toISOString());
  /** Sends the texts (a minute apart), then `text`; returns the reply and what the last text changed. */
  const run = async (text: string, before: string[] = [], gap = 60_000) => {
    for (const b of before) { await w.say(b); step(gap); }
    const was: UserState = structuredClone(w.s());
    const out = (await w.say(text)).join('\n');
    const now = w.s();
    return {
      out, was, now,
      goalsSame: JSON.stringify(now.goals) === JSON.stringify(was.goals),
      txnsSame: now.txns.length === was.txns.length,
      tokenSame: now.addBank?.token === was.addBank?.token,
      asked: now.goalAsk,
      flow: now.flow,
    };
  };
  return { ...w, run, step };
}

