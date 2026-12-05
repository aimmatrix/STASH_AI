// Turns a user's stored state into the numbers the brain talks about: one
// snapshot (analysis, this week's plan, today), the context handed to the LLM,
// and the "under the hood" view for the control panel.
import type { ChatContext, Goal, IsoDay, OutboundKind, Pence, ReplyDetail, Snapshot, UserState, UserView } from '../types';
import { analyse, obligationTxnIds, usualWeekOf } from '../engine/analyse';
import { planWeek } from '../engine/budget';
import { dayState, tomorrowDaily } from '../engine/day';
import { weeksUntil } from '../engine/goals';
import { addDays, diffDays, formatDayShort, localParts, toLocalIsoDay, weekStartOf } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { currentCurrency, floorToPound, formatExact, formatMoney, withCurrency } from '../money';
import { moneyLeft } from '../copy/format';
import { activeMemories, NOTE_LINE_PREFIX, noteScreen, type MemoryItem } from './memory';
import { noteScreens } from './memoryTurn';
import { aboutNotesOrRecap, screenedTurn } from './threadTalk';
import { ATTACK_STAND_IN } from './promptGuard';
import { knowledgeLinesForPrompt, knowledgeOn } from './knowledge';
import { splitMeaning } from './guard';
import { settleSplits, splitAnalysisTxns } from './splitPaid';
import { firstNameOf, PERSON_STAND_IN, preCut, scrubForModel, type AiChatContext, type PromptTopic } from './prompt';
// Guardrails B2: a thread turn is cut (preCut, twice MODEL_TURN_MAX_CHARS) before it is masked: the masks read very long unbroken text slowly.
import { MODEL_TURN_MAX_CHARS } from './promptGuard';
import { isFamilyKey, isPersonToPerson, looksLikePerson, merchantName, normaliseKey, titleCaseKey } from '../engine/normalise';
import { lookupMerchant } from '../fixtures/merchants';
import { THREAD_WINDOW_MS, expireTopic, perWeekOf, topicOn, type ConversationTopic } from './topicTurn';
import { detailOf, styleForPrompt, styleOf } from './replyStyle';

/**
 * Quality push: the length a model reply may take. An afford answer is a yes or no with its figure, so at the default length it is
 * kept short (more room only invited figures worked out by the model, which the guard then refused); a person who asked for detail
 * gets it there too.
 */
function replyDetailFor(state: UserState, topic?: PromptTopic): ReplyDetail {
  const d = detailOf(state);
  return topic === 'afford' && d === 'normal' ? 'short' : d;
}

/** Quality push: how they asked Stash to reply, for the prompt (prompt.ts CONTEXT replyStyle, and the name they asked to be called). */
function styleHints(state: UserState, topic?: PromptTopic): { style: Record<string, unknown>; callMe?: string } {
  const s = styleOf(state);
  // STYLE_MATCH_ENABLED=1 only: with no tone of their own set, the reply follows how they text (brain/styleMatch.ts). The same two
  // fixed values the prompt already knows; what they asked for always wins.
  const matched = !s.tone && styleMatchOn() ? matchedToneFor(state) : null;
  // (The same switch: the tone in force, theirs or the matched one, goes with what it means in fixed words, styleMatch.ts TONE_MEANS.)
  const tone = styleMatchOn() ? s.tone ?? matched : null;
  return {
    style: { ...styleForPrompt(s), ...(matched ? { tone: matched } : {}), ...(tone ? { toneMeans: TONE_MEANS[tone] } : {}), length: replyDetailFor(state, topic) },
    ...(s.callMe ? { callMe: s.callMe } : {}),
  };
}
import { privateModeOn } from '../lock/privateMode';
import { peopleMoneyOn, styleMatchOn } from '../features';
import { matchedToneFor, TONE_MEANS } from './styleMatch';
import { capByBalance } from '../engine/balanceCap';
import { replyingToFor } from './replyingTo'; // transport quality push (D3)

