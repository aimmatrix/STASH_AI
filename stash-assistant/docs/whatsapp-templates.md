# WhatsApp message templates for Stash (task 6.3)

**Status: a document for submission. Nothing here has been submitted to Meta or Twilio, and no sender code uses a template yet.**
Written 10 Nov 2026 from what Stash sends today (`src/types.ts` `OutboundKind`, `src/scheduler`, `src/brain`, `src/copy`).
Rules about WhatsApp itself come from memory of Meta's policy, not from a live check. Every rule marked
**[check]** must be checked against Meta's current policy before anything is submitted.

## 1. Why templates, and when they are needed

WhatsApp lets a business send any text it likes only inside the **24-hour customer-service window**: it opens when the person
sends Stash a message and closes 24 hours after their latest one. Outside the window the only thing Stash may send is an
**approved template** [check]. A person's reply to a template opens a new window.

Stash sends nothing to a number until that number has texted first (`transport/trust.ts`), so the sign-up messages
(`intro`, `link`, `welcome`, the first `question`) are always sent inside a fresh window. Everything below is about what Stash
starts by itself later: the daily and weekly texts, trial and billing notes, the bank re-link text.

## 2. Rules this document follows

All **[check]**: confirm each against Meta's current policy and the current Twilio Content API docs before submitting.

- **Categories.** `UTILITY` = about a person's own account, subscription, payment or a service they asked for, and nothing
  promotional. `MARKETING` = anything that promotes or encourages buying or using more. `AUTHENTICATION` is not needed.
  Meta may change a template's category after submission, and a template that mixes in promotion is treated as marketing.
- **Names.** Lower case letters, numbers and underscores only. Every name here starts `stash_`.
- **Language.** `en_GB`. A template's language is the language of its words, not the country of the person it is sent to, so the
  same `en_GB` template is sent to Nigerian numbers too (amounts arrive already written as ₦ in the variables). If the owner would
  rather have a neutral English, submit a second copy of each in `en`; the text does not change.
- **Variables.** `{{1}}`, `{{2}}` in order. A body may not start or end with a variable. Each variable needs an example. A value
  may not contain a new line, a tab or four spaces in a row, so lists are written on one line. Keep plenty of fixed words around
  the variables (a template that is mostly variables is rejected).
- **Size.** Body up to 1,024 characters, footer up to 60 and with no variable, button text up to 25.
- **Buttons.** A URL button may carry one variable, at the end of the address (`https://<stash domain>/pay/{{1}}`), so a private
  token never sits in the body. No URL shorteners. Up to two call-to-action buttons, or up to three quick replies.
- **Consent and opt-out.** Stash has the person's opt-in (the box ticked at sign-up and their own first text). STOP already ends
  everything (`brain/stop.ts`), so every template ends with the footer **`Text STOP to stop these messages`**. Meta may not
  require this on utility templates; it is kept because it is what Stash promises and UK marketing rules (PECR) need it on
  marketing messages.
- **Price.** Charged per delivered template message since 1 July 2025, by category and destination country; a utility template sent
  inside an open window is free. Marketing costs the most. Check the current UK and Nigeria rates.
- **Quality.** Many blocks or reports pause a template. Marketing templates may also be limited per person.

## 3. Which kinds go outside the window (the table the test reads)

One row per `OutboundKind`. `test/onboardingTrim.spec.ts` fails when a kind in `src/types.ts` has no row here, so a new kind cannot ship
without a template decision. "Only inside the 24-hour window" means: when the window is closed the message is **not sent**; whatever
it carried stays owed or queued until the person next texts.

