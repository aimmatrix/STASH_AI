# Stash Assistant: every open owner question

Updated 11 November 2026. Your confirmed decisions are already implemented: £4.99 / ₦6,000 monthly, phone-only founder matching, founder collection pause, and closed sign-up plus deletion handling in waitlist mode.

All remaining questions and current defaults follow. You can answer by number; the existing defaults keep working meanwhile.


Every open question, once. The numbers are stable because other files cite them: a question dropped as settled leaves its number unused (section 14.5), the questions found in Phase 8 are 69 to 107, the final review's are 108 to 110, and the ones raised by building the owner's decisions of 11 Nov 2026 are 111 to 117. The tag at the end says where it came from: P0, P1, P3, P4, P5, P6 are the question number in that phase's report; Phase 2 has three lists, P2a (run 1), P2b (run 2) and P2c (run 4, "new in run 4"); P8 is Phase 8 (run 5), with the task that raised it (8.1 to 8.9) or A to F for the assumptions built from the owner's nine answers (`docs/stash-assistant/BUILD-LOOP-RESUME-3.md`); D11 is the build of the owner's decisions of 11 Nov 2026. Defaults are what the code does today; each is one named constant or function, so a change is small.

**Messages and the daily rule**
1. Daily-cap defaults (P0 4 to 7, P1 3): the free-week notice, the Sunday review, a promised event text and the subscription reminder share the day's one message as in 3.7 (the review carries the free-week line on Sundays; a promised event line rides on that evening's message, or goes first thing next morning). Confirm?
3. Time zone: the banking country beats the phone prefix, and the zone is re-derived on every load, so a zone chosen by hand would be overwritten (`timeZoneFor`; P1 2). Fine while there is no zone setting?
4. An event saved quietly after 18:00 for tomorrow now gets a 20:30 line that nothing used to send (P1 5). Keep?
5. Grace window 45 minutes (`SLOT_GRACE_MINUTES`; P1 6). Longer for free-week messages?
6. Late pay-link wording `trialLinkLate` (P1 4).
7. Reply length: product aim one or two sentences, guard allows 3 (`MAX_REPLY_SENTENCES`; P4 9).
8. Answer window `OPEN_QUESTION_MS` 30 minutes (P4 1).
9. Undo window `UNDO_WINDOW_MS` 24 hours; bank rows dated yesterday cannot be corrected by text (P4 4).
10. "that's income not spending" only takes the item out of spending; ask what it was? (P4 5)
11. "Not a spend" replies log nothing; offer to note a bill instead? (P4 3)
12. The shortfall question repeats the welcome's first sentence; should "1 Yes" ask for an amount? (`shortfallQuestion`; P4 2)
13. When an item does not fit, the reply names only what is left, not the price or the amount over (P4 8). Reword?
14. Memory: "hosting a party" and "probably going out friday" save nothing (P4 6); "no drinks for me saturday" after a plain "going out saturday" keeps the plan (P4 7). Right?
15. The welcome no longer lists which pay is counted or each bill (still in "how did you work that out"); the goal's "Done, it's on" and "you can set one anytime" are no longer sent while linking (P6 8, P6 10). OK?
16. Two or more variable pay streams: "yes, or one by one" rather than splitting a typed total (P6 9). Right?
17. Wording to confirm: "You're already set up. Just text me anytime." and whether to send it at all (`alreadySetUp`; P3 6, P5 11), the text-first line (`TEXT_FIRST_LINE`; P3 5), the opt-out and back-on lines, the delete ask, "price coming soon" (P5 11; now only for a country with no price at all, and none is in that state), and the one-time "link your bank once more" text (P2a 7).

**Models**
18. Should a failed OpenAI reply fall back to another model? Today no: one provider unless `LLM_PROVIDERS` is set (P0 1).
19. Is `claude-opus-5-5`, effort low, 15 s, the model you want for short replies (P0 2)?

