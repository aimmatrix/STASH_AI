# Phase 24: documents and the website (run 9)

## 24.1 Privacy policy additions
- Code part: commit c777d13f (forget deletes closed owe notes and forgotten memory items; `PRICE_ROW_DAYS = 30`;
  `BACKUP_KEEP_DAYS = 30`; usage events older than 13 months removed; owe names kept out of model context). Tests: `test/run9Retention.spec.ts`.
- Wording part: commit e003022f closes the `[OWNER: ...]` gaps in `docs/privacy-additions.md` from the providers' public terms; xAI named as
  the model provider; DPAs claimed only for xAI, Twilio and LoopMessage; Parallel and TrueLayer named as processors on standard terms.
- Final wording into `PRIVACY_POLICY.md` and `marketing-site/privacy/index.html`: separate branch off `origin/main`, PR (see RUN9-STATE.md).
  Publishing the site is the owner's step.

## 24.2 WhatsApp templates
- `docs/whatsapp-templates.md` section 4: `stash_large_payment` added (commit 16a9b648). The other new run 9 messages (locked with payments
  paused, bank removed, the STOP/START bank lines) are replies inside the 24-hour window only, so they need no template; recorded in a
  section 4 note. The doc-and-code agreement tests (`test/whatsappWindow.spec.ts`, `test/onboardingTrim.spec.ts`) pass.
- `scripts/submit-templates.ts` (commit f1db8dce): dry run by default, `--submit` to create; skips a (name, language) that exists; lists
  the account's WhatsApp senders first and stops when none is ONLINE.

### Dry run, 15 Nov 2026, with the demo service's Twilio values (`railway run -s STASH_AI`, values never printed)

```
DRY RUN: nothing will be created or submitted (add --submit to do it).
Twilio account ********11d2.
WhatsApp sender whatsapp:+*******8886 status OFFLINE
No registered WhatsApp sender: only the sandbox. Not submitting.
```

Result: the only WhatsApp sender on the account is the Twilio sandbox number, status OFFLINE. **No registered sender, so nothing was
submitted** (brief 24.2: "If only the sandbox is there, stop and say so"). The owner must register a WhatsApp sender in Twilio first.

### Dry run with no credentials (the full plan; `PUBLIC_BASE_URL` unset, so the script flags the URL buttons)

