# Security run state (brief: docs/stash-assistant/SECURITY-BUILD-BRIEF.md in the main checkout)

- Base: `44ac324c` (tip of origin/feat/stash-assistant-product, fetched 16 Nov 2026 ~15:00 UTC; the brief was written at 62542e39, an ancestor).
- Worktree: /Users/ammad/Downloads/Projects/stash-wt-assistant-ctx, branch `feat/assistant-security`.
- Baseline gates at base: tsc 0; vitest 0 (177 files, 8195 passed, 2 skipped); e2e 0 (`out/` unchanged); eval:plan 0.

| Phase | Task | Commit | Gates | Review | Notes |
|---|---|---|---|---|---|
| S1 | S1.1-S1.4 read-only banks, live-credential refusal, isolation sweep, Auth only with splits | f3df616a | not recorded | before review | sweep found 2 leaks, fixed in 49bfe828 |
| S2 | S2.1-S2.2 provider guard, model choke point, secret guard; price-book and token-link leak fixes | 49bfe828 | not recorded | before review | no single choke point existed: 3 adapters now call assertModelSafe |
| S3 | S3.0-S3.4 retention report, record retention, sealed side files | 57d5871b | not recorded | before review | shape: blank words, keep entries; bank rows only when figures are identical |
| S2 | S2.2 rework: secret detection gaps, never drop a spend, skip blanked thread entries | 259d72e5 | not recorded | review round 1 fix | loose vs unambiguous secrets |
| S4 | S4.1 passkeys (node:crypto) and the verify page | 19ba95e5 | not recorded | before review | owner decision D1 |
| S4/S5 | S4.2, S4.3, S4.5 Face ID at risky moments, payee hold, quiet numbers; S5.1 rekey, S5.2 lockdown, S5.3 headers, S5.4 counters | 30ae7cc0 | not recorded | before review | linkRoutes records lock.bankProvedAt; no Plaid script on the link page |
| S4/S5 | S4.4 private mode; S5.3 link-page headers; dormant failure counter | b73fd3dc | not recorded | before review | hidden-form templates drafted |
| S6 | S6.1-S6.4 data view and export, safety answers, scam line, change notices | 702d7831 | not recorded | before review | |
| S6 | S6.2 'take my money' is not a money-movement question | 957641f9 | not recorded | review fix | |
| S4 | review: step-up before a second passkey, forget-then-replace is a change, dormant re-link must be a held account, fresh start never removes a billed record | 6f59b16f | not recorded | review fix | |
| S7 | S7.1 documents, S7.2 claims test | (uncommitted) | tsc 0; 7 specs 467 passed | pending S7.3 | numbered questions 203-229 |

Gates per commit were not recorded in this file; the full gates (vitest, e2e with `out/` compared, eval:plan) are the
orchestrator's at S7.3. npm audit (S5.5): 3 moderate via `@fastify/static` 10.1.6, not bumped (owner question 220).

## Final state (16 Nov 2026)
- Final review (S7.3, fresh reviewer): CHANGES ×2, all fixed (6d65494c: established-passkey rule, private-mode question link, provider wording; 3f181301: trusted passkey only from first link / same-account re-link, private-mode Face ID removal needs an established passkey). Reviewer's re-check of 6d65494c passed findings 1-3.
- Final gates at 3f181301: tsc 0; vitest 0 (199 files, 8693 passed, 2 skipped; base 177 files, 8195); e2e 0, `out/` identical to base; eval:plan 0, output identical; package.json adds only retention:report, rekey, lockdown; package-lock unchanged.
- No deploy. No switch turned on. PR into feat/stash-assistant-product.

## Note, 16 Nov 2026: merged with run 10 (send money)
- The product branch gained "send money from the chat" (Plaid Payment Initiation, `SEND_MONEY_ENABLED`, the product's switch; owner
  answer 192). P3 changed from "Stash cannot move your money" to "Stash never moves money without your approval at your bank". The
  rows above are kept as they were; what changed for P3: `docs/security-page.md` (claims `never-without-approval`, always, and
  `payment-set-up`, `switch=SEND_MONEY_ENABLED`; one more honest limit), `test/securityClaims.spec.ts` (the new claims and guards,
  and a rule that refuses the old wording while send money is in the code), the chat's money answer (`SAFETY_MOVE_MONEY_SEND` only
  while `SEND_MONEY_ENABLED=1`; unset, byte-identical), PLAN.md sections 1.1, 11 and 17.
- This run's owner questions were renumbered from 192-223 to 203-234 (run 10's answers keep 192-202); 235 added (Face ID before an
  approval link to a new payee). Rows and reports above carry the new numbers.
