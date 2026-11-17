// bash scripts/run.sh scripts/eval-open.ts   (with a model key in the environment; the rig env sets XAI_API_KEY and the switches)
// Review fix 2, finding 8: the model refusal rate on 30 fixed open questions. Each question is sent through the real router to a FRESH
// copy of the same new person (persona sam, nothing answered), so every question sees the same state. For each it prints the question,
// what Stash sent (or the guard's reasons when a model answer was refused), then the totals:
//   - asked: questions that reached the model at all (some are answered by code first);
//   - refused once: questions where at least one model answer was refused by the guard;
//   - refused twice: questions where both attempts were refused (the person got a fixed answer instead).
// Nothing is stored or sent to anyone; about 30-60 model calls. ORCHESTRATOR ONLY: never from a test.
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { createLlm } from '../src/brain/llm';
import type { Deps, LlmClient, UserState } from '../src/types';

export const OPEN_QUESTIONS = [
  'is it normal to spend this much on food?',
  'what are my biggest bills?',
  'how much do I spend on takeaways?',
  'am I spending more than last week?',
  'where does most of my money go?',
  'how much money comes in each week?',
  "what's my biggest expense this month?",
  'can you explain my weekly budget?',
  'why is my week so tight?',
  'how much have I spent on transport?',
  'what subscriptions do I have?',
  'how much do I put towards bills each week?',
  'how am I doing compared to last week?',
  'what day does rent go out?',
  "when's my next bill?",
  'is my spending on track?',
  'what should I cut back on?',
  "what's my average daily spend?",
  'do I spend a lot on coffee?',
  'which day do I spend the most?',
  'how much do I spend on groceries a week?',
  'how long until payday?',
  'when do I get paid?',
  'tell me about my spending this week',
  'what bills are coming up next week?',
  'how much do my subscriptions cost in total?',
  'how much is going to my bills this month?',
  'is my rent a big part of my money?',
  'how am I doing?',
  'what can I do to save more?',
];

const START = '2026-11-17T12:00:00Z';

async function main(): Promise<void> {
  const llm: LlmClient | null = createLlm(process.env as Record<string, string | undefined>);
  if (!llm) { console.log('No model key in the environment: nothing to measure.'); return; }
  const base = createStore();
  const clock = createClock(START);
  const deps0: Deps = { store: base, clock, llm: null, send: createRecordingSender(base, clock) };
  const { userId } = await onboardUser(deps0, { name: 'Alex Carter', phone: '+447700900321', personaId: 'sam', consent: true });
  const fresh: UserState = structuredClone(base.require(userId));
  let asked = 0; let once = 0; let twice = 0;
  for (const [i, q] of OPEN_QUESTIONS.entries()) {
    const store = createStore();
    store.put(structuredClone(fresh));
    const c2 = createClock(START);
    let calls = 0;
    const counted = new Proxy(llm, {
      get(target, prop) {
        if (prop === 'reply') return async (t: string, ctx: Parameters<LlmClient['reply']>[1]) => { calls += 1; return target.reply(t, ctx); };
        const v = (target as unknown as Record<string | symbol, unknown>)[prop];
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v;
      },
    });
    const deps: Deps = { store, clock: c2, llm: counted, send: createRecordingSender(store, c2) };
    const before = store.require(userId).guardLog.length;
    const sent = await handleInbound(deps, { userId, text: q, channel: 'simulator' });
    const refusals = store.require(userId).guardLog.slice(before).map((g) => g.reason);
    if (calls > 0) asked += 1;
    if (refusals.length > 0) once += 1;
    if (refusals.length >= 2) twice += 1;
    console.log(`\n${i + 1}. ${q}${calls === 0 ? '   [answered by code]' : ''}`);
    for (const r of refusals) console.log(`   REFUSED: ${r}`);
    for (const m of sent) console.log(`   > ${m.text.replace(/\n/g, '\n     ')}`);
  }
  const pct = (n: number) => `${((100 * n) / Math.max(1, asked)).toFixed(0)}%`;
  console.log(`\nTOTAL: ${OPEN_QUESTIONS.length} questions; ${asked} reached the model; refused at least once: ${once} (${pct(once)}); refused twice (fixed answer instead): ${twice} (${pct(twice)}).`);
}

main().catch((err) => { console.error(err); process.exit(1); });
