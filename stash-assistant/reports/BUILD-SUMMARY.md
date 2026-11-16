> **Security run (16 Nov 2026): protecting people's data.** Branch `feat/assistant-security` from 44ac324c (brief `docs/stash-assistant/SECURITY-BUILD-BRIEF.md`, main checkout). Four promises, each pinned by tests and tied to the public page by `test/securityClaims.spec.ts`: data not used to train AI (P1), balances and payments private to the person (P2), Stash never moves money without your approval at your bank (P3; it read "Stash cannot move money" until the owner's answer to question 192, 16 Nov 2026, that sending money is allowed: `src/bank/plaid.ts` stays read-only, the one payments file `src/bank/plaidPayments.ts` refuses every call unless `SEND_MONEY_ENABLED=1`, and the person approves each payment in their own bank's app), someone holding the phone cannot redirect money or take the record (P4). Always on: read-only bank allow-lists (Plaid, TrueLayer, Mono), Plaid Auth only with `SPLIT_ENABLED=1`, `SIMULATOR=1` beside live settings refuses to start, one model choke point (`assertModelSafe`), page headers on every HTML page, the isolation sweep, `npm run retention:report`, `npm run rekey`, `npm run lockdown`. New switches, off unless exactly '1', in the order to turn them on: `PROVIDER_GUARD` (+ `CONFIRMED_PROVIDERS`, empty by default), `SECRET_GUARD_ENABLED`, `SECURITY_WATCH_ENABLED`, `PASSKEY_ENABLED` (after the final web address), `DORMANT_GUARD`, `DATA_VIEW_ENABLED`, `SAFETY_ANSWERS_ENABLED`, `SCAM_GUARD_ENABLED`, `SEAL_SIDE_FILES`, `RECORD_RETENTION` last after its report and a backup. `SEND_MONEY_ENABLED` is run 10's product switch, not this run's (PLAN 17.3). Commits f3df616a to 6f59b16f (10), docs and the claims test after. Base gates: tsc 0, vitest 0 (177 files, 8,195 passed, 2 skipped), e2e 0, eval:plan 0; final gates and the S7.3 review are the orchestrator's. No dependency added; `package.json` gained three scripts. Not deployed; no switch on. Owner documents: `docs/security-page.md` (draft), `docs/security-runbook.md`, `docs/privacy-additions.md`. Owner questions 203 to 239 (PLAN 14.1; 184 to 191 were already taken, and 192 to 202 are the owner's run 10 answers: the security branch's 192 to 223 each moved up by 11 at the merge, and 235 was added after it). Reports: SECURITY-PHASE-1.md to SECURITY-PHASE-7.md, SECURITY-STATE.md. Not built: a key service, SIM-swap checks, an email channel, the export fallback for phones without passkeys, a support reset. Pre-existing bug seen, not fixed: "show my transactions" throws in `spendListReply` (question 227).

> **Run 10 (16 Nov 2026): photos with context, Plaid transfers read correctly, conversation follow-ups.** Branch `feat/assistant-image-wait-transfers-context` from 99c0165f (live demo). New switches, off unless exactly '1': `PHOTO_SPLIT_ENABLED`, `PHOTO_WAIT_ENABLED` (+ `PHOTO_WAIT_MS`), `CONVO_TOPIC_ENABLED`. Always on: Plaid transfer fixes (27.1, 27.3, 27.4, 27.6, constant `UK_OWN_WORDS_ARE_OWN` for 27.5) and split candidates skipping the person's own moves. Plaid sandbox ground truth captured (`check:plaid -- transfers`). Gates on b8c44bcb: typecheck 0, vitest 0 (174 files, 8,143 passed, 2 skipped), e2e 0 with `out/` identical, eval:plan 0. Per-part Opus reviews PASS (A round 2, B round 3, C round 3); Fable final review PASS in round 3 (4 findings fixed). Not built: account mask (owner question 7). Reports: PHASE-26.md to PHASE-29.md, RUN10-STATE.md. Owner questions: brief section 9 plus the builders' additions in the PR.

