# Phase 7 report: the plan
Branch and commit: feat/stash-assistant-product @ 24c7a1c5 (this report is committed on top). Phase start 434ea672.
Gates on 24c7a1c5 (keys unset, each run alone, no pipe): typecheck exit 0; vitest exit 0, 75 files, 3,914 passed, 1 skipped; e2e exit 0, sam/priya/jay/alex 0 problems each, guard.log 4 rejected replies.

## Failed, parked
None.

## Task 7.1: PLAN.md describes the product as it now is (2002adab, 24c7a1c5)
- `PLAN.md` rewritten from the "tonight's prototype" build plan (862 lines) into the current product description (699 lines, 14 sections): product rules, how figures are made, real time, both channels, sign-up and the free week, banks, per-country behaviour, understanding people, billing, stopping and data, lock-down, running it, what is measured, and what is still open (68 owner questions in one list, the not-verified provider behaviours, what is needed before real users, and the 11 questions dropped as settled by the code, each with why).
- `REPORT.md`: "Where it stands now", "Known limits now", current "Open decisions and what's next" and walkthrough; the 8 Nov material kept under "History:" headings.
- No code changes: the rewrite found nothing that needed a code fix.
- **Rounds:** one rework (the list of what is sent to a model left out the remembered facts — "Has a job", "Rents", "Drives" and the rest — which go with every reply and classify call). Final verdict: PASS.
- **Acceptance:** the reviewer checked 46 claims across all 14 sections against the code (with probes for behavioural claims); all 46 hold. Every open question in PHASE-0 … PHASE-6 and BUILD-SUMMARY is in the list; the 11 dropped are settled by the code; the "needed before real users" list covers every "not done / not verified" section.

## Things the rewrite surfaced (all in PLAN.md section 14; none was changed in code here)
- Nothing checks WhatsApp's 24-hour customer-service window and no code sends an approved template (no `ContentSid`). Outside the window a message is refused by Twilio and lost, and it still uses up that day's one proactive message.
- `CLOCK_MODE` defaults to virtual: a server without `CLOCK_MODE=real` sends nothing on its own.
- `node:sqlite` needs Node 22.5+; `package.json` says `>=22`.
- There is no public sign-up route: the only route that creates a person is the admin-only `POST /api/onboard`.
- Delete and refunds never cancel the Stripe subscription; after a delete, "text BILLING" gets no reply.
- A send refused for an untrusted or stopped number still sets `lastProactiveDay`.
- Code comments in `src/` cite old PLAN section numbers that no longer exist; `README.md` is stale in places.

## Dependency changes
`git diff 434ea672 -- stash-assistant/package.json stash-assistant/package-lock.json`: none.
