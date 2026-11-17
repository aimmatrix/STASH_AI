// Live check of a grocery basket, end to end through the chat (17 Nov 2026): the step a phone test cannot reach on demand. A basket
// is only priced when the person answers Stash's own basket question ("You were at Tesco again, £15.20. What did you get?"), and that
// question only follows a new bank payment at a shop they go back to, so a text from a phone cannot start one when wanted.
//
// This makes a person in an IN-MEMORY store (nothing is read from or written to any server's data), gives them a Tesco habit and a
// new Tesco payment, lets the scheduler ask the basket question, then answers it with BASKET (below, or argv[2]) through the real
// router (brain/router.ts handleInbound) with the real model and the real Parallel search: the same code path as a text on the demo,
// without the phone transport. It prints every message Stash sent after the answer.
//
// Run from the Railway-linked folder (the demo's keys; nothing is printed from them):
//   railway run -s STASH_AI -- bash -c "cd <checkout>/stash-assistant && npx tsx scripts/eval-basket.ts"
// Needs BASKETS_ENABLED=1, SEARCH_ENABLED=1, PARALLEL_API_KEY and a model key. Uses about 2 Parallel requests per unpriced line.
import { fileURLToPath } from 'node:url';
import { createStore } from '../src/store/store';
import { addDays, createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { createLlm } from '../src/brain/llm';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { afterNewTxns } from '../src/brain/events';
import { refresh } from '../src/brain/context';
import { fireDue } from '../src/scheduler/scheduler';
import { basketsSettled } from '../src/brain/basketTurn';
import type { Deps, Txn } from '../src/types';

export const BASKET = "McVitie's digestives, Heinz beans, Kenco coffee, semi skimmed milk, free range eggs and a loaf of bread";

let n = 0;
const card = (pence: number, date: string, description: string, category: Txn['category'] = 'Food'): Txn => {
  n += 1;
  return { id: `eb${n}`, date, amount: -pence, description, type: 'card', category };
};

async function main(): Promise<number> {
  const env = process.env as Record<string, string | undefined>;
  for (const k of ['BASKETS_ENABLED', 'SEARCH_ENABLED']) if (env[k] !== '1') { console.log(`${k} is not 1: nothing run.`); return 1; }
  if (!env.PARALLEL_API_KEY?.trim()) { console.log('No PARALLEL_API_KEY: nothing run.'); return 1; }
  const llm = createLlm(env);
  if (!llm) { console.log('No model key: nothing run.'); return 1; }
  const basket = process.argv[2]?.trim() || BASKET;

  const today = new Date().toISOString().slice(0, 10);
  const store = createStore();
  const clock = createClock(londonAt(today, '09:00').toISOString());
  const logs: string[] = [];
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock), log: (l) => { logs.push(l); } };
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'answered';
  if (state.onboarding) state.onboarding.step = 'done';
  state.profile.paidAt = clock.now().toISOString();
  // A Tesco shop every two weeks, then today's.
  state.txns = state.txns.filter((t) => !/TESCO|LIDL|ALDI/.test(t.description));
  for (const [back, pence] of [[56, 1420], [42, 1610], [28, 1535], [14, 1390]] as const) state.txns.push(card(pence, addDays(today, -back), 'TESCO STORES 3492'));
  refresh(state, clock.now());
  store.put(state);
  clock.set(londonAt(today, '12:00').toISOString());
  await afterNewTxns(deps, userId, [card(2000, today, 'ZARA UK', 'Shopping')]);
  clock.set(londonAt(today, '12:30').toISOString());
  await afterNewTxns(deps, userId, [card(1520, today, 'TESCO STORES 3492')]);
  await fireDue(deps, userId, londonAt(today, '20:30'));
  const q = store.require(userId).questions.find((x) => x.kind === 'basket');
  if (!q || q.status !== 'asked') { console.log(`No basket question was asked (${q ? q.status : 'none'}): nothing to answer.`); return 1; }
  console.log(`Stash asked: ${q.prompt}`);
  console.log(`They answer: ${basket}\n`);

  clock.set(londonAt(today, '20:40').toISOString());
  const before = store.require(userId).outbox.length;
  const t0 = Date.now();
  await handleInbound(deps, { userId, text: basket, channel: 'simulator' });
  await basketsSettled();
  const sent = store.require(userId).outbox.slice(before);
  for (const m of sent) console.log(`[${m.kind}]\n${m.text}\n`);
  console.log(`${sent.length} message(s) in ${((Date.now() - t0) / 1000).toFixed(1)} s.`);
  const kept = store.require(userId).baskets?.at(-1);
  if (kept) console.log(`Basket kept on the person's record: ${kept.items.length} lines.`);
  const operator = logs.filter((l) => /basket|grocery|parallel|search/i.test(l));
  if (operator.length > 0) console.log(`Operator lines:\n${operator.join('\n')}`);
  return sent.some((m) => m.kind !== 'answer_ack') ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().then((code) => process.exit(code), (err) => { console.error(err instanceof Error ? `${err.name}: ${err.message}` : 'eval failed'); process.exit(1); });
}