> **Run 9 (15 Nov 2026): fixes from the run 8 review, several banks, STOP keeps the bank, pause while locked, big payment note, affiliate links, retention.** Branch `feat/assistant-run9` from f7aced62, merged with the product tip 507426d1. Every new behaviour behind a switch off unless exactly '1': `MULTI_BANK_ENABLED`, `CONSENT_WARN_ENABLED`, `STOP_BANK_ENABLED`, `LARGE_PAYMENT_ENABLED`, `AFFILIATE_ENABLED` (+ `SKIMLINKS_ID`); 22.1 rides on `BANK_REQUIRED`; 20.1 and 20.2 apply always. Gates on the merge: typecheck 0, vitest 0 (159 files, 7,730 passed, 2 skipped), e2e 0 with `out/` identical, eval:plan 0. Independent review PASS in round 2 (2 multi-bank findings fixed). Template submission not done: the Twilio account has only the sandbox sender. Reports: PHASE-20.md to PHASE-25.md, RUN9-STATE.md. UNVERIFIED: TrueLayer `consent_expires_at` (Terra T-B4), Skimlinks redirect live, real provider pause/resume.

> **Offline candidate ready for review (14 Nov, 19:10).** Added five combined-feature journeys, refreshed PLAN/REPORT and prepared `RUN8-REVIEW-HANDOFF.md`. Isolated snapshot: typecheck 0, 7,342 tests passed / two skipped, e2e 0, eval:plan 0; five demo files byte-identical to run-8 base. The new off-mode test exposes a legacy £120 runway sentence being counted as spending; reproduced at the base and preserved explicitly for review. No independent/final review started. Live-check gaps remain, with the 150-request limit exhausted. Local and uncommitted; nothing deployed.

> **Run 8 continuation (14 November 2026): in progress, local only.** Phases 15–17 have recorded PASS verdicts in `RUN8-STATE.md`. Phase 18 builds/reworks are committed through `6e78de3b`; their final review results remain pending recovery. Phase 19 now has a tested cap-on/cap-off benchmark option and a live baseline: 100 Parallel requests, eight checked prices from nine attempted product finds, three skipped. The follow-up used 40 requests for groceries (9 checked prices from 20 items, no Clubcard prices) and 10 for one cap-off find. Total: 150/150 requests; no further live calls in run 8. The full comparison, extra-site trial, stored-price live proof and cost accounting remain incomplete.
>
> Resume checks: typecheck 0; full Vitest 7,336 passed, two skipped; targeted benchmark tests after the additional payload assertion: 10 passed; e2e 0, tracked demo output unchanged. No dependency changes, push, deployment or real messages. New reports: `PHASE-15.md` through `PHASE-19.md`. Phase 19's combined-switch acceptance test, final review and template submission remain outstanding. Back up the database before any future deployment: this branch uses schema v3.

