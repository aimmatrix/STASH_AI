# Stash Assistant: every open owner question

Updated 12 November 2026 (run 7 added questions 118 to 183; all of them were answered the same day and are marked **Answered**; run 8 added 184 to 191, at the end). Your confirmed decisions are already implemented: £4.99 / ₦6,000 monthly, phone-only founder matching, founder collection pause, and closed sign-up plus deletion handling in waitlist mode.

All remaining questions and current defaults follow. You can answer by number; the existing defaults keep working meanwhile.


Every open question, once. The numbers are stable because other files cite them: a question dropped as settled leaves its number unused (section 14.5), the questions found in Phase 8 are 69 to 107, the final review's are 108 to 110, and the ones raised by building the owner's decisions of 11 Nov 2026 are 111 to 117, run 7's (12 Nov 2026) are 118 to 183 (R7 below is run 7, with the task that raised it), and run 8's are 184 to 191 (R8, likewise). A question marked **Answered** keeps its line and number. The tag at the end says where it came from: P0, P1, P3, P4, P5, P6 are the question number in that phase's report; Phase 2 has three lists, P2a (run 1), P2b (run 2) and P2c (run 4, "new in run 4"); P8 is Phase 8 (run 5), with the task that raised it (8.1 to 8.9) or A to F for the assumptions built from the owner's nine answers (`docs/stash-assistant/BUILD-LOOP-RESUME-3.md`); D11 is the build of the owner's decisions of 11 Nov 2026. Defaults are what the code does today; each is one named constant or function, so a change is small.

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
114. D11: the holding-mode sign-up note (`waitlistSignupNote`) goes in the answer's `beta` field and adds the waitlist address when one is set; the answer also carries a generic `holding` state and waitlist URL. The website shows the holding note with **Join the waitlist**, hiding the chat instruction. Keep the note's words?
115. D11: holding-mode delete, a number with no account: the words of `WAITLIST_DELETED`; a number whose ledger entry is already only the opt-out gets no confirmation; a confirmation the provider refuses is not tried again. And a number with an account that asks and then says no is still opted out of holding texts. Right?
116. D11: a delete OUTSIDE holding mode leaves the number's holding-ledger entry (10.4), and no delete touches `data/waitlist.json` or the buyers list (question 47). Cut the ledger entry down there too?
117. D11: the founder's first-message line (`introFounderLine`: "You have early access, so Stash is free until three months after launch, no card needed." / "…free until 15 April 2027…"), and that a founder whose own free week ends on or after the founder end gets the normal "7 days free" line (`founderIntro`). Right words?