| Kind | Template(s) | Outside the window |
|---|---|---|
| `welcome` | none | Only inside the 24-hour window (held until the person's first text, which opens it) |
| `question` | none | Only inside the 24-hour window. A queued question waits for the next time they text; it is never sent as a template |
| `answer_ack` | none | Only inside the 24-hour window (a reply to their answer) |
| `daily_reminder` | `stash_daily_morning` | Template (they asked for it with "daily on") |
| `over_alert` | `stash_over_today`, `stash_over_week`, `stash_over_yesterday` | Template (the one alert allowed beyond the day's one message) |
| `eod_rebalance` | `stash_evening_new_daily`, `stash_evening_week_left`, `stash_evening_week_over` | Template |
| `weekly_review` | `stash_weekly_recap` | Template; the optional lines of the full review go in the reply to "WEEK" |
| `goal_confirm` | none | Only inside the 24-hour window (answers their own goal text) |
| `goal_update` | none | Only inside the 24-hour window |
| `bill_heads_up` | `stash_bill_heads_up` | Template |
| `income_landed` | `stash_pay_landed` | Template |
| `reply` | `stash_bank_relinked` for the one text sent after the bank page; every other `reply` is an answer | Template for the re-link confirmation only; all other replies only inside the window |
| `system` | none | Only inside the 24-hour window (paused notices answer a text) |
| `intro` | none | Only inside the 24-hour window (held until their first text) |
| `link` | `stash_bank_link_ended`, `stash_bank_link_upgrade` for the re-link text | Template for the re-link text; the sign-up link and "fresh link" texts are only inside the window |
| `bank_linked` | none | Only inside the 24-hour window (the bank page opens from a link sent in reply to their text, and the link lives 24 hours) |
| `digest` | none | Only inside the 24-hour window (same) |
| `budget` | none | Only inside the 24-hour window (same: part of the linking chat) |
| `subscriptions` | none | Only inside the 24-hour window (same) |
| `sub_reminder` | `stash_subscription_reminder` | Template |
| `trial` | `stash_trial_ends_tomorrow`, `stash_trial_ends_tomorrow_link_sent`, `stash_trial_pay_link`, `stash_trial_ended_link`, `stash_payment_check`, `stash_trial_price_pending`, `stash_paid_thanks` | Template (every trial note, and the thanks after a payment made on the web page) |
| `billing` | `stash_payment_failed`, `stash_subscription_ended`, `stash_refund_ended` | Template for the notes Stash sends by itself; the answers to CANCEL and BILLING are only inside the window |
| `event_eve` | `stash_plan_tomorrow`, `stash_plan_today` | Template |
| `optout` | none | Only inside the 24-hour window (every one answers a STOP, START, HELP or DELETE text) |

## 4. The templates

Each one is built from an engine figure the existing copy functions already produce. A variable holds a ready-written figure or
word ("£198", "tomorrow"); no model writes any of it. Language `en_GB`, footer `Text STOP to stop these messages` on all of them.

### Daily and weekly

#### stash_weekly_recap
- **Category:** UTILITY. A summary of the person's own week of spending, which they signed up for. No offer in it.
- **Body:** `Your week with Stash: {{1}} spent of {{2}}. Next week you can spend {{3}}, about {{4}} a day. Reply WEEK for the full recap.`
- **Variables:** 1 spent, e.g. `£198`; 2 this week's amount, e.g. `£230`; 3 next week's amount, e.g. `£230`; 4 about a day, e.g. `£32`.
- **Buttons:** none (the reply "WEEK" is read by `brain/router.ts` as "how am I doing", inside the window it opens).
- **Sent by:** `scheduler/scheduler.ts weeklyReviewParts` (Sunday 18:00) and `heldReviewPart` (late), text from `copy.weeklyReview`.
- **Not carried:** the category line, the bills and goal lines and the leftover offer ("Move the £32 into Holiday? 1 Yes 2 Keep it") need free text, so they wait for the reply.

#### stash_daily_morning
- **Category:** UTILITY. The morning figure they switched on with "daily on".
- **Body:** `Morning {{1}} ☀️ You've got {{2}} to spend today, and {{3}} left this week.`
- **Variables:** 1 their name as stored (`Sam`); 2 e.g. `£33`; 3 e.g. `£168`.
- **Sent by:** `scheduler/scheduler.ts dailyReminder` (08:30), text from `copy.dailyReminder` / `todayLine`. When the week is already over (`overWeek`) the morning text is `stash_over_week` instead; "£0 to spend today" and the last day of the week fit this body as they are.

#### stash_over_today
- **Category:** UTILITY. An alert about the person's own spending that they asked Stash to watch.
- **Body:** `Heads up: today's {{1}} is {{2}} over your {{3}} for today. You've got {{4}} left for the week. No stress.`
- **Variables:** 1 spent today `£53`; 2 over `£15`; 3 today's amount `£38`; 4 left for the week `£179`.
- **Sent by:** `scheduler/scheduler.ts` and `brain/events.ts` (`over_alert`), text from `copy.overAlert`.

#### stash_over_week
- **Category:** UTILITY.
- **Body:** `You've gone {{1}} past this week's {{2}}. No stress, it happens. Next week starts fresh on Monday.`
- **Variables:** 1 `£12`; 2 `£230`.
- **Sent by:** `copy.overAlert` (week form) and the over-week form of `todayLine`.

#### stash_over_yesterday
- **Category:** UTILITY. The over-alert that was held back overnight (quiet hours 21:30 to 08:00).
- **Body:** `Morning {{1}} ☀️ Yesterday you spent {{2}}, {{3}} over your {{4}}. No stress, today's amount already takes it into account.`
- **Variables:** 1 their name, `Sam`; 2 `£53`; 3 `£15`; 4 `£38`.
- **Sent by:** `scheduler/scheduler.ts heldOver` (08:00), text from `copy.dailyReminder` with `heldOver`.

#### stash_evening_new_daily
- **Category:** UTILITY.
- **Body:** `Today: {{1}} spent. Your new daily amount is {{2}} {{3}}.`
- **Variables:** 1 `£47`; 2 `£30`; 3 `for the next 6 days` (or `for tomorrow`).
- **Sent by:** `scheduler/scheduler.ts endOfDay` (20:30), text from `copy.eodRebalance`.

#### stash_evening_week_left
- **Category:** UTILITY.
- **Body:** `Today: {{1}} spent. You've got {{2}} left of this week's amount. Next week starts fresh on Monday.`
- **Variables:** 1 `£47`; 2 `£0` when it is all used.
- **Sent by:** `copy.eodRebalance` ("That's all of this week's amount" and "That's your week done" forms).

#### stash_evening_week_over
- **Category:** UTILITY.
- **Body:** `Today: {{1}} spent. You're {{2}} past this week's amount. Next week starts fresh on Monday.`
- **Variables:** 1 `£47`; 2 `£12`.
- **Sent by:** `copy.eodRebalance` (over-week form).

#### stash_bill_heads_up
- **Category:** UTILITY. About the person's own bill.
- **Body:** `Heads up: {{1}} {{2}} goes out {{3}}. It's already set aside, nothing to do.`
- **Variables:** 1 `Rent`; 2 `£850`; 3 `tomorrow`, `today` or `on Mon 1 Dec`.
- **Sent by:** `scheduler/scheduler.ts headsUpParts`, text from `copy.billHeadsUp`.

#### stash_pay_landed
- **Category:** UTILITY. A payment landing in their own account.
- **Body:** `Your {{1}} landed: {{2}}. Your week is now {{3}}.`
- **Variables:** 1 `Deliveroo pay`; 2 `£240`; 3 `£247`.
- **Sent by:** `brain/events.ts afterNewTxns` (`income_landed`), text from `copy.incomeLanded`. The "less or more than usual" wording is dropped from the template; it can follow in the reply.

#### stash_subscription_reminder
- **Category:** UTILITY. A reminder the person said yes to ("Want a reminder the day before each one?").
- **Body:** `Heads up, coming out {{1}}: {{2}}.`
- **Variables:** 1 `tomorrow` or `today`; 2 a one-line list, `Netflix £12.99, Spotify £10.99`.
- **Sent by:** `scheduler/scheduler.ts subReminderPart`, text from `copy.subReminder` (the bullets become one line).

#### stash_plan_tomorrow
- **Category:** UTILITY. A text the person was promised when they told Stash about a plan ("I'll text you tonight with what you can spend on it").
- **Body:** `Coming up tomorrow: {{1}} 🎉 {{2}} Enjoy it.`
- **Variables:** 1 `Night out`; 2 `Your usual day is £32. As a one-off you could go up to £60.`
- **Sent by:** `scheduler/scheduler.ts eventParts`, text from `copy/memory.ts eventEve`.

#### stash_plan_today
- **Category:** UTILITY.
- **Body:** `Have a good one 🎉 {{1}} Enjoy it.`
- **Variables:** 1 `You've got £32 for today.`
- **Sent by:** `copy/memory.ts eventNow` (lead `today`).

### Trial and payment

#### stash_trial_ends_tomorrow
- **Category:** UTILITY. A subscription-status notice with the price and how to cancel; no offer or discount.
- **Body:** `Your free week ends tomorrow. If Stash is helping, it's {{1}} after that and you can cancel anytime. I'll send the link tomorrow.`
- **Variables:** 1 the price line, `£4.99 a month` (or the ₦ line for Nigeria).
- **Sent by:** `brain/trial.ts trialDue` step `notice`, text from `copy/linking.ts trialEndsTomorrow`.

#### stash_trial_ends_tomorrow_link_sent
- **Category:** UTILITY.
- **Body:** `Your free week ends tomorrow. If Stash is helping, it's {{1}} after that and you can cancel anytime. Use the link I sent on Sunday to keep it.`
- **Variables:** 1 `£4.99 a month`.
- **Sent by:** `copy/linking.ts trialEndsTomorrowLinkSent`.

#### stash_trial_pay_link
- **Category:** MARKETING (conservative). It asks the person to start paying, and Meta may read "Keep Stash for ..." as a sales message even though the person agreed to a free trial. **Owner question 2** is whether to submit it as UTILITY and accept being re-categorised.
- **Body:** `Your free week ends {{1}}. Keep Stash for {{2}}. Cancel anytime.`
- **Variables:** 1 `today`, `tomorrow` or `on Sat 14 Nov`; 2 `£4.99 a month`.
- **Buttons:** URL `Keep Stash` -> `https://<stash domain>/pay/{{1}}`, variable 1 = the person's pay token (`brain/linking.ts payUrl`).
- **Sent by:** `brain/trial.ts trialDue` step `link` (the first Sunday inside the trial, or the last day), text from `copy/linking.ts trialEndsToday` / `trialPayLinkEarly`.
- **Footer:** `Text STOP to stop these messages` (required here **[check]**).

#### stash_trial_ended_link
- **Category:** MARKETING (conservative, same reason).
- **Body:** `Your free week has ended. Keep Stash for {{1}}. Cancel anytime. Reply HELP if it isn't working.`
- **Variables:** 1 `£4.99 a month`.
- **Buttons:** URL `Keep Stash` -> `https://<stash domain>/pay/{{1}}`.
- **Sent by:** `brain/trial.ts trialDue` step `link_late`, text from `copy/linking.ts trialLinkLate`. After a trial has ended, texts from the person are answered by `trialReply` inside the window; only the nudge needs a template.

#### stash_payment_check
- **Category:** UTILITY. Asks whether a payment the person started worked.
- **Body:** `Just checking: did the payment go through OK? If something went wrong, tap the button to try again. Reply HELP if it isn't working.`
- **Variables:** none.
- **Buttons:** URL `Try again` -> `https://<stash domain>/pay/{{1}}`.
- **Sent by:** `brain/trial.ts trialDue` step `follow_up`, text from `copy/linking.ts trialFollowUp` (the "plain" form is not needed: a template is never glued to a question).

#### stash_trial_price_pending
- **Category:** UTILITY. Only for a country with no price yet (Nigeria until `PRICE_NG_MONTHLY` is set); there is no link.
- **Body:** `Your free week is nearly over, and the price for Nigeria is coming soon. You can keep using Stash for now.`
- **Variables:** none.
- **Sent by:** `brain/trial.ts trialDue` with no price, text from `copy/linking.ts trialPricePending`.

#### stash_paid_thanks
- **Category:** UTILITY. A payment confirmation. It is sent after the person pays on the web page, which can be days after their last text.
- **Body:** `Thanks, you're all set. Stash is {{1}} and you can cancel anytime.`
- **Variables:** 1 `£4.99 a month`.
- **Sent by:** `brain/trial.ts markPaid`, text from `copy/linking.ts paid`.

#### stash_payment_failed
- **Category:** UTILITY.
- **Body:** `Your Stash payment didn't go through. Update it with the button below and you'll keep your updates.`
- **Variables:** none.
- **Buttons:** URL `Update payment` -> `https://<stash domain>/billing/{{1}}` (`brain/linking.ts billingUrl`).
- **Sent by:** `billing/notes.ts billingDue` (`past_due`, one per invoice), text from `copy/billing.ts paymentFailed`.

#### stash_subscription_ended
- **Category:** UTILITY.
- **Body:** `Your Stash subscription has ended, so I've stopped your updates. To restart it ({{1}}), use the button below.`
- **Variables:** 1 `£4.99 a month`.
- **Buttons:** URL `Restart Stash` -> `https://<stash domain>/pay/{{1}}`.
- **Sent by:** `billing/notes.ts billingDue` (`ended`), text from `copy/billing.ts subscriptionEnded`.

#### stash_refund_ended
- **Category:** UTILITY.
- **Body:** `Your payment was refunded, so I've stopped your updates. To restart Stash, use the button below.`
- **Variables:** none.
- **Buttons:** URL `Restart Stash` -> `https://<stash domain>/pay/{{1}}`.
- **Sent by:** `billing/notes.ts billingDue` (`ended`, refunded), text from `copy/billing.ts refundedEnded`.

### Bank link

#### stash_bank_link_ended
- **Category:** UTILITY. About the person's own bank connection.
- **Body:** `Your bank link has ended, so I can't see your new spending. Linking it again takes a minute. Use the button below.`
- **Variables:** none.
- **Buttons:** URL `Link my bank` -> `https://<stash domain>/link/{{1}}` (`brain/linking.ts relinkUrl`, lives 7 days).
- **Sent by:** `scheduler/scheduler.ts relinkPart` (kind `link`), text from `copy/linking.ts relinkAsk`.

#### stash_bank_link_upgrade
- **Category:** UTILITY.
- **Body:** `To keep your spending up to date every day, I need you to link your bank once more. It takes a minute. Use the button below.`
- **Variables:** none.
- **Buttons:** URL `Link my bank` -> `https://<stash domain>/link/{{1}}`.
- **Sent by:** `relinkPart`, text from `copy/linking.ts relinkUpgrade`.

#### stash_bank_relinked
- **Category:** UTILITY. Sent when the person finishes the bank page, which they do after tapping the button, so possibly without having texted.
- **Body:** `You're linked again. I'm reading your latest spending now.`
- **Variables:** none.
- **Sent by:** `bank/sync.ts` (kind `reply`, `copy/linking.ts relinkDone`).

## 5. What has to change in the code before these can be used (not done in this task)

1. **The window check.** The sender (`transport/index.ts`, `transport/twilio.ts`) must know `flags.lastInboundAt` and choose: free text inside
   24 hours, the template outside, or nothing for the kinds in section 3 marked "only inside the window".
2. **Templates cannot be glued together.** `scheduler/proactive.ts composeProactive` builds one message out of a lead part and riders. A template
   has a fixed shape. Proposed default: outside the window the day's one message is the lead part's template, riders stay owed (the
   promised ones already do, `Part.unsent`), and the trial pay link leads when the trial ends within two days. **Owner question 1.**
3. **Twilio.** Create each as a Content Template (`twilio/text`, or `twilio/call-to-action` for the URL buttons), request WhatsApp approval
   with the category above, then send with `ContentSid` and `ContentVariables` as `{"1":"£198"}`. The variable text comes from the existing copy
   functions, written for one line.
4. **One copy function per template**, next to its message, returning `{ name, variables }`, so the free text and the template can never
   disagree on a figure.
5. **A reply to a template** opens a window and goes to `receiveInbound` as any text does; a flow that was waiting (for example the
   leftover offer) is unchanged.

## 6. Questions for the owner

1. Outside the window, is "one template a day, the lead part only" right (section 5, item 2)? It means a promised event or subscription text can
   wait a day.
2. Submit the pay-link templates as UTILITY and accept re-categorisation, or as MARKETING and pay the higher price?
3. The weekly recap template carries the headline and next week only. Is it right that the full review (category, bills, goal, leftover offer)
   waits for the person to reply WEEK?
4. A neutral `en` copy of every template for Nigerian numbers, or one `en_GB` set for everyone?