function build(state: UserState, now: Date, replan: boolean): Snapshot {
  const tz = timeZoneFor(state.profile);
  const today = toLocalIsoDay(now, tz);
  // Run 10 task 28.1: a subject last touched more than TOPIC_KEEP_MS ago is deleted (privacy: kept 24 hours, then gone). Only ever
  // written with CONVO_TOPIC_ENABLED=1; with none saved this changes nothing.
  expireTopic(state, now);
  // The questions' wording (the own-account question's amount, the price-rise line) is written here, so it is written in THIS user's
  // currency whoever is calling (a panel view, a re-link and a sync run outside any withCurrency): a naira user's question says
  // ₦150,000, never £150,000 (task 2.4).
  // Task 11.4 (SPLIT_ENABLED=1 with a split saved; otherwise both lines leave everything exactly as before): splits brought up to date
  // first (an answer, an undo, a credit that pays a share), then the figures are made from the payments with a repaid share netted
  // against its spend and a credit still being asked about held (brain/splitPaid.ts). The stored payments are never changed.
  settleSplits(state, now);
  const analysis = withCurrency(state.profile.currency ?? currentCurrency(), () => analyse({ txns: splitAnalysisTxns(state), asOf: today, rules: state.rules, prior: state.questions, mergeVariableIncome: true, ...(peopleMoneyOn() ? { peopleMoney: true } : {}) }));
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

  // Review fix 3 (finding 1): what is left (the week, today) is said rounded DOWN everywhere (moneyLeft, MON-10): only that form and the
  // exact one are allowed for it, never the round-half-up form ("£205 left" where the fixed replies say "£204 left").
  const left = new Set<Pence>();
  const addLeft = (p: Pence) => { if (Number.isFinite(p)) left.add(Math.abs(Math.round(p))); };
  for (const p of [day.spentBeforeToday, day.spentToday, day.allowanceToday, day.spentBeforeToday + day.spentToday]) add(p);
  if (day.remainingWeek >= 0) addLeft(day.remainingWeek); else add(day.remainingWeek);
  if (day.spentToday > day.allowanceToday) add(day.spentToday - day.allowanceToday);
  // What is left of today's amount once something has been spent (the templates' "£12 left for today").
  if (day.spentToday > 0 && day.spentToday <= day.allowanceToday) addLeft(day.allowanceToday - day.spentToday);
  if (day.spentToday === 0) addLeft(day.allowanceToday);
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
  for (const p of left) { out.add(moneyLeft(p)); out.add(formatExact(p)); }
  for (const g of goals) {
    if (g.targetDate) out.add(String(weeksUntil(snap.today, g.targetDate)));
  }
  for (const e of extra) out.add(splitMeaning(e).figure);
  return [...out];
}

/**
 * What each figure the engine gave IS, as words the number guard can check a reply against ('£14 over', not just '£14'):
 * the week's room is left or over, today's amounts are left, what was spent is spent, what comes in or goes to a goal is
 * saved ('amount' when it is neither). A figure that is more than one thing (the same pence in two roles) simply has both. Extras the router tags
 * itself ('£170 left', '£60 fits') are kept as given. Task 4.3.
 */
export function figureMeanings(snap: Snapshot, goals: Goal[], extra: string[] = []): string[] {
  const out = new Set<string>();
  // Both forms a reply may use (allowedNumbers lists both): '£493.85 earned' AND '£494 earned', so the rounded figure keeps its meaning too.
  const say = (p: Pence | undefined, word: string) => {
    if (p === undefined || !Number.isFinite(p)) return;
    if (word === 'left') return sayLeft(p);
    const abs = Math.abs(Math.round(p));
    out.add(`${formatExact(abs)} ${word}`);
    out.add(`${formatMoney(abs)} ${word}`);
  };
  // Review fix 3 (finding 1): a "left" figure keeps its meaning only rounded DOWN (moneyLeft) or exact: '£204 left', '£204.50 left',
  // never '£205 left' (the fixed replies say £204).
  function sayLeft(p: Pence): void {
    const abs = Math.abs(Math.round(p));
    out.add(`${formatExact(abs)} left`);
    out.add(`${moneyLeft(abs)} left`);
  }
  const { plan, day, analysis } = snap;
  // The week's amount and today's amount are "left" only while nothing has been spent against them. Once something has, they are just
  // the amount ("£32 a day"): neither left nor over, so "£32 left" is refused (what is left is remainingWeek, said below).
  const spentWeek = day.spentBeforeToday + day.spentToday;
  // (Review fix 2, finding 7: once the balance caps the week, engine/balanceCap.ts, the week's amount is no longer what is left.)
  const untouchedWeek = spentWeek === 0 && day.remainingWeek >= plan.available;
  say(plan.budget, untouchedWeek ? 'left' : 'amount'); say(plan.available, untouchedWeek ? 'left' : 'amount');
  say(day.remainingWeek, day.remainingWeek >= 0 ? 'left' : 'over');
  say(day.allowanceToday, day.spentToday === 0 ? 'left' : 'amount');
  // (Today's amount is an amount too, "over today's £39", in the house format.)
  if (day.spentToday === 0) say(day.allowanceToday, 'amount');
  // A per-day figure is an amount a day, not what is left.
  say(floorToPound(Math.floor(Math.max(0, day.remainingWeek) / Math.max(1, day.daysLeftIncludingToday))), 'amount');
  say(tomorrowDaily(plan, day)?.amount, 'amount');
  say(day.spentToday, 'spent'); say(day.spentBeforeToday, 'spent'); say(day.spentBeforeToday + day.spentToday, 'spent');
  if (day.spentToday > day.allowanceToday) say(day.spentToday - day.allowanceToday, 'over');
  // Today's amount is not what is left once something has been spent (above); this is. Without it a model reads todaysAmount as what
  // they have ("you've got £32 for today" after £4.50 was spent), which the guard rightly refuses (live check, 17 Nov 2026).
  if (day.spentToday > 0 && day.spentToday <= day.allowanceToday) say(day.allowanceToday - day.spentToday, 'left');
  say(snap.usualWeek, 'spent');
  say(plan.incomeWeekly, 'earned');
  for (const s of analysis.incomes) { say(s.typicalAmount, 'earned'); say(s.weeklyEstimate, 'earned'); }
  for (const o of analysis.obligations) { say(o.amount, 'spent'); say(o.weeklyEquivalent, 'spent'); }
  say(plan.obligationsWeekly, 'spent');
  for (const b of plan.billsThisWeek) say(b.amount, 'spent');
  for (const c of analysis.spending) say(c.weeklyAverage, 'spent');
  say(plan.goalsWeekly, 'saved');
  for (const g of goals) { say(g.saved, 'saved'); say(g.weeklyContribution, 'saved'); say(g.target - g.saved, 'left'); }
  for (const e of extra) { const m = splitMeaning(e).meaning; if (m) out.add(m); }
  return [...out];
}

