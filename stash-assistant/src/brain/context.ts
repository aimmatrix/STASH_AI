// Turns a user's stored state into the numbers the brain talks about: one
// snapshot (analysis, this week's plan, today), the context handed to the LLM,
// and the "under the hood" view for the control panel.
import type { ChatContext, Goal, IsoDay, Pence, Snapshot, UserState, UserView } from '../types';
import { analyse, obligationTxnIds, usualWeekOf } from '../engine/analyse';
import { planWeek } from '../engine/budget';
import { dayState, tomorrowDaily } from '../engine/day';
import { weeksUntil } from '../engine/goals';
import { toLocalIsoDay, weekStartOf } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { currentCurrency, floorToPound, formatExact, formatMoney, withCurrency } from '../money';
import { memoryLines } from './memory';

function build(state: UserState, now: Date, replan: boolean): Snapshot {
  const tz = timeZoneFor(state.profile);
  const today = toLocalIsoDay(now, tz);
  // The questions' wording (the own-account question's amount, the price-rise line) is written here, so it is written in THIS user's
  // currency whoever is calling (a panel view, a re-link and a sync run outside any withCurrency): a naira user's question says
  // ₦150,000, never £150,000 (task 2.4).
  const analysis = withCurrency(state.profile.currency ?? currentCurrency(), () => analyse({ txns: state.txns, asOf: today, rules: state.rules, prior: state.questions }));
  state.analysis = analysis;
  state.questions = analysis.questions;
  const usualWeek = usualWeekOf(analysis);

  let plan = state.plan;
  if (replan || !plan || plan.weekStart !== weekStartOf(today)) {
    plan = planWeek({
      incomes: analysis.incomes,
      obligations: analysis.obligations,
      goals: state.goals,
      today,
      // planWeek only prorates when the join day falls inside this week after Monday.
      joinedOn: toLocalIsoDay(new Date(state.profile.joinedAt), tz),
      usualWeek,
    });
    state.plan = plan;
  }
  const day = dayState({ plan, txns: analysis.txns, obligationTxnIds: obligationTxnIds(analysis), today });
  return { today, analysis, plan, day, usualWeek };
}

/**
 * Re-reads the history and today's state. This week's plan is kept while it is still
 * this week (the budget is fixed at the start of the week); a new week gets a new plan.
 * Mutates the state (analysis, questions, plan); the caller saves it with store.put().
 */
export function refresh(state: UserState, now: Date): Snapshot {
  return build(state, now, false);
}

/**
 * Re-plans THIS week now, after an answer or a goal changed the inputs. Proration for
 * a mid-week join is kept. before/after are the amounts available this week (what the
 * user sees as "your week").
 */
export function recomputePlan(state: UserState, now: Date): { before: Pence; after: Pence; snapshot: Snapshot } {
  const sameWeek = state.plan && state.plan.weekStart === weekStartOf(toLocalIsoDay(now, timeZoneFor(state.profile)));
  const before = sameWeek && state.plan ? state.plan.available : build(state, now, false).plan.available;
  const snapshot = build(state, now, true);
  return { before, after: snapshot.plan.available, snapshot };
}