**Run 7 (12 Nov 2026), Phase 9: foundations** (R7 is run 7; the number after it is the task; each default is one named constant or function)
118. R7 9.2: Tesco Express and Tesco Extra share one shop key (`TESCO`). Separate keys? **Answered 12 Nov 2026 (owner): Separate shops when prices differ. Built in task 15.4.**
119. R7 9.2: Two different receipt Clubcard prices for one item: the higher is shown, so a saving is never overstated. Right? **Answered 12 Nov 2026 (owner): Yes. Confirmed; no change.**
120. R7 9.2: Personal words in a typed item label ("Milk for Sarah") are allowed (phones, emails, links, account numbers and postcodes are refused); a typed label is only shared once two people type the same key. Tighter? **Answered 12 Nov 2026 (owner): Tighter. Built in task 15.4.**
121. R7 9.3: "forget Tesco" and "forget everything" keep "stop asking about Tesco"; there is no "you can ask about Tesco again". Add one? **Answered 12 Nov 2026 (owner): Add "you can ask about Tesco again". Built in task 15.1.**
122. R7 9.3: "forget everything" also removes saved bank details. Right? **Answered 12 Nov 2026 (owner): Yes, with a confirmation that says what goes. Built in task 15.1.**
123. R7 9.3: Ignores count across a question's family for good (two ever). Reset after an answer? **Answered 12 Nov 2026 (owner): Reset the ignore count after an answer. Built in task 15.1.**
124. R7 9.3: "I have a clubcard but it's my mum's" saves has-Clubcard. Acceptable? **Answered 12 Nov 2026 (owner): Stored as "has a Clubcard". Confirmed; no change.**
125. R7 9.5: Comparison sites for grocery prices: only trolley.co.uk (`GROCERY_COMPARISON_DOMAINS`). Others? **Answered 12 Nov 2026 (owner): Add sites only if accuracy needs it. Measured in task 19.2.**
126. R7 9.5: Grocery prices are UK only (11 grocers, `GROCERY_SHOPS`). A Nigerian grocer list? **Answered 12 Nov 2026 (owner): UK only. Confirmed; no change.**
127. R7 9.5: "around £50" is a suggested cap: enforced on results, never sent to Parallel. Send it? **Answered 12 Nov 2026 (owner): Send the price cap if it helps. Built in task 15.2, measured in task 19.2.**
128. R7 9.4: When a photo cannot be read but the message has words, only the words get a reply. Add a note about the photo? **Answered 12 Nov 2026 (owner): Add a note about the photo. Built in task 15.1.**
129. R7 9.5: A bare first name with no cue ("find jake headphones") can still reach Parallel; the person's own and their contacts' first names are removed from the query. Enough? **Answered 12 Nov 2026 (owner): Enough. Confirmed; no change.**

**Run 7, Phase 10: search, the basket question, receipts**
130. R7 10.1: Find results: adult items are blocked; weapons, vapes, alcohol and gambling products are searched like any other. Block more? **Answered 12 Nov 2026 (owner): Block weapons, vapes, alcohol and gambling. Built in task 15.2.**
131. R7 10.2: The basket question lives for the visit day and the next (`BASKET_QUEUE_DAYS` 2); the naira habit floor is ₦16,000. Right? **Answered 12 Nov 2026 (owner): Yes. Confirmed; no change.**
132. R7 10.3: A receipt whose lines fall short of the total by a tax-shaped gap is refused; the app offered "add as tax". Same here? **Answered 12 Nov 2026 (owner): Offer "add as tax". Built in task 15.4.**
133. R7 10.3: Receipts need only `MEDIA_ENABLED`; reconciled receipt prices are shared at once. Right? **Answered 12 Nov 2026 (owner): Yes. Confirmed; no change.**
134. R7 10.4: A typed price shows "(you said)" rather than "about". Right? **Answered 12 Nov 2026 (owner): Yes. Confirmed; no change.**
135. R7 10.4: Up to 6 items searched per basket (`BASKET_SEARCH_MAX`); "cheaper elsewhere" needs £1 / ₦2,000 and 15%. Right? **Answered 12 Nov 2026 (owner): Yes. Confirmed; no change.**
136. R7 10.5: Find page reads time out at about 10 s, which lost 9 of 12 live product pages. Allow longer (the reply already comes as a second message)? **Answered 12 Nov 2026 (owner): Wait longer for pages. Built in task 15.2.**
137. R7 10.5: Add a model key for the assistant so the live price check can run in full (about 60 Parallel requests)? **Answered 12 Nov 2026 (owner): Add a model key if it pays for itself; reuse an OpenAI key we already have. Task 19.2, key in `.env.bench`.**

