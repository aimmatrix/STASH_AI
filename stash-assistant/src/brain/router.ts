// Routes one inbound text (PLAN.md 7.1 and 7.2). Order: paused, active flow,
// rules parser, LLM classifier when the rules are unsure, "Did you mean...", execute.
// Numbers come from the engine, words from copy/ (or a guarded LLM reply).
import type {
  Category, Deps, FlowState, Goal, GoalProposal, InboundMessage, Intent, IntentResult, IsoDay, OutboundKind, OutboundMessage, Pence, Question, Snapshot,
  Txn, UserState,
} from '../types';
import * as copy from '../copy/messages';
import * as afford from '../copy/afford';
import { tomorrowDaily } from '../engine/day';
import { activateGoal, addToGoal, proposeGoal } from '../engine/goals';
import { YES_NO_KINDS, applyAnswer, skipQuestion } from '../engine/answers';
import { nextQuestion } from '../engine/questions';
import { currentCurrency, floorToPound, foreignMoney, formatExact, formatMoney, threshold, withCurrency } from '../money';
import { toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { recordInbound } from '../transport/outbox';
import { buildChatContext, recomputePlan, refresh } from './context';
import { afterNewTxns } from './events';
import { continueAfterGoal, isLinking, linkingReply, relinkMessage, reminderToggle, type Say } from './linking';
import { adoptEarlyLink } from '../bank/state';
import { lookalikeFor, ON_DEMAND_WAIT_MS, syncBank } from '../bank/sync';
import { samePaymentAsk, samePaymentNo, samePaymentYes } from '../copy/linking';
import { trialReply } from './trial';
import { learnFromUser } from '../engine/categoryLibrary';
import { normaliseKey, slugKey } from '../engine/normalise';
import { memoryTurn, touchesMemory } from './memoryTurn';
import { guardReply } from './guard';
import { guessCategory, intentKey, intentLabel, parseIntent } from './intents';
import {
  amountOf, cleanGoalName, detectTopic, normaliseText, parseBareAmount, parseGoalPhrase, parseRules, parseTargetDate, splitLeadingReply, type Topic,
} from './rules';

type Rules = ReturnType<typeof parseRules>;

interface Ctx {
  deps: Deps;
  state: UserState;
  userId: string;
  now: Date;
  sent: OutboundMessage[];
  /** Set while answering the "yes" of "yes, and also…", so the next question waits until the rest is handled. */
  holdNextQuestion?: boolean;
}

/**
 * How long after Stash asks something a bare reply ("1", "2", "yes", "no", "£650") still answers it (task 4.1). A question older than
 * this goes back to the queue and a leftover menu or goal question is dropped, so an old question cannot capture a number.
 * OWNER QUESTION: 30 minutes is the build default; change it here.
 */
export const OPEN_QUESTION_MS = 30 * 60 * 1000;

/** The best-guess threshold below which Stash asks instead of acting (PLAN.md 7.1). */
const ACT_ABOVE = 0.6;
const RULES_SURE = 0.7;
/** Intents that mean "something else" even in the middle of a flow. */
const SIDE_REQUESTS = new Set<Intent['type']>([
  'pause', 'resume', 'daily_on', 'daily_off', 'help', 'explain', 'spend_today', 'week_status', 'upcoming_bills', 'goals_list', 'smalltalk',
]);

// ---------------------------------------------------------------------------
// Entry
// ---------------------------------------------------------------------------

export async function handleInbound(
  deps: Deps, i: { userId?: string; phone?: string; text: string; channel: InboundMessage['channel']; /** receiveInbound already put it in the thread. */ alreadyRecorded?: boolean },
): Promise<OutboundMessage[]> {
  const found = i.userId ? deps.store.get(i.userId) : i.phone ? deps.store.findByPhone(i.phone) : undefined;
  if (!found) return [];
  const userId = found.profile.userId;
  if (!i.alreadyRecorded) recordInbound(deps.store, deps.clock, userId, i.text, i.channel);
  const state = deps.store.require(userId);
  const c: Ctx = { deps, state, userId, now: deps.clock.now(), sent: [] };
  try {
    await withCurrency(state.profile.currency, () => routeAll(c, String(i.text ?? '').trim()));
  } finally {
    deps.store.put(state);
  }
  return c.sent;
}

/**
 * Before the usual routing: the ended trial, bank linking in the chat, and the
 * reminder switch. After it: a goal set during linking hands back to linking.
 */
async function routeAll(c: Ctx, raw: string): Promise<void> {
  if (!raw) return;
  const { deps, state } = c;
  const sayIt: Say = (kind, text) => say(c, kind, text);
  if (await trialReply(deps, state, raw, c.now, sayIt)) return;
  // CURRENCY_FOLLOWS_ACCOUNT (task 2.4): an amount typed in the other currency ('₦500,000' on a pound Stash, '£20' on a naira one)
  // is never logged, saved as a goal or shown back with the wrong sign. FAIL-SAFE: a sentence we cannot place logs nothing and
  // gets one short line. A bare number has no currency, so it uses the account's. A paused user is not written to (route() handles
  // that), so the line is not sent to them.
  const mine = currentCurrency();
  const foreign = state.profile.paused ? null : foreignMoney(raw, mine);
  if (foreign) return sayIt('reply', afford.currencyMismatch({ typed: foreign.currency, mine, amount: foreign.pence }));
  if (isLinking(state)) {
    const used = await linkingReply(deps, state, raw, c.now, {
      say: sayIt,
      startGoal: (seed) => startGoal(c, refresh(state, c.now), seed),
    });
    if (!used) await route(c, raw);
  } else if (!(await reminderToggle(state, raw, sayIt)) && !(await relinkRequest(c, raw))) {
    await route(c, raw);
  }
  if (state.onboarding?.step === 'goal_flow' && !state.flow) await continueAfterGoal(deps, state, c.now, sayIt);
}

/** Their bank link has ended and they ask for the link again ("link", "reconnect"): it is sent, and the unprompted text is no longer owed. */
async function relinkRequest(c: Ctx, raw: string): Promise<boolean> {
  if (!/^(?:link|re-?link|reconnect|new link|send (?:it|the link) again|resend|again)$/.test(normaliseText(raw))) return false;
  adoptEarlyLink(c.state, c.now); // linked before live sync existed: this is their way to it
  const bank = c.state.bank;
  if (!bank || bank.status !== 'needs_relink' || !bank.relinkToken) return false;
  bank.relinkOwed = false;
  bank.relinkSentAt = c.now.toISOString();
  await say(c, 'link', relinkMessage(c.deps, c.state));
  return true;
}

/**
 * "What did I spend today": a user with a real bank gets the bank read again first (not more often than
 * ON_DEMAND_MIN_MINUTES), so the figure is current. The new payments land quietly: the reply carries the figure.
 */
async function currentSnapshot(c: Ctx, snap: Snapshot): Promise<Snapshot> {
  if (!c.state.bank) return snap;
  // The bank may be slow or down: wait only ON_DEMAND_WAIT_MS, then answer from what Stash already has. A slow sync carries on
  // by itself (it is bounded too) and its payments are there for the next question.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), ON_DEMAND_WAIT_MS); });
  const read = syncBank(c.deps, c.userId, c.now, { reason: 'on_demand', silent: true }).catch(() => null);
  try {
    const out = await Promise.race([read, slow]);
    return out && out.status === 'ok' ? refresh(c.state, c.now) : snap;
  } finally {
    clearTimeout(timer);
  }
}

async function say(c: Ctx, kind: OutboundKind, text: string): Promise<void> {
  c.sent.push(await c.deps.send(c.userId, kind, text));
}

function nowIso(c: Ctx): string {
  return c.now.toISOString();
}

function askedQuestion(state: UserState): Question | undefined {
  return state.questions.find((q) => q.status === 'asked');
}

function recent(at: string | undefined, now: Date, maxMs: number = OPEN_QUESTION_MS): boolean {
  const t = at ? Date.parse(at) : NaN;
  return Number.isFinite(t) && now.getTime() - t >= 0 && now.getTime() - t <= maxMs;
}

/**
 * A sentence that answers a question in its own words ("it's my mum paying me back", "£150") is taken by the latest question for as long
 * as it stays asked, as it always was (the 24 h skip in context.ts retires old ones). Only a BARE reply ("1", "yes") needs it to be recent.
 */
const FREE_TEXT_ANSWER_MS = Number.POSITIVE_INFINITY;

/**
 * The LATEST question Stash asked that was asked within `maxMs`. Every sender stamps `askedAt`; one with no time at all (a save from
 * before the stamp existed) cannot be shown to be old, so it behaves as it always did and stays open (context.ts releaseStaleQuestion
 * leaves it alone for the same reason).
 */
function latestAsked(state: UserState, now: Date, maxMs: number): Question | undefined {
  let latest: Question | undefined;
  for (const q of state.questions) if (q.status === 'asked' && (!latest || (q.askedAt ?? '') > (latest.askedAt ?? ''))) latest = q;
  return latest && (!latest.askedAt || recent(latest.askedAt, now, maxMs)) ? latest : undefined;
}

/**
 * The one question a bare reply ("1", "2", "yes", "no") may answer: the LATEST question Stash asked, and only while it is recent
 * (OPEN_QUESTION_MS). FAIL-SAFE (a user's sentence): an older leftover question never captures a number; with none open the reply is
 * just noted and nothing changes. (The question itself is left as it is: the 24 h skip in context.ts retires it, it is never re-asked.)
 */
function openQuestion(state: UserState, now: Date): Question | undefined {
  return latestAsked(state, now, OPEN_QUESTION_MS);
}

/**
 * A flow that must not take this reply. FAIL-SAFE (a user's sentence): one open question at a time, the newest wins.
 *  - a question Stash asked AFTER the flow's own question (the daily "Quick one: ..." that came later) closes the flow, for any reply;
 *  - for a bare "1" / "yes" / "no" the flow must also be younger than OPEN_QUESTION_MS (its own `at`; with none, Stash's last message).
 */
function flowSuperseded(state: UserState, now: Date, bare: boolean): boolean {
  const flow = state.flow;
  if (!flow) return false;
  const at = flow.at ?? lastSent(state)?.at;
  if (flow.at && state.questions.some((q) => q.status === 'asked' && q.askedAt && q.askedAt > flow.at!)) return true;
  return bare && !recent(at, now);
}

function lastSent(state: UserState): OutboundMessage | undefined {
  return state.outbox[state.outbox.length - 1];
}

/** Stash's last message, sent within OPEN_QUESTION_MS, ends in a question mark ("How much is your rent?"). */
function askedJustNow(state: UserState, now: Date): boolean {
  const last = lastSent(state);
  return !!last && recent(last.at, now) && /\?[\s"'”’)\p{Extended_Pictographic}]*$/u.test(last.text.trim());
}

async function route(c: Ctx, raw: string): Promise<void> {
  if (!raw) return;
  const { state } = c;
  const snap = refresh(state, c.now);
  expireSamePayment(c, snap.today);
  const open = openQuestion(state, c.now);
  const waiting = latestAsked(state, c.now, FREE_TEXT_ANSWER_MS);
  const rr = parseRules(raw, { pendingQuestion: waiting, flow: state.flow, today: snap.today, justAsked: !waiting && !state.flow && askedJustNow(state, c.now) });
  // A menu or question left from earlier cannot take "1", "yes" or "no" now: the old flow is dropped and the reply is just noted.
  // (A "same payment" question keeps its own lifetime: it ends with the user's day or a newer question, see expireSamePayment.)
  const bare = rr.intent.type === 'confirm' || rr.intent.type === 'decline' || (rr.intent.type === 'answer' && !!rr.intent.optionKey);
  if (state.flow && state.flow.type !== 'same_payment' && flowSuperseded(state, c.now, bare)) state.flow = undefined;

  // 1. Paused: only RESUME / START gets through.
  if (state.profile.paused) {
    if (rr.intent.type === 'resume') {
      state.profile.paused = false;
      state.flags.pausedNoticeSent = false;
      await say(c, 'reply', copy.resumed({ day: snap.day }));
    } else if (!state.flags.pausedNoticeSent) {
      state.flags.pausedNoticeSent = true;
      await say(c, 'system', copy.pausedNotice());
    }
    return;
  }

  // 1b. "Yes, and I also spent 5 on coffee" to "Is that the £12 Pret from the bank?": the yes is answered, then the rest is handled as its own message.
  if (state.flow?.type === 'same_payment' && rr.intent.type !== 'confirm' && rr.intent.type !== 'decline') {
    const sp = splitLeadingReply(raw);
    if (sp) {
      // ("I also spent 5 on coffee": the "also" is only there to join it to the yes, it is not part of the label.)
      const text = sp.rest.replace(/\balso\s+/gi, '');
      const rest = parseRules(text, { today: snap.today });
      if (rest.confidence >= RULES_SURE && !['smalltalk', 'answer', 'confirm', 'decline', 'unknown'].includes(rest.intent.type)) {
        await resolveSamePayment(c, state.flow, sp.reply === 'confirm');
        return dispatch(c, text, rest, refresh(state, c.now));
      }
    }
  }

  // 2. "Yes that works, and I want to…" (or "yes, going out friday"): answer the waiting question
  // first, then handle the rest: memory (brain/memory.ts) and, when it is clearly a request of its
  // own, the usual routing. The next question waits its turn. Only for yes/no questions: a "yes"
  // to "what is this payment?" would just be asked again.
  const pending = open;
  const split = !state.flow && pending && YES_NO_KINDS.has(pending.kind) && rr.intent.type !== 'confirm' && rr.intent.type !== 'decline'
    ? splitLeadingReply(raw) : null;
  if (split) {
    const rest = parseRules(split.rest, { flow: state.flow, today: snap.today });
    const own = rest.confidence >= RULES_SURE && !['smalltalk', 'answer', 'confirm', 'decline', 'unknown'].includes(rest.intent.type);
    if (own || touchesMemory(state, split.rest, snap.today, c.now)) {
      c.holdNextQuestion = true;
      await answerOrStray(c, { type: split.reply });
      c.holdNextQuestion = false;
      const after = refresh(state, c.now);
      const remembered = memoryTurn(state, split.rest, { snap: after, now: c.now, flowActive: !!state.flow, rulesSure: rest.confidence >= RULES_SURE, intent: rest.intent.type });
      if (remembered) return say(c, 'reply', remembered);
      // Memory had nothing to say: a request or a question in the rest ("can I afford drinks
      // tomorrow?") still gets its normal answer. A rest that only told Stash something ("I'm at
      // uni") was noted quietly and the yes was the whole reply.
      if (own || detectTopic(split.rest)) return dispatch(c, split.rest, rest, after);
      return;
    }
  }

  // 3. Memory: every other text is read for plans and lasting facts. It answers only when the text
  //    was about memory itself or just told Stash about a plan.
  const remembered = memoryTurn(state, raw, { snap, now: c.now, flowActive: !!state.flow, rulesSure: rr.confidence >= RULES_SURE, intent: rr.intent.type });
  if (remembered) return say(c, 'reply', remembered);

  // 4. An active flow gets first go.
  if (state.flow && (await handleFlow(c, raw, rr, snap))) return;

  // 5 to 8.
  await dispatch(c, raw, rr, snap);
}

// ---------------------------------------------------------------------------
// Steps 3 to 6: rules, LLM, "did you mean", execute
// ---------------------------------------------------------------------------

async function dispatch(c: Ctx, raw: string, first: Rules, snap: Snapshot): Promise<void> {
  const { deps, state } = c;
  let rr: Rules = first;

  // The text has an amount that is not a spend (a bill, money in, a plan...): never logged, never sent to a model to guess at; one line says why.
  if (first.notSpend) return say(c, 'reply', copy.notASpend(first.notSpend.kind, { amount: first.notSpend.amount }));

  if (rr.confidence < RULES_SURE) {
    // Advice and "can I afford" are recognised by rules and never guessed at by a model.
    const topic = detectTopic(raw);
    if (topic && topic.kind !== 'open') return handleTopic(c, raw, topic, snap);

    if (deps.llm && normaliseText(raw)) {
      const result = await deps.llm.classify(raw, buildChatContext(state, snap));
      const verified = result ? verifyLlm(result, raw) : null;
      if (verified && verified.intent.type !== 'unknown' && verified.confidence > rr.confidence) {
        rr = { ...verified, alternatives: first.alternatives };
      }
    }
    // Still unsure and it reads as a question: answer it from the context (LLM) or with what we know.
    if (topic && (rr.confidence < ACT_ABOVE || rr.intent.type === 'unknown')) return handleTopic(c, raw, topic, snap);
  }

  if (rr.confidence < ACT_ABOVE || rr.intent.type === 'unknown') {
    // No model and the rules found nothing worth offering: say what Stash can do (with an example), not a menu of guesses.
    if (!deps.llm && !rr.specific) return say(c, 'reply', copy.notSure());
    return clarify(c, raw, rr);
  }
  return execute(c, rr.intent, raw, snap);
}

/** An LLM intent is only trusted when it is valid and its figures are ones the user actually typed. */
function verifyLlm(r: IntentResult, raw: string): IntentResult | null {
  const intent = parseIntent(r.intent);
  if (!intent) return null;
  const typed = amountOf(raw);
  if ((intent.type === 'log_spend' || intent.type === 'goal_add_money') && intent.amount !== typed) return null;
  if (intent.type === 'set_goal' && intent.target !== undefined && intent.target !== typed) return null;
  let confidence = Math.max(0, Math.min(1, r.confidence));
  // Pausing someone's messages on a guess would be a bad surprise.
  if (intent.type === 'pause' && confidence < 0.9) confidence = Math.min(confidence, 0.55);
  return { intent, confidence, source: 'llm' };
}

const DEFAULT_OPTIONS: Intent[] = [{ type: 'spend_today' }, { type: 'week_status' }, { type: 'upcoming_bills' }];

/** Not sure: offer the two most likely meanings and never act on a guess. */
async function clarify(c: Ctx, raw: string, rr: Rules): Promise<void> {
  const seen = new Set<string>();
  const options: Intent[] = [];
  const hasGoal = c.state.goals.some((g) => g.status === 'active' || g.status === 'paused');
  for (const intent of [rr.intent, ...(rr.alternatives ?? []), ...DEFAULT_OPTIONS]) {
    if (intent.type === 'unknown' || intent.type === 'answer' || intent.type === 'confirm' || intent.type === 'decline') continue;
    if (intent.type === 'goal_add_money' && !hasGoal) continue;
    const key = intentKey(intent);
    if (seen.has(key)) continue;
    seen.add(key);
    options.push(intent);
    if (options.length === 2) break;
  }
  c.state.flow = { type: 'clarify', originalText: raw, options, attempts: 0, at: nowIso(c) };
  await say(c, 'reply', copy.didYouMean({ options: options.map((o, idx) => ({ key: String(idx + 1), label: intentLabel(o) })) }));
}

// ---------------------------------------------------------------------------
// Topics: advice, "can I afford", other open questions
// ---------------------------------------------------------------------------

async function handleTopic(c: Ctx, raw: string, topic: Topic, snap: Snapshot): Promise<void> {
  if (topic.kind === 'advice') return say(c, 'reply', copy.cantAdvise());

  if (topic.kind === 'afford') {
    const remaining = snap.day.remainingWeek;
    const left = remaining - topic.amount;
    const days = snap.day.daysLeftIncludingToday;
    const perDay = left > 0 && days > 1 ? floorToPound(Math.floor(left / days)) : 0;
    const template = afford.afford({ amount: topic.amount, label: topic.label, remainingWeek: remaining, daysLeft: days });
    // Each figure goes in with what it IS (task 4.3): the number guard then rejects a reply that says "yes, you can afford the £60 jacket"
    // when the engine says it does not fit, or calls the amount over "left". Both forms of each figure ('£60' and '£60.00'-style exact).
    const fit = remaining > 0 && left >= 0;
    // STRUCTURAL FAIL-SAFE (task 4.3, fixer round 2): when the engine says it does NOT fit, the model is not asked at all. No list of
    // words can catch every way a reply takes "no" back ("...but you're sorted", "said nobody", "get it anyway"), and the one unsafe
    // answer here is a yes, so the rules' own afford reply goes out. A fitting ask still goes to the model and the guard.
    if (!fit) return say(c, 'reply', template);
    const tagged = (p: Pence, word: string) => [formatMoney(p), formatExact(p)].map((f) => `${f} ${word}`);
    const extra = [
      ...tagged(topic.amount, fit ? 'fits' : "doesn't fit"),
      ...tagged(Math.abs(left), left >= 0 ? 'left' : 'over'),
      ...tagged(perDay, 'left'),
      ...tagged(Math.max(0, remaining), 'left'),
    ];
    return llmOrTemplate(c, raw, snap, extra, template);
  }

  // Any other open question: the LLM may answer from the context, otherwise what we know.
  return llmOrTemplate(c, raw, snap, [], copy.fallbackKnown({ day: snap.day, plan: snap.plan }));
}

/** Ask the LLM (guarded). A missing, failed or rejected reply falls back to the deterministic template. */
async function llmOrTemplate(c: Ctx, raw: string, snap: Snapshot, extra: string[], template: string): Promise<void> {
  const { deps, state } = c;
  if (deps.llm) {
    const ctx = buildChatContext(state, snap, extra);
    const reply = await deps.llm.reply(raw, ctx);
    if (reply !== null) {
      const verdict = guardReply(reply, ctx);
      if (verdict.ok) return say(c, 'reply', verdict.text);
      const at = nowIso(c);
      state.guardLog.push({ at, reply, reason: verdict.reason });
      // The rejected reply is model text: a live server must not keep it. Whoever builds `deps` decides where it may go: `guardLog`
      // (the server sends it to a file only with SIMULATOR=1) or, when only `log` is given (the demo and the tests), the full line.
      if (deps.guardLog) deps.guardLog({ at, userId: c.userId, reason: verdict.reason, reply });
      else deps.log?.(`${at} ${c.userId} ${verdict.reason} :: ${reply}`);
    }
  }
  return say(c, 'reply', template);
}

// ---------------------------------------------------------------------------
// Execute an intent
// ---------------------------------------------------------------------------

async function execute(c: Ctx, intent: Intent, raw: string, snap: Snapshot): Promise<void> {
  const { state } = c;
  // AMOUNT_CAP (task 2.4): whatever parsed it (rules or a model), an amount above THRESHOLDS.amount_cap is never logged or saved.
  const typed = intent.type === 'log_spend' || intent.type === 'goal_add_money' ? intent.amount : intent.type === 'set_goal' ? intent.target : undefined;
  if (typed !== undefined && typed > threshold('amount_cap')) return say(c, 'reply', intent.type === 'set_goal' ? afford.goalTooLarge() : afford.amountTooLarge());
  switch (intent.type) {
    case 'spend_today': {
      const now = await currentSnapshot(c, snap);
      return say(c, 'reply', copy.spendToday({ day: now.day }));
    }
    case 'week_status': {
      const now = await currentSnapshot(c, snap);
      return say(c, 'reply', copy.weekStatus({ day: now.day, plan: now.plan }));
    }
    case 'upcoming_bills':
      return say(c, 'reply', copy.upcomingBills({ bills: snap.plan.billsThisWeek, today: snap.today }));
    case 'help':
      return say(c, 'reply', copy.help());
    case 'explain':
      return say(c, 'reply', copy.explain({ plan: snap.plan, incomes: snap.analysis.incomes, obligations: snap.analysis.obligations }));
    case 'daily_on':
      state.profile.dailyReminders = true;
      return say(c, 'reply', copy.dailyOn());
    case 'daily_off':
      state.profile.dailyReminders = false;
      return say(c, 'reply', copy.dailyOff());
    case 'pause':
      state.profile.paused = true;
      state.flags.pausedNoticeSent = false;
      state.flow = undefined;
      return say(c, 'system', copy.paused());
    case 'resume':
      return say(c, 'reply', copy.spendToday({ day: snap.day }));
    case 'smalltalk':
      return say(c, 'reply', /\b(thanks?|thx|cheers|ta|brilliant|great|perfect|nice|cool|lovely|awesome|amazing|good|sweet|noted|got it|legend|love)\b/.test(normaliseText(raw))
        ? afford.thanks()
        : copy.smalltalk({ name: state.profile.name }));
    case 'goals_list':
      return say(c, 'reply', copy.goalsList({ goals: state.goals }));
    case 'log_spend':
      return logSpend(c, intent, raw);
    case 'set_goal':
      return startGoal(c, snap, { name: intent.name, target: intent.target, targetDate: intent.targetDate });
    case 'goal_add_money':
      return addMoneyToGoal(c, intent.goalName, intent.amount);
    case 'answer':
    case 'confirm':
    case 'decline':
      return answerOrStray(c, intent);
    case 'unknown':
      return clarify(c, raw, { intent, confidence: 0, source: 'rules' });
  }
}

/** A number, yes, no or free text with a question waiting. With nothing waiting it is just acknowledged. */
async function answerOrStray(c: Ctx, intent: Intent): Promise<void> {
  // "1", "yes" and "no" need the question to be open and recent; a sentence in the person's own words is taken for up to a day.
  const q = intent.type === 'answer' && !intent.optionKey ? latestAsked(c.state, c.now, FREE_TEXT_ANSWER_MS) : openQuestion(c.state, c.now);
  if (!q) return say(c, 'reply', afford.noted());
  if (intent.type === 'answer') {
    const skip = !intent.optionKey && intent.freeText !== undefined && /^skip$/i.test(intent.freeText.trim());
    if (skip) return skipPending(c, q);
    return answerPending(c, q, { optionKey: intent.optionKey, freeText: intent.freeText }, { attempts: 0, amountAsked: false });
  }
  return answerPending(c, q, { freeText: intent.type === 'confirm' ? 'yes' : 'no' }, { attempts: 0, amountAsked: false });
}

// ---------------------------------------------------------------------------
// Questions
// ---------------------------------------------------------------------------

async function skipPending(c: Ctx, q: Question): Promise<void> {
  const { state } = c;
  const skipped = skipQuestion(q, nowIso(c));
  state.questions = state.questions.map((x) => (x.id === q.id ? skipped : x));
  state.flow = undefined;
  await say(c, 'reply', copy.skipped());
  await askNextDuringOnboarding(c);
}

async function answerPending(
  c: Ctx, q: Question, input: { optionKey?: string; freeText?: string }, mode: { attempts: number; amountAsked: boolean },
): Promise<void> {
  const { state } = c;
  const analysis = state.analysis;
  if (!analysis || !analysis.questions.some((x) => x.id === q.id)) {
    state.flow = undefined;
    return say(c, 'reply', afford.noted());
  }
  const r = applyAnswer({ analysis, questionId: q.id, optionKey: input.optionKey, freeText: input.freeText, at: nowIso(c) });

  if (r.ok) {
    // "That's food": the answer applies to this user at once (it is their rule, below). It counts toward other users in the same
    // country only through the library's promotion rule, and only for a key that is safe to share (merchant questions only).
    // `bankTypes` are the payment types this user has under that key; the library refuses anything but card or direct debit.
    if (c.deps.library && q.kind === 'unknown_merchant') {
      for (const rule of r.rules) {
        if (rule.meaning !== 'category' || !rule.category || state.rules.includes(rule)) continue;
        const bankTypes = state.txns.filter((t) => t.amount < 0 && slugKey(normaliseKey(t)) === slugKey(rule.key)).map((t) => t.type);
        learnFromUser(c.deps.library, { userId: c.userId, country: state.profile.country ?? 'GB', key: rule.key, category: rule.category, now: c.now, bankTypes });
      }
    }
    state.rules = r.rules;
    state.questions = state.questions.map((x) => (x.id === r.question.id ? r.question : x));
    state.flow = undefined;
    const change = recomputePlan(state, c.now);
    await say(c, 'answer_ack', copy.answerAck({ before: change.before, after: change.after, note: r.note }));
    return askNextDuringOnboarding(c);
  }

  // Asking for the amount for the first time. Once asked, "need an amount" is just "not understood".
  if (r.reason === 'need_amount' && !mode.amountAsked && mode.attempts < 1) {
    state.flow = { type: 'free_text_answer', questionId: q.id, attempts: 0, at: nowIso(c) };
    return say(c, 'question', afford.askWeeklyAmount());
  }

  // Not understood: ask once more in simpler words, then let it go.
  if (mode.attempts < 1) {
    state.flow = { type: 'free_text_answer', questionId: q.id, attempts: 1, at: nowIso(c) };
    return say(c, 'question', mode.amountAsked || r.reason === 'need_amount' ? afford.amountAgain() : copy.askAgainSimpler(q));
  }
  return skipPending(c, q);
}

/** During the first chat (up to 3 questions) the next question follows each answer as its own message. */
async function askNextDuringOnboarding(c: Ctx): Promise<void> {
  const { state } = c;
  const asked = state.flags.onboardingQuestionsAsked;
  if (c.holdNextQuestion || asked >= 3 || askedQuestion(state)) return;
  const q = nextQuestion(state.questions);
  if (!q) return;
  const queued = state.questions.filter((x) => x.status === 'queued').length;
  const total = Math.min(3, asked + queued);
  await say(c, 'question', copy.question(q, asked + 1, total));
  q.status = 'asked';
  q.askedAt = nowIso(c);
  state.flags.onboardingQuestionsAsked = asked + 1;
}

// ---------------------------------------------------------------------------
// Flows
// ---------------------------------------------------------------------------

/** Returns true when the flow used the message. */
async function handleFlow(c: Ctx, raw: string, rr: Rules, snap: Snapshot): Promise<boolean> {
  const { state } = c;
  const flow = state.flow as FlowState;
  const side = rr.confidence >= 0.85 && SIDE_REQUESTS.has(rr.intent.type);
  const optionKey = rr.intent.type === 'answer' ? rr.intent.optionKey : undefined;
  const yes = rr.intent.type === 'confirm';
  const no = rr.intent.type === 'decline';

  switch (flow.type) {
    case 'clarify': {
      const n = optionKey ? Number(optionKey) : 0;
      state.flow = undefined;
      if (n >= 1 && n <= flow.options.length) {
        await execute(c, flow.options[n - 1], flow.originalText, snap);
        return true;
      }
      return false; // anything else: treat it as a fresh message
    }

    case 'leftover': {
      if (yes || optionKey === '1') {
        state.flow = undefined;
        await moveLeftover(c, flow.amount, flow.goalId);
        return true;
      }
      if (no || optionKey === '2') {
        state.flow = undefined;
        await say(c, 'reply', copy.leftoverKept({ amount: flow.amount }));
        return true;
      }
      return false;
    }

    case 'shortfall': {
      // "Is there money coming in that I'm missing? 1 Yes 2 No". Anything else is a fresh message and the question is let go (not asked twice).
      const answered = yes || optionKey === '1' ? copy.shortfallYes() : no || optionKey === '2' ? copy.shortfallNo() : null;
      state.flow = undefined;
      if (!answered) return false;
      await say(c, 'reply', answered);
      await askNextDuringOnboarding(c);
      return true;
    }

    case 'same_payment': {
      if (!yes && !no) { state.flow = undefined; return false; } // anything else is a fresh message; both stay as they are
      await resolveSamePayment(c, flow, yes);
      return true;
    }

    case 'goal': {
      // A fresh goal request ("make me a goal for £1500 Abu Dhabi") is not the answer to
      // "What's it for?": a named goal with an amount replaces the half-finished one, and
      // a single new piece (just a name, just an amount) fills in the draft.
      if (rr.intent.type === 'set_goal' && rr.confidence >= 0.85 && (rr.intent.name || rr.intent.target !== undefined)) {
        const i = rr.intent;
        flow.draft = i.name && i.target !== undefined
          ? { name: i.name, target: i.target, ...(i.targetDate ? { targetDate: i.targetDate } : {}) }
          : {
            ...flow.draft,
            ...(i.name ? { name: i.name } : {}),
            ...(i.target !== undefined ? { target: i.target } : {}),
            ...(i.targetDate ? { targetDate: i.targetDate } : {}),
          };
        flow.proposal = undefined;
        await advanceGoal(c, snap);
        return true;
      }
      if (flow.awaiting === 'confirm') {
        if (yes || optionKey === '1') return confirmGoal(c, snap, 'start');
        if (optionKey === '2') return confirmGoal(c, snap, 'smaller');
        if (no || optionKey === '3') return confirmGoal(c, snap, 'cancel');
        if (side) return false;
        if (flow.proposal) { flow.at = nowIso(c); await say(c, 'goal_confirm', copy.goalConfirm(flow.proposal)); }
        return true;
      }
      if (side) return false;
      if (no) return cancelGoalFlow(c);
      await goalInput(c, raw, flow, snap);
      return true;
    }

    case 'free_text_answer': {
      const q = state.questions.find((x) => x.id === flow.questionId);
      if (!q || q.status !== 'asked') { state.flow = undefined; return false; }
      if (side) return false;
      const skip = !optionKey && rr.intent.type === 'answer' && /^skip$/i.test((rr.intent.freeText ?? '').trim());
      if (skip) { await skipPending(c, q); return true; }
      const input = yes ? { freeText: 'yes' } : no ? { freeText: 'no' } : { optionKey, freeText: optionKey ? undefined : raw };
      await answerPending(c, q, input, { attempts: flow.attempts, amountAsked: flow.attempts === 0 });
      return true;
    }
  }
}

// ---------------------------------------------------------------------------
// Goals (PLAN.md 7.2)
// ---------------------------------------------------------------------------

type GoalFlow = Extract<FlowState, { type: 'goal' }>;

async function startGoal(
  c: Ctx, snap: Snapshot, seed: { name?: string; target?: Pence; targetDate?: IsoDay },
): Promise<void> {
  c.state.flow = {
    type: 'goal', awaiting: 'name',
    draft: { name: seed.name, target: seed.target, ...(seed.targetDate ? { targetDate: seed.targetDate } : {}) },
    at: nowIso(c),
  };
  await advanceGoal(c, snap);
}

/** Ask for the next missing piece (name, then amount, then date), or show the plan once there is enough. */
async function advanceGoal(c: Ctx, snap: Snapshot): Promise<void> {
  const flow = c.state.flow as GoalFlow;
  flow.at = nowIso(c); // every goal question is a new question: the flow's clock starts again
  const d = flow.draft;
  const known = { name: d.name, target: d.target };
  if (!d.name) { flow.awaiting = 'name'; return say(c, 'reply', copy.goalAsk('name', known)); }
  if (!d.target) { flow.awaiting = 'target'; return say(c, 'reply', copy.goalAsk('target', known)); }
  if (d.targetDate === undefined) { flow.awaiting = 'date'; return say(c, 'reply', copy.goalAsk('date', known)); }

  const proposal = proposeGoal({
    name: d.name, target: d.target, ...(d.targetDate ? { targetDate: d.targetDate } : {}), today: snap.today,
    incomes: snap.analysis.incomes, obligations: snap.analysis.obligations, goals: c.state.goals, usualWeek: snap.usualWeek,
  });
  flow.awaiting = 'confirm';
  flow.proposal = proposal;
  return say(c, 'goal_confirm', copy.goalConfirm(proposal));
}

async function goalInput(c: Ctx, raw: string, flow: GoalFlow, snap: Snapshot): Promise<void> {
  const norm = normaliseText(raw);
  if (flow.awaiting === 'name') {
    // "it's for Abu Dhabi", "a trip to Italy": the phrase parser finds the name inside a
    // sentence; a bare reply ("Abu Dhabi") is the name as typed.
    const name = parseGoalPhrase(raw, snap.today).name ?? cleanGoalName(raw);
    if (!name) return say(c, 'reply', copy.goalAsk('name'));
    flow.draft.name = name;
  } else if (flow.awaiting === 'target') {
    const target = parseBareAmount(raw) ?? amountOf(raw);
    if (!target || target > threshold('amount_cap')) return say(c, 'reply', afford.goalTargetAgain());
    flow.draft.target = target;
  } else if (flow.awaiting === 'date') {
    if (/^(?:skip|no rush|none|no date|not sure|dont know|don't know|later|whenever|no|nope|n\/a)$/.test(norm)) {
      flow.draft.targetDate = null;
    } else {
      const asSpan = /^(?:\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:day|week|month|year)s?$/.test(norm);
      const date = parseTargetDate(asSpan ? `in ${norm}` : raw, snap.today);
      if (!date) return say(c, 'reply', afford.goalDateAgain());
      flow.draft.targetDate = date;
    }
  }
  return advanceGoal(c, snap);
}

async function cancelGoalFlow(c: Ctx): Promise<boolean> {
  c.state.flow = undefined;
  await say(c, 'goal_update', copy.goalUpdate({ kind: 'cancelled' }));
  return true;
}

async function confirmGoal(c: Ctx, snap: Snapshot, choice: 'start' | 'smaller' | 'cancel'): Promise<boolean> {
  const { state } = c;
  const flow = state.flow as GoalFlow;
  const proposal = flow.proposal;
  if (choice === 'cancel' || !proposal) return cancelGoalFlow(c);

  if (choice === 'start') {
    await activate(c, proposal);
    return true;
  }
  // 'Make it smaller' / 'Use a later date'
  if (proposal.tooTight && proposal.laterDate) {
    const later = proposeGoal({
      name: proposal.name, target: proposal.target, saved: proposal.saved, targetDate: proposal.laterDate, today: snap.today,
      incomes: snap.analysis.incomes, obligations: snap.analysis.obligations, goals: state.goals, usualWeek: snap.usualWeek,
    });
    await activate(c, later);
    return true;
  }
  flow.draft.target = undefined;
  flow.proposal = undefined;
  flow.awaiting = 'target';
  await say(c, 'reply', copy.goalAsk('target'));
  return true;
}

async function activate(c: Ctx, proposal: GoalProposal): Promise<void> {
  const { state } = c;
  const goal = activateGoal(proposal, `g_${c.now.getTime().toString(36)}_${state.goals.length}`, nowIso(c));
  state.goals.push(goal);
  state.flow = undefined;
  const change = recomputePlan(state, c.now);
  await say(c, 'goal_update', copy.goalUpdate({ kind: 'started', goal, budgetNow: change.snapshot.plan.budget }));
}

async function addMoneyToGoal(c: Ctx, goalName: string | undefined, amount: Pence): Promise<void> {
  const { state } = c;
  const open = state.goals.filter((g) => g.status === 'active' || g.status === 'paused');
  if (open.length === 0) {
    const done = state.goals.find((g) => g.status === 'done' && (!goalName || nameMatches(g, goalName)));
    return say(c, 'reply', done ? afford.goalAlreadyDone({ name: done.name }) : afford.noGoalYet());
  }
  let goal: Goal | undefined;
  if (goalName) {
    goal = open.find((g) => nameMatches(g, goalName));
    if (!goal) return say(c, 'reply', afford.goalNotFound({ names: open.map((g) => g.name) }));
  } else if (open.length === 1) {
    goal = open[0];
  } else {
    // More than one goal and none named: ask which, never pick one.
    const options: Intent[] = open.slice(0, 4).map((g) => ({ type: 'goal_add_money', goalName: g.name, amount }));
    state.flow = { type: 'clarify', originalText: '', options, attempts: 0, at: nowIso(c) };
    return say(c, 'reply', copy.didYouMean({ options: options.map((o, idx) => ({ key: String(idx + 1), label: intentLabel(o) })) }));
  }
  const updated = addToGoal(goal, amount);
  state.goals = state.goals.map((g) => (g.id === goal.id ? updated : g));
  if (updated.status === 'done') {
    const change = recomputePlan(state, c.now);
    return say(c, 'goal_update', copy.goalUpdate({ kind: 'done', goal: updated, budgetNow: change.snapshot.plan.budget }));
  }
  return say(c, 'goal_update', copy.goalUpdate({ kind: 'added', goal: updated, amount }));
}

function nameMatches(g: Goal, wanted: string): boolean {
  const a = g.name.toLowerCase();
  const b = wanted.toLowerCase();
  return a === b || a.includes(b) || b.includes(a);
}

async function moveLeftover(c: Ctx, amount: Pence, goalId: string): Promise<void> {
  const { state } = c;
  const goal = state.goals.find((g) => g.id === goalId);
  if (!goal) return say(c, 'reply', copy.leftoverKept({ amount }));
  const updated = addToGoal(goal, amount);
  state.goals = state.goals.map((g) => (g.id === goal.id ? updated : g));
  if (updated.status === 'done') {
    const change = recomputePlan(state, c.now);
    return say(c, 'goal_update', copy.goalUpdate({ kind: 'done', goal: updated, budgetNow: change.snapshot.plan.budget }));
  }
  return say(c, 'reply', copy.leftoverMoved({ amount, goal: updated }));
}

// ---------------------------------------------------------------------------
// Cash spends
// ---------------------------------------------------------------------------

type SamePaymentFlow = Extract<FlowState, { type: 'same_payment' }>;

/** The answer to "Is that the £12 Pret from the bank?": yes keeps one payment, no keeps both; either way it is not asked again. */
async function resolveSamePayment(c: Ctx, flow: SamePaymentFlow, yes: boolean): Promise<void> {
  const { state } = c;
  state.flow = undefined;
  const bank = state.txns.find((t) => t.id === flow.bankId);
  const cash = state.txns.find((t) => t.id === flow.cashId);
  if (!bank || !cash) return say(c, 'reply', afford.noted());
  bank.cashMatched = true;
  if (yes) state.txns = state.txns.filter((t) => t.id !== flow.cashId);
  // The figure the question held back, as it stands after the answer (yes counts the payment once, no keeps both).
  const after = refresh(state, c.now);
  const figure = copy.spendFigure({ day: after.day, tomorrow: tomorrowDaily(after.plan, after.day) });
  await say(c, 'reply', `${yes ? samePaymentYes() : samePaymentNo()} ${figure}`);
  overSaid(state, after);
}

/** A reply that carried the over-budget line counts as today's over alert (and the week's, when it said the week is over). */
function overSaid(state: UserState, after: Snapshot): void {
  if (!after.day.overToday) return;
  state.flags.overAlertDay = after.today;
  if (after.day.overWeek) state.flags.overWeekAlertWeek = after.plan.weekStart;
}

/**
 * The question goes stale: when the user's local day ends, or when a newer question has been asked since (a "yes" must answer that one,
 * not this). Nothing is merged either way.
 */
function expireSamePayment(c: Ctx, today: IsoDay): void {
  const flow = c.state.flow;
  if (flow?.type !== 'same_payment') return;
  if (flow.day !== today || c.state.questions.some((q) => q.status === 'asked' && (q.askedAt ?? '') >= flow.at)) c.state.flow = undefined;
}

/** 'PRET A MANGER 4821' -> 'Pret A Manger' for a sentence: capitals and card numbers are the bank's, not how a person says it. */
function sentenceCase(raw: string): string {
  const w = raw.toLowerCase().replace(/[^a-z' &-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return w.replace(/\b[a-z]/g, (ch) => ch.toUpperCase()) || 'payment';
}

async function logSpend(c: Ctx, intent: { amount: Pence; label?: string; category?: Category }, raw = ''): Promise<void> {
  const { state, deps } = c;
  const label = intent.label?.trim() || undefined;
  const txn: Txn = {
    id: `cash_${c.now.getTime().toString(36)}_${state.txns.length}`,
    date: toLocalIsoDay(c.now, timeZoneFor(state.profile)),
    amount: -Math.abs(intent.amount),
    description: (label ?? 'cash spend').toUpperCase(),
    type: 'cash_manual',
    category: intent.category ?? guessCategory(label),
  };
  // Source 'cash': events sends no separate over alert, this reply says it.
  await afterNewTxns(deps, c.userId, [txn], { source: 'cash' });
  const after = refresh(state, c.now);
  const tomorrow = tomorrowDaily(after.plan, after.day);
  // Echo their own words ('on a haircut', not 'on haircut') when the label ends their message.
  const onPhrase = raw.toLowerCase().trim().replace(/[.!]+$/, '').match(/\bon ((?:an? |the |some |my )?[a-z][a-z' ]{0,28})$/)?.[1]?.trim();
  const shown = label && onPhrase && onPhrase.endsWith(label.toLowerCase()) ? onPhrase : label;
  // A real bank is linked and the same payment is already there: one message, the short acknowledgement and the one question
  // (yes keeps one, no keeps both). Never assumed; until they answer both count.
  const same = state.bank && !state.flow && !askedQuestion(state) ? lookalikeFor(txn, state.txns.filter((t) => t.id !== txn.id)) : undefined;
  if (same) {
    // The figure (and any over-budget line) waits for the answer, which changes it: the yes or no reply says it.
    state.flow = { type: 'same_payment', cashId: txn.id, bankId: same.id, at: nowIso(c), day: after.today };
    const ask = samePaymentAsk({ amount: formatMoney(intent.amount), what: sentenceCase(same.counterparty ?? same.description) });
    await say(c, 'question', `${copy.spendLoggedShort({ amount: intent.amount, ...(shown ? { label: shown } : {}) })} ${ask}`);
    return;
  }
  await say(c, 'reply', copy.spendLogged({ amount: intent.amount, ...(shown ? { label: shown } : {}), day: after.day, tomorrow }));
  overSaid(state, after);
}
