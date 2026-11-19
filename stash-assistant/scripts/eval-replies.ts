// npm run eval:replies
// Task 8.4: the reply-quality check for what goes to the AI service. It builds a FIXED set of 12 contexts (4 demo personas x a
// classify call, a "can I afford" reply and an open-question reply), exactly as the router builds them, and:
//  - always prints the prompt size before (the CONTEXT block as it was at 7d315f11) and after (today's prompt.ts), per context;
//  - with a model key set (OPENAI_API_KEY, ANTHROPIC_API_KEY or GEMINI_API_KEY, from .env via scripts/run.sh; LLM_PROVIDERS picks
//    as usual), sends each context to that model ONCE and prints the reply, whether the number guard passes it, and the intent for a
//    classify call. Nothing is sent to anyone else and nothing is stored.
// Without a key it makes no model call at all (sizes only) and exits 0. It costs 12 model calls with a key.
// Run 10 task 28.5: with a key it then also runs the owner's Dubai conversations (DUBAI_CONVERSATIONS, CONVO_TOPIC_ENABLED=1 and
// OPEN_CHAT_ENABLED=1 for that part only) through the real router and prints every reply. ORCHESTRATOR ONLY: never from a test or a
// builder; about 20 more model calls. test/conversationTopic.spec.ts runs the same conversations offline with a fake model.
// test/aiContext.spec.ts runs the same fixture offline with mocked replies (no key, no network).
import { fileURLToPath } from 'node:url';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender, recordInbound } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { FakeLlm, createLlm } from '../src/brain/llm';
import { guardReply } from '../src/brain/guard';
import { CLASSIFY_PROMPT, buildClassifySystemPrompt, buildReplySystemPrompt } from '../src/brain/prompt';
import { floorToPound, formatExact, formatMoney } from '../src/money';
import { buildChatContext, refresh } from '../src/brain/context';
import { formatDayMonth } from '../src/clock';
import { PERSONA_LIST } from '../src/fixtures/personas';
import type { ChatContext, Deps, Goal, LlmClient, UserState } from '../src/types';

export type EvalKind = 'classify' | 'afford' | 'open';
export interface EvalCase { id: string; personaId: string; kind: EvalKind; text: string; ctx: ChatContext }

/** Tuesday 10 Nov 2026, 10:00 UTC: mid-week, a pending question from sign-up, nothing spent today yet. */
export const EVAL_START = '2026-11-10T10:00:00Z';
export const EVAL_TEXTS: Record<EvalKind, string> = {
  // (Conversation push, 17 Nov 2026: a question or follow-up such as "what about the other one?" is now read by the question prompt,
  // router.ts questionTurn; this text is one the classifier itself still reads, so the classify prompt keeps being measured.)
  classify: 'hmm the second one',
  afford: 'can I afford a £20 dinner tonight?',
  open: 'is it normal to spend this much on food?',
};

const GOAL: Goal = {
  id: 'g_eval', name: 'Holiday', target: 40000, saved: 5000, targetDate: '2027-03-01', weeklyContribution: 2500,
  status: 'active', createdAt: '2026-11-09T09:00:00.000Z',
};

/** One persona signed up with a full name, a short thread (a spend, a plan, a message with a phone and an email) and, for two of them, a goal. */
async function personaState(personaId: string, withGoal: boolean): Promise<UserState> {
  const store = createStore();
  const clock = createClock(EVAL_START);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const name = PERSONA_LIST.find((p) => p.id === personaId)?.name ?? 'Sam';
  const { userId } = await onboardUser(deps, { name: `${name} Taylor`, phone: '+447700900123', personaId, consent: true });
  await handleInbound(deps, { userId, text: 'spent 4.50 on coffee', channel: 'simulator' });
  await handleInbound(deps, { userId, text: 'going out for drinks on friday', channel: 'simulator' });
  recordInbound(store, clock, userId, `text me on 07700 900123 or ${name.toLowerCase()}@example.com`, 'simulator');
  const state = store.require(userId);
  if (withGoal) state.goals.push({ ...GOAL });
  return structuredClone(state);
}

/**
 * Hardening round 4 (rig R3-T3 PHOTO-12): the router no longer asks a model about "can I afford" (the code answers, with its figures).
 * The 'afford' prompt shape is still measured here, built as the router built it before: the text in the thread, the purchase's
 * figures tagged with what they are.
 */
function affordContext(state: UserState): ChatContext {
  const store = createStore();
  store.put(structuredClone(state));
  const clock = createClock(EVAL_START);
  recordInbound(store, clock, state.profile.userId, EVAL_TEXTS.afford, 'simulator');
  const st = store.require(state.profile.userId);
  const snap = refresh(st, clock.now());
  const amount = 2000; // the £20 dinner
  const remaining = snap.day.remainingWeek;
  const left = remaining - amount;
  const days = snap.day.daysLeftIncludingToday;
  const perDay = left > 0 && days > 1 ? floorToPound(Math.floor(left / days)) : 0;
  const tagged = (p: number, word: string) => [formatMoney(p), formatExact(p)].map((f) => `${f} ${word}`);
  const extra = [...tagged(amount, 'fits'), ...tagged(Math.abs(left), left >= 0 ? 'left' : 'over'), ...tagged(perDay, 'left'), ...tagged(Math.max(0, remaining), 'left')];
  return buildChatContext(st, snap, extra, 'afford');
}