/** A day as words for a text or the model: 'today', 'tomorrow', 'Fri' (within the coming week), else 'Sat 15 Nov'. Never an ISO date. */
export function dayWords(day: IsoDay, today: IsoDay): string {
  const d = diffDays(today, day);
  if (d === 0) return 'today';
  if (d === 1) return 'tomorrow';
  if (d >= 2 && d <= 6) return formatDayShort(day).split(' ')[0];
  return formatDayShort(day);
}

/** One line per memory for the model: what they told Stash, never figures, and a day in words ('Night out on Fri'). */
export function memoryLinesForPrompt(memories: MemoryItem[], today: IsoDay, knowledge: string[] = []): string[] {
  const lines = activeMemories(memories, today).filter((m) => m.kind !== 'note' || noteScreen(m.label, noteScreens()) === null).slice(0, MEMORY_LINES_MAX).map((m) => (m.kind === 'event' && m.day
    ? `${m.label} on ${dayWords(m.day, today)}`
    // Review fix 2 (finding 2): a note is a pinned message of theirs, said as theirs ("They said: I get paid on the 25th"), masked EXACTLY
    // as a conversation turn is: scrubForModel here (as threadForModel), then maskForModel with namesToRedact and contextLine in prompt.ts,
    // no more and no less. A note saved before that the save-time screen would decline today is left out.
    : m.kind === 'note' ? `${NOTE_LINE_PREFIX}${scrubForModel(preCut(m.label, MODEL_TURN_MAX_CHARS))}` : m.label));
  // Task 9.3: then what Stash knows (loyalty schemes, usual shops, household only: knowledge.ts knowledgeLinesForPrompt), inside the same cap.
  return [...lines, ...knowledge].slice(0, MEMORY_LINES_MAX);
}

/** The most lines of what the person told Stash (knownAboutUser) a model sees: plans, facts and notes first, then knowledge. */
export const MEMORY_LINES_MAX = 14;

/**
 * Every date, day and time of day a reply may use, as words. The days are the ones the engine itself talks about: today, this
 * week's first and last day and the Monday after, bill due dates, goal dates and the days of what the person told Stash.
 * Each comes as the full 'Fri 13 Nov' and as the memory line's own wording ('Fri', 'tomorrow'). Task 4.3.
 */
export function allowedDates(snap: Snapshot, goals: Goal[], memories: MemoryItem[]): string[] {
  const days = new Set<IsoDay>([snap.today, snap.day.date, snap.plan.weekStart, snap.plan.weekEnd, addDays(snap.plan.weekEnd, 1)]);
  for (const b of snap.plan.billsThisWeek) days.add(b.due);
  for (const g of goals) if (g.targetDate) days.add(g.targetDate);
  for (const m of activeMemories(memories, snap.today)) {
    if (m.day) days.add(m.day);
    if (m.endDay) days.add(m.endDay);
  }
  const out = new Set<string>();
  for (const d of days) { out.add(formatDayShort(d)); out.add(dayWords(d, snap.today)); }
  return [...out];
}

