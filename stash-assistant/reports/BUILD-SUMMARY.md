# Build summary (10–11 Nov 2026, after run 4)

Branch `feat/stash-assistant-product` (local only, not pushed, no pull request, nothing deployed). Last code commit 24c7a1c5 (PLAN rewrite); reports on top.
Final gates on 24c7a1c5 (keys unset, each run alone, no pipe): **typecheck exit 0; vitest exit 0, 75 files, 3,914 passed, 1 skipped; e2e exit 0**, sam/priya/jay/alex 0 problems each, guard.log 4 rejected replies.
No live call to Twilio, LoopMessage, TrueLayer, Mono, Stripe or any model was made. The live server on 4400/4401 (PIDs 79226/79149) was not touched. A server on port 4410 (PID 20267, started 10 Nov 15:02 from the product worktree) is still running; no task in this run claims it.
Dependencies: none added or changed across the whole build; `package.json` gained three scripts (`migrate:json`, `backup`, `metrics`); `package-lock.json` unchanged.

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

Reports: `stash-assistant/reports/PHASE-0.md` … `PHASE-7.md`. The product as it now is: `stash-assistant/PLAN.md`. Current known limits: `stash-assistant/REPORT.md`.

## Failed, parked
None in run 4. (Tasks 2.2 and 2.3 were parked in run 2 and finished in run 3.)
Three Phase 4 tasks (4.1, 4.3, 4.4) ended on a fix written and proven by the confirming reviewer on a scratch copy with the full suite green, applied exactly by the fixer, and recorded as "reviewer-proven, not separately re-reviewed" (stop rule step 2).

## Accepted limits in the unsafe direction
Each phase report lists its own under "Accepted limits in the unsafe direction" (PHASE-2 run 4, PHASE-3, PHASE-4, PHASE-5, PHASE-6); `REPORT.md` "Known limits now" holds the current set. The ones most worth the owner's attention:
1. Spend sentences still logged wrongly, identical to before the work: "spent £1 500 on rent" logs £1; "₦5 thousand" logs ₦5; a range logs the lower figure; savings, refunds, money received and balances typed in a sentence log as spends; a unit price logs instead of the total; only the first of two spends is logged; "yesterday" spends land on today.
2. A guard reply can still attach a right engine figure or date to the wrong thing ("Payday is 13 Nov" when 13 Nov is the night out); "today"/"tonight" are always allowed.
3. A real card payment to a personal name can be shared in the category library if the model calls it a merchant (`AI_PERSON_SHAPED_CARD_EXEMPTION`); one-word and four-word names are not caught by the name check.
4. Nothing checks WhatsApp's 24-hour window; a message outside it is lost and still uses the day's one message.
5. Delete and refunds do not cancel the Stripe subscription.
6. Stopped users' bank feeds still sync (data kept, nothing sent).
7. Lower-case names ("jo is going out saturday") are still saved as the person's own plan.

## Every open owner question (copied from PLAN.md section 14.1)

Every open question from the phase reports, once, numbered 1 to 68. The tag at the end says where it came from: P0, P1, P3, P4, P5, P6 are the question number in that phase's report; Phase 2 has three lists, P2a (run 1), P2b (run 2) and P2c (run 4, "new in run 4"). Defaults are what the code does today; each is one named constant or function, so a change is small.

**Messages and the daily rule**
1. Daily-cap defaults (P0 4 to 7, P1 3): the free-week notice, the Sunday review, a promised event text and the subscription reminder share the day's one message as in 3.7 (the review carries the free-week line on Sundays; a promised event line rides on that evening's message, or goes first thing next morning). Confirm?
2. The opt-in morning reminder is exempt from the cap, so a person can get two messages a day (`CAP_EXEMPT`, `src/scheduler/proactive.ts`; P1 1). Keep?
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
17. Wording to confirm: "You're already set up. Just text me anytime." and whether to send it at all (`alreadySetUp`; P3 6, P5 11), the text-first line (`TEXT_FIRST_LINE`; P3 5), the opt-out and back-on lines, the delete ask, "price coming soon" (P5 11), and the one-time "link your bank once more" text (P2a 7).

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
43. `AI_PERSON_SHAPED_CARD_EXEMPTION` = on: a two-word name on a proven card payment can be shared from a model label (keeps "SHOPRITE LEKKI" shared; risks "JOHN SMITH" at a market stall) (P2c 11). Keep?