/** Runs one text through the real router with a recording model that answers nothing, and returns the context it was asked with. */
async function contextFor(state: UserState, kind: EvalKind): Promise<ChatContext> {
  if (kind === 'afford') return affordContext(state);
  const store = createStore();
  store.put(structuredClone(state));
  const clock = createClock(EVAL_START);
  const llm = new FakeLlm({ classify: null, reply: null });
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  await handleInbound(deps, { userId: state.profile.userId, text: EVAL_TEXTS[kind], channel: 'simulator' });
  const call = kind === 'classify' ? llm.classifyCalls[0] : llm.replyCalls[0];
  if (!call) throw new Error(`eval fixture: "${EVAL_TEXTS[kind]}" did not reach the model's ${kind === 'classify' ? 'classify' : 'reply'} call for ${state.profile.personaId}`);
  return call.ctx;
}

/** The 12 fixed contexts, built by the router itself. */
export async function buildEvalCases(): Promise<EvalCase[]> {
  const out: EvalCase[] = [];
  for (const [i, p] of PERSONA_LIST.entries()) {
    const state = await personaState(p.id, i % 2 === 1);
    for (const kind of ['classify', 'afford', 'open'] as const) {
      out.push({ id: `${p.id}-${kind}`, personaId: p.id, kind, text: EVAL_TEXTS[kind], ctx: await contextFor(state, kind) });
    }
  }
  return out;
}

/** The system prompt this context gets today (prompt.ts). */
export function promptNow(c: EvalCase): string {
  return c.kind === 'classify' ? buildClassifySystemPrompt(c.ctx) : buildReplySystemPrompt(c.ctx);
}

/**
 * The system prompt this context got at 7d315f11, for measuring only: the same fixed text first (taken from today's prompt, which
 * did not change), then the CONTEXT block as contextForPrompt built it then (every field for every call, the full name, the last 8
 * messages unmasked, each figure in both forms).
 */
export function promptBefore(c: EvalCase): string {
  const now = promptNow(c);
  const fixed = c.kind === 'classify' ? `${CLASSIFY_PROMPT}\n\nCONTEXT:\n` : now.slice(0, now.indexOf('CONTEXT:\n') + 'CONTEXT:\n'.length);
  const ctx = c.ctx;
  const d = ctx.day;
  const w = ctx.week;
  const old = {
    name: ctx.profile.name,
    week: {
      from: w.weekStart, to: w.weekEnd, canSpendThisWeek: formatMoney(w.available), moneyInPerWeek: formatMoney(w.incomeWeekly),
      setAsideForBillsPerWeek: formatMoney(w.obligationsWeekly), setAsideForGoalsPerWeek: formatMoney(w.goalsWeekly),
      billsThisWeek: w.billsThisWeek.map((b) => ({ what: b.label, amount: formatMoney(b.amount), due: b.due })),
    },
    today: {
      date: d.date, spentToday: formatMoney(d.spentToday), todaysAmount: formatMoney(d.allowanceToday),
      leftThisWeek: d.remainingWeek >= 0 ? formatMoney(d.remainingWeek) : `${formatMoney(-d.remainingWeek)} over this week's amount`,
      daysLeftIncludingToday: d.daysLeftIncludingToday, overToday: d.overToday, overWeek: d.overWeek,
    },
    goals: ctx.goals.map((g) => ({
      name: g.name, target: formatMoney(g.target), saved: formatMoney(g.saved), perWeek: formatMoney(g.weeklyContribution),
      by: g.targetDate ? formatDayMonth(g.targetDate) : null, status: g.status,
    })),
    pendingQuestion: ctx.pendingQuestion
      ? { id: ctx.pendingQuestion.id, prompt: ctx.pendingQuestion.prompt, options: ctx.pendingQuestion.options.map((o) => `${o.key} ${o.label}`) }
      : null,
    allowedNumbers: ctx.allowedNumbers,
    figureMeanings: ctx.figureMeanings ?? [],
    allowedDates: ctx.allowedDates ?? [],
    recent: ctx.recent.slice(-8),
    knownAboutUser: ctx.memory ?? [],
  };
  return `${fixed}${JSON.stringify(old)}`;
}

export interface SizeReport { rows: { id: string; before: number; after: number; saved: number }[]; averageSaved: number }

