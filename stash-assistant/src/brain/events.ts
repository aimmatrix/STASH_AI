// Reactive rules (PLAN.md 8.4): what happens right after new transactions land.
// Bank feeds and the scenario buttons call afterNewTxns; so does logging cash by text.
import type { Deps, OutboundKind, OutboundMessage, Txn } from '../types';
import * as copy from '../copy/messages';
import { newThingLead } from '../copy/afford';
import { tomorrowDaily } from '../engine/day';
import { nextQuestion } from '../engine/questions';
import { isQuietHours, toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { recomputePlan, refresh, releaseStaleQuestion } from './context';
import { promisedLater } from './promised';

/** A new payment is an unusual income when it is more than 20% away from what that stream normally pays. */
const INCOME_DIFFERENCE = 0.2;

/**
 * Adds the transactions to the user's feed and applies the reactive rules:
 * an over-budget alert (once a day, again only if the whole week flips), a note when a
 * variable pay lands unusually, and one queued question for anything new Stash spotted.
 * source 'cash' (logged by text) sends no separate over alert: the reply to that text says it.
 */
export async function afterNewTxns(
  deps: Deps, userId: string, txns: Txn[], opts: { source?: 'bank' | 'cash'; silent?: boolean } = {},
): Promise<OutboundMessage[]> {
  const { store, clock } = deps;
  const state = store.require(userId);
  const now = clock.now();
  const tz = timeZoneFor(state.profile);
  const today = toLocalIsoDay(now, tz);
  const quiet = isQuietHours(now, tz);
  const sent: OutboundMessage[] = [];
  const send = async (kind: OutboundKind, text: string) => {
    const m = await deps.send(userId, kind, text);
    sent.push(m);
    return m;
  };

  const before = refresh(state, now);
  const priorIncomes = before.analysis.incomes;
  const priorQuestionIds = new Set(state.questions.map((q) => q.id));

  const known = new Set(state.txns.map((t) => t.id));
  for (const t of txns) {
    if (known.has(t.id)) continue;
    known.add(t.id);
    state.txns.push(t);
  }
  const after = refresh(state, now);

  // Paused, or landing data the user is not to be told about (the ticker's first sight of an existing user).
  const silent = state.profile.paused || opts.silent === true;
  const flags = state.flags;
  let overSent = false;
  let incomeSent = false;

  // 1. Over budget
  if (!silent && opts.source !== 'cash' && txns.some((t) => t.amount < 0) && after.day.overToday) {
    const firstToday = flags.overAlertDay !== today;
    const weekFlipped = after.day.overWeek && !before.day.overWeek && flags.overWeekAlertWeek !== after.plan.weekStart;
    // Once they've been told the week is over, more alerts that week only nag: stay quiet till Sunday's review.
    const weekAlreadyOver = before.day.overWeek && flags.overWeekAlertWeek === after.plan.weekStart;
    if ((firstToday && !weekAlreadyOver) || weekFlipped) {
      if (quiet) {
        flags.heldOverAlert = true; // the scheduler folds it into the 08:00 message
      } else {
        await send('over_alert', copy.overAlert({ day: after.day, tomorrow: tomorrowDaily(after.plan, after.day) }));
        flags.overAlertDay = today;
        if (after.day.overWeek) flags.overWeekAlertWeek = after.plan.weekStart;
        flags.heldOverAlert = false;
        overSent = true;
      }
    }
  }

  // The daily rule (scheduler/proactive.ts): what lands from the bank feed is proactive, so these texts use the day's
  // one message, and wait for a promised message (trial, review, event, subscription reminder) due later that day
  // instead of using the day first. Texts the user's own message triggered (cash) are conversation, not proactive.
  const proactive = opts.source !== 'cash';
  const holdForPromised = proactive && promisedLater(state, now, after);

  // 2. Pay landed that is not what we planned on
  if (!silent && !quiet && flags.lastProactiveDay !== today && !(flags.heldPay ?? []).some((h) => h.day === today)) {
    for (const t of txns) {
      if (t.amount <= 0) continue;
      const stream = after.analysis.incomes.find((s) => s.counted && s.txnIds.includes(t.id));
      const prior = stream ? priorIncomes.find((s) => s.key === stream.key) : undefined;
      if (!stream || !prior || prior.pattern === 'fixed' || prior.typicalAmount <= 0) continue;
      if (Math.abs(t.amount - prior.typicalAmount) / prior.typicalAmount <= INCOME_DIFFERENCE) continue;
      const change = recomputePlan(state, now);
      if (holdForPromised) {
        // Rides on the evening message (scheduler.ts), which also carries what is promised. The figures are kept and the
        // text is made again when it goes, so it never states a stale amount.
        flags.heldPay = [...(flags.heldPay ?? []), {
          day: today, weekStart: after.plan.weekStart, label: stream.label, amount: t.amount, estimate: prior.typicalAmount, before: change.before,
        }].slice(-3);
      } else {
        await send('income_landed', copy.incomeLanded({
          label: stream.label, amount: t.amount, estimate: prior.typicalAmount, before: change.before, after: change.after,
        }));
        flags.lastProactiveDay = today;
      }
      incomeSent = true;
      break;
    }
  }

  // 3. Something new worth asking about: one question, one message
  const fresh = state.questions.filter((q) => q.status === 'queued' && !priorQuestionIds.has(q.id));
  if (fresh.length > 0) releaseStaleQuestion(state, now);
  if (!silent && !quiet && !overSent && !incomeSent && fresh.length > 0
    && flags.lastQueuedQuestionDay !== today && !state.questions.some((q) => q.status === 'asked')
    && !(proactive && (flags.lastProactiveDay === today || holdForPromised))) {
    // (When the day's message is used or a promised one is still to come, the question stays queued and rides on a later message.)
    const q = nextQuestion(fresh);
    if (q) {
      await send('question', copy.appendQuestion(newThingLead(), q));
      q.status = 'asked';
      q.askedAt = now.toISOString();
      flags.lastQueuedQuestionDay = today;
      if (proactive) flags.lastProactiveDay = today;
    }
  }

  store.put(state);
  return sent;
}