**Bank data and money**
20. A lost or changed `BANK_TOKEN_KEY` pauses those users and logs one operator line; should they eventually count as consent ended and get the re-link text? (P2a 1)
21. Two lookalike payments for one cash log: Stash stays silent and keeps both. Ask about the nearest one? (P2a 2)
22. An unanswered "is that the £12 Pret from your bank?" leaves the person not told that day that it put them over (P2a 3). OK?
23. The "no" reply to that question runs to three sentences when the week goes over (P2a 4). OK?
24. `SIMULATOR=1` may store a `plain.`-prefixed credential when the key is empty (P2a 5). OK?
25. `ACCOUNTS_GONE_DAYS` = 3 and the 90-day read cap (`MAX_SYNC_WINDOW_DAYS`) (P2a 6).
26. A payment that only says "CREDIT CARD", or names an issuer Stash does not know, waits for a credit (counted late, never a false alert); a card payment whose credit never comes lands in a week whose review has already gone out (P2a 9).
27. Two different "J SMITH"s share one remembered answer (P2a 10).
28. The conservative rule: uncertain money out counts as spending, uncertain money in does not count until answered (P2a 11). Confirm?
29. Bank and card-brand employers with no SALARY wording wait for an answer (P2b 1). Keep?
30. "REVOLUT LTD SALARY" and "COINBASE UK LTD PAYROLL" count at once (the firm's own LTD meets the company-marker rule) (P2b 2). OK?
31. Freelance estimate: second-lowest of the last 6 full months, lowest with 3 or 4 (P2b 3). OK?
32. A yearly bill seen only once stays ignored; detecting it needs a new question (P2b 4). Wanted?
33. Several one-off pay credits within 45 days each get their own question, one at a time (P2b 5). OK?
34. A ₦ amount from a £ person (or £ from ₦): log nothing and ask them to resend, or offer to convert? (`currencyMismatch`; P2c 1)
35. Naira thresholds (`THRESHOLDS`, about 2,000 times the pound value) (P2c 2).
36. Naira rounding: whole naira today; round to ₦100 or ₦500? (P2c 3)
37. Amounts under ₦10 still show kobo ("₦4.50"; pinned by `test/linking.spec.ts`). Whole naira? (P2c 4)
38. Should "N500" mean naira for a naira person? (P2c 5)
39. OPay, Kuda, PalmPay and Moniepoint credits held with one question (P2c 6). OK?
40. Fidelity, Keystone and Polaris matched only with "BANK" after them (P2c 7). OK?
41. `amount_cap` refuses spends and goals above £1,000,000, which were accepted before (P2c 9). OK?
42. `PROMOTION_MIN_USERS` = 3; should a bank-verified person count for more? (P2c 10)

**Billing, stopping, data**
44. CANCEL is the billing word, not an opt-out; the STOP list is stop, stopall, unsubscribe, quit, end, "opt out", "stop texting me", "leave me alone" (P5 1). OK?
45. `DELETE_CONFIRM_WINDOW_MS` = 10 minutes (P5 2).
47. Should delete also clear the paid-waitlist and early-access buyer files (P5 4)?
50. The pay link rides the first Sunday review inside the free week (a Saturday sign-up gets it 6 days before the end) (P5 7). Confirm?
52. A subscription cancelled at once in Stripe keeps access until the period end it carries. Cut off at once? (P5 9)
54. Rate limits (sign-up 3 an hour per phone, waitlist 5, inbound 30 a minute) (P3 3); token lifetimes (link 24 h, re-link 7 days, pay 14 days) (P3 7); send timeout 10 s, not 15 (P3 10).
55. A bad Stripe signature returns 400 (Stripe's convention), not 401 or 403 (P3 4). Keep?
56. Local dev now needs `SIMULATOR=1` and `ADMIN_SECRET` to see the panel (P3 2). OK?
57. Should a re-sign-up be allowed to fix a mistyped name or email on a pending (never-texted) account? Today it cannot (since task 8.2 a re-sign-up with a different name or email clears both on an account with nothing at stake, question 87), and a typed email goes to Stripe and Mono (P3 8).
58. WhatsApp users from before the trust rule who never texted Stash get nothing until they text (P3 9). OK?
59. Live logs now go to stdout. Right for the host? (P3 11)

**Storage, measuring, templates**
60. An unreadable or corrupt database (or `state.json`) makes the server refuse to start; the old JSON store set it aside and started empty (P6 1). OK?
61. Where is `STORE_KEY` backed up? Losing it makes the database unreadable (P6 2).
62. The 60-second flush for changes not followed by a save (P6 3).
63. `ACTIVATION_DAYS` = 7, and "active in week 1" read as "sent at least one text" (P6 4).
64. After a delete, the person's earlier analytics events stay under a key nothing maps back to. Wipe them instead? (P6 5)
65. Should a full refund count as `cancelled`? Today it does not (P6 6).

68. What still leaves for a model provider (section 1.3, after task 8.4): the first name; the plans and facts Stash remembers (listed in 8.4; sent with every reply and classify call); goal and bill names; the last 8 messages (4 for afford and classify, 2 for a likely spend log) with emails, phones and account-like numbers masked and the bank names of people replaced; and, for a new shop that may go to the labelling call (a company, a direct debit or a proven card payment), its raw bank text, or for a person-shaped card payment its cleaned name. Payments to or from a person and anything with an account number never go. Is that acceptable under the privacy policy? (Found while writing this file; partly settled by owner decision 5 and task 8.4.)

**Phase 8: the assumptions built from the owner's answers** (each is one named constant or function; the decisions are in `BUILD-LOOP-RESUME-3.md`)
73. E (P8): the morning reminder is a second message that day only when it carries something important, otherwise it is that day's one message (`reminderImportance`, `CAP_EXEMPT`, `capExempt`, section 3.7). Right?
74. F (P8): "automatic access" means a founder is let in the moment they sign up or text from their phone; Stash never messages them first, except the one welcome of `npm run waitlist:welcome`. Should Stash also email buyers an invite when the beta opens?

**Phase 8, task 8.1: WhatsApp window and templates** (each default is a named constant in `src/transport/templates.ts`)
75. P8 8.1: outside the window at most one template a day, carrying the lead part only (`MAX_TEMPLATES_A_DAY` = 1, `OUTSIDE_WINDOW_CARRIES`); a promised event or subscription text can then wait a day. Keep?
76. P8 8.1: every template whose button opens the pay page is submitted as MARKETING (`PAY_LINK_CATEGORY`; seven at this commit: `stash_trial_pay_link`, `stash_trial_ended_link`, `stash_founder_pay_link`, `stash_founder_ended_link`, `stash_payment_check`, `stash_subscription_ended`, `stash_refund_ended`), everything else UTILITY. Or submit them as UTILITY and accept Meta's re-categorisation?
77. P8 8.1: the weekly recap template carries the headline and next week's amount, ending "Reply to this message for the full recap."; the full review follows once they reply. Right wording?
78. P8 8.1: an `en_GB` set and an `en` set for `+234` numbers (`TEMPLATE_LANGUAGES`, `EN_PREFIXES`), or one set for everyone?
79. P8 8.1: a template send that times out uses the day's template and the day's message (it may have gone; only a provider's no gives them back). Keep?

**Phase 8, task 8.3: billing, founders, launch**
80. P8 8.3: founders are read only from the buyers CSV of the early-access Payment Link (`data/early-access-buyers.csv`, which the server refreshes from Stripe, 9.7) and `paidAt`-only records. Should paid entries in `data/waitlist.json` (the `/waitlist` page's own file) count as founders too?
81. P8 8.3: the manual-cancel operator line carries the Stripe subscription id (the only handle left after a delete). Fine in the logs?
83. P8 8.3: a founder who joins so late that their own free week ends after the founder end is told "free founder months end tomorrow" about what is really their own free week (`founderClock`, `lc.founderEndsTomorrow`). Reword for them?
84. P8 8.3: a Stripe 404 on cancel counts as already cancelled (`cancelSubscriptionNow`). Right?

**Phase 8, task 8.2: public sign-up and the open allow-list**
87. P8 8.2: `CLEAR_DISPUTED_SIGN_UP` = true clears the name and email when a second sign-up for a never-texted number disagrees, only when nothing is at stake (no payment, subscription or linked bank). Keep?
88. P8 8.2: the wording of the new lines: `signUpFirst`, `waitlistFirst` (`src/copy/replies.ts`) and `betaSignupNote`, and the waitlist and holding lines in 5.6 (the lines added on 11 Nov 2026 are questions 114, 115 and 117).
89. P8 8.2: the form's `country` only normalises the phone number (`signupPhone`); it does not set the bank country. Fine?
90. P8 8.2: `SIGNUP_PAGE_URL` unset means a number with no account gets no line at all (and `WAITLIST_PAGE_URL` unset, with no `PUBLIC_BASE_URL`, the same for the waitlist line). Right?

**Phase 8, task 8.4: what goes to the AI service**
91. P8 8.4: "can I afford it" replies no longer get money in or the waiting question, and only the last 4 messages (`contextForPrompt`, `THREAD_TURNS` in `src/brain/prompt.ts`). Is the quality still right?
92. P8 8.4: no Claude prompt-cache markers are set (the order of the prompt allows caching; nothing asks for it). Add them if Claude is the main model?
93. P8 8.4: owner decision 6 is kept (`AI_PERSON_SHAPED_CARD_EXEMPTION` = on): a two-word name on a proven card payment is shared in the library and may be sent, as its cleaned name, to the labelling call (replaces question 43).

**Phase 8, task 8.5: the morning reminder**
94. P8 8.5: `WEEK_NEARLY_GONE_SHARE` = 0.1: "about to be over" means at most a tenth of the week's amount is left. Right share?
95. P8 8.5: a plain reminder plus a promised part can make two messages on predictable days (Sundays, free-period steps: `promisedAfterPlainReminder`), which is looser than assumption E. Keep, or make the promised message wait a day?
96. P8 8.5: a pay-landed text that cannot go that day waits for the next morning's reminder (`heldPayParts`, two days at most). Fine?
97. P8 8.5: `stash_daily_morning_why` takes a whole sentence as one variable (`reminderWhy`), which Meta may refuse; until it is approved an important reminder outside the window does not go. Submit it, or one template per reason?

**Phase 8, task 8.6: spend sentences**
98. P8 8.6: "the night before" (and other days) are another day: nothing is logged and one line says so, rather than asking which day.
99. P8 8.6: `GLUED_AMPERSAND_RULE`: "£20&£10" still logs £20, not asks like "£20 and £10". Keep?
100. P8 8.6: "got £20 for my phone" counts as money in (an occasion or a thing sold ending the phrase); longer phrases ask. Keep?

**Phase 8, task 8.9: waitlist holding mode**
101. P8 8.9: `npm run waitlist:welcome` needs the server stopped (the database allows one process). Acceptable, or a route on the running server?
102. P8 8.9: the welcome run has two outcomes beyond the owner's list, `unsure` (no answer: never retried) and `quiet_hours` (a re-run later sends it).
103. P8 8.9: START stays silent in holding mode (any text after STOP gets nothing).
104. P8 8.9: buyers who opted out are left out of `data/waitlist-unreached.csv` (so the owner does not email them).
107. P8 8.9: the ledger key is an unsalted SHA-256 of the number (`numberKey`), so a leaked ledger could be checked against a list of numbers. Add a secret salt?

108. P8 final review: a plain morning reminder followed by a promised part (Sunday review, free-period step, plan text, subscription reminder) makes two messages that day, looser than assumption E ("otherwise it is that day's one message"). `promisedAfterPlainReminder` / `plainReminderDay` in `src/scheduler/scheduler.ts`. Keep, or hold the reminder when the promise is already known at 08:30?
110. P8 final review: names of other people the person types themselves ("lent John Okafor £20") reach the model as typed (only phones, emails, account-like numbers and bank-text names are masked). Mask typed names too, at some cost to reply quality?

**The owner's decisions of 11 Nov 2026: what building them left open** (each default is one named constant or function)
111. D11: nothing is messaged to a founder whose subscription Stash pauses for the founder period, or when it resumes (`settleFounderPause`). Should Stash tell them, and in what words?
112. D11: a paused founder is resumed only when positively no longer a founder (the buyers list holds other people and not them); on an EMPTY buyers list nobody is resumed and the pause stays (`founderPausePlan`). And the pause voids the period's invoices rather than crediting them (`pause_collection[behavior]=void`), retried every 6 hours on failure (`FOUNDER_PAUSE_RETRY_MS`). Right?
113. D11: the founders list is refreshed every 10 minutes (`FOUNDERS_REFRESH_MS`), so a new buyer can wait about that long; and an empty answer from Stripe never replaces a list that has buyers (`refreshFounders`, `kept_empty`), so "every buyer refunded" needs the by-hand script. Right?
114. D11: the holding-mode sign-up note (`waitlistSignupNote`) goes in the answer's `beta` field and adds the waitlist address when one is set; the answer still carries `textFirst` ("Text Stash \"Hi Stash\" first…") and the chat link, though a text then gets only the holding reply. Keep the note's words, and should the page hide the text-first line in this mode?
115. D11: holding-mode delete, a number with no account: the words of `WAITLIST_DELETED`; a number whose ledger entry is already only the opt-out gets no confirmation; a confirmation the provider refuses is not tried again. And a number with an account that asks and then says no is still opted out of holding texts. Right?
116. D11: a delete OUTSIDE holding mode leaves the number's holding-ledger entry (10.4), and no delete touches `data/waitlist.json` or the buyers list (question 47). Cut the ledger entry down there too?
117. D11: the founder's first-message line (`introFounderLine`: "You have early access, so Stash is free until three months after launch, no card needed." / "…free until 15 April 2027…"), and that a founder whose own free week ends on or after the founder end gets the normal "7 days free" line (`founderIntro`). Right words?

That is 98 open questions: 59 from before Phase 8 (58 from the reports and one found while writing this file, number 68), 30 from Phase 8 (73 to 107, less 82, 85, 86, 105 and 106), 2 from the final review (108 and 110) and 7 from building the owner's decisions of 11 Nov 2026 (111 to 117). Ten questions (69, 70, 71, 72, 82, 85, 86, 105, 106 and 109) were settled by the owner on 11 Nov 2026, nine from before Phase 8 (2, 43, 46, 48, 49, 51, 53, 66 and 67) were dropped as settled by the owner's earlier answers, and eleven earlier ones before that (section 14.5).