**Run 7, Phase 11: split a bill**
138. R7 11.3: Anyone holding the group link can tap "I've paid" for any name; a claim is never money in. Keep? **Answered 12 Nov 2026 (owner): Keep. Confirmed; no change.**
139. R7 11.3: If the person texts STOP, should their open request pages stop working? Today they keep working until cancel, 60 days, or all paid. **Answered 12 Nov 2026 (owner): STOP ends open request pages. Built in task 17.2.**
140. R7 11.3: `SPLIT_PAGE_PER_IP` 30 a minute. Right? **Answered 12 Nov 2026 (owner): Yes. Confirmed; no change.**
141. R7 11.3: Should Cash App (a dollar rail) be on the allow-list for pound and naira users? **Answered 12 Nov 2026 (owner): Pay links per country; naira is bank transfer only (confirmed with "whatever works best"). Built in task 17.2.**
142. R7 11.1: The 10-person limit includes the person; friends' shares round down, the person carries up to n-1 pence; naira splits in whole naira. Right? **Answered 12 Nov 2026 (owner): Keep. Confirmed; no change.**
143. R7 11.1: Family words ("split £60 with mum") are never read as names, so such a split is not saved. Right? **Answered 12 Nov 2026 (owner): Recognise "mum". Built in task 17.2.**
144. R7 11.1, 11.4: For a person with no linked bank, "Jay paid me" only marks the share paid; their spending is unchanged. Right? **Answered 12 Nov 2026 (owner): Stash Assistant only works once a bank is linked; Plaid is the provider the owner wants, TrueLayer is the test one today. Built in tasks 18.1 and 18.3.**
145. R7 11.1: "I owe Jay £20" (money the person owes) is not built. Wanted? **Answered 12 Nov 2026 (owner): Build "I owe Jay £20" with a reminder. Built in task 17.3.**
146. R7 11.4: With a linked bank, Stash waits 24 hours after "I've paid" before asking "Has it arrived?" (`SPLIT_CLAIM_WAIT_HOURS`). Right? **Answered 12 Nov 2026 (owner): Check the bank: amount and name match marks paid; amount only asks. Built in task 17.1.**
147. R7 11.4: A "came in" note waits at most 7 days for a message going out anyway, then is dropped (`SPLIT_NOTE_DAYS`). Right? **Answered 12 Nov 2026 (owner): Important messages go at once; Codex submits the templates with computer use. Built in tasks 17.1 and 19.6.**
148. R7 11.2: The bank's full account number is kept sealed from link time until the person says yes to using it. Acceptable? **Answered 12 Nov 2026 (owner): Yes. Confirmed; no change.**
149. R7 11.2: The read-back shows only "the account ending 4821", not the account name. Show the name too? **Answered 12 Nov 2026 (owner): Show the account name too. Built in task 17.2.**
150. R7 11.2: After a "no" to using the bank's account, a re-link offers it again. Right? **Answered 12 Nov 2026 (owner): Yes. Confirmed; no change.**