> **Run 7 (12 Nov 2026, overnight): Atlas search, basket question and receipts, split a bill, category budget and suggestions, runway, screenshots.** Branch `feat/stash-assistant-product` (local only, not pushed, nothing deployed). Base ed0e0ec5, tip a01f5a5c (55 commits). Final gates on a01f5a5c (keys unset, each alone, no pipe): typecheck exit 0; vitest exit 0, 129 files, 6,458 passed, 2 skipped; e2e exit 0, every persona 0 problems, `out/` byte-identical to ed0e0ec5. Every new feature is behind a flag that is off by default (`SEARCH_ENABLED`, `MEDIA_ENABLED`, `BASKETS_ENABLED`, `SPLIT_ENABLED`, `CATEGORY_PLAN_ENABLED`, `SCREENSHOT_ENABLED`); with all off the service behaves as at ed0e0ec5 except two deliberate privacy changes (PLAN 15.1). No dependency added. Database schema v1 -> v2 (the code on Railway, d52e688c, refuses v2: back up before deploying). Brief: `docs/stash-assistant/BUILD-LOOP-RESUME-4.md` (STASH_AI-main, untracked). Reports: `reports/PHASE-9.md` ... `PHASE-13.md`, `reports/RUN7-STATE.md`. Product description: `PLAN.md` section 15.
>
> | Phase | State | Tasks (rework rounds) |
> |---|---|---|
> | 9 foundations | done | 9.1 (0), 9.2 (1), 9.3 (1), 9.4 (0), 9.5 (1) |
> | 10 search, basket question, receipts | done | 10.1 (1), 10.2 (1), 10.3 (1), 10.4 (0), 10.5 live check Parallel-only (60 requests; no model key, so no price extracted live) |
> | 11 split a bill | done | 11.1 (1), 11.2 (1), 11.3 (1), 11.4 (2) |
> | 12 budget from spending + suggestions | done | 12.1 (1; accuracy bar changed, owner question 173), 12.2 (1), 12.3 (1) |
> | 13 from the app | done | 13.1 (1), 13.2 (1); 13.3 skipped (optional) |
> | 14 documents, tests, final review | done | 14.1 docs; Sonnet end-to-end test (owner's request) found 5 defects, then 3 more after the fixes: all fixed; Fable final review round 1 found 5, round 2 PASS; 3 leftovers fixed after |
>
> Nothing parked. One gated open case: a bare "yes" more than 30 minutes after a "Has Jay paid?" nudge gets the help line (`OPEN_QUESTION_MS`, owner question 8). New owner questions: 118 to 183 (`reports/OWNER-QUESTIONS.md`). Before real users (PLAN 14.3): Parallel key on the host and Parallel's written answer on sharing/reuse + DPA/UK addendum; privacy policy and terms for photos, Parallel, stored bank details and shared prices; real-provider checks (Twilio media host, LoopMessage attachments, vision on each model, TrueLayer/Mono account numbers, Monzo link format); a model key so the live price check can run in full; the three new WhatsApp templates; a database backup before the first deploy; flags switched on one at a time.

> Current hosting decision: stay on the Railway trial. The owner superseded the earlier Hobby approval; do not submit the paid upgrade.

> Latest continuation (11 November 2026): owner decisions implemented, `/start` website and Railway waitlist service deployed. See [RUN6-STATE.md](RUN6-STATE.md) for live versions, checks and remaining provider/hosting-plan setup. All remaining owner questions: [OWNER-QUESTIONS.md](OWNER-QUESTIONS.md).

# Build summary (10–11 Nov 2026, after run 5)

Branch `feat/stash-assistant-product` (local only, not pushed, no pull request, nothing deployed). Last code commit 6d52b2e2 (task 8.6's reviewer-proven fix); docs and reports on top (8.8 at 82e6c80b, Phase 8 report a7772946).
Final gates on a7772946 (keys unset, each run alone, no pipe): **typecheck exit 0; vitest exit 0, 81 files, 4,550 passed, 1 skipped; e2e exit 0**, sam/priya/jay/alex 0 problems each, guard.log 4 rejected replies. The Fable final reviewer re-ran all three on its own scratch copy with the same result.
No live call to Twilio, LoopMessage, TrueLayer, Mono, Stripe or any model was made. The live server on 4400/4401 (PIDs 79226/79149) was not touched. A server on port 4410 (PID 20267, started 10 Nov 15:02 from the product worktree) is still running; nothing in the build claims it.
Dependencies: none added or changed across the whole build; `package.json` gained five scripts (`migrate:json`, `backup`, `metrics`, `eval:replies`, `waitlist:welcome`) and `engines.node` became `>=22.5`; `package-lock.json` unchanged.

| Phase | State | Final commit | Tests passed | Rework |
|---|---|---|---|---|
| 0 one codebase | done | c697246a | 1,771 | 2 rounds (memory merge) |
| 1 real time | done | 7c401a86 | 1,942 | up to 2 rounds per task |
| 2 live bank data | done | 1ce45ab5 (report 504864d5) | 2,670 | 2.1: 2 rounds + fixer + 2nd reviewer + 1 extra; 2.2/2.3: runs 1–3 (parked, then targeted fixes); 2.4: 2 rounds + Opus fixer + fresh reviewer; 2.5: 2 rounds |
| 3 lock it down | done | a9359d99 (report bd3f6cfd) | 2,876 | 3.1: 0; 3.2: 1 round; 3.3: 0 |
| 4 understand people | done | b1df113a (report 6266b003) | 3,501 | 4.1, 4.3, 4.4: 2 rounds + Opus fixer + fresh reviewer + 1 follow-up + the confirming reviewer's proven fix (not separately re-reviewed); 4.2: 2 rounds |
| 5 billing and stopping | done | ca4b9894 (report e13155ea) | 3,766 | 5.1: 1 round; 5.2: 2 rounds; 5.3: 1 round |
| 6 ready to run | done | 7aeac095 (report 434ea672) | 3,914 | 6.1: 1 round; 6.2: 0; 6.3: 1 round |
| 7 the plan | done | 24c7a1c5 | 3,914 | 1 round (docs) |
| 8 gaps, fixes, waitlist mode (run 5) | done | 6d52b2e2 code, 82e6c80b docs (report a7772946) | 4,550 | 8.1, 8.3, 8.2, 8.5, 8.7, 8.8: 1 round each; 8.9: 0; 8.4: 2 rounds; 8.6: 2 rounds + Opus fixer + fresh reviewer + 1 follow-up + the confirming reviewer's proven fix (not separately re-reviewed) |

Final review (run 5): **Fable, `VERDICT: PASS` in round 1 of 3, no findings**; cross-task probes (a)–(g) all passed (`reports/PHASE-8.md`, "Final review"). Nothing open after the final review.
Reports: `stash-assistant/reports/PHASE-0.md` … `PHASE-8.md`, `RUN5-STATE.md` (run 5 log). The product as it now is: `stash-assistant/PLAN.md`. Current known limits: `stash-assistant/REPORT.md`.

## Failed, parked
None in run 5 (none in run 4). Tasks ending on a reviewer-proven fix, not separately re-reviewed (stop rule step 2): 4.1, 4.3, 4.4 (run 4) and 8.6 (run 5, commit 6d52b2e2).

## Accepted limits in the unsafe direction
Each phase report lists its own; `REPORT.md` "Known limits now" holds the current set, and PLAN.md 14.4 points to it. Run 5's are in `reports/PHASE-8.md`. The ones most worth the owner's attention now:
1. Spend sentences still logged as spends, identical to before: deposits, "into savings", invoices; "£5 thou"; "yday"/"last nite" on today; "£30 lunch money" alone.
2. A guard reply can still attach a right engine figure or date to the wrong thing; "today"/"tonight" are always allowed (unchanged).
3. Founders match by phone only (`FOUNDER_MATCH_BY_EMAIL = false`); a buyer who joins from another phone is not let in during the beta.
4. A founder with a live subscription keeps being charged through the founder months.
5. Waitlist mode: "delete my data" only opts out; `/api/signup` still makes silent accounts.
6. Without approved WhatsApp template SIDs nothing proactive reaches a WhatsApp user outside 24 hours (held, not lost; the free period can end with the link going on their next text).
7. Stopped users' bank feeds still sync (data kept, nothing sent); lower-case names are still saved as the person's own plan (unchanged).

## Every open owner question (copied from PLAN.md section 14.1)

Every open question, once. The numbers are stable because other files cite them: a question dropped as settled leaves its number unused (section 14.5), and the questions found in Phase 8 are 69 to 107. The tag at the end says where it came from: P0, P1, P3, P4, P5, P6 are the question number in that phase's report; Phase 2 has three lists, P2a (run 1), P2b (run 2) and P2c (run 4, "new in run 4"); P8 is Phase 8 (run 5), with the task that raised it (8.1 to 8.9) or A to F for the assumptions built from the owner's nine answers (`docs/stash-assistant/BUILD-LOOP-RESUME-3.md`). Defaults are what the code does today; each is one named constant or function, so a change is small.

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
69. A (P8): the Nigerian price is ₦6,000 a month (`NG_MONTHLY_DEFAULT_KOBO` = 600,000 kobo; `PRICE_NG_MONTHLY` overrides it), charged through Stripe in NGN. Confirm the figure, and that the Stripe account can charge NGN; Paystack later (`PaymentProvider`).
70. B (P8): "3 months" is three calendar months from `LAUNCH_DATE` (`FOUNDER_FREE_MONTHS` = 3, `founderEndDay`; a day the month lacks rolls later), and with `LAUNCH_DATE` unset the product is in beta and no clock has started. Right?
71. C (P8): before `LAUNCH_DATE` only founders (paid-waitlist buyers, and anyone who paid before subscriptions were tracked) can sign up or be let in by `*`; anyone else gets nothing created and a line pointing to the waitlist (`betaOpen`, `allowListAdmits`, `waitlistFirst`). Right?
72. D (P8): "delete my data" and a full refund cancel the Stripe subscription at once, not at period end (`cancelNow`, `cancelSubscriptionNow`). Right?
73. E (P8): the morning reminder is a second message that day only when it carries something important, otherwise it is that day's one message (`reminderImportance`, `CAP_EXEMPT`, `capExempt`, section 3.7). Right?
74. F (P8): "automatic access" means a founder is let in the moment they sign up or text from their phone; Stash never messages them first, except the one welcome of `npm run waitlist:welcome`. Should Stash also email buyers an invite when the beta opens?

**Phase 8, task 8.1: WhatsApp window and templates** (each default is a named constant in `src/transport/templates.ts`)
75. P8 8.1: outside the window at most one template a day, carrying the lead part only (`MAX_TEMPLATES_A_DAY` = 1, `OUTSIDE_WINDOW_CARRIES`); a promised event or subscription text can then wait a day. Keep?
76. P8 8.1: every template whose button opens the pay page is submitted as MARKETING (`PAY_LINK_CATEGORY`; seven at this commit: `stash_trial_pay_link`, `stash_trial_ended_link`, `stash_founder_pay_link`, `stash_founder_ended_link`, `stash_payment_check`, `stash_subscription_ended`, `stash_refund_ended`), everything else UTILITY. Or submit them as UTILITY and accept Meta's re-categorisation?
77. P8 8.1: the weekly recap template carries the headline and next week's amount, ending "Reply to this message for the full recap."; the full review follows once they reply. Right wording?
78. P8 8.1: an `en_GB` set and an `en` set for `+234` numbers (`TEMPLATE_LANGUAGES`, `EN_PREFIXES`), or one set for everyone?
79. P8 8.1: a template send that times out uses the day's template and the day's message (it may have gone; only a provider's no gives them back). Keep?

**Phase 8, task 8.3: billing, founders, launch**
80. P8 8.3: founders are read only from the buyers CSV of the early-access Payment Link (`data/early-access-buyers.csv`, from `scripts/early-access-buyers.ts`) and `paidAt`-only records. Should paid entries in `data/waitlist.json` (the `/waitlist` page's own file) count as founders too?
81. P8 8.3: the manual-cancel operator line carries the Stripe subscription id (the only handle left after a delete). Fine in the logs?
82. P8 8.3: a founder with a live subscription (who paid early) keeps being charged through the founder months; nothing pauses it. Pause or credit it?
83. P8 8.3: a founder who joins so late that their own free week ends after the founder end is told "free founder months end tomorrow" about what is really their own free week (`founderClock`, `lc.founderEndsTomorrow`). Reword for them?
84. P8 8.3: a Stripe 404 on cancel counts as already cancelled (`cancelSubscriptionNow`). Right?
85. P8 8.3 (found while writing this file): the first chat's `intro` still says "You get 7 days free, no card needed" to a founder, who is free for months. Reword for founders (`lc.intro`)?

**Phase 8, task 8.2: public sign-up and the open allow-list**
86. P8 8.2: `FOUNDER_MATCH_BY_EMAIL` = false overrides assumption F's "by phone or email" until emails are verified (an unverified email would let anyone claim a founder's place). Keep it off, or verify emails?
87. P8 8.2: `CLEAR_DISPUTED_SIGN_UP` = true clears the name and email when a second sign-up for a never-texted number disagrees, only when nothing is at stake (no payment, subscription or linked bank). Keep?
88. P8 8.2: the wording of the new lines: `signUpFirst`, `waitlistFirst` (`src/copy/replies.ts`) and `betaSignupNote`, and the waitlist and holding lines in 5.6.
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
105. P8 8.9: `POST /api/signup` still creates accounts in holding mode. Switch it off with `WAITLIST_MODE`?
106. P8 8.9: "delete my data" in holding mode only opts the number out and deletes nothing: a data-deletion request is not actioned. Handle by hand, or delete the ledger entry?
107. P8 8.9: the ledger key is an unsalted SHA-256 of the number (`numberKey`), so a leaked ledger could be checked against a list of numbers. Add a secret salt?

108. P8 final review: a plain morning reminder followed by a promised part (Sunday review, free-period step, plan text, subscription reminder) makes two messages that day, looser than assumption E ("otherwise it is that day's one message"). `promisedAfterPlainReminder` / `plainReminderDay` in `src/scheduler/scheduler.ts`. Keep, or hold the reminder when the promise is already known at 08:30?
109. P8 final review: founders are read from the early-access buyers CSV (`EARLY_ACCESS_BUYERS_FILE`), refreshed only when `scripts/early-access-buyers.ts` is run by hand, while `npm run waitlist:welcome` reads Stripe live. A buyer who signs up before the CSV is refreshed is refused during the beta and treated as a normal free week after launch. Refresh the CSV on a schedule, or read Stripe at sign-up?
110. P8 final review: names of other people the person types themselves ("lent John Okafor £20") reach the model as typed (only phones, emails, account-like numbers and bank-text names are masked). Mask typed names too, at some cost to reply quality?

That is 101 open questions: 59 from before Phase 8 (58 from the reports and one found while writing this file, number 68), 39 from Phase 8 (69 to 107) and 3 from the final review (108 to 110). Nine questions from before Phase 8 (2, 43, 46, 48, 49, 51, 53, 66 and 67) were dropped as settled by the owner's answers, and eleven earlier ones before that (section 14.5).


## Not verified against the real providers (PLAN.md 14.2)

No live call to Twilio, LoopMessage, TrueLayer, Mono, Stripe or any model was ever made (rule of the build). Written from documents, marked in the code:
1. LoopMessage's webhook sends the dashboard's webhook value back as the `Authorization` header, and the inbound `message_id` field (`src/transport/loopmessage.ts`, `routes.ts`, `.env.example`).
2. Mono's date format for the transactions call, `DD-MM-YYYY` (`monoDate`, `src/bank/mono.ts`).
3. Mono's "reauthorisation required" signal, in an error body or in a 200 body (`monoNeedsReauth`).
4. Mono's unlink call for delete, `POST /v2/accounts/{id}/unlink` (`revoke` in `mono.ts`).
5. TrueLayer's `to` date being exclusive, so the next day is asked for (`trueLayerTo`).
6. TrueLayer's delete-the-credential call (`revoke` in `truelayer.ts`).
7. Mono's instant-transfer narration shapes (`NIP/GTB/JOHN DOE/TRF FOR RENT` and the others used in `test/naira.spec.ts`; `NIP_NARRATION` in `src/engine/moves.ts`).
8. Whether Mono's redirect adds a `state` parameter (the code accepts a callback with no `state`, and refuses one with another link's).
9. Stripe's `invoice_payments` lookup used to place a refund (`invoiceOfPayment` in `src/server/stripe.ts`).
10. Meta's WhatsApp rules as written in `docs/whatsapp-templates.md` (every line marked `[check]`), and the Claude (`claude-opus-5-5`, a beta header) and OpenAI reasoning-model paths, proven only against mocked transports.
11. A power cut mid-write (a kill is tested; `synchronous=FULL` is set), a production-sized database, and a long real run of the ticker (proved with fake timers and process probes, not real days).
12. Twilio's Content API as built (task 8.1, `sendWhatsAppTemplate`, `templateSid`): `ContentSid` and `ContentVariables` with no `Body`, a URL button's token as the variable after the body's, the SID shape `HX` + 32 hex characters, and an HTTP 4xx meaning the message certainly was not sent (so the day is left free).
13. Stripe's subscription cancel (task 8.3, `cancelSubscriptionNow`): `DELETE /v1/subscriptions/{id}` ends billing at once with no proration, a 404 means it is already gone, and the key in use may delete subscriptions (a restricted key needs that right); and that this Stripe account can charge a Checkout subscription in NGN.
14. LoopMessage's "init conversations" option (task 8.9, `LOOPMESSAGE_CAN_INITIATE`): that a sender with it can text a number that has never texted first through the ordinary send call, and that its 4xx or `success: false` answer means not sent.


## Still needed before real users (PLAN.md 14.3)

Nothing here is a code change in this phase. Each is either something only the owner can do or a gap found while writing this file.

**Accounts and keys (owner)**
- Twilio: a paid, upgraded account (a trial account refuses free-form WhatsApp with error 21654) and a WhatsApp sender with approved templates.
- LoopMessage: a paid sender and the webhook set to `/webhooks/loopmessage`; the paid "init conversations" option too if the iMessage welcome of `npm run waitlist:welcome` is wanted (`LOOPMESSAGE_CAN_INITIATE=1`).
- TrueLayer live credentials and the redirect URI; Mono live key.
- Stripe live key (one that may cancel subscriptions) and webhook (every event in 9.2), the customer portal switched on once, an account that can charge in NGN, and confirmation of the Nigerian price (₦6,000 by default; `PRICE_NG_MONTHLY` overrides it).
- A model key if wanted; without one the rules and templates answer.
- `STORE_KEY`, `BANK_TOKEN_KEY` and `ANALYTICS_KEY` generated, kept out of git, and **backed up** (lose `STORE_KEY` and the data is gone; lose `BANK_TOKEN_KEY` and every person must link again).
- Run `npm run migrate:json -- <state.json> <db>` once against the live server's `state.json` (it also happens by itself on the first start with an empty database).

**Hosting**
- A host that keeps one process running, with `CLOCK_MODE=real`, `PUBLIC_BASE_URL` (the public address; Twilio signatures and every link use it), `TRUST_PROXY` set to the real proxy count (1 for cloudflared), `HOST` behind a proxy, a persistent disk for `data/`, and Node 22.5 or newer. One process only (the database takes a lock; rate limits and replay memory are per process).
- `data/category-library.json`, `data/waitlist.json`, `data/early-access-buyers.csv` and `data/waitlist-unreached.csv` are separate unencrypted files and are not in the database backup. The founders' list is the CSV: run `npx tsx scripts/early-access-buyers.ts` on the host (read-only Stripe key) before launch and again whenever buyers should be added; with no file nobody is a founder from the waitlist.
- The public sign-up: `ALLOWED_WHATSAPP_NUMBERS` and `ALLOWED_IMESSAGE_NUMBERS` set to `*`, `SIGNUP_ALLOWED_ORIGINS` set to the marketing site, `SIGNUP_PAGE_URL` and `WAITLIST_PAGE_URL` set, and the marketing form posting to `POST /api/signup` (this folder has no page for it).
- `LAUNCH_DATE` set to the official launch day (an ISO day) when it comes: it opens sign-up to everyone and starts the founders' three months. `WAITLIST_MODE=1` for the time the system is live and the beta is not.

**WhatsApp template approval**
- `docs/whatsapp-templates.md` holds 34 template texts for Meta (33 the sender uses outside the 24-hour window, plus `waitlist_welcome`), and the sender uses them (task 8.1). None has been submitted: each needs approval in both languages (68 submissions) and its SID set in `WA_TEMPLATE_*`. That includes `waitlist_welcome` (`npm run waitlist:welcome -- --send` sends nothing on WhatsApp without it), `stash_daily_morning_why` (a whole-sentence variable Meta may refuse, question 97), the three `stash_founder_*` templates and `stash_refund_ended_no_restart`. Until a template has an approved SID, what would have gone as that template is not sent outside the window: it is recorded as `no_template` at each slot that tries it and stays owed (a held over-alert or pay-landed text is kept for two days, then dropped). A text that cannot go after a bank feed (`brain/events.ts`) is not marked told: the alert is held for 08:00, the pay-landed text for the next message, the question stays queued. The thanks after paying on the web (`brain/trial.ts markPaid`) goes as `stash_paid_thanks`.

**Gaps found while writing this file**
- **The marketing site.** `POST /api/signup` exists (task 8.2) but nothing in this folder posts to it: the site's form, and `SIGNUP_ALLOWED_ORIGINS` set to the site's address, are still to do. Until then only the admin form (simulator) creates people.
- **The live server on 4400.** Checked with `lsof` on 10 Nov 2026 while writing this, and again on 11 Nov 2026 (the same PIDs were still listening): port 4400 is PID 79226, started 9 Nov 20:42 from the `stash-imessage` worktree (code from before this branch); port 4401 is PID 79149, a helper started the same minute. This code's default `PORT` is also 4400. Moving to this code means stopping that process and taking the port, or choosing another; nothing here touches it. The move changes behaviour: memory, bank linking, multi-model, the daily cap, STOP, billing and the rest.
- **Sandbox checks** of the items in 14.2 before real banks and real billing are switched on.
- **A server on port 4410** (PID 20267, started 10 Nov 15:02 from this folder, still listening on 11 Nov) was left by an earlier task; it is not the live server and nothing in the build claims it.


## Known limits (PLAN.md 14.4)

The accepted limits from the reviewed tasks are in `REPORT.md` ("Known limits now"), with the report each came from. The Phase 8 ones, in short: with no SID a `no_template` copy is recorded at each slot; inside the window an over-alert 2 or more days old goes as a second message; two held pay texts in one message can contradict each other; a squatter's name stays if the real owner never signs up; with `*`, the one-line-a-day counters are in memory; and some spend sentences still log wrongly (a bare "spent 250000", "£5 thou", "yday" and "last nite" log today, deposits, "into savings" and invoices log as spends), and a sort code written with dots is not masked before a model sees it.


## End state
- Branch: `feat/stash-assistant-product` (local only).
- Last commit: see `git log -1` (this summary is committed on top of the Phase 8 report a7772946).
- Gates on a7772946: typecheck exit 0; vitest exit 0 (81 files, 4,550 passed, 1 skipped); e2e exit 0 (0 problems for every persona).
- Reports: `stash-assistant/reports/PHASE-0.md` … `PHASE-8.md`, this file, `RUN5-STATE.md`, `stash-assistant/PLAN.md`, `stash-assistant/REPORT.md`, `stash-assistant/docs/whatsapp-templates.md`.