function turnSeq(id: string): number {
  const last = id.split('_').pop() ?? '';
  const n = parseInt(last, 36);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Quality push (17 Nov 2026, owner: "it should remember what was said in the chat"): the most turns (both sides) a model is given,
 * and the characters they may take in all. A turn older than THREAD_WINDOW_MS (the live part of the chat) is background, not the
 * question, so it is cut to OLDER_TURN_MAX_CHARS. Measured (eval:replies, sam-open): see the hand-back note in docs/stash-assistant.
 */
export const THREAD_MODEL_TURNS = 30;
export const THREAD_CHAR_BUDGET = 6_000;
export const OLDER_TURN_MAX_CHARS = 280;

/** When a turn was said, in words a model and a person read the same way: 'today 14:02', 'yesterday 18:10', 'Mon 10 Nov'. */
export function whenWords(at: string, today: IsoDay, tz: string): string | undefined {
  const d = new Date(at);
  if (!Number.isFinite(d.getTime())) return undefined;
  const day = toLocalIsoDay(d, tz);
  const ago = diffDays(day, today);
  const p = localParts(d, tz);
  const hm = `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
  if (ago === 0) return `today ${hm}`;
  if (ago === 1) return `yesterday ${hm}`;
  return formatDayShort(day);
}

/**
 * Run 10 task 28.3: the messages Stash sends unprompted (the daily message, nudges, reminders, reviews, alerts). In the thread a model
 * is given they are left out unless they are among the last two messages.
 */
export const PROACTIVE_KINDS: ReadonlySet<OutboundKind> = new Set<OutboundKind>([
  'welcome', 'intro', 'daily_reminder', 'over_alert', 'eod_rebalance', 'weekly_review', 'bill_heads_up', 'income_landed', 'digest',
  'budget', 'subscriptions', 'sub_reminder', 'trial', 'billing', 'event_eve', 'basket_ask', 'split_nudge', 'plan_suggest',
  'split_paid', 'split_check', 'owe_reminder', 'large_payment', 'money_in', 'noticed',
]);

/**
 * The thread a model is given, oldest first, each turn with when it was said (whenWords). Quality push (17 Nov 2026): no longer only
 * the last 6 hours (yesterday's chat was invisible, so "what did you say yesterday about rent" had nothing to go on): the newest turns,
 * both sides, back across days, up to THREAD_MODEL_TURNS and THREAD_CHAR_BUDGET. The live part (THREAD_WINDOW_MS) is kept whole;
 * older turns are cut to OLDER_TURN_MAX_CHARS. Messages Stash sent unprompted only when among the last two (run 10 task 28.3). With
 * CONVO_TOPIC_ENABLED=1 the kept subject's opening sentence is always there (first) even when it fell outside them.
 * Security S3: a blanked entry (or a picture with no words) gives a model nothing and is left out; `since` (private mode) keeps only
 * what was said after that time. PRIVACY (run 7 tester, defect 4): each text is as a model may see it (prompt.ts scrubForModel): a
 * message holding bank details is '[bank details]' whole, and any other account-like number is masked; prompt.ts masks again.
 */
function threadForModel(state: UserState, today: IsoDay, o: { since?: string; notes?: false } = {}): ChatContext['recent'] {
  const tz = timeZoneFor(state.profile);
  const since = o.since ?? '';
  const all = [
    ...state.inbox.map((m) => ({ from: 'user' as const, text: m.text, at: m.at, seq: turnSeq(m.id), proactive: false })),
    ...state.outbox.map((m) => ({ from: 'stash' as const, text: m.text, at: m.at, seq: turnSeq(m.id), proactive: PROACTIVE_KINDS.has(m.kind) })),
  ].filter((m) => m.text.trim() !== '')
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.seq - b.seq));
  // Review fix 2 (findings 3, 4): read as exchanges (their text, then Stash's replies until their next one).
  //  - An attack the pre-screen flags, or a role-play wish, and Stash's reply to it: a stand-in on every later turn, never the words.
  //  - Private mode (notes false): both sides of a note ("remember that …" and "Got it, I'll remember: …"), of "what do you remember"
  //    and of a recap ("what did we talk about …" and the list of their old texts) are left out altogether.
  const turns: typeof all = [];
  let screened = false;
  let noteTalk = false;
  for (const m of all) {
    if (m.from === 'user') { screened = screenedTurn(m.text); noteTalk = aboutNotesOrRecap(m.text); }
    if (o.notes === false && noteTalk) continue;
    if (m.at <= since) continue;
    turns.push(screened ? { ...m, text: ATTACK_STAND_IN } : m);
  }
  if (turns.length === 0) return [];
  const end = Date.parse(turns[turns.length - 1].at);
  const kept = turns.filter((m, i) => !m.proactive || i >= turns.length - 2);
  const picked: ChatContext['recent'] = [];
  let chars = 0;
  for (let i = kept.length - 1; i >= 0 && picked.length < THREAD_MODEL_TURNS; i -= 1) {
    const m = kept[i];
    const live = end - Date.parse(m.at) <= THREAD_WINDOW_MS;
    let text = m.text === ATTACK_STAND_IN ? m.text : scrubForModel(preCut(m.text, MODEL_TURN_MAX_CHARS));
    if (!live && text.length > OLDER_TURN_MAX_CHARS) text = `${text.slice(0, OLDER_TURN_MAX_CHARS - 1).trimEnd()}…`;
    if (picked.length >= 2 && chars + text.length > THREAD_CHAR_BUDGET) break;
    chars += text.length;
    const when = whenWords(m.at, today, tz);
    picked.unshift({ from: m.from, text, ...(when ? { when } : {}) });
  }
  const opening = topicOn() ? state.topic?.opening : undefined;
  if (opening && !picked.some((m) => m.from === 'user' && m.text.trim() === scrubForModel(opening).trim())) {
    return [{ from: 'user', text: scrubForModel(preCut(opening, MODEL_TURN_MAX_CHARS)) }, ...picked.slice(-(THREAD_MODEL_TURNS - 1))];
  }
  return picked;
}

/** Run 10 task 28.3: the subject's figures (its cost, and the per-week figure the engine worked out) with what each IS: an amount. */
function topicFigures(t: ConversationTopic): Pence[] {
  return [t.costMinor, perWeekOf(t)].filter((p): p is Pence => p !== undefined && Number.isFinite(p));
}

/** Run 10 task 28.3: the subject as the prompt gets it (prompt.ts masks the words again on the way out). */
function subjectForPrompt(t: ConversationTopic): NonNullable<NonNullable<AiChatContext['ai']>['subject']> {
  const perWeek = perWeekOf(t);
  return {
    label: scrubForModel(t.label),
    opening: scrubForModel(t.opening),
    ...(t.when ? { when: t.when.text } : {}),
    ...(t.costMinor !== undefined ? { cost: `${formatMoney(t.costMinor)}${t.per ? ` a ${t.per}` : ''}` } : {}),
    ...(perWeek !== undefined && !(t.per === 'week') ? { perWeek: `${formatMoney(perWeek)} a week` } : {}),
  };
}

/** The whole thread, oldest first, as stored (NOT scrubbed: callers that send it to a model use recentTurns). */
export function threadTurns(state: UserState): { from: 'user' | 'stash'; text: string; at: string }[] {
  const turns = [
    ...state.inbox.map((m) => ({ from: 'user' as const, text: m.text, at: m.at, seq: turnSeq(m.id) })),
    // (Transport part B: a message held back as the same as the one before was never sent: not part of the conversation.)
    ...state.outbox.filter((m) => m.delivery?.status !== 'duplicate').map((m) => ({ from: 'stash' as const, text: m.text, at: m.at, seq: turnSeq(m.id) })),
  ];
  turns.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.seq - b.seq));
  return turns.map(({ from, text, at }) => ({ from, text, at }));
}

/** Run 9 task 24.1: the names on owe notes are never sent to a model (always redacted to PERSON_STAND_IN). */
export const OWE_NAMES_TO_MODEL = false;

/**
 * PERSON_NAMES_RULE (task 8.4): the bank names of the people this person pays or is paid by, each with the words a model sees
 * instead ('J SMITH' -> 'someone'), and their own full name -> their first name. A name is a person's when the payment is to or from
 * a person (isPersonToPerson), or its wording is shaped like a person's name and it is not a provider-proven card payment.
 * Family words ('MUM') are not names and stay. SAFE DIRECTION: a shop that only looks like a name is replaced too (a reply is a
 * little less specific); a real name is never sent.
 */
export function namesToRedact(state: UserState): [string, string][] {
  const out = new Map<string, string>();
  const add = (name: string | undefined) => {
    const n = name?.trim().replace(/\s+/g, ' ');
    if (!n || n.length < 2 || isFamilyKey(n)) return;
    out.set(n.toUpperCase(), PERSON_STAND_IN);
  };
  for (const t of state.txns) {
    const provenCard = t.type === 'card' && t.cardProven !== false;
    // Lunch Flow review, 2 Dec 2026: a provider that cannot prove a card payment (Lunch Flow: every one is cardProven false) had every
    // two-word shop masked as a person, so a model was shown "someone" for Amazon Prime, HBO Max and Google Cloud and answered "a £8.99
    // payment on Sat 12 Dec". A card payment at a shop or subscription the merchant library knows is that shop. (A transfer to a name
    // that holds a shop's name, 'R COSTA', is still a person: isPersonToPerson is asked first.)
    const knownShop = t.type === 'card' && ((info) => !!info && (info.kind === undefined || info.kind === 'subscription'))(lookupMerchant(merchantName(t)));
    if (!isPersonToPerson(t) && !(looksLikePerson(t) && !provenCard && !knownShop)) continue;
    const key = normaliseKey(t);
    for (const n of [key, merchantName(t), t.counterparty, key ? titleCaseKey(key) : undefined]) add(n);
  }
  // Review of 993bb6cb, finding 2: a counterparty shaped like a person's name on ANY payment (Plaid fills it from the bank's payee or
  // payer, so an own move or a card payment can carry one) is redacted too, wherever it could surface (a processor's payment is
  // named by its counterparty, engine/normalise.ts merchantName). SAFE DIRECTION: a shop that only looks like a name is replaced too.
  for (const t of state.txns) {
    if (!t.counterparty || !looksLikePerson({ description: t.counterparty })) continue;
    const info = t.type === 'card' ? lookupMerchant(merchantName({ description: t.counterparty })) : undefined;
    if (info && (info.kind === undefined || info.kind === 'subscription')) continue; // the same known shop, named as the counterparty
    add(t.counterparty);
  }
  // Run 9 task 24.1 (privacy, always on; OWE_NAMES_TO_MODEL is false): the friend named on any owe note, open or closed, is 'someone'
  // in everything a model sees (the recent chat "I owe Jay £20 for dinner" included). The notes themselves never reach a prompt.
  // SAFE DIRECTION: a shop or word that is also an owe name is replaced too (a reply is a little less specific); the name never goes.
  if (!OWE_NAMES_TO_MODEL) for (const r of state.owes ?? []) add(r.name);
  const full = state.profile.name?.trim().replace(/\s+/g, ' ') ?? '';
  const first = firstNameOf(full);
  if (full && full !== first) out.set(full.toUpperCase(), first);
  return [...out.entries()];
}

/**
 * Polish run (rig D row 19): "Salary from ACME LTD in 13 days… / someone in 22 days, on Wed 9 Dec": the payer a model was shown as
 * 'someone' (namesToRedact: masking is for the model, never for the person) is named back in the reply they read. Fix round 1 (review
 * finding 6): a line with 'someone' gets a payer's name only when it carries that payer's amount (matched whole: "£200" never inside
 * "£2000" or "£200.50") or next day, and fits exactly ONE masked payer. Every other line, fitting none or several, stays exactly as
 * written: no line is ever left out.
 */
/**
 * Live findings L8 (19 Nov 2026): a payment whose payee the model only saw as 'someone' (namesToRedact) was written back as "£7.40 at
 * someone", "£1,400 to someone", "£7.99 for someone", "• someone £7.40". Said as a payment instead: "a £7.40 payment", "• A payment,
 * £7.40". Run after payerNamesBack (a payer it can name is named). Words only: no figure or day is added, removed or changed.
 */
export function noSomeonePayee(text: string): string {
  if (!/\bsomeone\b/i.test(text)) return text;
  const FIG = '[£₦$€]\\s?\\d[\\d,]*(?:\\.\\d{1,2})?';
  return text
    // "• someone £7.40", "• someone: £7.40", "• Someone - £7.40"
    .replace(new RegExp(`(^|\\n)(\\s*[•*-]\\s*)someone\\s*[:,–-]?\\s*(?=${FIG})`, 'gi'), '$1$2A payment, ')
    // "you spent £7.40 at someone", "paid £20 to someone": the figure stays with its verb, the payee goes
    .replace(new RegExp(`\\b(spent|paid|sent|spend|pay|send|spending|paying)\\s+(${FIG})\\s+(?:at|to|for|with)\\s+someone\\b`, 'gi'), '$1 $2')
    // "£7.40 at someone", "a £1,400 payment to someone", "£7.99 for someone"
    .replace(new RegExp(`(\\ban?\\s+)?(${FIG})(\\s+(?:payment|transfer|spend))?\\s+(?:at|to|for|with|from)\\s+someone\\b`, 'gi'), (_m, art: string | undefined, fig: string) => `${art ?? 'a '}${fig} payment`)
    // "• £7.50 someone" (a figure, then the masked payee): "• £7.50, a payment"
    .replace(new RegExp(`(${FIG})\\s+someone\\b`, 'gi'), '$1, a payment')
    // "a payment to someone of £200", "another payment from someone"
    .replace(/\b(payments?|transfers?|spends?)\s+(?:at|to|for|with|from)\s+someone\b/gi, '$1')
    // a line that now starts "a £7.40 payment" after a bullet or at the start
    .replace(/(^|\n)(\s*[•*-]\s*)a (?=[£₦$€]\s?\d)/g, '$1$2A ');
}

export function payerNamesBack(text: string, state: UserState, snap: Snapshot): string {
  if (!/\bsomeone\b/i.test(text)) return text;
  const masked = namesToRedact(state).filter(([, to]) => to === PERSON_STAND_IN).map(([n]) => n);
  const payers = snap.analysis.incomes.filter((s) => s.status !== 'excluded' && masked.some((n) => n === s.label.toUpperCase() || n === normaliseKey({ description: s.label } as never)));
  if (payers.length === 0) return text;
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  /** The figure written whole: no digit before it, and no more of a number after it. */
  const has = (line: string, figure: string) => new RegExp(`(?<![\\d.,])${esc(figure)}(?![\\d]|[.,]\\d)`).test(line);
  const hasDay = (line: string, day: string) => new RegExp(`(?<![\\p{L}\\d])${esc(day)}(?![\\p{L}\\d])`, 'u').test(line);
  // Fix round 2 (N4): only within ONE sentence that holds the payer's figure AND a pay word, and only the "someone" that is the subject
  // of that pay word ("Someone pays you £200 on Friday"); never in a conditional ("If someone sends you £200 by mistake", "when someone
  // pays…"); never a "someone" in another sentence of the line ("Someone owes you £15. Someone pays you £200" names the second only).
  // The income list's own line ("someone in 29 days, on Wed 9 Dec": someone first, then when) is named by the payer's next day. Unsure:
  // the text stays exactly as written.
  return text.split('\n').map((line) => {
    if (!/\bsomeone\b/i.test(line)) return line;
    // (Fix round 3, N4 leftovers: ";", ":" and " - " end a clause too, and any if / when / whether / in case EARLIER in the clause
    // makes its "someone" conditional: "If you think someone paid you £200 by mistake…", "Your landlord takes £200; someone pays you…".)
    return line.split(/((?<=[.!?;:])\s+|\s+[-–—]\s+)/).map((sentence) => {
      if (!/\bsomeone\b/i.test(sentence) || CONDITIONAL_SOMEONE.test(sentence)) return sentence;
      if (CONDITIONAL_BEFORE.test(sentence.slice(0, sentence.search(/\bsomeone\b/i)))) return sentence;
      const pay = PAY_SUBJECT.exec(sentence);
      const listed = LISTED_PAYER.test(sentence);
      if (!pay && !listed) return sentence;
      const fits = payers.filter((s) => (pay && (has(sentence, formatMoney(s.typicalAmount)) || has(sentence, formatExact(s.typicalAmount))))
        || (listed && !!s.nextExpected && hasDay(sentence, formatDayShort(s.nextExpected))));
      if (fits.length !== 1) return sentence;
      const at = pay ? pay.index : sentence.search(/\bsomeone\b/i);
      return sentence.slice(0, at) + sentence.slice(at).replace(/\bsomeone\b/i, fits[0].label);
    }).join('');
  }).join('\n');
}

/** Fix round 2 (N4): "someone" as the subject of a pay word: pays / paid / pay / is due / due / lands / comes in (an adverb between). */
const PAY_SUBJECT = /\bsomeone\s+(?:(?:usually|normally|always|also|should|will|then|is|has|typically)\s+)?(?:pays|paid|pay|is due|due|lands|comes in|is coming in)\b/i;
/** Fix round 2 (N4): the income list's line: "someone" first, then when ("someone in 29 days, on Wed 9 Dec", "Someone on Fri 4 Dec"). */
const LISTED_PAYER = /^\W*someone,?\s+(?:in \d+ days?|on (?:mon|tue|wed|thu|fri|sat|sun)|tomorrow|today|next )/i;
/** Fix round 2 (N4): a conditional "someone": never a payer's name. */
/** Fix round 3 (N4): a conditional word anywhere earlier in the clause ("If you think someone…", "whether someone…"). */
const CONDITIONAL_BEFORE = /\b(?:if|when|whenever|whether|in case|unless|suppose|supposing|imagine)\b/i;
const CONDITIONAL_SOMEONE = /\b(?:if|when|whenever|in case|unless|once|should|suppose|say)\s+someone\b/i;

/**
 * What the LLM is allowed to know. extraNumbers are figures the router worked out itself (e.g. what a purchase would leave).
 * `topic` says why the model is asked (prompt.ts PROMPT_FIELDS, THREAD_TURNS); unset is an open question. The ChatContext itself is
 * complete and unchanged whatever the topic (the number guard reads it); only the prompt built from it is cut down.
 */
export function buildChatContext(state: UserState, given: Snapshot, extraNumbers: string[] = [], topic?: PromptTopic): AiChatContext {
  // Review fix 2 (finding 7): today and the week as the fixed replies give them, capped by the money in their current accounts
  // (engine/balanceCap.ts, as spend_today and week_status do), so a model never says "£230 left" where the fixed reply says £10.
  const cap = given.day ? capByBalance(state, given.day) : { day: given.day };
  const snap: Snapshot = cap.cap !== undefined ? { ...given, day: cap.day } : given;
  // Security S4.4 (PASSKEY_ENABLED=1, the person turned private mode on; otherwise exactly as before): built without the locked topics.
  // (A capped figure is a balance: in private mode what is left is not given to the model at all, and the guard refuses it.)
  if (privateModeOn(state)) return privateChatContext(state, snap, extraNumbers, topic, cap.cap !== undefined ? leftFigures(cap.day) : undefined);
  const pendingQuestion = state.questions.find((q) => q.status === 'asked');
  const ctx: AiChatContext = {
    profile: state.profile,
    week: snap.plan,
    day: snap.day,
    goals: state.goals,
    ...(pendingQuestion ? { pendingQuestion } : {}),
    allowedNumbers: allowedNumbers(snap, state.goals, extraNumbers),
    figureMeanings: figureMeanings(snap, state.goals, extraNumbers),
    allowedDates: allowedDates(snap, state.goals, state.memories ?? []),
    recent: threadForModel(state, snap.today),
    memory: memoryLinesForPrompt(state.memories ?? [], snap.today, knowledgeOn() ? knowledgeLinesForPrompt(state) : []),
    replyDetail: replyDetailFor(state, topic),
    ai: { ...(topic ? { topic } : {}), redact: namesToRedact(state), extra: extraNumbers, ...styleHints(state, topic) },
  };
  const replyingTo = replyingToFor(state); // transport (D3): the message their text is an inline reply to
  if (replyingTo) ctx.replyingTo = replyingTo;
  // Run 10 task 28.3 (CONVO_TOPIC_ENABLED=1 and a subject kept only; unset, the context is exactly as before): the subject goes in the
  // prompt, its cost and per-week figure may be said back as AMOUNTS ("the £1,000 trip"; "£1,000 left" is refused by the guard), and
  // its day is an allowed date.
  const subject = topicOn() ? state.topic : undefined;
  if (subject) {
    const numbers = new Set(ctx.allowedNumbers);
    const meanings = new Set(ctx.figureMeanings ?? []);
    for (const p of topicFigures(subject)) {
      for (const f of [formatMoney(p), formatExact(p)]) { numbers.add(f); meanings.add(`${f} amount`); }
    }
    const dates = new Set(ctx.allowedDates ?? []);
    if (subject.when?.day) { dates.add(formatDayShort(subject.when.day)); dates.add(dayWords(subject.when.day, snap.today)); }
    if (subject.when?.text) dates.add(subject.when.text);
    ctx.allowedNumbers = [...numbers];
    ctx.figureMeanings = [...meanings];
    ctx.allowedDates = [...dates];
    ctx.ai = { ...ctx.ai, subject: subjectForPrompt(subject) };
  }
  return ctx;
}

/** Review fix 2 (finding 7): the forms of today's and the week's figures once the balance capped them (a balance, in private mode). */
function leftFigures(day: Snapshot['day']): Set<string> {
  const perDay = floorToPound(Math.floor(Math.max(0, day.remainingWeek) / Math.max(1, day.daysLeftIncludingToday)));
  const out = new Set<string>();
  for (const p of [day.remainingWeek, day.allowanceToday, day.allowanceToday - day.spentToday, perDay]) {
    if (!Number.isFinite(p) || p === 0) continue;
    out.add(formatMoney(Math.abs(p))); out.add(formatExact(Math.abs(p))); out.add(moneyLeft(Math.abs(p)));
  }
  return out;
}

/** Words a figure from moneyFacts (openChat.ts) carries when it is a locked topic: money in, a balance, a card owed. */
const LOCKED_FIGURE_WORDS = new Set(['earned', 'balance', 'owed']);

/**
 * Security S4.4: the chat context for a person in private mode. The same as buildChatContext minus every locked topic
 * (lock/privateMode.ts LOCKED_TOPICS): no money-in figures (incomes, the week's money in, money not counted yet) among the figures a reply
 * may use or their meanings, the thread only from when private mode went on (older messages may hold a balance or a payment), and
 * ai.privateMode so prompt.ts leaves the same out of the money facts. The number guard then refuses a reply that states an income
 * figure. Bank details, split links and names are masked as for everyone.
 */
function privateChatContext(state: UserState, snap: Snapshot, extraNumbers: string[], topic?: PromptTopic, hideLeft?: Set<string>): AiChatContext {
  const extra = extraNumbers.filter((e) => !LOCKED_FIGURE_WORDS.has(e.trim().split(/\s+/).pop() ?? ''));
  const lean: Snapshot = { ...snap, analysis: { ...snap.analysis, incomes: [] }, plan: { ...snap.plan, notCounted: [] } };
  const meanings = figureMeanings(lean, state.goals, extra).filter((m) => !m.endsWith(' earned') && !hideLeft?.has(m.split(' ')[0]));
  const kept = new Set(meanings.map((m) => m.split(' ')[0]));
  // The week's money in is in the plan itself: its figure goes unless something else (not money in) has the same value.
  const incomeForms = new Set([formatMoney(Math.abs(snap.plan.incomeWeekly)), formatExact(Math.abs(snap.plan.incomeWeekly))]);
  const numbers = allowedNumbers(lean, state.goals, extra).filter((n) => (!incomeForms.has(n) || kept.has(n)) && !hideLeft?.has(n));
  const pendingQuestion = state.questions.find((q) => q.status === 'asked');
  const since = state.lock?.privateSince ?? '';
  const ctx: AiChatContext = {
    profile: state.profile,
    week: snap.plan,
    day: snap.day,
    goals: state.goals,
    ...(pendingQuestion ? { pendingQuestion } : {}),
    allowedNumbers: numbers,
    figureMeanings: meanings,
    allowedDates: allowedDates(snap, state.goals, state.memories ?? []),
    // Review fix 1 (finding 5): notes ("my salary from ACME lands in my Monzo") can hold any locked topic, so in private mode they are
    // left out of what a model sees, and so are the "remember that …" messages that made them.
    recent: threadForModel(state, snap.today, { since, notes: false }),
    memory: memoryLinesForPrompt((state.memories ?? []).filter((m) => m.kind !== 'note'), snap.today, knowledgeOn() ? knowledgeLinesForPrompt(state) : []),
    replyDetail: replyDetailFor(state, topic),
    ai: { ...(topic ? { topic } : {}), redact: namesToRedact(state), extra, privateMode: true, ...(hideLeft ? { leftLocked: true as const } : {}), ...styleHints(state, topic) },
  };
  const replyingTo = replyingToFor(state, since); // transport (D3): only a message from after private mode went on
  if (replyingTo) ctx.replyingTo = replyingTo;
  const subject = topicOn() ? state.topic : undefined;
  if (subject) {
    const numbersSet = new Set(ctx.allowedNumbers);
    const meaningSet = new Set(ctx.figureMeanings ?? []);
    for (const p of topicFigures(subject)) {
      for (const f of [formatMoney(p), formatExact(p)]) { numbersSet.add(f); meaningSet.add(`${f} amount`); }
    }
    const dates = new Set(ctx.allowedDates ?? []);
    if (subject.when?.day) { dates.add(formatDayShort(subject.when.day)); dates.add(dayWords(subject.when.day, snap.today)); }
    if (subject.when?.text) dates.add(subject.when.text);
    ctx.allowedNumbers = [...numbersSet];
    ctx.figureMeanings = [...meaningSet];
    ctx.allowedDates = [...dates];
    ctx.ai = { ...ctx.ai, subject: subjectForPrompt(subject) };
  }
  return ctx;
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