**Run 7: the defaults the brief fixed, and what the code comments marked as owner questions** (151 to 172 from the brief and the code comments; 173 to 183 are what the Phase 12 and 13 reports raised that was not already asked here, renumbered; questions the reports repeated are merged into 166 to 171)
151. R7 brief: May searched (Parallel) prices be shared or reused? Parallel's Customer Terms 2(b)(i) say no. Default: no (`SHARE_SEARCH_PRICES` = `false`, `SEARCH_REUSE` = `'off'`); receipts and typed prices are shared. Ask Parallel in writing, with the data agreement and UK addendum still owed. **Answered 12 Nov 2026 (owner): Store searched prices and reuse them; on for now. The owner knows this goes against Parallel's terms as we read them (rule B, brief section 2). Built in tasks 16.1 and 16.2.**
152. R7 9.2: Should a deleted person's receipt prices leave the shared book? Default: their key is removed from every row, a loyalty price is rebuilt from who is left, and a row with no contributor left is deleted (`forgetUser`). **Answered 12 Nov 2026 (owner): Yes. Confirmed; no change.**
153. R7 9.2: How many people must agree before a typed price is shared, and how long is a price current? Default: 2 (`TYPED_PRICE_MIN_PEOPLE`), 30 days (`PRICE_FRESH_DAYS`; older shows as "last seen"); a reconciled receipt is shared at once; a searched page copy counts only if at most 1 day old (`MAX_COPY_AGE_DAYS`). **Answered 12 Nov 2026 (owner): Yes. Confirmed; no change.**
154. R7 10.2: How often may Stash ask what was bought? Default: one basket question a week for all shops (`BASKET_ASKS_PER_WEEK`), the same shop at most every 14 days (`BASKET_ASK_GAP_DAYS`), stopped after 2 ignored asks. **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Keep: one basket question a week, the same shop every 14 days. Confirmed; no change.**
155. R7 10.2: What makes a repeat shop "hurting the budget"? Default (`habitMatters`): its weekly cost is at least 10% of the week (`HABIT_SHARE_MIN`), or the visit took the day over, or the week is over or tight. "Its category is over target" is built but not yet passed in by the question's caller. **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Keep, and pass "its category is over target" into `habitMatters`. Built in task 15.3.**
156. R7 9.4: Keep receipt photos? Default: no. Only the shop, day, total and items are kept; bytes live in memory for one call. **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Photos are never kept. Confirmed; no change.**
157. R7 9.4: Is sending receipt and bank-screenshot photos to the AI provider acceptable under the privacy policy? Built, flag off (`MEDIA_ENABLED`); the policy needs updating before it is switched on. **Answered 12 Nov 2026 (owner): Yes; the policy says the photo is read and not kept (provider: OpenAI). Built in task 19.1.**
158. R7 9.5: Search limits. Default: 5 finds and 20 item lookups a person a day, 500 Parallel requests a day in all (`SEARCH_PER_PERSON_DAY`, `PRICE_LOOKUPS_PER_PERSON_DAY`, `PARALLEL_DAILY_CEILING`). **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Keep 5 finds, 20 lookups a person a day, 500 requests a day. Confirmed; no change.**
159. R7 10.1: Affiliate links on search results? Default: none. **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): No affiliate links. Confirmed; no change (whether to ever add them is question 190).**
160. R7 10.1: Search results longer than 600 characters? Default: yes, up to 900 for a find only (`FIND_LIMIT`). **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Keep 900 characters for a find. Confirmed; no change.**
161. R7 11.2: A real pay-by-bank link (money moved by a provider)? Not built: the link is a page that shows how to pay. A true payment link needs a regulated provider and an owner decision. **Answered 12 Nov 2026 (owner): Hold until bank linking with Plaid. Nothing built.**
162. R7 11.2: Which pay links are allowed? Default: the seven hosts in `PAY_LINK_HOSTS` (`monzo.me`, `paypal.me`, `revolut.me`, `wise.com/pay`, `cash.app`, `paystack.com/pay`, `flutterwave.com/pay`). **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Follows 141: the allow-list is per country. Built in task 17.2.**
163. R7 11.1: Split limits. Default: 5 a day, 10 people, £2,000 / ₦2,000,000 (`SPLITS_PER_DAY`, `SPLIT_MAX_PEOPLE`, `SPLIT_MAX_MINOR`). **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Keep the split limits. Confirmed; no change.**
164. R7 11.1: Splitting a receipt item by item on the page? Not built: equal or typed amounts only (the maths is ported). **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Item-by-item splitting is not built. Confirmed; no change.**
165. R7 12.3: May Stash change the plan by itself for small changes? Default: no, every change needs a yes. **Answered 12 Nov 2026 (owner): Small changes may be automatic, with a notice. Built in task 18.2.**
166. R7 12.3: Which goes first in the Sunday review: money question, suggestion, leftover offer? Default: in that order. Should that order also hold when no suggestion is due? (12.3) **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Money question, then suggestion, then leftover offer, always. Built in task 15.3.**
167. R7 13.2: Should "£120 until the 15th" become the budget? Default: no, an answer only (`runwayTurn` stores nothing). It runs under `CATEGORY_PLAN_ENABLED` and has no flag of its own; should it? **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Runway gets its own switch `RUNWAY_ENABLED`; it still stores nothing. Built in task 15.3.**
168. R7 13.2: "Until the 5th" said on the 10th means the 5th of next month (`ROLL_PAST_ORDINAL_TO_NEXT_MONTH`), and a month and day within 92 days is next year (`NEXT_YEAR_WITHIN_DAYS`). Confirm, or ask? **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Keep rolling to next month, and say the full date in the answer. Built in task 15.3.**
169. R7 12.1: A budget by category needs 4 full weeks of history (`PLAN_MIN_WEEKS`; the brief said 8 to 12 weeks) and reads the latest 12 (`PLAN_WEEKS`). 4 or 8 as the minimum? (12.1) **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): 6 weeks as the minimum (the owner's answer to 173). Built in task 15.3.**
170. R7 12.2: The words read as categories ("going out", "groceries", "takeaway", "fuel"; `CATEGORY_WORDS`). Add drinks, gym? Is "drinks" Food or Entertainment, and where does "gym" go? (12.2) **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): "drinks" is Entertainment; "gym" is Health if that category exists, else Other. Built in task 15.3.**
171. R7 13.1: A screenshot row is added only at confidence 0.5 or more (`MIN_ROW_CONFIDENCE`), and a bill, subscription, rent or savings row is left out (the plan already sets bills aside). Right? **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Screenshots stay built but switched off: with 144 every person has a linked bank. Confirmed; no change.**
172. R7 doc: Should `basket_ask`, `split_nudge` or `plan_suggest` ever go outside the 24-hour window as WhatsApp templates? Default: no, inside the window only (`KIND_RULES`); draft texts are in `docs/whatsapp-templates.md` section 7. **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Only "money arrived", "is this from Max?" and an owed reminder may be templates; the basket question and plan suggestions stay inside the 24-hour window. Built in task 17.1.**
173. R7 12.1: Accuracy bar. Across 50 draws the category plan is at parity with the plain long-run average over 20 weeks (median ratio 1.00, range 0.85 to 1.13), and better for a lumpy shopper over the next 4 weeks and on a one-off spike; the original bar "never worse than naive over 4 weeks" was replaced because 4 weeks of synthetic data is noise. Is that the bar you want? **Answered 12 Nov 2026 (owner): At least 6 weeks. Built in task 15.3 (also settles 169). "Large one-off payments should trigger Solon", said in this answer, is parked: it is question 189.**
174. R7 12.1: `EARN_MARGIN` 0.95: a noisier forecasting method must beat the steadier one by 5% to be used. Right? **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Keep 5%. Confirmed; no change.**
175. R7 12.2: With no plan saved, "how's food" is answered as before. Suggest building a plan instead? **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Suggest building a plan, once. Built in task 15.3.**
176. R7 12.2, 13.2: A bare "£120 until Wednesday" said on a Wednesday asks which Wednesday instead of logging a spend. OK? **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Keep asking which Wednesday. Confirmed; no change.**
177. R7 12.3: Save income and bills with the plan, so a new goal does not trigger a rebuild suggestion (today the rebuild reason reads the weekly figure)? **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Save income and bills with the plan. Built in task 15.3.**
178. R7 12.3: The suggestion floor is £5 / ₦10,000 (`SUGGEST_MIN_CHANGE`), with 5% of the week (`MATTERS_SHARE`). Right? **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Keep £5 / ₦10,000 and 5%. Confirmed; no change.**
179. R7 12.3: Should an ignored suggestion be snoozed, rather than coming back every Sunday? (Only a no or a yes snoozes today.) **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): An ignored suggestion is snoozed 14 days. Built in task 15.3.**
180. R7 12.3: A gig worker whose weekly figure swings gets a rebuild suggestion most fortnights. Suppress it for variable income? **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Variable income: suggest a rebuild only when the 4-week average has moved 10%. Built in task 15.3.**
181. R7 13.2: Runway counts the end day (a lower daily figure, so Stash never promises more than the money allows). Count to the day before instead? **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Keep counting the end day. Confirmed; no change.**
182. R7 13.1: Screenshots add only today's and yesterday's rows (yesterday when it is a counted day). Allow earlier counted days of this week? **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Screenshots stay built but switched off: with 144 every person has a linked bank. Confirmed; no change.**
183. R7 13.1: A typed log of the same amount within 3 days that names no shop leaves a screenshot row out as "may already be counted", so a real second spend can be lost unless typed. Ask instead? **Answered 12 Nov 2026 (orchestrator, on the owner's "do what makes sense"): Screenshots stay built but switched off: with 144 every person has a linked bank. Confirmed; no change.**

**Run 8 (12 Nov 2026): what the owner's answers left open** (R8 is run 8; the number after it is the task that raised it; the list is section 11 of `docs/stash-assistant/BUILD-LOOP-RESUME-5.md`)
184. R8 16.1: Has Parallel agreed to Stash storing searched prices and reusing them for other people? Default: on (`SHARE_SEARCH_PRICES`; the owner's answer to 151), against Parallel's Customer Terms 2(b)(i) as we read them; the owner is talking to Parallel. If the answer is no, set `SHARE_SEARCH_PRICES=0` (no code change).
185. R8 19.2: Which OpenAI key does the deployed assistant use? The run uses the benchmark key (`.env.bench`) for the live check only; the key for real use is the owner's to set on the host.
186. R8 19.1: Will you publish the privacy policy additions drafted in 19.1 (photos read by the AI provider and not kept, Parallel as a processor, bank details kept for splits, shared prices)? It is needed before the photo and search features are switched on.
187. R8 18.3: Plaid sandbox and production keys, and Plaid's approval for UK data, are the owner's to get. Until then Plaid as the UK bank provider is unproven against the real service.
188. R8 19.6: The new templates are submitted by task 19.6 and Meta's approval is awaited. Should the older templates in section 4 of `docs/whatsapp-templates.md`, still not submitted, be submitted too?
189. R8 15.3 (from 173): "Large one-off payments should trigger Solon" (the owner's words, parked): what should Stash say, and when? Nothing built.
190. R8 15.2 (from 159): Affiliate links on search results? Left off. A revenue choice, not a technical one.
191. R8 18.1: What should billing and the free week do while a person's bank link is broken? Listed only if the code does nothing about it; check `reports/PHASE-18.md` before asking.

That is 106 open questions: 59 from before Phase 8 (58 from the reports and one found while writing this file, number 68), 30 from Phase 8 (73 to 107, less 82, 85, 86, 105 and 106), 2 from the final review (108 and 110), 7 from building the owner's decisions of 11 Nov 2026 (111 to 117) and 8 added by run 8 (184 to 191). All 66 of run 7's questions (118 to 183) were answered on 12 Nov 2026, 40 by the owner and 26 by the orchestrator on the owner's "do what makes sense"; they keep their lines, each marked **Answered**, and are not counted as open. Ten questions (69, 70, 71, 72, 82, 85, 86, 105, 106 and 109) were settled by the owner on 11 Nov 2026, nine from before Phase 8 (2, 43, 46, 48, 49, 51, 53, 66 and 67) were dropped as settled by the owner's earlier answers, and eleven earlier ones before that (section 14.5).

**Run 10 (16 Nov 2026): the owner's answers to the open questions of `docs/stash-assistant/RUN10-OPEN-ITEMS.md` section D** (answered by the owner in the build chat, 16 Nov 2026)
192. R10 D1: Plaid "transferring system": reading only, or sending too? **Answered 16 Nov 2026 (owner): "yes we should be able to transfer money". Built: #295, #297, #298, behind `SEND_MONEY_ENABLED` (on for the demo only). Promise P3 becomes: "Stash never moves money without your approval at your bank". Every payment is approved by the person in their own bank (Plaid hosted Link, strong customer authentication); Stash only sets it up after a bare YES. Before real users: Plaid's production approval for Payment Initiation, an FCA position, privacy and terms lines for saved payees, and new website wording (the early-access page says "Stash can never move your money").**
193. R10 D2: The wait after a photo with no words. **Answered 16 Nov 2026 (owner): keep 8 s.**
194. R10 D3: A late "split this with Jay" replaces "Add this £X?" with the split read-back. **Answered 16 Nov 2026 (owner): keep.**
195. R10 D4: A bank screenshot with split words and no linked bank: offer to add the other payments afterwards? **Answered 16 Nov 2026 (owner): keep (no, one line says so).**
196. R10 D5: A screenshot with several payments: ask which, naming the newest two. **Answered 16 Nov 2026 (owner): keep. And Stash Assistant is only available to people with a linked bank: they must link their bank to use it. `BANK_REQUIRED=1` on the demo.**
197. R10 D6: UK "own account" / "to self" transfers treated as own money with no question (`UK_OWN_WORDS_ARE_OWN`). **Answered 16 Nov 2026 (owner): "always ask, we don't want there to be an issue; give them the option if they want it automatic". Built: #294, `UK_OWN_WORDS_ARE_OWN = false`. Such transfers are asked about and counted until answered; "stop asking about own account transfers" makes them automatic for that person, and "ask me about own account transfers" undoes it.**
198. R10 D7: Keep each linked account's last digits (the mask). **Answered 16 Nov 2026 (owner): yes. Built: #283 (`ACCOUNT_MASK_ENABLED`, on for the demo); the privacy policy says so (#293, live 16 Nov).**
199. R10 D8: Follow-up memory, 30 min live, 24 h by name, then deleted. **Answered 16 Nov 2026 (owner): keep.**
200. R10 D9: Offer once to make a subject a goal. **Answered 16 Nov 2026 (owner): keep.**
201. R10 D10: `SPLITS_PER_DAY`. **Answered 16 Nov 2026 (owner): keep at 5.**
202. R10 D11: One combined reply for a photo plus "spent £4 on coffee" (A3), and skipping a just-declined receipt (A5). **Answered 16 Nov 2026 (owner): keep (both built, #282 to #290).**

## Security run (16 Nov 2026)

Questions 203 to 234 are in `PLAN.md` section 14.1 ("Security run"), from `docs/stash-assistant/SECURITY-BUILD-BRIEF.md` section 5 and the run's builders and reviewers. The security branch numbered them 192 to 223; each moved up by 11 when it was merged with run 10 (16 Nov 2026), whose answers above keep 192 to 202.

235. S P3 (after owner answer 192, sending money): With Face ID on (`PASSKEY_ENABLED=1`), should a payment to a NEW payee need a Face ID check before the approval link is sent? Default built: no; the bank's own approval is the check. (Also in `PLAN.md` 14.1.)
236. S P4 (sending money, private mode): with private mode on, send money's own chat replies (the read-back of a saved payee: the account holder's name and last 4 digits; the approval link) go in clear, so whoever holds the phone can read them by starting a send and saying no. Should they go behind the Face ID link like other locked answers? Default built: no (they go in clear); the background "Sent: ..." status lines ARE hidden in private mode and for a quiet number.
237. S P4 (sending money, a new payee): built with `PASSKEY_ENABLED=1` and `SEND_MONEY_ENABLED=1`: saving a new person to pay adds one notice line ("A new person to pay was saved. Not you? Reply NOT ME."), NOT ME removes people to pay saved in the last 12 hours, and a name that looks like a saved one (or mixes alphabets in one word) is refused. Is that right, and is the cost acceptable (the phone holder can also strip a payee the owner saved in the last 12 hours; the owner cannot save "Mùm" beside "Mum")?
238. S5.2 (sending money): the emergency stop now clears every saved person to pay and any send waiting for its YES, so people type them again afterwards (a planted payee is the classic fraud after a break-in). Keep that? Default built: yes, cleared and counted.
239. S3 (sending money): payments set up from chat are kept as the last 20 per person, with no age limit, and there is no "forget payee" or "my payees" command. Add an age limit and those commands? Default built: neither.
