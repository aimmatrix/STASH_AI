# Phase 8 report: the four gaps, the smaller fixes, waitlist holding mode (run 5, 11 Nov 2026)
Branch and commit: feat/stash-assistant-product @ 82e6c80b (local only, not pushed). Phase start f0efcbf2.
Gates on 82e6c80b (keys unset, each run alone, no pipe): typecheck exit 0; vitest exit 0, 81 files, 4,550 passed, 1 skipped; e2e exit 0 (sam/priya/jay/alex 0 problems each; guard.log 4 rejected replies).

No live call to Twilio, LoopMessage, TrueLayer, Mono, Stripe or any model was made. The live server on 4400/4401 (PIDs 79226/79149) was not touched; the stray 4410 (PID 20267) was left alone; reviewers probed on 4411+.
Task 8.9 was added to the run brief by the owner mid-run (relayed by another Claude session) and run between 8.7 and 8.8, as the brief says.

## Tasks
Every reviewer was a fresh Opus agent that did not build the task, worked from `git archive` scratch copies, ran the three gates itself, and probed against the commit before the task.

| Task | Builder | Commits | Review rounds | Fixer | Final verdict |
|---|---|---|---|---|---|
| 8.1 WhatsApp window and templates | Opus | 97c44a6b, 7d315f11 | 1 rework | no | PASS: window closed when unsure; one template a day; no SID keeps the part owed; refused sends leave the day free; held over-alert kept until really sent |
| 8.3 Billing | Opus | 97c44a6b, 7d315f11 | 1 rework | no | PASS: founders free until LAUNCH_DATE + 3 calendar months (late founders get notice and link first); ₦6,000 default; delete and full refund cancel at once; 8 s Stripe timeout; PaymentProvider |
| 8.2 Public sign-up, open allow-list | Opus | d4b34454, 3dffbc20 | 1 rework | no | PASS: same reply for everyone; STOP/delete always reach the brain; one admission rule for inbound and sender; founders by phone only; disputed sign-ups cleared when nothing is at stake |
| 8.4 What goes to the AI service | Opus | 0ae2cbde, 50b445ea, f6ef9fa0 | 2 reworks | no | PASS: prompts 39.4% smaller on the 12 fixed contexts; person/account-like text kept from labelling; phones, emails, long digit runs and sort codes masked |
| 8.6 Spend sentences | Opus | 9fb541bc, 6b7f30b8, 7d147f68, bb460e9b, 9fdeff9a, 245ca465, 6d52b2e2 | 2 reworks, then fixer + fresh reviewer + 1 follow-up | yes | Ended on the confirming reviewer's proven patch (6d52b2e2), applied exactly: **reviewer-proven, not separately re-reviewed** (stop rule step 2) |
| 8.5 Morning reminder when it matters | Opus | afd97136, ab8d5b75 | 1 rework | no | PASS: `reminderImportance` decides; pay-landed held and carried; a plain reminder never blocks a promised part |
| 8.9 Waitlist holding mode | Opus | a7d22722 | 0 | no | PASS: one holding reply per number ever, one welcome per buyer, dry run unless `--send`, no model, no account |
| 8.7 Small fixes | Sonnet | eeee09f5, c86eba36 | 1 rework | no | PASS: node >=22.5; live clock warning and clock in /api/health; Pause texts "pause"; 46 PLAN citations; README; REPORT limits |
| 8.8 Documents | Sonnet | 42cd36c6, 82e6c80b | 1 rework | no | PASS: 40 PLAN and 14 other claims checked against the code; commit line, §8.2 and §13.1 fixed in round 1 |

8.1 and 8.3 share commits because 8.1's scheduler uses 8.3's founder clock (neither typechecks alone); each had its own reviewer over its own files.

Tests added (new files): `whatsappWindow.spec.ts`, `billingRun5.spec.ts`, `publicSignup.spec.ts`, `aiContext.spec.ts`, `reminderImportance.spec.ts`, `waitlistHolding.spec.ts`; rows added to `sentences.spec.ts` (about 330 across the 8.6 rounds); assertions extended in `health`, `server`, `lockdown`, `scenarios`, `identity`, `onboard`, `billing`, `price`, `stop`, `analytics`, `twilio`, `sender`, `dailycap`, `scheduler`, `ticker`, `timezone`, `e2e`, `categoryLibrarySafety`, `gemini`. Every changed existing assertion was checked by a reviewer as not weakened. Test count: 3,914 → 4,550 passed.