/** Characters before and after per context, and the average saving (0.3 = 30% smaller). */
export function sizeReport(cases: EvalCase[]): SizeReport {
  const rows = cases.map((c) => {
    const before = promptBefore(c).length;
    const after = promptNow(c).length;
    return { id: c.id, before, after, saved: 1 - after / before };
  });
  return { rows, averageSaved: rows.reduce((s, r) => s + r.saved, 0) / rows.length };
}

/** Run 10 task 28.5: the owner's Dubai conversations (16 Nov 2026), each a fresh demo person (Sam), turn by turn. */
export const DUBAI_CONVERSATIONS: readonly { id: string; turns: readonly string[] }[] = [
  { id: 'dubai-three-hops', turns: ['I want to go to Dubai', 'in March', 'about £1000', 'can I afford it'] },
  { id: 'dubai-cost-first', turns: ['I want to go to Dubai', 'about £1000', 'in March'] },
  { id: 'dubai-lower-case', turns: ['im thinking of going dubai', 'next month', 'about a grand'] },
  { id: 'dubai-correction', turns: ['I want to go to Dubai', 'in March', '£1000', 'actually £1,200', 'June instead'] },
  { id: 'dubai-unclear', turns: ['I want to go to Dubai', 'with my mates', 'not sure yet', 'why?'] },
  { id: 'dubai-smart-move', turns: ['Is it a smart move for me to go to Dubai in 3 weeks?', 'It costs £1000', 'yes'] },
];

/**
 * Runs DUBAI_CONVERSATIONS through the real router with `llm`, with CONVO_TOPIC_ENABLED=1 and OPEN_CHAT_ENABLED=1 for the run only
 * (both put back after). Returns one line per turn ("id > text => reply"). Nothing is sent to anyone and nothing is stored.
 */
export async function runDubaiConversations(llm: LlmClient): Promise<string[]> {
  const saved = { topic: process.env.CONVO_TOPIC_ENABLED, open: process.env.OPEN_CHAT_ENABLED };
  process.env.CONVO_TOPIC_ENABLED = '1';
  process.env.OPEN_CHAT_ENABLED = '1';
  const lines: string[] = [];
  try {
    for (const conv of DUBAI_CONVERSATIONS) {
      const store = createStore();
      const clock = createClock(EVAL_START);
      const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
      const { userId } = await onboardUser(deps, { name: 'Sam Taylor', phone: '+447700900123', personaId: 'sam', consent: true });
      for (const q of store.require(userId).questions) q.status = 'skipped';
      for (const text of conv.turns) {
        clock.advanceMinutes(1);
        const out = await handleInbound(deps, { userId, text, channel: 'simulator' });
        lines.push(`${conv.id} > ${text} => ${out.map((m) => m.text).join(' | ')}`);
      }
    }
  } finally {
    if (saved.topic === undefined) delete process.env.CONVO_TOPIC_ENABLED; else process.env.CONVO_TOPIC_ENABLED = saved.topic;
    if (saved.open === undefined) delete process.env.OPEN_CHAT_ENABLED; else process.env.OPEN_CHAT_ENABLED = saved.open;
  }
  return lines;
}

async function main(): Promise<number> {
  const cases = await buildEvalCases();
  const report = sizeReport(cases);
  console.log('Prompt size (characters), before (7d315f11) -> after:');
  for (const r of report.rows) console.log(`  ${r.id.padEnd(16)} ${String(r.before).padStart(5)} -> ${String(r.after).padStart(5)}  ${(r.saved * 100).toFixed(0)}% smaller`);
  console.log(`  average: ${(report.averageSaved * 100).toFixed(1)}% smaller`);

  const llm = createLlm(process.env);
  if (!llm) {
    console.log('\nNo model key is set (OPENAI_API_KEY, ANTHROPIC_API_KEY or GEMINI_API_KEY), so no model was asked. Set one in .env to see real replies.');
    return 0;
  }
  console.log('\nReal replies (one call per context):');
  let passed = 0;
  let replies = 0;
  for (const c of cases) {
    if (c.kind === 'classify') {
      const r = await llm.classify(c.text, c.ctx);
      console.log(`  ${c.id}: ${r ? `${r.intent.type} (${r.confidence})` : 'no answer'}`);
      continue;
    }
    replies += 1;
    const reply = await llm.reply(c.text, c.ctx);
    if (reply === null) { console.log(`  ${c.id}: no answer (the written reply would go out)`); continue; }
    const verdict = guardReply(reply, c.ctx);
    if (verdict.ok) passed += 1;
    console.log(`  ${c.id}: ${verdict.ok ? 'PASS' : `REJECTED (${verdict.reason})`} :: ${reply}`);
  }
  console.log(`\nGuard passed ${passed} of ${replies} model replies.`);
  console.log('\nThe Dubai conversations (run 10 task 28.5, CONVO_TOPIC_ENABLED=1):');
  for (const line of await runDubaiConversations(llm)) console.log(`  ${line}`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().then((code) => process.exit(code), (err) => { console.error(err instanceof Error ? err.message : 'eval failed'); process.exit(1); });
}
