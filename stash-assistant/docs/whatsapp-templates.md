# WhatsApp message templates for Stash (task 6.3, wired in task 8.1, final in task 8.8)

**Status: nothing here has been submitted to Meta or Twilio. The sender uses these templates outside the 24-hour window
(`src/transport/templates.ts`), but only once each one's approved Content SID is set (section 5); with no SID nothing is sent.**
There are **34 templates** (33 the sender uses, plus `waitlist_welcome` for the paid-waitlist welcome), each submitted in two languages
(`en_GB` and `en`): **68 submissions and 68 SIDs** (`.env.example` lists every one). 7 are MARKETING (their button opens the pay page) and
27 are UTILITY.
Written 10 Nov 2026 from what Stash sends (`src/types.ts` `OutboundKind`, `src/scheduler`, `src/brain`, `src/copy`); updated 11 Nov 2026
for tasks 8.1 (the window and the sender), 8.3 (founders), 8.5 (the important reminder) and 8.9 (the waitlist welcome), and made final in task 8.8. Run 7 (12 Nov 2026) adds three kinds that go only inside the window; their draft texts are in section 7 and are not templates. **This document and `src/transport/templates.ts` must agree**: `test/whatsappWindow.spec.ts` compares every kind's
template names, every body word for word, every category, every variable count and every env name.
Rules about WhatsApp itself come from memory of Meta's policy, not from a live check. Every rule marked
**[check]** must be checked against Meta's current policy before anything is submitted.

## 1. Why templates, and when they are needed

WhatsApp lets a business send any text it likes only inside the **24-hour customer-service window**: it opens when the person
sends Stash a message and closes 24 hours after their latest one. Outside the window the only thing Stash may send is an
**approved template** [check]. A person's reply to a template opens a new window.

Stash sends nothing to a number until that number has texted first (`transport/trust.ts`), so the sign-up messages
(`intro`, `link`, `welcome`, the first `question`) are always sent inside a fresh window. Everything below is about what Stash
starts by itself later: the daily and weekly texts, trial and billing notes, the bank re-link text. The one exception is the
waitlist welcome (`waitlist_welcome`, last template below): before the beta opens Stash texts each paid-waitlist buyer once, first,
so on WhatsApp it can only go as a template (`npm run waitlist:welcome`, no account involved).

## 2. Rules this document follows

All **[check]**: confirm each against Meta's current policy and the current Twilio Content API docs before submitting.

- **Categories.** `UTILITY` = about a person's own account, subscription, payment or a service they asked for, and nothing
  promotional. `MARKETING` = anything that promotes or encourages buying or using more. `AUTHENTICATION` is not needed.
  Meta may change a template's category after submission, and a template that mixes in promotion is treated as marketing.
- **Names.** Lower case letters, numbers and underscores only. Every name here starts `stash_`.
- **Language.** Two sets with the same words: `en_GB`, and `en` for Nigerian numbers (`+234`, `EN_PREFIXES`). Amounts arrive already
  written as £ or ₦ in the variables. Each template is submitted twice, once per language, and each copy gets its own SID (section 5).
- **Variables.** `{{1}}`, `{{2}}` in order; a URL button's variable takes the next number after the body's. A body may not start or end with a variable. Each variable needs an example. A value
  may not contain a new line, a tab or four spaces in a row, so lists are written on one line. Keep plenty of fixed words around
  the variables (a template that is mostly variables is rejected).
- **Size.** Body up to 1,024 characters, footer up to 60 and with no variable, button text up to 25.
- **Quick replies.** A quick-reply button's words are at most 20 characters (Twilio `twilio/quick-reply`, checked 3 Dec 2026) and take
  no variable. A tap arrives as an ordinary message from the person with those words.
- **Buttons.** A URL button may carry one variable, at the end of the address (`https://<stash domain>/pay/{{3}}`), so a private
  token never sits in the body. No URL shorteners. Up to two call-to-action buttons, or up to three quick replies.
- **Consent and opt-out.** Stash has the person's opt-in (the box ticked at sign-up and their own first text). STOP already ends
  everything (`brain/stop.ts`), so every template ends with the footer **`Text STOP to stop these messages`**. Meta may not
  require this on utility templates; it is kept because it is what Stash promises and UK marketing rules (PECR) need it on
  marketing messages.
- **Price.** Charged per delivered template message since 1 July 2025, by category and destination country; a utility template sent
  inside an open window is free. Marketing costs the most. Check the current UK and Nigeria rates.
- **Quality.** Many blocks or reports pause a template. Marketing templates may also be limited per person.

## 3. Which kinds go outside the window (the table the tests read)

One row per `OutboundKind`, the same as `KIND_RULES` in `src/transport/templates.ts`. `test/onboardingTrim.spec.ts` fails when a kind in
`src/types.ts` has no row here, and `test/whatsappWindow.spec.ts` fails when a row's templates differ from the code's. "Only inside the
24-hour window" means: when the window is closed the message is **not sent** (recorded as `no_window`); whatever it carried stays owed or
waits until the person next texts.