```
DRY RUN: nothing will be created or submitted (add --submit to do it).
No Twilio credentials in env: skipping the WhatsApp sender and existing-content listing. The plan below assumes nothing exists yet.
WOULD CREATE stash_weekly_recap [en_GB] UTILITY
    body: Your week with Stash: {{1}} spent of {{2}}. Next week you can spend {{3}}, about {{4}} a day. Reply to this message for the full recap.
    samples: {"1":"£182","2":"£200","3":"£210","4":"£30"}
WOULD CREATE stash_weekly_recap [en] UTILITY
    body: Your week with Stash: {{1}} spent of {{2}}. Next week you can spend {{3}}, about {{4}} a day. Reply to this message for the full recap.
    samples: {"1":"£182","2":"£200","3":"£210","4":"£30"}
WOULD CREATE stash_weekly_recap_late [en_GB] UTILITY
    body: Last week with Stash: {{1}} spent of {{2}}. This week you can spend {{3}}, about {{4}} a day. Reply to this message for the full recap.
    samples: {"1":"£182","2":"£200","3":"£210","4":"£30"}
WOULD CREATE stash_weekly_recap_late [en] UTILITY
    body: Last week with Stash: {{1}} spent of {{2}}. This week you can spend {{3}}, about {{4}} a day. Reply to this message for the full recap.
    samples: {"1":"£182","2":"£200","3":"£210","4":"£30"}
WOULD CREATE stash_daily_morning [en_GB] UTILITY
    body: Morning {{1}} ☀️ You've got {{2}} to spend today, and {{3}} left this week.
    samples: {"1":"Sam","2":"£24","3":"£96"}
WOULD CREATE stash_daily_morning [en] UTILITY
    body: Morning {{1}} ☀️ You've got {{2}} to spend today, and {{3}} left this week.
    samples: {"1":"Sam","2":"£24","3":"£96"}
WOULD CREATE stash_daily_morning_why [en_GB] UTILITY
    body: Morning {{1}} ☀️ {{2}} You've got {{3}} to spend today, and {{4}} left this week.
    samples: {"1":"Sam","2":"Your rent of £650 goes out tomorrow.","3":"£24","4":"£96"}
WOULD CREATE stash_daily_morning_why [en] UTILITY
    body: Morning {{1}} ☀️ {{2}} You've got {{3}} to spend today, and {{4}} left this week.
    samples: {"1":"Sam","2":"Your rent of £650 goes out tomorrow.","3":"£24","4":"£96"}
WOULD CREATE stash_over_today [en_GB] UTILITY
    body: Heads up: today's {{1}} is {{2}} over your {{3}} for today. You've got {{4}} left for the week. No stress.
    samples: {"1":"£41","2":"£11","3":"£30","4":"£89"}
WOULD CREATE stash_over_today [en] UTILITY
    body: Heads up: today's {{1}} is {{2}} over your {{3}} for today. You've got {{4}} left for the week. No stress.
    samples: {"1":"£41","2":"£11","3":"£30","4":"£89"}
WOULD CREATE stash_over_week [en_GB] UTILITY
    body: You've gone {{1}} past this week's {{2}}. No stress, it happens. Next week starts fresh on Monday.
    samples: {"1":"£18","2":"£200"}
WOULD CREATE stash_over_week [en] UTILITY
    body: You've gone {{1}} past this week's {{2}}. No stress, it happens. Next week starts fresh on Monday.
    samples: {"1":"£18","2":"£200"}
WOULD CREATE stash_over_on_day [en_GB] UTILITY
    body: Heads up: on {{1}} you spent {{2}}, {{3}} over your {{4}} for that day. No stress, your amounts already take it into account.
    samples: {"1":"Saturday","2":"£52","3":"£22","4":"£30"}
WOULD CREATE stash_over_on_day [en] UTILITY
    body: Heads up: on {{1}} you spent {{2}}, {{3}} over your {{4}} for that day. No stress, your amounts already take it into account.
    samples: {"1":"Saturday","2":"£52","3":"£22","4":"£30"}
WOULD CREATE stash_over_yesterday [en_GB] UTILITY
    body: Morning {{1}} ☀️ Yesterday you spent {{2}}, {{3}} over your {{4}}. No stress, today's amount already takes it into account.
    samples: {"1":"Sam","2":"£44","3":"£14","4":"£30"}
WOULD CREATE stash_over_yesterday [en] UTILITY
    body: Morning {{1}} ☀️ Yesterday you spent {{2}}, {{3}} over your {{4}}. No stress, today's amount already takes it into account.
    samples: {"1":"Sam","2":"£44","3":"£14","4":"£30"}
WOULD CREATE stash_evening_new_daily [en_GB] UTILITY
    body: Today: {{1}} spent. Your new daily amount is {{2}} {{3}}.
    samples: {"1":"£12","2":"£31","3":"for the next 3 days"}
WOULD CREATE stash_evening_new_daily [en] UTILITY
    body: Today: {{1}} spent. Your new daily amount is {{2}} {{3}}.
    samples: {"1":"£12","2":"£31","3":"for the next 3 days"}
WOULD CREATE stash_evening_week_left [en_GB] UTILITY
    body: Today: {{1}} spent. You've got {{2}} left of this week's amount. Next week starts fresh on Monday.
    samples: {"1":"£12","2":"£40"}
WOULD CREATE stash_evening_week_left [en] UTILITY
    body: Today: {{1}} spent. You've got {{2}} left of this week's amount. Next week starts fresh on Monday.
    samples: {"1":"£12","2":"£40"}
WOULD CREATE stash_evening_week_over [en_GB] UTILITY
    body: Today: {{1}} spent. You're {{2}} past this week's amount. Next week starts fresh on Monday.
    samples: {"1":"£12","2":"£15"}
WOULD CREATE stash_evening_week_over [en] UTILITY
    body: Today: {{1}} spent. You're {{2}} past this week's amount. Next week starts fresh on Monday.
    samples: {"1":"£12","2":"£15"}
WOULD CREATE stash_bill_heads_up [en_GB] UTILITY
    body: Heads up: {{1}} {{2}} goes out {{3}}. It's already set aside, nothing to do.
    samples: {"1":"Octopus Energy","2":"£64.20","3":"tomorrow"}
WOULD CREATE stash_bill_heads_up [en] UTILITY
    body: Heads up: {{1}} {{2}} goes out {{3}}. It's already set aside, nothing to do.
    samples: {"1":"Octopus Energy","2":"£64.20","3":"tomorrow"}
WOULD CREATE stash_pay_landed [en_GB] UTILITY
    body: Your {{1}} landed: {{2}}. Your week is now {{3}}.
    samples: {"1":"Acme Ltd pay","2":"£1,850","3":"£240"}
WOULD CREATE stash_pay_landed [en] UTILITY
    body: Your {{1}} landed: {{2}}. Your week is now {{3}}.
    samples: {"1":"Acme Ltd pay","2":"£1,850","3":"£240"}
WOULD CREATE stash_subscription_reminder [en_GB] UTILITY
    body: Heads up, coming out {{1}}: {{2}}.
    samples: {"1":"tomorrow","2":"Netflix £10.99, Spotify £11.99"}
WOULD CREATE stash_subscription_reminder [en] UTILITY
    body: Heads up, coming out {{1}}: {{2}}.
    samples: {"1":"tomorrow","2":"Netflix £10.99, Spotify £11.99"}
WOULD CREATE stash_plan_tomorrow [en_GB] UTILITY
    body: Your plan for tomorrow 🎉 Your usual day is {{1}}, and as a one-off you could go up to {{2}}. Enjoy it.
    samples: {"1":"£28","2":"£60"}
WOULD CREATE stash_plan_tomorrow [en] UTILITY
    body: Your plan for tomorrow 🎉 Your usual day is {{1}}, and as a one-off you could go up to {{2}}. Enjoy it.
    samples: {"1":"£28","2":"£60"}
WOULD CREATE stash_plan_today [en_GB] UTILITY
    body: Have a good one today 🎉 You've got {{1}} for today, and as a one-off up to {{2}}. Enjoy it.
    samples: {"1":"£28","2":"£60"}
WOULD CREATE stash_plan_today [en] UTILITY
    body: Have a good one today 🎉 You've got {{1}} for today, and as a one-off up to {{2}}. Enjoy it.
    samples: {"1":"£28","2":"£60"}
WOULD CREATE stash_trial_ends_tomorrow [en_GB] UTILITY
    body: Your free week ends tomorrow. If Stash is helping, it's {{1}} after that and you can cancel anytime. I'll send the link tomorrow.
    samples: {"1":"£4.99 a month"}
WOULD CREATE stash_trial_ends_tomorrow [en] UTILITY
    body: Your free week ends tomorrow. If Stash is helping, it's {{1}} after that and you can cancel anytime. I'll send the link tomorrow.
    samples: {"1":"£4.99 a month"}
WOULD CREATE stash_trial_ends_tomorrow_link_sent [en_GB] UTILITY
    body: Your free week ends tomorrow. If Stash is helping, it's {{1}} after that and you can cancel anytime. Use the link I sent on Sunday to keep it.
    samples: {"1":"£4.99 a month"}
WOULD CREATE stash_trial_ends_tomorrow_link_sent [en] UTILITY
    body: Your free week ends tomorrow. If Stash is helping, it's {{1}} after that and you can cancel anytime. Use the link I sent on Sunday to keep it.
    samples: {"1":"£4.99 a month"}
WOULD CREATE stash_trial_pay_link [en_GB] MARKETING
    body: Your free week ends {{1}}. Keep Stash for {{2}}. Cancel anytime.
    samples: {"1":"tomorrow","2":"£4.99 a month","3":"a1b2c3d4e5"}
    button: "Keep Stash" -> https://<PUBLIC_BASE_URL>/pay/{{3}}
WOULD CREATE stash_trial_pay_link [en] MARKETING
    body: Your free week ends {{1}}. Keep Stash for {{2}}. Cancel anytime.
    samples: {"1":"tomorrow","2":"£4.99 a month","3":"a1b2c3d4e5"}
    button: "Keep Stash" -> https://<PUBLIC_BASE_URL>/pay/{{3}}
WOULD CREATE stash_trial_ended_link [en_GB] MARKETING
    body: Your free week has ended. Keep Stash for {{1}}. Cancel anytime. Reply HELP if it isn't working.
    samples: {"1":"£4.99 a month","2":"a1b2c3d4e5"}
    button: "Keep Stash" -> https://<PUBLIC_BASE_URL>/pay/{{2}}
WOULD CREATE stash_trial_ended_link [en] MARKETING
    body: Your free week has ended. Keep Stash for {{1}}. Cancel anytime. Reply HELP if it isn't working.
    samples: {"1":"£4.99 a month","2":"a1b2c3d4e5"}
    button: "Keep Stash" -> https://<PUBLIC_BASE_URL>/pay/{{2}}
WOULD CREATE stash_founder_ends_tomorrow [en_GB] UTILITY
    body: Your free period as a Stash founder ends tomorrow, {{1}}. If Stash is helping, it's {{2}} after that and you can cancel anytime. I'll send the link tomorrow.
    samples: {"1":"Sat 14 Nov","2":"£4.99 a month"}
WOULD CREATE stash_founder_ends_tomorrow [en] UTILITY
    body: Your free period as a Stash founder ends tomorrow, {{1}}. If Stash is helping, it's {{2}} after that and you can cancel anytime. I'll send the link tomorrow.
    samples: {"1":"Sat 14 Nov","2":"£4.99 a month"}
WOULD CREATE stash_founder_pay_link [en_GB] MARKETING
    body: Your free period as a Stash founder ends today, {{1}}. Keep Stash for {{2}}. Cancel anytime.
    samples: {"1":"Sat 14 Nov","2":"£4.99 a month","3":"a1b2c3d4e5"}
    button: "Keep Stash" -> https://<PUBLIC_BASE_URL>/pay/{{3}}
WOULD CREATE stash_founder_pay_link [en] MARKETING
    body: Your free period as a Stash founder ends today, {{1}}. Keep Stash for {{2}}. Cancel anytime.
    samples: {"1":"Sat 14 Nov","2":"£4.99 a month","3":"a1b2c3d4e5"}
    button: "Keep Stash" -> https://<PUBLIC_BASE_URL>/pay/{{3}}
WOULD CREATE stash_founder_ended_link [en_GB] MARKETING
    body: Your free period as a Stash founder has ended. Keep Stash for {{1}}. Cancel anytime. Reply HELP if it isn't working.
    samples: {"1":"£4.99 a month","2":"a1b2c3d4e5"}
    button: "Keep Stash" -> https://<PUBLIC_BASE_URL>/pay/{{2}}
WOULD CREATE stash_founder_ended_link [en] MARKETING
    body: Your free period as a Stash founder has ended. Keep Stash for {{1}}. Cancel anytime. Reply HELP if it isn't working.
    samples: {"1":"£4.99 a month","2":"a1b2c3d4e5"}
    button: "Keep Stash" -> https://<PUBLIC_BASE_URL>/pay/{{2}}
WOULD CREATE stash_payment_check [en_GB] MARKETING
    body: Just checking: did the payment go through OK? If something went wrong, tap the button to try again. Reply HELP if it isn't working.
    samples: {"1":"a1b2c3d4e5"}
    button: "Try again" -> https://<PUBLIC_BASE_URL>/pay/{{1}}
WOULD CREATE stash_payment_check [en] MARKETING
    body: Just checking: did the payment go through OK? If something went wrong, tap the button to try again. Reply HELP if it isn't working.
    samples: {"1":"a1b2c3d4e5"}
    button: "Try again" -> https://<PUBLIC_BASE_URL>/pay/{{1}}
WOULD CREATE stash_trial_price_pending [en_GB] UTILITY
    body: Your free week is nearly over, and the price for Nigeria is coming soon. You can keep using Stash for now.
WOULD CREATE stash_trial_price_pending [en] UTILITY
    body: Your free week is nearly over, and the price for Nigeria is coming soon. You can keep using Stash for now.
WOULD CREATE stash_paid_thanks [en_GB] UTILITY
    body: Thanks, you're all set. Stash is {{1}} and you can cancel anytime.
    samples: {"1":"£4.99 a month"}
WOULD CREATE stash_paid_thanks [en] UTILITY
    body: Thanks, you're all set. Stash is {{1}} and you can cancel anytime.
    samples: {"1":"£4.99 a month"}
WOULD CREATE stash_payment_failed [en_GB] UTILITY
    body: Your Stash payment didn't go through. Update it with the button below and you'll keep your updates.
    samples: {"1":"a1b2c3d4e5"}
    button: "Update payment" -> https://<PUBLIC_BASE_URL>/billing/{{1}}
WOULD CREATE stash_payment_failed [en] UTILITY
    body: Your Stash payment didn't go through. Update it with the button below and you'll keep your updates.
    samples: {"1":"a1b2c3d4e5"}
    button: "Update payment" -> https://<PUBLIC_BASE_URL>/billing/{{1}}
WOULD CREATE stash_subscription_ended [en_GB] MARKETING
    body: Your Stash subscription has ended, so I've stopped your updates. To restart it ({{1}}), use the button below.
    samples: {"1":"£4.99 a month","2":"a1b2c3d4e5"}
    button: "Restart Stash" -> https://<PUBLIC_BASE_URL>/pay/{{2}}
WOULD CREATE stash_subscription_ended [en] MARKETING
    body: Your Stash subscription has ended, so I've stopped your updates. To restart it ({{1}}), use the button below.
    samples: {"1":"£4.99 a month","2":"a1b2c3d4e5"}
    button: "Restart Stash" -> https://<PUBLIC_BASE_URL>/pay/{{2}}
WOULD CREATE stash_refund_ended [en_GB] MARKETING
    body: Your payment was refunded, so I've stopped your updates. To restart Stash, use the button below.
    samples: {"1":"a1b2c3d4e5"}
    button: "Restart Stash" -> https://<PUBLIC_BASE_URL>/pay/{{1}}
WOULD CREATE stash_refund_ended [en] MARKETING
    body: Your payment was refunded, so I've stopped your updates. To restart Stash, use the button below.
    samples: {"1":"a1b2c3d4e5"}
    button: "Restart Stash" -> https://<PUBLIC_BASE_URL>/pay/{{1}}
WOULD CREATE stash_refund_ended_no_restart [en_GB] UTILITY
    body: Your payment was refunded, so I've stopped your updates. To restart Stash, email support@stashai.co.uk.
WOULD CREATE stash_refund_ended_no_restart [en] UTILITY
    body: Your payment was refunded, so I've stopped your updates. To restart Stash, email support@stashai.co.uk.
WOULD CREATE stash_bank_link_ended [en_GB] UTILITY
    body: Your bank link has ended, so I can't see your new spending. Linking it again takes a minute. Use the button below.
    samples: {"1":"a1b2c3d4e5"}
    button: "Link my bank" -> https://<PUBLIC_BASE_URL>/link/{{1}}
WOULD CREATE stash_bank_link_ended [en] UTILITY
    body: Your bank link has ended, so I can't see your new spending. Linking it again takes a minute. Use the button below.
    samples: {"1":"a1b2c3d4e5"}
    button: "Link my bank" -> https://<PUBLIC_BASE_URL>/link/{{1}}
WOULD CREATE stash_bank_link_upgrade [en_GB] UTILITY
    body: To keep your spending up to date every day, I need you to link your bank once more. It takes a minute. Use the button below.
    samples: {"1":"a1b2c3d4e5"}
    button: "Link my bank" -> https://<PUBLIC_BASE_URL>/link/{{1}}
WOULD CREATE stash_bank_link_upgrade [en] UTILITY
    body: To keep your spending up to date every day, I need you to link your bank once more. It takes a minute. Use the button below.
    samples: {"1":"a1b2c3d4e5"}
    button: "Link my bank" -> https://<PUBLIC_BASE_URL>/link/{{1}}
WOULD CREATE stash_bank_relinked [en_GB] UTILITY
    body: You're linked again. I'm reading your latest spending now.
WOULD CREATE stash_bank_relinked [en] UTILITY
    body: You're linked again. I'm reading your latest spending now.
WOULD CREATE stash_split_paid [en_GB] UTILITY
    body: Good news: {{1}} paid you {{2}} for a bill you split. I've marked it as paid.
    samples: {"1":"Jay","2":"£15"}
WOULD CREATE stash_split_paid [en] UTILITY
    body: Good news: {{1}} paid you {{2}} for a bill you split. I've marked it as paid.
    samples: {"1":"Jay","2":"£15"}
WOULD CREATE stash_split_check [en_GB] UTILITY
    body: Money in: {{1}} came in from {{2}}. Is this from {{3}}? Reply yes and I'll mark it paid, or no if it isn't.
    samples: {"1":"£15","2":"J SMITH","3":"Jay"}
WOULD CREATE stash_split_check [en] UTILITY
    body: Money in: {{1}} came in from {{2}}. Is this from {{3}}? Reply yes and I'll mark it paid, or no if it isn't.
    samples: {"1":"£15","2":"J SMITH","3":"Jay"}
WOULD CREATE stash_owe_reminder [en_GB] UTILITY
    body: Reminder: you said you owe {{1}} {{2}}. Pay them in your own bank app, then tell me and I'll tick it off.
    samples: {"1":"Jay","2":"£20"}
WOULD CREATE stash_owe_reminder [en] UTILITY
    body: Reminder: you said you owe {{1}} {{2}}. Pay them in your own bank app, then tell me and I'll tick it off.
    samples: {"1":"Jay","2":"£20"}
WOULD CREATE stash_large_payment [en_GB] UTILITY
    body: Big payment: {{1}} went to {{2}} {{3}}. That leaves you {{4}} for today.
    samples: {"1":"£240","2":"Currys","3":"today","4":"£31"}
WOULD CREATE stash_large_payment [en] UTILITY
    body: Big payment: {{1}} went to {{2}} {{3}}. That leaves you {{4}} for today.
    samples: {"1":"£240","2":"Currys","3":"today","4":"£31"}
WOULD CREATE waitlist_welcome [en_GB] UTILITY
    body: Hi, it's Stash 👋 Thank you for joining the Stash Assistant waitlist. You're in. We'll keep you posted as we build and message you here as soon as the beta is ready for you. When it's live, Stash tells you what you can safely spend this week and each day, answers quick questions like 'can I afford this?' or 'spent £12 on lunch', warns you when a day goes over, and sends a short recap every Sunday. Nothing to do for now. Speak soon!
WOULD CREATE waitlist_welcome [en] UTILITY
    body: Hi, it's Stash 👋 Thank you for joining the Stash Assistant waitlist. You're in. We'll keep you posted as we build and message you here as soon as the beta is ready for you. When it's live, Stash tells you what you can safely spend this week and each day, answers quick questions like 'can I afford this?' or 'spent £12 on lunch', warns you when a day goes over, and sends a short recap every Sunday. Nothing to do for now. Speak soon!
PROBLEM: PUBLIC_BASE_URL (https) is not set: the URL buttons have no address.
38 templates x 2 languages = 76 submissions: 76 to create, 0 approval only, 0 already there.
Dry run: nothing was created or submitted.
```