**Billing, stopping, data**
44. CANCEL is the billing word, not an opt-out; the STOP list is stop, stopall, unsubscribe, quit, end, "opt out", "stop texting me", "leave me alone" (P5 1). OK?
45. `DELETE_CONFIRM_WINDOW_MS` = 10 minutes (P5 2).
46. Should "delete my data" also cancel the Stripe subscription (at period end)? Today billing continues, and the confirmation points to BILLING, which no longer works after delete (P5 3).
47. Should delete also clear the paid-waitlist and early-access buyer files (P5 4)?
48. The panel's "Pause" button texted STOP (a full opt-out). Done in task 8.7: it now texts "pause" (the soft pause); say if STOP was wanted. (P5 5)
49. `PRICE_NG_MONTHLY`: until a Nigerian price is set, Nigerian free weeks never end and get one "price coming soon" line. Keep access going? (P5 6)
50. The pay link rides the first Sunday review inside the free week (a Saturday sign-up gets it 6 days before the end) (P5 7). Confirm?
51. People who paid before subscriptions were tracked have no stored Stripe customer, so CANCEL tells them to email support. Backfill customer ids from Stripe once? (P5 8)
52. A subscription cancelled at once in Stripe keeps access until the period end it carries. Cut off at once? (P5 9)
53. A full refund does not cancel the subscription, and the refund line carries a restart link (two live subscriptions possible). Always cancel on refund? Keep the restart link? (P5 10)
54. Rate limits (sign-up 3 an hour per phone, waitlist 5, inbound 30 a minute) (P3 3); token lifetimes (link 24 h, re-link 7 days, pay 14 days) (P3 7); send timeout 10 s, not 15 (P3 10).
55. A bad Stripe signature returns 400 (Stripe's convention), not 401 or 403 (P3 4). Keep?
56. Local dev now needs `SIMULATOR=1` and `ADMIN_SECRET` to see the panel (P3 2). OK?
57. Should a re-sign-up be allowed to fix a mistyped name or email on a pending (never-texted) account? Today it cannot, and that email goes to Stripe and Mono (P3 8).
58. WhatsApp users from before the trust rule who never texted Stash get nothing until they text (P3 9). OK?
59. Live logs now go to stdout. Right for the host? (P3 11)

**Storage, measuring, templates**
60. An unreadable or corrupt database (or `state.json`) makes the server refuse to start; the old JSON store set it aside and started empty (P6 1). OK?
61. Where is `STORE_KEY` backed up? Losing it makes the database unreadable (P6 2).
62. The 60-second flush for changes not followed by a save (P6 3).
63. `ACTIVATION_DAYS` = 7, and "active in week 1" read as "sent at least one text" (P6 4).
64. After a delete, the person's earlier analytics events stay under a key nothing maps back to. Wipe them instead? (P6 5)
65. Should a full refund count as `cancelled`? Today it does not (P6 6).
66. WhatsApp templates (P6 7 and `docs/whatsapp-templates.md` section 6): outside the 24-hour window, is "one template a day, the lead part only" right (a promised event or subscription text can then wait a day)? Pay-link templates as UTILITY (accept re-categorisation) or MARKETING (higher price)? The weekly recap template carries the headline and next week only, with the full review after a reply of WEEK. A neutral `en` copy of every template for Nigerian numbers, or one `en_GB` set for everyone?

67. Payers with no stored subscription but a `paidAt` date (paid before subscriptions were tracked) keep access for ever ("legacy", `accessOf` in `src/billing/subscription.ts`). The default is yes. Keep? (Only in a code comment, not in any report.)

68. What is sent to a model (section 1.3): the name, the last 8 messages as typed, the plans and facts Stash remembers (the possible facts are listed in 8.4), and the raw bank text of a new payee, which can be a person's name. Is that acceptable under the privacy policy, and should a transfer to a person be left out of the labelling call? (Found while writing this file; not in any report.)

That is 68 questions: 66 from the reports, 1 from a code comment (67) and 1 found while writing this file (68). Eleven earlier questions were dropped because the code now settles them or they are not questions (section 14.5).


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


## Still needed before real users (PLAN.md 14.3)

Nothing here is a code change in this phase. Each is either something only the owner can do or a gap found while writing this file.

**Accounts and keys (owner)**
- Twilio: a paid, upgraded account (a trial account refuses free-form WhatsApp with error 21654) and a WhatsApp sender with approved templates.
- LoopMessage: a paid sender and the webhook set to `/webhooks/loopmessage`.
- TrueLayer live credentials and the redirect URI; Mono live key.
- Stripe live key and webhook (every event in 9.2), the customer portal switched on once, and a decision on the Nigerian price (`PRICE_NG_MONTHLY`).
- A model key if wanted; without one the rules and templates answer.
- `STORE_KEY`, `BANK_TOKEN_KEY` and `ANALYTICS_KEY` generated, kept out of git, and **backed up** (lose `STORE_KEY` and the data is gone; lose `BANK_TOKEN_KEY` and every person must link again).
- Run `npm run migrate:json -- <state.json> <db>` once against the live server's `state.json` (it also happens by itself on the first start with an empty database).

**Hosting**
- A host that keeps one process running, with `CLOCK_MODE=real`, `PUBLIC_BASE_URL` (the public address; Twilio signatures and every link use it), `TRUST_PROXY` set to the real proxy count (1 for cloudflared), `HOST` behind a proxy, a persistent disk for `data/`, and Node 22.5 or newer. One process only (the database takes a lock; rate limits and replay memory are per process).
- `data/category-library.json` and `data/waitlist.json` are separate unencrypted files and are not in the database backup.

**WhatsApp template approval, and the code that uses it**
- `docs/whatsapp-templates.md` holds 26 template texts (`####` headings; the Phase 6 report says 22) for Meta. None has been submitted and **no sender code uses a template**: outside the 24-hour window every WhatsApp proactive message (morning text, Sunday review, free-week messages, billing notes, re-link text) is sent as free text, refused by Twilio, and lost (it still uses up that day's one message). Before real WhatsApp users, the sender needs the window check, `ContentSid` sending, and a one-template-a-day rule (that document's section 5).

**Gaps found while writing this file**
- **No public sign-up.** The only route that creates a person is `POST /api/onboard`, which exists only with `SIMULATOR=1` behind the admin secret (section 5.1). The marketing site needs a public, rate-limited sign-up path, or a different way to feed this one.
- **The allow-lists.** A number outside `ALLOWED_WHATSAPP_NUMBERS` / `ALLOWED_IMESSAGE_NUMBERS` is ignored on the way in and never texted on the way out. There is no "allow everyone" setting; real users need either every number listed or a code change.
- **The live server on 4400.** Checked with `lsof` on 10 Nov 2026 while writing this: port 4400 is PID 79226, started 9 Nov 20:42 from the `stash-imessage` worktree (code from before this branch); port 4401 is PID 79149, a helper started the same minute. This code's default `PORT` is also 4400. Moving to this code means stopping that process and taking the port, or choosing another; nothing here touches it. The move changes behaviour: memory, bank linking, multi-model, the daily cap, STOP, billing and the rest.
- **Sandbox checks** of the items in 14.2 before real banks and real billing are switched on.
- **A server on port 4410** (PID 20267, started 10 Nov 15:02 from this folder, still listening when checked) was left by an earlier task; it is not the live server and nothing in the build claims it.


## End state
- Branch: `feat/stash-assistant-product` (local only).
- Last commit: see `git log -1` (this summary is committed on top of the Phase 7 report, on top of 24c7a1c5).
- Gates on 24c7a1c5: typecheck exit 0; vitest exit 0 (75 files, 3,914 passed, 1 skipped); e2e exit 0 (0 problems for every persona).
- Reports: `stash-assistant/reports/PHASE-0.md` … `PHASE-7.md`, this file, `stash-assistant/PLAN.md`, `stash-assistant/REPORT.md`, `stash-assistant/docs/whatsapp-templates.md`.
