# Run 10 state (brief: docs/stash-assistant/BUILD-LOOP-RESUME-7.md in the main checkout)

Base: `99c0165f` (tip of origin/feat/stash-assistant-product, 16 Nov 2026 04:48 UTC; the brief was written at a9d123ff, then
#270 and #271 merged). Worktree: stash-wt-assistant-ctx, branch feat/assistant-image-wait-transfers-context.

## Section 0 checks (16 Nov 2026 ~04:50 UTC)
- Demo health: version `99c0165f9291` (#271 is live), store ok, llm true.
- Demo switches on (illustrious-wonder / STASH_AI, values hidden): MEDIA, SPLIT, OPEN_CHAT, MULTI_BANK, TYPING, PLAID_SANDBOX_TOOLS,
  plus AFFILIATE, BALANCE, BASKETS, CATEGORY_PLAN, LARGE_PAYMENT, OWE, REACTIONS, RUNWAY, SEARCH, STOP_BANK, URGENT_NOTES.
  BANK_PROVIDER_GB=plaid, PLAID_ENV=sandbox. **SCREENSHOT_ENABLED is OFF** on the demo (26.2's "no linked bank" screenshot path
  is not reachable there until it is switched on).
- Baseline gates on 99c0165f (scratch copy): typecheck 0; vitest 0 (167 files, 7879 passed, 2 skipped); e2e 0 (out/ deterministic,
  copy kept for comparison); eval:plan 0.

## Overlap with #271 (ab922740, merged after the brief)
`bank/own.ts saysOwnMove` already maps "OWN ACCOUNT"/"TO SELF"/bank-app top-ups on money out of a non-card account to
transfer_own at the door (TrueLayer and Plaid). So B4 is fixed and 27.5 is mostly built; 27.5 becomes: the named constant
`UK_OWN_WORDS_ARE_OWN`, and the person/shop exclusion the brief asks for.

## 27.2 Plaid sandbox ground truth (done, orchestrator)
`npm run check:plaid -- transfers --out test/fixtures/plaid-sandbox-transfers.json` (railway run, sandbox keys, 12 rows).
Corrections to the brief (it was written from memory):
- Rows have NO transaction_code in the sandbox. personal_finance_category is v2 with `primary` and `detailed`:
  TRANSFER TO Savings -> TRANSFER_OUT_SAVINGS; FROM Savings -> TRANSFER_IN_SAVINGS; to/from a person -> TRANSFER_OUT/IN_ACCOUNT_TRANSFER;
  MONZO TOPUP OWN ACCOUNT -> TRANSFER_OUT_ACCOUNT_TRANSFER with merchant_name "Monzo" and a counterparty {Monzo, merchant};
  ATM -> TRANSFER_OUT_WITHDRAWAL (B2 confirmed); AMEX PAYMENT THANK YOU -> LOAN_PAYMENTS_CREDIT_CARD_PAYMENT with counterparty
  {American Express, financial_institution} (B3 confirmed); salary -> INCOME_SALARY; ISA -> TRANSFER_OUT_INVESTMENT_AND_RETIREMENT_FUNDS;
  standing order to a person for rent -> RENT_AND_UTILITIES_RENT; refund -> GENERAL_MERCHANDISE_*.
- payment_meta has NO `reference` field: it is `reference_number` (plus payee, payer, by_order_of, payment_method, ppd_id, reason,
  payment_processor). All null in the sandbox. counterparties is [] for person transfers.
- Sandbox: at most 10 rows per /sandbox/transactions/create; rows created on a fresh Item before its first history pull never land.
- The dynamic user's Item has checking, credit card and 5 loans; no savings account. Every account has official_name and a 4-digit mask.

## Tasks
| Task | State | Commit | Notes |
|---|---|---|---|
| 27.2 | done | (this commit) | fixture + transfers mode |
| 27.1, 27.3-27.7 | PASS (review round 2) | 993bb6cb, 3fbfee06, 1cc3989b | gates 1cc3989b: typecheck 0, vitest 8024 passed, e2e out/ identical, eval 0. 27.6 mask not built (owner Q7) |
| 28.1-28.5 | PASS (review round 2) | e7684d27, 957e189e, 225d7b81 | round 1: a live subject swallowed spends/goals/splits/balance questions; round 2: a cost reply naming what it covers was logged as spending |
| 26.1-26.4 + linkFor fix | PASS (review round 1) | 89788beb, 6a170919 | round 1: screenshot split with no bank double-counted a typed spend; crash limit added to REPORT.md |
| 29 docs | done | (this commit) | PLAN.md section 16, privacy-additions run 10 |

Gates on 6a170919: typecheck 0; vitest 8112 passed (test/e2e.spec.ts scenario-buttons timed out at 5 s under load, passes alone 52/52); e2e out/ identical to base; eval:plan 0.
Note: the Part A builder hit the weekly Opus limit once mid-task (16 Nov ~08:40) and was resumed.
| final review fixes | PASS (Fable, round 3) | 41feda9e, 14a7cfea, c2039fd2, 46314a77, b8c44bcb | pause swallowed during the wait; one-word official names hid transfers; receipt question mid-subject (journey 3); money-in regression from the name fix |

Final gates on b8c44bcb: typecheck 0; vitest 0 (174 files, 8143 passed, 2 skipped); e2e 0, out/ identical to base 99c0165f; eval:plan 0; package.json/package-lock.json unchanged.