/** Every formatted figure a reply may mention, from the engine's own numbers. */
export function allowedNumbers(snap: Snapshot, goals: Goal[], extra: string[] = []): string[] {
  const figures = new Set<Pence>();
  const add = (p: Pence | undefined) => { if (p !== undefined && Number.isFinite(p)) figures.add(Math.abs(Math.round(p))); };
  const { plan, day, analysis } = snap;

  for (const p of [plan.budget, plan.available, plan.incomeWeekly, plan.obligationsWeekly, plan.goalsWeekly, plan.buffer]) add(p);
  for (const n of plan.notCounted) add(n.amount);
  for (const b of plan.billsThisWeek) add(b.amount);

  for (const p of [day.spentBeforeToday, day.spentToday, day.allowanceToday, day.remainingWeek, day.spentBeforeToday + day.spentToday]) add(p);
  if (day.spentToday > day.allowanceToday) add(day.spentToday - day.allowanceToday);
  add(floorToPound(Math.floor(Math.max(0, day.remainingWeek) / Math.max(1, day.daysLeftIncludingToday))));
  add(tomorrowDaily(plan, day)?.amount);
  add(snap.usualWeek);

  for (const g of goals) {
    add(g.target); add(g.saved); add(g.weeklyContribution); add(g.target - g.saved);
  }
  for (const s of analysis.incomes) { add(s.typicalAmount); add(s.weeklyEstimate); }
  for (const o of analysis.obligations) { add(o.amount); add(o.weeklyEquivalent); }
  for (const c of analysis.spending) add(c.weeklyAverage);

  const out = new Set<string>();
  for (const p of figures) {
    out.add(formatMoney(p));
    out.add(formatExact(p));
  }
  for (const g of goals) {
    if (g.targetDate) out.add(String(weeksUntil(snap.today, g.targetDate)));
  }
  for (const e of extra) out.add(e);
  return [...out];
}

function turnSeq(id: string): number {
  const last = id.split('_').pop() ?? '';
  const n = parseInt(last, 36);
  return Number.isFinite(n) ? n : 0;
}

/** The last 8 turns of the thread, oldest first. Same-time messages keep the order they were recorded in. */
function recentTurns(state: UserState): ChatContext['recent'] {
  const turns = [
    ...state.inbox.map((m) => ({ from: 'user' as const, text: m.text, at: m.at, seq: turnSeq(m.id) })),
    ...state.outbox.map((m) => ({ from: 'stash' as const, text: m.text, at: m.at, seq: turnSeq(m.id) })),
  ];
  turns.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.seq - b.seq));
  return turns.slice(-8).map(({ from, text }) => ({ from, text }));
}

/** What the LLM is allowed to know. extraNumbers are figures the router worked out itself (e.g. what a purchase would leave). */
export function buildChatContext(state: UserState, snap: Snapshot, extraNumbers: string[] = []): ChatContext {
  const pendingQuestion = state.questions.find((q) => q.status === 'asked');
  return {
    profile: state.profile,
    week: snap.plan,
    day: snap.day,
    goals: state.goals,
    ...(pendingQuestion ? { pendingQuestion } : {}),
    allowedNumbers: allowedNumbers(snap, state.goals, extraNumbers),
    recent: recentTurns(state),
    memory: memoryLines(state.memories ?? [], snap.today),
  };
}

/** The control panel's "under the hood" view. The server adds the channel blocks. */
export function buildView(state: UserState, now: Date): Omit<UserView, 'whatsapp' | 'imessage' | 'channel'> {
  const snap = refresh(state, now);
  const today: IsoDay = snap.today;
  return {
    profile: state.profile,
    flags: state.flags,
    now: now.toISOString(),
    today,
    plan: snap.plan,
    day: snap.day,
    tomorrow: tomorrowDaily(snap.plan, snap.day),
    usualWeek: snap.usualWeek,
    incomes: snap.analysis.incomes,
    obligations: snap.analysis.obligations,
    spending: snap.analysis.spending,
    questions: state.questions,
    goals: state.goals,
    rules: state.rules,
    guardLog: state.guardLog,
    ...(state.flow ? { flow: state.flow } : {}),
  };
}

/**
 * A question asked more than a day ago and never answered is marked skipped: it
 * can't block every new question forever (one question pending at a time), and
 * it is never asked again (no nagging). Returns true when it released one.
 */
export function releaseStaleQuestion(state: UserState, now: Date, maxHours = 24): boolean {
  let released = false;
  for (const q of state.questions) {
    if (q.status !== 'asked' || !q.askedAt) continue;
    if (now.getTime() - new Date(q.askedAt).getTime() > maxHours * 3_600_000) {
      q.status = 'skipped';
      q.answeredAt = now.toISOString();
      released = true;
    }
  }
  if (released && state.flow?.type === 'free_text_answer') state.flow = undefined;
  return released;
}
