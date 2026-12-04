// Reactive rules (PLAN.md section 3.7): what happens right after new transactions land.
// Bank feeds and the scenario buttons call afterNewTxns; so does logging cash by text.
import type { Deps, OutboundKind, OutboundMessage, SendOptions, Txn } from '../types';
import * as copy from '../copy/messages';
import { newThingLead } from '../copy/afford';
import * as stsCopy from '../copy/safeToSpend';
import { overAlertCategoryLine } from '../copy/plan';
import { goalPlanOn, safeToSpendOn } from '../features';
import { goalAfterOver } from './goalPlan';
import { overLine as goalOverLine } from '../copy/goalPlan';
import { overWorthSaying } from './safeToSpend';
import { sentDay, tomorrowByBalance } from '../engine/balanceCap';
import { BY_BALANCE } from '../copy/balance';
import { nextQuestion } from '../engine/questions';
import { isQuietHours, toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { recomputePlan, refresh, releaseStaleQuestion } from './context';
import { promisedLater } from './promised';
import { maskUserId } from '../log';
import { deliveryNotSent, overAlertTemplate, payLandedTemplate, questionWaitingTemplate, renderTemplate, templateOpts } from '../transport/templates';
import { basketsOn, queueBasketQuestion } from './basketAsk';
import { categoryOverTargetFor, overAlertCategory } from './planTurn';
import { sendUrgent } from './urgent';
import { moneyInAlreadyTold, sendMoneyIn } from './moneyInNote';
import { wants } from './notifyPrefs';
import { isDormant } from '../lock/dormant';
import { hiddenFormText } from '../lock/hiddenForm';
import { heldOfKind, privateModeOn, privateProactive } from '../lock/privateMode';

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
  const send = async (kind: OutboundKind, text: string, opts?: SendOptions) => {
    let hold: (() => void) | undefined;
    if (isDormant(state, now)) { text = hiddenFormText(kind); opts = undefined; } // security S4.5 (DORMANT_GUARD=1 only): the hidden form
    else {
      // Security S4.4 (private mode only; otherwise null): the hidden form, the real message held for the person's next text.
      const hidden = privateProactive(state, now, kind, heldOfKind(kind, text), opts);
      if (hidden) { text = hidden.text; opts = hidden.opts; hold = hidden.hold; }
    }
    const m = opts ? await deps.send(userId, kind, text, opts) : await deps.send(userId, kind, text);
    if (hold && !deliveryNotSent(m)) hold();
    sent.push(m);
    return m;
  };
  /**
   * WhatsApp with the person's 24-hour window closed (task 8.1): only a template can go, at most one a day. A text with no template
   * (the queued question) is then not sent at all; it waits. Absent route (the simulator, tests): always free text, as before.
   */
  const windowClosed = deps.send.route?.(userId).via === 'template';
  const note = (why: string) => deps.log?.(`${maskUserId(userId)}: ${why}`);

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
  // (SAFE_TO_SPEND_ENABLED=1 only: a day over by pennies is not worth a text until more is spent, brain/safeToSpend.ts overWorthSaying.)
  // (NOTIFY_PREFS_ENABLED=1 only: not for someone who turned the over-the-day note off, brain/notifyPrefs.ts. Nothing is held for later.)
  if (!silent && opts.source !== 'cash' && wants(state, 'over') && txns.some((t) => t.amount < 0) && after.day.overToday && (!safeToSpendOn() || overWorthSaying(after.day))) {
    const firstToday = flags.overAlertDay !== today;
    const weekFlipped = after.day.overWeek && !before.day.overWeek && flags.overWeekAlertWeek !== after.plan.weekStart;
    // Once they've been told the week is over, more alerts that week only nag: stay quiet till Sunday's review.
    const weekAlreadyOver = before.day.overWeek && flags.overWeekAlertWeek === after.plan.weekStart;
    if ((firstToday && !weekAlreadyOver) || weekFlipped) {
      if (quiet) {
        flags.heldOverAlert = true; // the scheduler folds it into the 08:00 message
      } else if (windowClosed && promisedLater(state, now, after)) {
        // Outside the window the alert would take the day's one template from a promised message due later today: it waits for 08:00.
        flags.heldOverAlert = true;
        note('over alert held for 08:00: a promised message gets today\'s template');
      } else {
        // Task 12.2: with a saved budget by category on, the free text may name the category that tipped the day (planTurn.ts
        // overAlertCategory; the template is unchanged). No plan, or the flag unset: exactly the alert as before.
        const tipped = overAlertCategory(state, after, txns);
        // Owner, 3 Dec 2026 (SAFE_TO_SPEND_ENABLED=1 only; unset, the alert is exactly as before): the same figures in kinder words
        // (copy/safeToSpend.ts overAlert). The template is unchanged.
        // (Live, 3 Dec 2026: "left for the week" never more than the money in their current accounts. engine/balanceCap.ts sentDay.)
        const said = sentDay(state, after.day);
        const tomorrow = tomorrowByBalance(after.plan, after.day, said);
        // GOAL_PLAN_ENABLED=1 only (owner, 4 Dec 2026): what going over does to this week's goal money. Nothing while the week still
        // holds; once the week itself is over, what Sunday now pays in (engine/goals.ts settleGoals, the rule Sunday uses). Not when the
        // figures were lowered to the money they hold (the over figure said is then not the week's own).
        const goalMoney = goalPlanOn() && said.cap === undefined ? goalAfterOver(state.goals, after.day.overWeek ? -after.day.remainingWeek : 0) : undefined;
        const goalTail = goalMoney && goalMoney.total > 0
          ? goalOverLine({ ...(goalMoney.paid.length === 1 ? { name: goalMoney.paid[0].name } : {}), total: goalMoney.total, got: goalMoney.got, overWeek: after.day.overWeek })
          : undefined;
        const tails = [tipped ? overAlertCategoryLine(tipped) : undefined, goalTail].filter(Boolean).join('\n');
        const overText = `${safeToSpendOn()
          ? stsCopy.overAlert({ day: said.day, tomorrow, ...(tails ? { tail: tails } : {}) })
          : copy.overAlert({ day: said.day, tomorrow, ...(tipped ? { category: tipped } : {}) })}${said.cap !== undefined ? `\n${BY_BALANCE}` : ''}`;
        const m = await send('over_alert', overText, templateOpts(overAlertTemplate(said.day)));
        if (deliveryNotSent(m)) {
          // It certainly did not go (no window and no template, no SID, today's template used, refused): not marked as told, and kept
          // for the 08:00 message instead of lost. FAIL-SAFE: a timeout counts as sent (it may have gone), so it is never told twice.
          flags.heldOverAlert = true;
          note(`over alert not sent (${m.delivery?.status}): held for 08:00`);
        } else {
          flags.overAlertDay = today;
          if (safeToSpendOn()) flags.overAlertSpent = after.day.spentToday; // what today stood at when it was said (scheduler.ts eodExpected)
          if (after.day.overWeek) flags.overWeekAlertWeek = after.plan.weekStart;
          flags.heldOverAlert = false;
          delete flags.heldOverInfo; // a held alert's kept figures go with it
          overSent = true;
        }
      }
    }
  }

  // The daily rule (scheduler/proactive.ts): what lands from the bank feed is proactive, so these texts use the day's
  // one message, and wait for a promised message (trial, review, event, subscription reminder) due later that day
  // instead of using the day first. Texts the user's own message triggered (cash) are conversation, not proactive.
  const proactive = opts.source !== 'cash';
  const holdForPromised = proactive && promisedLater(state, now, after);

  // 2. Pay landed that is not what we planned on. When the day's one message has already gone (task 8.5 rework: a morning reminder with
  // nothing important in it uses the day at 08:30), the text is HELD, never dropped: it rides on the next allowed message, or on the next
  // morning's reminder (scheduler.ts heldPayParts, two days at most). It is removed only when it is sent, so it never goes twice.
  const dayUsed = proactive && flags.lastProactiveDay === today;
  if (!silent && !quiet && (proactive || flags.lastProactiveDay !== today) && !(flags.heldPay ?? []).some((h) => h.day === today)) {
    for (const t of txns) {
      if (t.amount <= 0) continue;
      const stream = after.analysis.incomes.find((s) => s.counted && s.txnIds.includes(t.id));
      const prior = stream ? priorIncomes.find((s) => s.key === stream.key) : undefined;
      if (!stream || !prior || prior.pattern === 'fixed' || prior.typicalAmount <= 0) continue;
      if (Math.abs(t.amount - prior.typicalAmount) / prior.typicalAmount <= INCOME_DIFFERENCE) continue;
      const change = recomputePlan(state, now);
      if (holdForPromised || dayUsed) {
        // Rides on the evening message (scheduler.ts), which also carries what is promised, or on the next allowed message when today's
        // has gone. The figures are kept and the text is made again when it goes, so it never states a stale amount.
        flags.heldPay = [...(flags.heldPay ?? []), {
          day: today, weekStart: after.plan.weekStart, label: stream.label, amount: t.amount, estimate: prior.typicalAmount, before: change.before,
        }].slice(-3);
      } else {
        const m = await send('income_landed', copy.incomeLanded({
          label: stream.label, amount: t.amount, estimate: prior.typicalAmount, before: change.before, after: change.after,
        }), templateOpts(payLandedTemplate({ label: stream.label, amount: t.amount, after: change.after })));
        if (deliveryNotSent(m)) {
          // It did not go: the day stays free, and the figures are held so it rides on the next message (two days at most, as above).
          flags.heldPay = [...(flags.heldPay ?? []), {
            day: today, weekStart: after.plan.weekStart, label: stream.label, amount: t.amount, estimate: prior.typicalAmount, before: change.before,
          }].slice(-3);
          note(`pay-landed text not sent (${m.delivery?.status}): held for the next message`);
        } else {
          flags.lastProactiveDay = today;
          moneyInAlreadyTold(state, t); // (NOTIFY_PREFS_ENABLED=1 only: the money-in note does not say this payment again)
        }
      }
      incomeSent = true;
      break;
    }
  }

  // NOTIFY_PREFS_ENABLED=1 and the person asked for it only: the money-in note, as its own message (brain/moneyInNote.ts). Before the
  // question below, so "£50 came in from Junaid Dikko." is read before "What is it?" about the same payment.
  if (!silent && opts.source !== 'cash') sent.push(...(await sendMoneyIn(deps, state, now)));

  // 3. Something new worth asking about: one question, one message. (A basket question, task 10.2, and a split_paid question, task 11.4,
  // are never sent on their own: they only ride a message going out anyway, so they are not one of these. A credit that may be a share
  // was already held and queued as its one question by brain/splitPaid.ts when the figures were worked out above.)
  const fresh = state.questions.filter((q) => q.status === 'queued' && !priorQuestionIds.has(q.id) && q.kind !== 'basket' && q.kind !== 'split_paid');
  if (fresh.length > 0) releaseStaleQuestion(state, now);
  // (NOTIFY_PREFS_ENABLED=1 only: not as its own message for someone who turned these questions off; it stays queued and rides a message that goes anyway.)
  if (!silent && !quiet && !overSent && !incomeSent && fresh.length > 0 && wants(state, 'ask')
    && flags.lastQueuedQuestionDay !== today && !state.questions.some((q) => q.status === 'asked')
    && !(proactive && (flags.lastProactiveDay === today || holdForPromised))) {
    // (When the day's message is used or a promised one is still to come, the question stays queued and rides on a later message.)
    const q = nextQuestion(fresh);
    if (q && windowClosed) {
      // A question is never a template: it stays queued and rides on a later message inside the window (or is asked when they text).
      // Owner, 3 Dec 2026: one nudge goes instead ("I have a quick question", with an "Ask me" button) when its template is approved
      // and the day's one template is still free; the tap opens the window and the question is asked then (brain/tapTurn.ts). Never
      // in private mode or to a dormant number. The question is NOT marked asked: nobody has seen it yet.
      const route = deps.send.route?.(userId);
      const nudge = privateModeOn(state) || isDormant(state, now) ? null : questionWaitingTemplate();
      if (nudge && route?.via === 'template' && !route.usedToday && route.ready(nudge.name)) {
        const m = await send('question', renderTemplate(nudge), { template: nudge });
        if (deliveryNotSent(m)) note(`question nudge not sent (${m.delivery?.status}): kept queued`);
        else {
          flags.questionNudgeAt = now.toISOString();
          flags.lastQueuedQuestionDay = today;
          if (proactive) flags.lastProactiveDay = today;
        }
      } else note('question kept queued: outside the 24-hour window');
    } else if (q) {
      const m = await send('question', copy.appendQuestion(newThingLead(), q));
      if (deliveryNotSent(m)) {
        // It did not go: the question stays queued (not "asked": nobody saw it), and neither the question's day nor the day's message is used.
        note(`question not sent (${m.delivery?.status}): kept queued`);
      } else {
        q.status = 'asked';
        q.askedAt = now.toISOString();
        flags.lastQueuedQuestionDay = today;
        if (proactive) flags.lastProactiveDay = today;
      }
    }
  }

  // 4. Task 10.2 (BASKETS_ENABLED): a new payment at a shop the person goes back to, when the habit matters to the week, queues ONE
  // basket question. Nothing is sent here, in or out of quiet hours: it rides the next message that goes anyway (scheduler.ts
  // withQuestion). Not for a cash log (conversation) or a silent landing (paused, or the ticker's first sight of old data).
  // Run 8, question 155: with a category plan in use (CATEGORY_PLAN_ENABLED=1), "its category is over target" is passed into habitMatters;
  // with none, categoryOverTargetFor is undefined and the question is decided exactly as before.
  if (!silent && opts.source !== 'cash' && basketsOn()) {
    const categoryOverTarget = categoryOverTargetFor(state, after);
    queueBasketQuestion(state, after, txns, now, categoryOverTarget ? { categoryOverTarget } : {});
  }

  // 5. Run 8 task 17.1 (URGENT_NOTES_ENABLED=1, with SPLIT_ENABLED=1): a credit just marked a share paid ("Max paid £30 for dinner.") or
  // just asked about ("Is this from Max?") goes now, as its own message, when the window, quiet hours and the day's cap of 3 allow
  // (brain/urgent.ts). Not for a silent landing or a cash log (the person's own turn; the next tick sends it). With the switch unset this sends nothing.
  if (!silent && opts.source !== 'cash') sent.push(...(await sendUrgent(deps, state, now)));

  store.put(state);
  return sent;
}