| Kind | Template(s) | Outside the window |
|---|---|---|
| `welcome` | none | Only inside the 24-hour window (held until the person's first text, which opens it) |
| `question` | `stash_question_waiting` (a nudge, never the question itself) | Owner, 3 Dec 2026. The question itself is only ever asked inside the 24-hour window. Outside it one nudge goes ("I have a quick question", with an **Ask me** button) when the day's one template is still free; the tap, or their next text, opens the window and the question is asked then (`brain/tapTurn.ts`). No approved SID, private mode, or today's template used: it waits for their next text, as before |
| `answer_ack` | none | Only inside the 24-hour window (a reply to their answer) |
| `daily_reminder` | `stash_daily_morning`, `stash_daily_morning_why`, `stash_over_week`, `stash_over_today`, `stash_over_yesterday`, `stash_over_on_day`, `stash_hidden_morning` in private mode (S4.4) | Template (they asked for it with "daily on"); when it is important (task 8.5, `reminderImportance`) the one that says why first (`stash_daily_morning_why`); with an over-alert held, the alert's own template instead (the alert is cleared only when it really went); it never takes the day's template from a promised message due later that day, and it is never a second template that day, important or not |
| `over_alert` | `stash_over_today`, `stash_over_week`, `stash_over_yesterday`, `stash_over_on_day`, `stash_hidden_update` in private mode (S4.4) | Template (after a bank feed, `brain/events.ts`, or the 08:00 held alert). Not when a promised message is due later that day: then it is held. One that cannot go is not marked told: it stays held, with its own figures, and is tried each morning for two days (`HELD_OVER_DAYS`); after a day it names the day (`stash_over_on_day`) |
| `eod_rebalance` | `stash_evening_new_daily`, `stash_evening_week_left`, `stash_evening_week_over`, `stash_hidden_evening` in private mode (S4.4) | Template |
| `weekly_review` | `stash_weekly_recap`, `stash_weekly_recap_late`, `stash_hidden_weekly` in private mode (S4.4) | Template with the headline and next week; the full review (category, bills, goals, leftover offer) waits and goes inside the window after their reply |
| `goal_confirm` | none | Only inside the 24-hour window (answers their own goal text) |
| `goal_update` | none | Only inside the 24-hour window |
| `bill_heads_up` | `stash_bill_heads_up`, `stash_hidden_update` in private mode (S4.4) | Template (one bill: the lead) |
| `income_landed` | `stash_pay_landed`, `stash_hidden_update` in private mode (S4.4) | Template (after a bank feed, or held for the evening message). One that cannot go does not use the day and is held for the next message (two days at most) |
| `reply` | `stash_bank_relinked` for the one text sent after the bank page; `stash_booked_payment_due` for a booked payment at its time; every other `reply` is an answer | Template for the re-link confirmation (`bank/sync.ts`) and for a booked payment whose time comes outside the window (`brain/sendLater.ts`, owner 3 Dec 2026: the link follows their **Send the link** tap); all other replies only inside the window |
| `system` | none | Only inside the 24-hour window (paused notices answer a text) |
| `intro` | none | Only inside the 24-hour window (held until their first text) |
| `link` | `stash_bank_link_ended`, `stash_bank_link_upgrade` for the re-link text, `stash_hidden_update` in private mode (S4.4) | Template for the re-link text; the sign-up link and "fresh link" texts are only inside the window |
| `bank_linked` | none | Only inside the 24-hour window (the bank page opens from a link sent in reply to their text, and the link lives 24 hours) |
| `digest` | none | Only inside the 24-hour window (same) |
| `budget` | none | Only inside the 24-hour window (same: part of the linking chat) |
| `subscriptions` | none | Only inside the 24-hour window (same) |
| `sub_reminder` | `stash_subscription_reminder`, `stash_hidden_update` in private mode (S4.4) | Template (one day's subscriptions; reminders for today and tomorrow together wait for the window) |
| `trial` | `stash_trial_ends_tomorrow`, `stash_trial_ends_tomorrow_link_sent`, `stash_trial_pay_link`, `stash_trial_ended_link`, `stash_payment_check`, `stash_trial_price_pending`, `stash_paid_thanks`, `stash_founder_ends_tomorrow`, `stash_founder_pay_link`, `stash_founder_ended_link`, `stash_hidden_update` in private mode (S4.4) | Template for every free-week and founder free-period note the scheduler sends, and for the thanks after a payment on the web page (`brain/trial.ts markPaid`, `paidThanksTemplate`) |
| `billing` | `stash_payment_failed`, `stash_subscription_ended`, `stash_refund_ended`, `stash_refund_ended_no_restart`, `stash_hidden_update` in private mode (S4.4) | Template for the notes Stash sends by itself (a refund with no restart allowed has no pay button); the answers to CANCEL and BILLING are only inside the window |
| `event_eve` | `stash_plan_tomorrow`, `stash_plan_today`, `stash_hidden_update` in private mode (S4.4) | Template with the figures only (a plan's name can come from a model, so it is never a variable); no figures, no template |
| `optout` | none | Only inside the 24-hour window (every one answers a STOP, START, HELP or DELETE text) |
| `basket_ask` | none | Only inside the 24-hour window (run 7, not sent by anything yet: the basket question rides a reply or that day's message) |
| `split_nudge` | none | Only inside the 24-hour window (run 7, not sent by anything yet: a "has Jay paid?" nudge rides a message under the daily rules) |
| `plan_suggest` | none | Only inside the 24-hour window (run 7, not sent by anything yet: the Sunday review's one prompt, which waits with the full review) |
| `split_paid` | `stash_split_paid`, `stash_hidden_update` in private mode (S4.4) | Run 8, task 17.1, `URGENT_NOTES_ENABLED=1` only: "Max paid £30 for dinner." as its own message (`src/brain/urgent.ts`). Outside the window only as this template; with no SID (or today's template gone) it waits and goes first thing the next time the window opens. Never dropped; at most 3 urgent notes a person a day |
| `split_check` | `stash_split_check`, `stash_hidden_update` in private mode (S4.4) | Run 8, task 17.1, `URGENT_NOTES_ENABLED=1` only: "£30 came in from A SMITH. Is this from Max? I'll mark it paid." as its own message, one at a time. Same rules as `split_paid`; a yes or no is read for 24 hours or until Stash's next question |
| `owe_reminder` | `stash_owe_reminder`, `stash_hidden_update` in private mode (S4.4) | Run 8, tasks 17.1 / 17.3: the reminder for money the person owes ("I owe Jay £20"). Same rules as `split_paid`; task 17.3 sends it |
| `large_payment` | `stash_large_payment`, `stash_hidden_update` in private mode (S4.4) | Run 9, task 23.1, `LARGE_PAYMENT_ENABLED=1` only: the big payment note ("£240 went to Currys today. That leaves you £31 for today."). The day's one message (a part, `scheduler.ts largePart`), or with `URGENT_NOTES_ENABLED=1` its own message at once (same rules as `split_paid`). Outside the window only as this template, carrying the largest payment; with no SID it waits for the window |
| `money_in` | `stash_money_in`; private mode: `stash_hidden_update` | Owner request, 3 Dec 2026, `NOTIFY_PREFS_ENABLED=1` and only for someone who asked for it ("text me when money comes in"): "£50 came in from Junaid Dikko." as its own message (`src/brain/moneyInNote.ts`). Outside the 24-hour window it goes as its template ("Money in: £50 from Junaid Dikko."), which is outside the one-a-day limit; with no approved SID the note is not tried and the payment stays waiting for their next text |
| `noticed` | `stash_habits_update` (a nudge, never the update itself); `stash_hidden_update` listed as the private-mode fail-safe | Owner request, 5 Dec 2026, `NOTICING_ENABLED=1` only: the week's habit update ("Something I've noticed: you eat out about every 2 weeks, around £35 a time.", and how each habit they want to change went; `src/brain/noticingTurn.ts noticedDue`). About once a week, Wednesday to Saturday, as a part of the day's one message (`scheduler.ts noticedParts`). Owner, 6 Dec 2026: outside the window one nudge goes ("your weekly update is ready", with a **My habits** button) when the day's one template is still free and no earlier nudge is still waiting for a tap; the tap, or their next "my habits", opens the window and the update follows in full. No approved SID or today's template used: it tries again the next day. Never in private mode (nothing about habits is sent by itself there) |

## 4. The templates

Each one is filled by a builder in `src/transport/templates.ts` from engine figures (amounts in minor units written with the same
`money` / `billAmount` / `dueWhen` functions as the free text, the person's own name as stored, a label the engine read from the bank, or
a token). No model writes any of it. Two languages, `en_GB` and `en`, the same words; footer `Text STOP to stop these messages` on all of them.
**Variables** lists the body's; a URL button's variable is the next number and is the person's token.

### Daily and weekly

#### stash_weekly_recap
- **Category:** UTILITY. A summary of the person's own week of spending, which they signed up for. No offer in it.
- **Body:** `Your week with Stash: {{1}} spent of {{2}}. Next week you can spend {{3}}, about {{4}} a day. Tap the button for the full recap.` (revision 2, 3 Dec 2026: submitted as `stash_weekly_recap_v2`; the approved first wording ended "Reply to this message for the full recap." and keeps going until the new SID is set)
- **Quick reply:** `Full recap`. The tap is a text from the person, so the window opens and the full review goes at once (`brain/tapTurn.ts`); any other reply still brings it at the next allowed time.
- **Variables:** 1 spent this week, e.g. `£198`; 2 this week's amount, e.g. `£230`; 3 next week's amount, e.g. `£230`; 4 about a day next week, e.g. `£32`
- **Env:** `WA_TEMPLATE_WEEKLY_RECAP_EN_GB`, `WA_TEMPLATE_WEEKLY_RECAP_EN`
- **Sent by:** `scheduler/scheduler.ts weeklyReviewParts` (Sunday 18:00), built by `weeklyRecapTemplate(review)` with the same rounding as `copy.weeklyReview`. The full review (category line, bills, goals, the leftover offer "Move the £32 into Holiday? 1 Yes 2 Keep it") is kept (`flags.heldReview`, `templated`) and goes as free text at the next allowed time inside the window, after their reply. It is never sent as a second template. No template when the week's amount or next week's is £0.

#### stash_weekly_recap_late
- **Category:** UTILITY, same as above, for a review that could not go on Sunday (kept for two days).
- **Body:** `Last week with Stash: {{1}} spent of {{2}}. This week you can spend {{3}}, about {{4}} a day. Tap the button for the full recap.` (revision 2, 3 Dec 2026: submitted as `stash_weekly_recap_late_v2`)
- **Quick reply:** `Full recap`.
- **Variables:** 1 spent last week, e.g. `£198`; 2 last week's amount, e.g. `£230`; 3 this week's amount, e.g. `£230`; 4 about a day this week, e.g. `£32`
- **Env:** `WA_TEMPLATE_WEEKLY_RECAP_LATE_EN_GB`, `WA_TEMPLATE_WEEKLY_RECAP_LATE_EN`
- **Sent by:** `heldReviewPart`, `weeklyRecapTemplate(review, true)`.

#### stash_daily_morning
- **Category:** UTILITY. The morning figure they switched on with "daily on".
- **Body:** `Morning {{1}} ☀️ You've got {{2}} to spend today, and {{3}} left this week.`
- **Variables:** 1 their name as stored, e.g. `Sam`; 2 left to spend today, e.g. `£33`; 3 left this week, e.g. `£168`
- **Env:** `WA_TEMPLATE_DAILY_MORNING_EN_GB`, `WA_TEMPLATE_DAILY_MORNING_EN`
- **Sent by:** `dailyReminder` (08:30), `dailyMorningTemplate(name, day)`. When the week is already over the template is `stash_over_week` instead. Outside the window it does not go when a promised message (the review, a free-week note, a plan) is due later that day: that one gets the day's template.

#### stash_daily_morning_why
- **Category:** UTILITY. The same morning figure on a day when something important is in it (task 8.5): the second variable says why, first.
- **Body:** `Morning {{1}} ☀️ {{2}} You've got {{3}} to spend today, and {{4}} left this week.`
- **Variables:** 1 their name as stored, e.g. `Sam`; 2 why this morning matters, one sentence from a fixed set of wordings (`reminderWhy` in `src/copy/messages.ts`, template words), e.g. `Rent £850 goes out tomorrow.`, `Heads up, this week's money is nearly used up.`, `£200 came in from J SMITH, and I haven't counted it yet.`, `Your free week ends tomorrow.` or `You've got a plan on today.` (a plan's own label never goes in, as it can come from a model); 3 left to spend today, e.g. `£33`; 4 left this week, e.g. `£168`
- **Env:** `WA_TEMPLATE_DAILY_MORNING_WHY_EN_GB`, `WA_TEMPLATE_DAILY_MORNING_WHY_EN`
- **Sent by:** `dailyReminder` (08:30), `dailyMorningTemplate(name, day, why)` when `reminderImportance` gives a reason other than the week
  being over (then it is `stash_over_week`, whose first sentence already says it). **[check]** a variable that is a whole sentence may be
  refused by Meta; if it is, the fallback is one template per reason (owner question 5).

#### stash_over_today
- **Category:** UTILITY. An alert about the person's own spending that they asked Stash to watch.
- **Body:** `Heads up: today's {{1}} is {{2}} over your {{3}} for today. You've got {{4}} left for the week.`
- **Submitted as:** the name with `_v2` (second wording, 24 Nov 2026: "No stress" removed). The env var names are unchanged.
- **Variables:** 1 spent today, e.g. `£53`; 2 over, e.g. `£15`; 3 today's amount, e.g. `£38`; 4 left for the week, e.g. `£179`
- **Env:** `WA_TEMPLATE_OVER_TODAY_EN_GB`, `WA_TEMPLATE_OVER_TODAY_EN`
- **Sent by:** `brain/events.ts afterNewTxns` and `heldOver` (08:00), via `overAlertTemplate(day)`.

#### stash_over_week
- **Category:** UTILITY.
- **Body:** `You've gone {{1}} past this week's {{2}}. Next week starts fresh on Monday.`
- **Submitted as:** the name with `_v2` (second wording, 24 Nov 2026: "No stress" removed). The env var names are unchanged.
- **Variables:** 1 past the week, e.g. `£12`; 2 this week's amount, e.g. `£230`
- **Env:** `WA_TEMPLATE_OVER_WEEK_EN_GB`, `WA_TEMPLATE_OVER_WEEK_EN`
- **Sent by:** `overAlertTemplate` / `dailyMorningTemplate` when the week is over.

#### stash_over_on_day
- **Category:** UTILITY. A held over-alert that could not go the next morning (the window was closed with no template, or the day's template had gone): told up to two days after, naming the day.
- **Body:** `Heads up: on {{1}} you spent {{2}}, {{3}} over your {{4}} for that day. Your amounts already take it into account.`
- **Submitted as:** the name with `_v2` (second wording, 24 Nov 2026: "No stress" removed). The env var names are unchanged.
- **Variables:** 1 the day it happened, e.g. `Wed 11 Nov`; 2 spent that day, e.g. `£60`; 3 over, e.g. `£28`; 4 that day's amount, e.g. `£32`
- **Env:** `WA_TEMPLATE_OVER_ON_DAY_EN_GB`, `WA_TEMPLATE_OVER_ON_DAY_EN`
- **Sent by:** `scheduler.ts tellHeldOver` / the 08:30 reminder, `overOnDayTemplate(day, spent, allowance)` from the alert's kept figures (`flags.heldOverInfo`). Inside the window the same words go as free text.

#### stash_over_yesterday
- **Category:** UTILITY. The over-alert held back overnight (quiet hours 21:30 to 08:00).
- **Body:** `Morning {{1}} ☀️ Yesterday you spent {{2}}, {{3}} over your {{4}}. Today's amount already takes it into account.`
- **Submitted as:** the name with `_v2` (second wording, 24 Nov 2026: "No stress" removed). The env var names are unchanged.
- **Variables:** 1 their name as stored, e.g. `Sam`; 2 spent yesterday, e.g. `£53`; 3 over, e.g. `£15`; 4 yesterday's amount, e.g. `£38`
- **Env:** `WA_TEMPLATE_OVER_YESTERDAY_EN_GB`, `WA_TEMPLATE_OVER_YESTERDAY_EN`
- **Sent by:** `heldOver` (08:00), `overYesterdayTemplate(name, spent, allowance)`.

#### stash_evening_new_daily
- **Category:** UTILITY.
- **Body:** `Today: {{1}} spent. Your new daily amount is {{2}} {{3}}. Reply any time to see where you stand.`
- **Variables:** 1 spent today, e.g. `£47`; 2 the new daily amount, e.g. `£30`; 3 for tomorrow / for the next N days, e.g. `for the next 6 days`
- **Env:** `WA_TEMPLATE_EVENING_NEW_DAILY_EN_GB`, `WA_TEMPLATE_EVENING_NEW_DAILY_EN`
- **Sent by:** `endOfDay` (20:30), `eveningTemplate`, the same branches as `copy.eodRebalance`.

#### stash_evening_week_left
- **Category:** UTILITY.
- **Body:** `Today: {{1}} spent. You've got {{2}} left of this week's amount. Next week starts fresh on Monday.`
- **Variables:** 1 spent today, e.g. `£47`; 2 left this week, e.g. `£0`
- **Env:** `WA_TEMPLATE_EVENING_WEEK_LEFT_EN_GB`, `WA_TEMPLATE_EVENING_WEEK_LEFT_EN`
- **Sent by:** `eveningTemplate` ("That's all of this week's amount" and "That's your week done" forms).

#### stash_evening_week_over
- **Category:** UTILITY.
- **Body:** `Today: {{1}} spent. You're {{2}} past this week's amount. Next week starts fresh on Monday.`
- **Variables:** 1 spent today, e.g. `£47`; 2 past the week, e.g. `£12`
- **Env:** `WA_TEMPLATE_EVENING_WEEK_OVER_EN_GB`, `WA_TEMPLATE_EVENING_WEEK_OVER_EN`
- **Sent by:** `eveningTemplate` (over-week form).

#### stash_bill_heads_up
- **Category:** UTILITY. About the person's own bill.
- **Body:** `Heads up: {{1}} {{2}} goes out {{3}}. It's already set aside, nothing to do.`
- **Variables:** 1 the bill as the bank shows it, e.g. `Rent`; 2 amount, e.g. `£850`; 3 today / tomorrow / on Mon 1 Dec, e.g. `tomorrow`
- **Env:** `WA_TEMPLATE_BILL_HEADS_UP_EN_GB`, `WA_TEMPLATE_BILL_HEADS_UP_EN`
- **Sent by:** `headsUpParts`, `billHeadsUpTemplate`. One bill per template (the lead); the others wait or drop as they would for room.

#### stash_pay_landed
- **Category:** UTILITY. A payment landing in their own account.
- **Body:** `Good news: your {{1}} just landed in your bank account, {{2}} in total. Your spending amount for this week is now {{3}}. Reply if you want the details.`
- **Variables:** 1 the pay as the bank shows it, e.g. `Deliveroo pay`; 2 amount, e.g. `£240`; 3 this week's amount now, e.g. `£247`
- **Env:** `WA_TEMPLATE_PAY_LANDED_EN_GB`, `WA_TEMPLATE_PAY_LANDED_EN`
- **Sent by:** `brain/events.ts afterNewTxns` and `heldPayParts` (held for the evening message), `payLandedTemplate`. The "less or more than usual" wording is left out; it can follow in the reply.

#### stash_subscription_reminder
- **Category:** UTILITY. A reminder the person said yes to ("Want a reminder the day before each one?").
- **Body:** `Heads up, these regular payments are coming out of your account {{1}}: {{2}}. Reply here if you have any questions about them.`
- **Variables:** 1 today / tomorrow, e.g. `tomorrow`; 2 one line: each subscription and its amount, e.g. `Netflix £12.99, Spotify £10.99`
- **Env:** `WA_TEMPLATE_SUBSCRIPTION_REMINDER_EN_GB`, `WA_TEMPLATE_SUBSCRIPTION_REMINDER_EN`
- **Sent by:** `subReminderPart`, `subReminderTemplate(items, when)` (the bullets become one line). Reminders for today and tomorrow at once have no template and wait (they stay owed).

#### stash_plan_tomorrow
- **Category:** UTILITY. A text the person was promised when they told Stash about a plan ("I'll text you tonight with what you can spend on it"). The plan's name is NOT a variable: it can come from a model.
- **Body:** `Your plan for tomorrow 🎉 Your usual day is {{1}}, and as a one-off you could go up to {{2}}. Enjoy it.`
- **Variables:** 1 a usual day, e.g. `£32`; 2 the most the day can take, e.g. `£60`
- **Env:** `WA_TEMPLATE_PLAN_TOMORROW_EN_GB`, `WA_TEMPLATE_PLAN_TOMORROW_EN`
- **Sent by:** `eventParts`, `planTemplate(room, 'tomorrow')`. No figures (the week's money is used up), no template: the text waits for the window.

#### stash_plan_today
- **Category:** UTILITY.
- **Body:** `Have a good one today 🎉 You've got {{1}} for today, and as a one-off up to {{2}}. Enjoy it.`
- **Variables:** 1 a usual day, e.g. `£32`; 2 the most the day can take, e.g. `£60`
- **Env:** `WA_TEMPLATE_PLAN_TODAY_EN_GB`, `WA_TEMPLATE_PLAN_TODAY_EN`
- **Sent by:** `eventParts`, `planTemplate(room, 'today')`.

### Trial and payment

#### stash_trial_ends_tomorrow
- **Category:** UTILITY. A subscription-status notice with the price and how to cancel; no offer or discount.
- **Body:** `Your free week ends tomorrow. If Stash is helping, it's {{1}} after that and you can cancel anytime. I'll send the link tomorrow.`
- **Variables:** 1 the price line, e.g. `£4.99 a month`
- **Env:** `WA_TEMPLATE_TRIAL_ENDS_TOMORROW_EN_GB`, `WA_TEMPLATE_TRIAL_ENDS_TOMORROW_EN`
- **Sent by:** `trialPart` for `brain/trial.ts trialDue` step `notice`, `trialTemplate`.

#### stash_trial_ends_tomorrow_link_sent
- **Category:** UTILITY.
- **Body:** `Your free week ends tomorrow. If Stash is helping, it's {{1}} after that and you can cancel anytime. Use the link I sent on Sunday to keep it.`
- **Variables:** 1 the price line, e.g. `£4.99 a month`
- **Env:** `WA_TEMPLATE_TRIAL_ENDS_TOMORROW_LINK_SENT_EN_GB`, `WA_TEMPLATE_TRIAL_ENDS_TOMORROW_LINK_SENT_EN`
- **Sent by:** `trialTemplate`, step `notice` after the pay link went.

#### stash_trial_pay_link
- **Category:** MARKETING. It asks the person to start paying (a pay-link template: `PAY_LINK_CATEGORY`). **Owner question 2.**
- **Body:** `Your free week ends {{1}}. Keep Stash for {{2}}. Cancel anytime.`
- **Variables:** 1 today / tomorrow / on Sat 14 Nov, e.g. `tomorrow`; 2 the price line, e.g. `£4.99 a month`
- **Buttons:** URL `Keep Stash` -> `https://<stash domain>/pay/{{3}}`, {{3}} = the person's token.
- **Env:** `WA_TEMPLATE_TRIAL_PAY_LINK_EN_GB`, `WA_TEMPLATE_TRIAL_PAY_LINK_EN`
- **Sent by:** `trialTemplate`, step `link` (the first Sunday inside the trial, or the last day).

#### stash_trial_ended_link
- **Category:** MARKETING. Pay link (`PAY_LINK_CATEGORY`).
- **Body:** `Your free week has ended. Keep Stash for {{1}}. Cancel anytime. Reply HELP if it isn't working.`
- **Variables:** 1 the price line, e.g. `£4.99 a month`
- **Buttons:** URL `Keep Stash` -> `https://<stash domain>/pay/{{2}}`, {{2}} = the person's token.
- **Env:** `WA_TEMPLATE_TRIAL_ENDED_LINK_EN_GB`, `WA_TEMPLATE_TRIAL_ENDED_LINK_EN`
- **Sent by:** `trialTemplate`, step `link_late`. After a trial has ended, texts from the person are answered by `trialReply` inside the window; only the nudge needs a template.

#### stash_founder_ends_tomorrow
- **Category:** UTILITY. A founder's free period is about to end; the price and how to cancel, no offer. Never says "free week".
- **Body:** `Your free period as a Stash founder ends tomorrow, {{1}}. If Stash is helping, it's {{2}} after that and you can cancel anytime. I'll send the link tomorrow.`
- **Variables:** 1 their last free day, e.g. `Thu 15 Apr`; 2 the price line, e.g. `£4.99 a month`
- **Env:** `WA_TEMPLATE_FOUNDER_ENDS_TOMORROW_EN_GB`, `WA_TEMPLATE_FOUNDER_ENDS_TOMORROW_EN`
- **Sent by:** `trialPart` for a founder (`brain/trial.ts founderClock`), step `notice`; builder `founderEndsTomorrowTemplate({ endDay, price })`.

#### stash_founder_pay_link
- **Category:** MARKETING. Its button opens the pay page (`PAY_LINK_CATEGORY`).
- **Body:** `Your free period as a Stash founder ends today, {{1}}. Keep Stash for {{2}}. Cancel anytime.`
- **Variables:** 1 their last free day, e.g. `Thu 15 Apr`; 2 the price line, e.g. `£4.99 a month`
- **Buttons:** URL `Keep Stash` -> `https://<stash domain>/pay/{{3}}`, {{3}} = the person's token.
- **Env:** `WA_TEMPLATE_FOUNDER_PAY_LINK_EN_GB`, `WA_TEMPLATE_FOUNDER_PAY_LINK_EN`
- **Sent by:** founder step `link` (their last free day only, never earlier); builder `founderPayLinkTemplate({ endDay, price, payToken })`.

#### stash_founder_ended_link
- **Category:** MARKETING. Its button opens the pay page (`PAY_LINK_CATEGORY`).
- **Body:** `Your free period as a Stash founder has ended. Keep Stash for {{1}}. Cancel anytime. Reply HELP if it isn't working.`
- **Variables:** 1 the price line, e.g. `£4.99 a month`
- **Buttons:** URL `Keep Stash` -> `https://<stash domain>/pay/{{2}}`, {{2}} = the person's token.
- **Env:** `WA_TEMPLATE_FOUNDER_ENDED_LINK_EN_GB`, `WA_TEMPLATE_FOUNDER_ENDED_LINK_EN`
- **Sent by:** founder step `link_late` (the follow-up when the last day's link never went); builder `founderEndedLinkTemplate({ price, payToken })`. The founder follow-up after a link (step `follow_up`) is `stash_payment_check`, which names no free period.

#### stash_payment_check
- **Category:** MARKETING. Its button opens the pay page (`PAY_LINK_CATEGORY`), although it only asks whether a payment worked.
- **Body:** `Just checking: did the payment go through OK? If something went wrong, tap the button to try again. Reply HELP if it isn't working.`
- **Variables:** none in the body.
- **Buttons:** URL `Try again` -> `https://<stash domain>/pay/{{1}}`, {{1}} = the person's token.
- **Env:** `WA_TEMPLATE_PAYMENT_CHECK_EN_GB`, `WA_TEMPLATE_PAYMENT_CHECK_EN`
- **Sent by:** `trialTemplate`, step `follow_up` (a template is never glued to a question, so the "plain" form is not needed).

#### stash_trial_price_pending
- **Category:** UTILITY. Only for a country with no price yet (Nigeria until `PRICE_NG_MONTHLY` is set); there is no link.
- **Body:** `Your free week is nearly over, and the price for Nigeria is coming soon. You can keep using Stash for now.`
- **Variables:** none in the body.
- **Env:** `WA_TEMPLATE_TRIAL_PRICE_PENDING_EN_GB`, `WA_TEMPLATE_TRIAL_PRICE_PENDING_EN`
- **Sent by:** `trialTemplate` with no price.

#### stash_paid_thanks
- **Category:** UTILITY. A payment confirmation. It is sent after the person pays on the web page, which can be days after their last text.
- **Body:** `Thanks, you're all set. Stash is {{1}} and you can cancel anytime.`
- **Variables:** 1 the price line, e.g. `£4.99 a month`
- **Env:** `WA_TEMPLATE_PAID_THANKS_EN_GB`, `WA_TEMPLATE_PAID_THANKS_EN`
- **Sent by:** `brain/trial.ts markPaid`; builder `paidThanksTemplate(price)`. It goes after a payment on the web page, which can be days after their last text.

#### stash_payment_failed
- **Category:** UTILITY (its button opens the billing portal, not the pay page).
- **Body:** `Your Stash payment didn't go through. Update it with the button below and you'll keep your updates.`
- **Variables:** none in the body.
- **Buttons:** URL `Update payment` -> `https://<stash domain>/billing/{{1}}`, {{1}} = the person's token.
- **Env:** `WA_TEMPLATE_PAYMENT_FAILED_EN_GB`, `WA_TEMPLATE_PAYMENT_FAILED_EN`
- **Sent by:** `billingPart` (`billing/notes.ts billingDue`, `past_due`), `billingTemplate`.

#### stash_subscription_ended
- **Category:** MARKETING. Its button opens the pay page (`PAY_LINK_CATEGORY`).
- **Body:** `Your Stash subscription has ended, so I've stopped your updates. To restart it ({{1}}), use the button below.`
- **Variables:** 1 the price line, e.g. `£4.99 a month`
- **Buttons:** URL `Restart Stash` -> `https://<stash domain>/pay/{{2}}`, {{2}} = the person's token.
- **Env:** `WA_TEMPLATE_SUBSCRIPTION_ENDED_EN_GB`, `WA_TEMPLATE_SUBSCRIPTION_ENDED_EN`
- **Sent by:** `billingPart` (`ended`), `billingTemplate`.

#### stash_refund_ended
- **Category:** MARKETING. Its button opens the pay page (`PAY_LINK_CATEGORY`).
- **Body:** `Your payment was refunded, so I've stopped your updates. To restart Stash, use the button below.`
- **Variables:** none in the body.
- **Buttons:** URL `Restart Stash` -> `https://<stash domain>/pay/{{1}}`, {{1}} = the person's token.
- **Env:** `WA_TEMPLATE_REFUND_ENDED_EN_GB`, `WA_TEMPLATE_REFUND_ENDED_EN`
- **Sent by:** `billingPart` (`ended`, refunded, `restartAllowed(sub)` true), `refundEndedTemplate({ restartAllowed: true, payToken })`.

#### stash_refund_ended_no_restart
- **Category:** UTILITY. No button: the refunded subscription is not yet cancelled at Stripe, so no restart link may go (a second live subscription must never start).
- **Body:** `Your payment was refunded, so I've stopped your updates. To restart Stash, email support@stashai.co.uk.`
- **Variables:** none in the body.
- **Env:** `WA_TEMPLATE_REFUND_ENDED_NO_RESTART_EN_GB`, `WA_TEMPLATE_REFUND_ENDED_NO_RESTART_EN`
- **Sent by:** `billingPart` (`billing/notes.ts billingDue`, refunded, `restartAllowed(sub)` false); builder `refundEndedTemplate({ restartAllowed: false, payToken })`.

### Bank link

#### stash_bank_link_ended
- **Category:** UTILITY. About the person's own bank connection.
- **Body:** `Your bank link has ended, so I can't see your new spending. Linking it again takes a minute. Use the button below.`
- **Variables:** none in the body.
- **Buttons:** URL `Link my bank` -> `https://<stash domain>/link/{{1}}`, {{1}} = the person's token.
- **Env:** `WA_TEMPLATE_BANK_LINK_ENDED_EN_GB`, `WA_TEMPLATE_BANK_LINK_ENDED_EN`
- **Sent by:** `relinkPart`, `relinkTemplate` (the relink token, lives 7 days).

#### stash_bank_link_upgrade
- **Category:** UTILITY.
- **Body:** `To keep your spending up to date every day, I need you to link your bank once more. It takes a minute. Use the button below.`
- **Variables:** none in the body.
- **Buttons:** URL `Link my bank` -> `https://<stash domain>/link/{{1}}`, {{1}} = the person's token.
- **Env:** `WA_TEMPLATE_BANK_LINK_UPGRADE_EN_GB`, `WA_TEMPLATE_BANK_LINK_UPGRADE_EN`
- **Sent by:** `relinkPart`, `relinkTemplate` with reason `upgrade`.

#### stash_bank_relinked
- **Category:** UTILITY. Sent when the person finishes the bank page, which they do after tapping the button, so possibly without having texted.
- **Body:** `You're linked again. I'm reading your latest spending now.`
- **Variables:** none in the body.
- **Env:** `WA_TEMPLATE_BANK_RELINKED_EN_GB`, `WA_TEMPLATE_BANK_RELINKED_EN`
- **Sent by:** `bank/sync.ts completeRelink` (kind `reply`), `bankRelinkedTemplate()`.

### Split a bill and money owed (run 8, task 17.1; drafts, submitted in task 19.6)

Owner question 147: these three no longer wait to ride another message (`URGENT_NOTES_ENABLED=1`, `src/brain/urgent.ts`). Inside the
window they go at once as free text in the code's own words (which name the split's label); outside it only as these templates, which
leave the label out (it is the person's own free text), never carry a link or bank details, and name a friend by the first name the
person typed. Until a SID is set they wait for the window. Rule C: Stash never moves or holds money; each only tells the person.

#### stash_split_paid
- **Category:** UTILITY. About money that came into the person's own account for a bill they split.
- **Body:** `Good news: {{1}} paid you {{2}} for a bill you split. I've marked it as paid.`
- **Variables:** 1 the friend's first name as the person typed it, e.g. `Max`; 2 the amount that came in, e.g. `£30`
- **Env:** `WA_TEMPLATE_SPLIT_PAID_EN_GB`, `WA_TEMPLATE_SPLIT_PAID_EN`
- **Sent by:** `brain/urgent.ts sendUrgent` (kind `split_paid`), `splitPaidTemplate`, after a credit was sure to be the share (its reference, or the exact amount from a person-shaped name that is the friend's or was confirmed for them).

#### stash_split_check
- **Category:** UTILITY. A question about a payment into the person's own account.
- **Body:** `Money in: {{1}} came in from {{2}}. Is this from {{3}}? Reply yes and I'll mark it paid, or no if it isn't.`
- **Variables:** 1 the amount that came in, e.g. `£30`; 2 the payer as the bank shows it, e.g. `A SMITH`; 3 the friend's first name as the person typed it, e.g. `Max`
- **Env:** `WA_TEMPLATE_SPLIT_CHECK_EN_GB`, `WA_TEMPLATE_SPLIT_CHECK_EN`
- **Sent by:** `brain/urgent.ts sendUrgent` (kind `split_check`), `splitCheckTemplate`. A yes marks the share paid and remembers "Max pays as A SMITH" (person-shaped names only); a no leaves it open and that credit is never asked about again.

#### stash_owe_reminder
- **Category:** UTILITY. A reminder the person asked for about money they owe a friend (rule C: they pay in their own bank app).
- **Body:** `Reminder: you said you owe {{1}} {{2}}. Pay them in your own bank app, then tell me and I'll tick it off.`
- **Variables:** 1 the friend's first name as the person typed it, e.g. `Jay`; 2 the amount owed, e.g. `£20`
- **Env:** `WA_TEMPLATE_OWE_REMINDER_EN_GB`, `WA_TEMPLATE_OWE_REMINDER_EN`
- **Sent by:** task 17.3 (`OWE_ENABLED`), `oweReminderTemplate`, through `brain/urgent.ts`.

### Big payment note (run 9, task 23.1; draft)

Owner question 189: like Solon's push in the app. Inside the window it goes as free text (it may add "and 2 more payments over £100");
outside it only as this template, which carries the largest payment. Until a SID is set it waits for the window.

#### stash_large_payment
- **Category:** UTILITY. About a payment out of the person's own account that their bank sync just brought.
- **Body:** `Big payment: {{1}} went to {{2}} {{3}}. That leaves you {{4}} for today.`
- **Variables:** 1 the amount, e.g. `£240`; 2 the merchant as the bank shows it, cleaned, e.g. `Currys`; 3 `today` or `yesterday`; 4 today's figure as "what can I spend today" says it, e.g. `£31`
- **Env:** `WA_TEMPLATE_LARGE_PAYMENT_EN_GB`, `WA_TEMPLATE_LARGE_PAYMENT_EN`
- **Sent by:** `scheduler.ts largePart` (kind `large_payment`, the day's one message) or `brain/urgent.ts sendUrgent` (with `URGENT_NOTES_ENABLED=1`), `largePaymentTemplate`.

### WhatsApp after 24 hours (owner, 3 Dec 2026; drafts until approved)

On iMessage Stash can text at any time. On WhatsApp, once a person has been quiet for 24 hours, only an approved template can go, and
a template is one fixed line. So each of these carries one **quick-reply button**. A tap is a text from the person saying the button's
words (Twilio: `Body` and `ButtonText`), which opens the window again, and Stash then says the whole thing in its own words, as it does
on iMessage (`src/brain/tapTurn.ts`; typing the same words does the same). The first two are outside the one-a-day limit
(`OUTSIDE_DAILY_LIMIT`): the person asked for them.

#### stash_money_in
- **Category:** UTILITY. A payment into the person's own account, for someone who asked to be told ("text me when money comes in").
- **Body:** `Money in: {{1}}. Tap the button to see how your week looks now.`
- **Variables:** 1 what came in, on one line: the bank's own amount to the penny and who from, e.g. `£50 from Junaid Dikko` (`£22.75 refund from Trainline`), or for several `3 payments, £412.50 in all`
- **Quick reply:** `How am I doing?`. Read as the question it is, by the same rules as if typed.
- **Env:** `WA_TEMPLATE_MONEY_IN_EN_GB`, `WA_TEMPLATE_MONEY_IN_EN`
- **Sent by:** `brain/moneyInNote.ts sendMoneyIn` (kind `money_in`), `moneyInTemplate`. Its own rules are unchanged: quiet hours, at most 6 a day. In private mode the hidden form goes instead (`stash_hidden_update`, under the one-a-day limit).

#### stash_booked_payment_due
- **Category:** UTILITY. A payment the person booked ("send £20 to Jay on Friday"), at the time they chose.
- **Body:** `It's time for the {{1}} to {{2}} you booked. Tap the button and I'll send the link to approve it in your bank. Nothing is sent until you approve it.`
- **Variables:** 1 the amount booked, e.g. `£20`; 2 who it pays, the name they saved, e.g. `Jay`
- **Quick reply:** `Send the link`. The tap sets the payment up and sends the approval link, exactly as its time would have (`brain/sendLater.ts sendTheLinkTurn`). Not tapped within 24 hours: nothing is set up.
- **Env:** `WA_TEMPLATE_BOOKED_PAYMENT_DUE_EN_GB`, `WA_TEMPLATE_BOOKED_PAYMENT_DUE_EN`
- **Sent by:** `brain/sendLater.ts fireOne` -> `brain/sendMoneyTurn.ts askBooking` (kind `reply`), `bookedPaymentTemplate`. Once its SID is set, a payment can be booked for after the window closes (before, it was refused: "On WhatsApp I can only text you within a day of your last message"). Never in private mode.

#### stash_question_waiting
- **Category:** UTILITY. Stash has a question about a payment in the person's own account, which keeps their figures right.
- **Body:** `I have a quick question about a payment in your account, so your figures stay right. Tap the button and I'll ask it.`
- **Variables:** none in the body.
- **Quick reply:** `Ask me`. The question that was waiting is then asked in full (`brain/tapTurn.ts`).
- **Env:** `WA_TEMPLATE_QUESTION_WAITING_EN_GB`, `WA_TEMPLATE_QUESTION_WAITING_EN`
- **Sent by:** `brain/events.ts` (kind `question`), `questionWaitingTemplate`, once for a new question, under the one-a-day limit. The question is not marked asked until it is really asked.

#### stash_habits_update
- **Category:** UTILITY. The weekly update on the person's own spending habits, which they can turn off ("stop the habit texts").
- **Body:** `Your weekly update on your spending habits is ready. Tap the button and I'll send it.`
- **Variables:** none in the body.
- **Quick reply:** `My habits`. The update that was waiting is then sent in full (`brain/noticingTurn.ts`); typing "my habits" does the same.
- **Env:** `WA_TEMPLATE_HABITS_UPDATE_EN_GB`, `WA_TEMPLATE_HABITS_UPDATE_EN`
- **Sent by:** `scheduler.ts noticedParts` (kind `noticed`), `habitsUpdateTemplate`, `NOTICING_ENABLED=1` only, at most once a week, under the one-a-day limit. While one is still waiting for a tap no second one goes. Nothing is marked told until the update itself is sent. Never in private mode.

### Private mode: the hidden form (security run S4.4; drafts)

A person who turned private mode on (`PASSKEY_ENABLED=1`, "private mode on" and one Face ID glance) gets every proactive message in
the hidden form: no figure, no shop, no bank, no name, only that an update is ready (`src/lock/hiddenForm.ts`). Their next text releases
the real message as a reply, inside the window. Outside the window only these templates can go, in place of the kind's own; until a
SID is set they are not sent (`no_template`) and what the message carried stays owed, exactly as for any template with no SID. No
variables: there is nothing in them to fill.

#### stash_hidden_morning
- **Category:** UTILITY. The morning message is ready; the person asked for it to be hidden.
- **Body:** `Your morning update is ready. Reply and I'll send it.`
- **Variables:** none.
- **Env:** `WA_TEMPLATE_HIDDEN_MORNING_EN_GB`, `WA_TEMPLATE_HIDDEN_MORNING_EN`
- **Sent by:** `scheduler.ts send` (kind `daily_reminder`, private mode only), `lock/hiddenForm.ts hiddenTemplateFor`.

#### stash_hidden_evening
- **Category:** UTILITY. The evening message is ready; the person asked for it to be hidden.
- **Body:** `Your evening update is ready. Reply and I'll send it.`
- **Variables:** none.
- **Env:** `WA_TEMPLATE_HIDDEN_EVENING_EN_GB`, `WA_TEMPLATE_HIDDEN_EVENING_EN`
- **Sent by:** `scheduler.ts send` (kind `eod_rebalance`, private mode only), `lock/hiddenForm.ts hiddenTemplateFor`.

#### stash_hidden_weekly
- **Category:** UTILITY. The weekly review is ready; the person asked for it to be hidden.
- **Body:** `Your weekly review is ready. Reply and I'll send it.`
- **Variables:** none.
- **Env:** `WA_TEMPLATE_HIDDEN_WEEKLY_EN_GB`, `WA_TEMPLATE_HIDDEN_WEEKLY_EN`
- **Sent by:** `scheduler.ts send` (kind `weekly_review`, private mode only), `lock/hiddenForm.ts hiddenTemplateFor`.

#### stash_hidden_update
- **Category:** UTILITY. Any other update is ready (an alert, a bill or plan heads-up, a trial or billing note, a split or owe note); the person asked for it to be hidden.
- **Body:** `You have a new update from Stash. Reply and I'll send it.`
- **Variables:** none.
- **Env:** `WA_TEMPLATE_HIDDEN_UPDATE_EN_GB`, `WA_TEMPLATE_HIDDEN_UPDATE_EN`
- **Sent by:** `scheduler.ts send`, `brain/events.ts afterNewTxns`, `brain/urgent.ts sendUrgent` (private mode only), `lock/hiddenForm.ts hiddenTemplateFor`.

### Security run messages that need no template (replies inside the window)

Checked 16 Nov 2026 (security run S7.1). The hidden-form templates above (S4.4) are the only security-run messages that can go outside
the window. Everything below is a reply to the person's own action: a text they just sent, or a check they just passed on a verify page
that was opened from a link sent in reply to their text (a verify link lives 10 minutes, so the window is open). They go as free text,
kind `reply` (a bank added: `bank_linked`; a bank removed: `reply` or `link`), and need no template or approval. If the window has
somehow closed, they follow the usual rule for their kind (not sent, `no_window`); nothing is retried.

- **Sensitive-change notices** (S6.4, `PASSKEY_ENABLED=1`; `src/copy/security.ts`, sent by `src/lock/hooks.ts`, `src/lock/export.ts`,
  `src/server/linkRoutes.ts`):
  - `Face ID was added to your Stash. Not you? Reply NOT ME.`
  - `Face ID was removed from your Stash. Not you? Reply NOT ME.` (when private mode was on too: `Face ID was removed and private mode is off. Not you? Reply NOT ME.`)
  - `Your payback details were changed. Not you? Reply NOT ME.` (after a Face ID check)
  - `Private mode is on. Not you? Reply NOT ME.` / `Private mode is off. Not you? Reply NOT ME.`
  - `A copy of your data was downloaded. Not you? Reply NOT ME.`
  - `Thanks, you're confirmed. Not you? Reply NOT ME.` (a quiet number proved itself, S4.5; also with `DORMANT_GUARD=1`)
  - A bank added or removed (`MULTI_BANK_ENABLED=1`): the existing confirmation gains a last line `Not you? Reply NOT ME.` on the same
    message, never a second message. The first link at sign-up and a re-link get no notice (owner question).
  - A new person to pay saved (`SEND_MONEY_ENABLED=1` with `PASSKEY_ENABLED=1`): the reply that goes out then (the approval link, or
    "I couldn't set up that payment just now. Nothing was sent.") gains a last line `A new person to pay was saved. Not you? Reply NOT ME.`
    on the same message, never a second message.
- **The payback hold line** (S4.3, without Face ID): `Your payback details were changed. They switch over at {time}. Not you? Reply UNDO CHANGE.`
  (with `, or now if you confirm it's you: {link}` when a link can be made). Said at once, in reply to the person confirming new details.
  Nothing is sent when the hold ends.
- **Verify-link lines** (S4.2 to S4.5, S6.1): `Here's your link to add Face ID: {link}`, `To remove Face ID, confirm it's you: {link}`,
  `To change your payback details, confirm it's you: {link}`, `To turn on private mode, confirm it's you: {link}`, `To turn off private
  mode, confirm it's you: {link}`, `That's private. See it here: {link}`, `To get a copy of your data, confirm it's you: {link}`, and the
  only line a quiet number gets: `It's been a while. Confirm it's you to carry on: {link}`. Replies only.
- **Safety answers, the secret line and the scam line** (S6.2, S2.2, S6.3): fixed replies, or one line added to a reply. Replies only.
- **Private mode release**: the held message is sent as the reply to the person's next text (within 12 hours). Reply only.

### Run 9 messages that need no template (replies inside the window)

These are new in run 9 but are only ever replies to the person's own text, so they go inside the 24-hour window as free text and
need no template or approval. Recorded here so the submission list is complete.

- **Locked out, payments paused** (task 22.1, `BANK_REQUIRED=1`): the locked reply (`copy/linking.ts relinkLocked`, `paused`, only when the provider accepted the pause) gains
  "Your subscription payments are paused until then.". It answers a text (`bankRequiredTurn`); the scheduler sends nothing proactive while
  locked, so it never needs a template.
- **Bank removed** (task 21.1, `MULTI_BANK_ENABLED=1`): "Are you sure? Reply REMOVE to disconnect Monzo." and "Done, Monzo is
  disconnected. Your past payments stay." (`copy/banks.ts removeAsk`, `removeDone`, `removeDoneNeedBank`). Replies only. The silent
  30-day disconnect while stopped (task 21.3) sends nothing.
- **STOP and START** (task 21.3, `STOP_BANK_ENABLED=1`): the one STOP confirmation gains "Your bank is still connected, but I won't
  read it while you're stopped. Reply REMOVE BANK to disconnect it, or DELETE MY DATA to erase everything." (`copy/banks.ts
  stopBankLine`; without `MULTI_BANK_ENABLED` the line names DELETE MY DATA only). START after the 30 days adds one line with a link
  to connect the bank again. Both are the `optout` kind, inside the window only. The Twilio sandbox's own STOP wording is Twilio's,
  not ours, and is unchanged.

### Waitlist (task 8.9)

Not in the table above: no `OutboundKind` sends it. `scripts/waitlist-welcome.ts` sends it once to each paid-waitlist buyer before the
beta opens (Stash texts first, so on WhatsApp it can only be a template). In the code it is `WAITLIST_WELCOME_TEMPLATE` in
`src/transport/templates.ts`, and its body is `WAITLIST_WELCOME` in `src/copy/waitlist.ts`; `test/waitlistHolding.spec.ts` checks this
section against both. **Submit it before running `npm run waitlist:welcome -- --send`**: with no SID nothing goes (`no_template`).

#### waitlist_welcome
- **Category:** UTILITY. A notice about the service the person paid to join (their place on the waitlist), with no offer in it. **[check]** Meta may move a welcome to MARKETING; if it does, the footer below is what PECR needs.
- **Body:** `Hi, it's Stash 👋 Thank you for joining the Stash Assistant waitlist. You're in. We'll keep you posted as we build and message you here as soon as the beta is ready for you. When it's live, Stash tells you what you can safely spend this week and each day, answers quick questions like 'can I afford this?' or 'spent £12 on lunch', warns you when a day goes over, and sends a short recap every Sunday. Nothing to do for now. Speak soon!`
- **Variables:** none.
- **Footer:** `Text STOP to stop these messages`
- **Env:** `WA_TEMPLATE_WAITLIST_WELCOME_EN_GB`, `WA_TEMPLATE_WAITLIST_WELCOME_EN`
- **Sent by:** `scripts/waitlist-welcome.ts` (`src/waitlist/holding.ts runWelcome`), once ever per number, claimed before Twilio is asked.

## 5. How the code uses them (task 8.1)

1. **The window.** `windowOpen(flags.lastInboundAt, now)`: open only when their last WhatsApp message is less than 24 hours old. No time,
   a time that cannot be read, a time in the future, or exactly 24 hours: closed (the safe direction). iMessage has no window.
2. **The sender** (`transport/index.ts`). Inside the window: free text, as before. Outside it, for a trusted, allowed number: the template
   the caller built, if the table allows it for that kind and its variables are valid; else nothing is sent (`no_window`). Then the SID
   for the person's language must be set (`WA_TEMPLATE_<NAME>_<LANG>`, a Twilio Content SID `HX` + 32 hex), else nothing is sent
   (`no_template`); then at most `MAX_TEMPLATES_A_DAY` (one) a local day, else nothing is sent (`template_cap`). Owner, 3 Dec 2026: a
   template the person asked for, or one about a problem with their bank link or payment (`OUTSIDE_DAILY_LIMIT`: the booked payment, money
   in, the ended bank link and "you're linked again", a failed payment, an ended subscription), is neither held back by that limit nor
   counted as the day's one; those stop at `MAX_UNCOUNTED_TEMPLATES_A_DAY` (8) a day instead. The day is claimed before
   Twilio is asked and given back if Twilio refuses (a 4xx). The send is `ContentSid` + `ContentVariables` (`{"1":"£198"}`), no `Body`.
   The thread records the template as the person reads it.
3. **The daily message** (`scheduler.ts sendTemplate`, `proactive.ts templateLead`). Outside the window the day's one message is the
   template of the first part, in priority order, that has one, and it carries that part only (`OUTSIDE_WINDOW_CARRIES`). Every other part
   stays owed (the promised ones) or waits as it would for a full day. No part with a template, today's template already gone, or no SID
   for the lead's template: nothing goes, every part stays owed, and the day is not used up (a missing SID is recorded as `no_template`).
4. **Refused sends** (stopped, untrusted, `no_window`, `no_template`, `template_cap`, a provider's no) never use up the day
   (`flags.lastProactiveDay`); a timeout or no answer does (it may have gone), and it also keeps the day's template
   (`flags.lastTemplateDay`; a provider's no, a 4xx, gives it back). A message that cannot go because it has no SID is recorded as
   `no_template` at each slot that tries it, and stays owed.
5. **Twilio set-up.** Create each template as a Content Template (`twilio/text`, `twilio/call-to-action` for the URL buttons, or
   `twilio/quick-reply` for a quick-reply button; `npm run templates:submit -- --only <names>` plans or submits just the named ones), once per
   language, request WhatsApp approval with the category above, and put each approved SID in its env var (`WA_TEMPLATE_<NAME without
   stash_>_<EN_GB or EN>`, for example `WA_TEMPLATE_WEEKLY_RECAP_EN_GB`; `waitlist_welcome` is `WA_TEMPLATE_WAITLIST_WELCOME_EN_GB` / `_EN`).
   Submit `stash_daily_morning_why` and `waitlist_welcome` first if the important reminder and the welcome are wanted at launch.

## 6. Questions for the owner (the defaults are built; each is one named constant in `src/transport/templates.ts`)

These are also questions 75 to 79 and 97 in `PLAN.md` section 14.1.

1. `MAX_TEMPLATES_A_DAY` = 1 and `OUTSIDE_WINDOW_CARRIES` = the lead part only. A promised event or subscription text can then wait a day.
2. `PAY_LINK_CATEGORY` = MARKETING for every template whose button opens the pay page (`stash_trial_pay_link`, `stash_trial_ended_link`,
   `stash_founder_pay_link`, `stash_founder_ended_link`, `stash_payment_check`, `stash_subscription_ended`, `stash_refund_ended`: seven);
   everything else UTILITY. Submit the pay-link ones as UTILITY and accept re-categorisation instead?
3. The weekly recap template carries the headline and next week only; the full review goes after the person replies (at the next allowed
   time inside the window, within two days). Is that right, and is "Reply to this message for the full recap." the right line?
4. `TEMPLATE_LANGUAGES` = an `en_GB` set and an `en` set (Nigerian numbers, `EN_PREFIXES`). One set for everyone instead?
5. Task 8.5: an important morning reminder outside the window goes as `stash_daily_morning_why`, whose second variable is the why sentence.
   Until that template has an approved SID an important reminder outside the window is not sent (no_template). Submit it as it is, or one
   template per reason instead?
6. A template send that times out uses the day's template and the day's message (it may have gone); only a provider's no gives them back.
   Keep?

## 7. Drafts for the run 7 kinds (not templates, not submitted)

Run 7 added three `OutboundKind`s, `basket_ask`, `split_nudge` and `plan_suggest`. In the code each is "only inside the 24-hour window" (`KIND_RULES` in `src/transport/templates.ts`, and the three rows of the table in section 3), and nothing sends them yet: the basket question, a split nudge and a plan suggestion are queued questions that ride a message going out anyway. So **there is no template for them and none of the texts below is used by the code**. They are here so the wording is ready if the owner decides one should be able to go outside the window (`PLAN.md` question 172). Adding one later means a `TEMPLATES` entry and a `KIND_RULES` change in `templates.ts`, its two env names in `.env.example`, and a `#### stash_…` entry in section 4 that the tests compare word for word; the headings below start `draft_` on purpose so those tests do not read them.

Same rules as section 2. Variables are engine figures and names only: the person's name as stored, a shop label the engine read from the bank, a friend's first name as the person typed it, an amount, a category name from the fixed list. No item, split label, plan label, phone or link goes in a variable. **[check]** every category below against Meta's current policy; each asks about the person's own money, which fits UTILITY, but Meta may move any of them to MARKETING.

#### draft_basket_ask
- **Category:** UTILITY (a question about a payment the person made).
- **Body:** `Hi {{1}}, I noticed another {{2}} payment of {{3}}. What did you get? Reply with a quick list or a photo of the receipt and I'll price it up for you.`
- **Variables:** 1 their name as stored, e.g. `Sam`; 2 the shop label the engine read, e.g. `Tesco`; 3 the payment, e.g. `£15.20`
- **Footer:** `Text STOP to stop these messages`
- **Replaces in the code:** the queued question of kind `basket` (`src/brain/basketAsk.ts`), which is asked at most once a week and never as a message of its own.

#### draft_split_nudge
- **Category:** UTILITY (a reminder about money someone owes the person, on a split they made).
- **Body:** `Hi {{1}}, {{2}} still owes you {{3}} from a bill you split. Has it arrived? Reply here and I'll update your list.`
- **Variables:** 1 their name as stored, e.g. `Sam`; 2 the friend's first name, e.g. `Jay`; 3 what is left to pay, e.g. `£20`
- **Footer:** `Text STOP to stop these messages`
- **Replaces in the code:** the queued nudge of kind `split_paid` (`src/brain/splitPaid.ts`), sent 3 days after a split and then every 7, at most 3 times. The code's own wording names the split's label ("Has Jay paid the £20 for dinner?"); the template leaves the label out because it is the person's own free text.

#### draft_plan_suggest
- **Category:** UTILITY (about the person's own budget, which they set up; no offer).
- **Body:** `Hi {{1}}, your {{2}} spending has run over its weekly target most weeks lately. Want me to raise that target from {{3}} to {{4}} a week? Reply yes or no. I only change it if you say yes.`
- **Variables:** 1 their name as stored, e.g. `Sam`; 2 a category from the fixed list, e.g. `Food`; 3 the current weekly target, e.g. `£60`; 4 the suggested weekly target, e.g. `£70`
- **Footer:** `Text STOP to stop these messages`
- **Replaces in the code:** the Sunday review's one prompt when it is a plan suggestion (task 12.3, being built in run 7; see PHASE-12.md). This draft covers the "over its target" reason only; the other reasons (a category under its target, income or bills changed, a repeat shop costing more) need their own wording once 12.3 is final.