## Acceptance checklist
8.1 — inside / outside / exactly 24 h per kind; no SID; one template a day; variables engine figures only; refused sends leave the day free; iMessage unchanged; `out/` identical: **done** (`whatsappWindow.spec.ts`, reviewer probes P1/P2/P6).
8.3 — delete cancel ok / failing / timing out; refund then cancel; timeouts on every Stripe call; LAUNCH_DATE unset / future / +2 months / +3 months and a day; NG amount and currency in both price cases; existing specs green: **done** (`billingRun5.spec.ts`).
8.2 — `/api/signup` public, pending, sends nothing, same reply; limits, size cap, CORS; `*` allow-list; one door line a day; beta gate for founder and non-founder before and after launch; admin `/api/onboard` unchanged: **done** (`publicSignup.spec.ts`, `lockdown.spec.ts`).
8.4 — 12-context size test (39.4% smaller, target 25%); same mocked replies pass the guard; no person-shaped or account-like text in any outgoing body across the simulated week; provider/guard/memory specs green; `eval:replies` written, not run: **done** (`aiContext.spec.ts`).
8.5 — a test per reason, the not-important case, both currencies, quiet hours; daily-cap spec changed only where the rule changes it: **done** (`reminderImportance.spec.ts`). The demo week changed on purpose (golden files): on days with nothing important the 20:30 rebalance no longer goes.
8.6 — every listed sentence logs the full amount, asks, or logs nothing as stated; reviewers added their own sentences of each kind (over 500 probes across rounds, both currencies, rules and a mocked model); 100+ ordinary spends unchanged against f6ef9fa0; `readAmount` still one table: **done**, with the final patch reviewer-proven.
8.9 — mode off unchanged; first text one reply, then nothing; no model call, no user; concurrent texts one reply; STOP nothing and skipped; buyer and non-buyer same line; dry run sends nothing; `--send` idempotent; refunded skipped; `no_template`; `cannot_initiate` into the CSV: **done** (`waitlistHolding.spec.ts`, reviewer probes with mocked providers).
8.7 — each item, with tests for the clock warning, health and Pause: **done**.
8.8 — PLAN.md, REPORT.md, templates doc, `.env.example`, OWNER-SETUP.md corrections; 40+ claims checked by the reviewer: **done** (reviewer's claims table; doc-reading specs green).

## Failed, parked
None.

## Not done or not verified
- Nothing was run against a real provider. New unverified provider behaviour: the Twilio Content API send (`ContentSid` + `ContentVariables`), Stripe `DELETE /v1/subscriptions/{id}`, LoopMessage's paid "initiate conversations" option, and whether Meta accepts `stash_daily_morning_why` (a whole-sentence variable).
- `npm run eval:replies` was written and never run (it needs a real key).
- `npm run waitlist:welcome --send` was run only against mocked providers on scratch databases.
- The 8.6 final patch (6d52b2e2) was proven by the confirming reviewer, not separately re-reviewed.
- The final whole-run review (Fable) follows this report; see "Final review" below.

## Accepted limits in the unsafe direction
Each was judged by a reviewer as either identical to the commit before the task, or costing at most one extra question:
1. Spend sentences still logged as spends (same as before): "deposited £100 into my account", "paid £20 into savings", invoices; "£5 thou" logs £5; "yday" / "last nite" log on today; "£30 lunch money" on its own logs £30; with the model on, "£250 deposit back from the landlord" logs.
2. Two held pay-landed texts carried in one message can contradict each other's explanation (the final figure is right).
3. A squatter's name stays on a pending account if the real owner texts without ever signing up themselves; Stripe Checkout shows the prefilled email.
4. With `*`, the one-a-day door line limit lives in memory (a restart allows one more line).
5. A held over-alert older than yesterday goes as a separate message after the morning text, inside the window.
6. A missing template SID records a `no_template` copy in the thread at each slot where the part is due.
7. Founder access ends at the start of their local end day, the day the link goes; a late joiner is told their "free founder months end tomorrow" when it is their own free week.
8. Email is not verified at sign-up, so founders match by phone only (`FOUNDER_MATCH_BY_EMAIL = false`): a buyer who joins from a different phone is not let in during the beta until the owner decides.
9. In waitlist mode, "delete my data" only opts the number out and deletes nothing; `/api/signup` still creates (silent) accounts; the ledger key is an unsalted SHA-256 inside the sealed store meta.
10. A sort code written with dots (`20.45.45`) is not masked.

## Dependency changes
`git diff f0efcbf2 -- stash-assistant/package.json`: `engines.node` `>=22` → `>=22.5` (task 8.7), and two scripts entries, `eval:replies` (8.4) and `waitlist:welcome` (8.9). No dependency added or changed; `package-lock.json` unchanged (its root `engines` still says `>=22`; the lockfile is not touched by rule).

## Questions for the owner
The full numbered list is `PLAN.md` section 14.1 (98 open; assumptions A to F are 69 to 74; Phase 8 questions are tagged P8). The ones that most need a decision before real users:
1. Assumptions A–F as built: ₦6,000 a month by Stripe; "3 months" = three calendar months from `LAUNCH_DATE`; beta is founders only; delete and full refund cancel at once; an important reminder may be a second message; Stash does not message a buyer first (except the 8.9 welcome).
2. `FOUNDER_MATCH_BY_EMAIL = false`: keep phone-only founder matching until email is verified?
3. WhatsApp template defaults: one template a day, lead part only; seven pay-button templates as MARKETING; `en_GB` and `en` sets; every template (34, including `waitlist_welcome` and `stash_daily_morning_why`) must be submitted and approved before WhatsApp users outside the window get anything.
4. A plain reminder plus a promised part can make two messages on predictable days (Sundays, free-period steps), looser than assumption E. Keep?
5. Waitlist mode: should "delete my data" really delete, and should `/api/signup` be closed while the mode is on?
6. A founder who already has a live subscription keeps being charged during the founder months. Pause it?
7. Should paid entries in `data/waitlist.json` (the in-app `/waitlist` page) count as founders too?

## Risks the next phase should know about
- `src/brain/rules.ts` grew a lot in 8.6 (meaning rules, a neutral-word whitelist, spend-signal guard). It is table-driven and heavily tested, but each new not-spend word risks a silent drop; any change there should be reviewed with a sweep of ordinary spends against the previous commit, as this run did.
- Template approval is now on the critical path for WhatsApp: without approved SIDs nothing proactive reaches a WhatsApp user outside 24 hours (it is held, not lost).
- The live server on 4400 still runs the pre-merge code; moving to this branch changes behaviour widely (PLAN.md section 14.3).

## Final review
**Fable (`model: fable`), round 1 of at most 3: `VERDICT: PASS`, no findings at the review bar.** It ran the three gates on a scratch copy of a7772946 (typecheck 0; vitest 0, 81 files, 4,550 passed, 1 skipped; e2e 0), read the whole diff f0efcbf2..a7772946, and found every owner decision 1–9 and assumptions A–D built; E built with one looser case (now question 108); F departed in the safe direction (phone-only founders, question 86); the 8.9 welcome as the owner's later decision (question 74).
Cross-task probes, all mocked, all passed: (a) a founder's free-period notice outside the window went as `stash_founder_ends_tomorrow/en` with `ContentSid`, no `Body`; (b) public sign-up → STOP → delete with a live subscription: one opt-out line, nothing for three days, DELETE cancelled the subscription at Stripe, one confirmation, record removed, nothing after; with Stripe failing, delete still completed with one operator line; (c) Nigerian founder: beta sign-up, no trial messages through the founder months, notice 28 Feb, link 1 Mar, follow-up 2 Mar, stop 3 Mar, checkout `currency=ngn`, `unit_amount=600000`; (d) a non-founder refused in the beta with a byte-identical sign-up answer and one waitlist line a day, accepted after launch; (e) a template already sent that day held the important reminder back (never two templates, nothing in quiet hours, no SID = parts kept owed); (f) 14 captured model bodies held no phone, email, surname, account number, sort code or person-to-person bank text; (g) waitlist mode: one holding line per number across apps, STOP skipped, dry run silent, `--send` idempotent, `cannot_initiate` into the CSV, mode off restored.
Accepted limits it added (the owner questions are now 108–110 in PLAN.md 14.1): a founder with a live subscription keeps being charged (question 82); founders come from a hand-refreshed CSV (question 109); a 4xx-refused template is dropped and marked told, as before the run; names the person types reach the model (question 110); in waitlist mode delete does nothing and existing accounts still get scheduled messages (questions 105, 106); a founder's intro says "7 days free" (question 85); "spent 12 pound 50" logs £12 (as before); an iMessage sign-up who texts on WhatsApp gets silence (as before); unsetting `LAUNCH_DATE` after launch would silence billed subscribers (config rollback risk); the iMessage founder end flow rests on `billingRun5.spec.ts` (the pacer queued it under the virtual clock).

## Open after final review
None.
