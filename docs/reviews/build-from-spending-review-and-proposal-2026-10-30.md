# Build from spending: review and proposed improvements

**Draft · 30 October 2026 · Product and source-code review**

## Recommendation

Keep the feature, but strengthen its financial inputs and rules before describing the result as a budget that takes everything into account. It already does useful work: it learns from purchases, preserves much of an existing plan, protects tracked subscription amounts, and previews changes before saving. The main weakness is that it can produce a mathematically balanced plan without enough evidence that the person can live on it or pay everything on time.

The feature should answer:

> “Given what I normally spend, what I already owe, and when my money arrives, what is a realistic plan—and what would I actually need to change?”

The most valuable next step is to share the app's commitment inventory with this builder, protect user-confirmed living costs, and distinguish **monthly planning** from **money available before the next income date**. Improve these calculations before adding more AI explanation.

This document is a draft for implementation. No application code or production deployment was changed.

## Scope and evidence

The main checkout is on `feat/monthly-paid-intro-399` at `2b637bda`, with pre-existing local changes. It contains an older builder. To avoid reporting already-fixed problems, the primary review used the clean local worktree at `/Users/ammad/Downloads/Projects/stash-wt-ota-weekly`, commit `b5a7e788`. It matches the locally available `origin/main` reference. This is a local-source comparison, not verification of what customers currently have installed.

The nested `STASH_AI-main/stash-wt-ota-weekly` snapshot at `96ff4c5d` has the same reviewed editor, spending-audit, subscription-floor and rebalance files. The later `b5a7e788` tree also contains a shared commitment inventory used by safe-to-spend; the budget builder has not adopted it.

Validation:

- **10 existing suites / 207 tests passed** in the later worktree: spending audit, budget realism, saved-plan preservation, unspent lines, rebalance, adaptive stress cases, subscription math, obligation math, draft persistence and editor behavior.
- **Eight additional synthetic probes** exercised the actual TypeScript calculation modules and confirmed the behaviors recorded below. These are invented examples, not customer data. They demonstrate existing behavior; they are not passing acceptance tests for the proposed design.
- Source inspection covered input loading, obligation SQL, currency conversion, goal contributions, editor states and the newer commitment inventory.
- The first test attempt in the nested snapshot could not start because its local dependency directory was missing. The successful run above used the later worktree's installed dependencies, without changing application files.

No device interaction, production database audit or user research was performed. Financial and usability outcomes still need validation beyond these source-level checks.

## What is already useful

Preserve these behaviors:

| Existing behavior | Why it helps |
| --- | --- |
| Paginated transaction loading, excluding transfers, user-excluded spending, foreign linked amounts and unverified linked categories | Avoids several common sources of misleading history. |
| Calendar-month baselines, refund handling, limited partial-month projection and outlier handling | More grounded than assigning everyone a generic category split. |
| Starting from existing limits and retaining unobserved categories | A person logging less has not necessarily started spending less. |
| Active subscription and unfinished BNPL floors | Suggested cuts should not pretend a contracted payment disappeared. |
| Obligation and personal goal inputs | The plan considers more than purchases alone. |
| Preview against the current draft, then explicit application and saving | Suggestions do not silently replace what the user typed. |
| Visible income gaps and explicit load/save errors | The editor has useful foundations for honest uncertainty and recovery. |

Evidence: [suggestion loading and preview](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/components/EditBudgetModal.tsx:355), [budget calculation](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/lib/spendingAudit.ts:841), [draft and save rules](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/lib/budgetDraft.ts:106).

## Findings to address first

P1 means the result can materially misstate costs, affordability or essential living money. P2 means consistency, explanation or usefulness needs improvement.

### 1. P1 — The builder does not load the complete set of commitments

The editor loads transactions, the monthly-obligation RPC, personal goals and a subscriptions-only monthly loader. It does not load standalone legacy recurring payments, pending planned cashflows or funding-pot balances through the shared inventory. Historical purchases might incidentally include some of these costs, but that does not protect new or unpaid commitments.

Foreign-currency subscriptions are explicitly excluded from the monthly floor. In a GBP plan, a £10 subscription plus a €20 subscription produces a **£10 subscription floor**. Excluding an unconverted amount avoids adding incompatible currencies, but silently omitting the liability cannot establish affordability. A user's tracked Stash Pro subscription should follow the same rules as any other store-billed subscription.

There is also a currency-contract inconsistency: the currency-switch code rescales obligation amounts without updating their currency tag, while this builder converts obligation amounts using that tag. After such a switch, an obligation can be converted again. The newer commitment inventory documents and handles this legacy behavior. This is a source-confirmed inconsistency; a live currency-switch flow was not exercised here.

**Proposed change:** extend the shared inventory into a common budget-input service. Include active subscriptions, finite BNPL schedules, obligations, standalone recurring payments, pending planned expenses and their allocated funding. Convert amounts using a defined storage contract and a dated rate. A required amount that cannot be resolved should produce “Some bills need checking,” not a validated affordable plan. Keep manual editing available.

Evidence: [subscriptions-only loader](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/lib/budgetCommitments.ts:10), [foreign exclusion](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/lib/spendingAudit.ts:161), [shared inventory and exclusions](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/lib/commitmentInventory.ts:1), [obligation conversion in the editor](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/components/EditBudgetModal.tsx:420), [currency-switch writes](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/context/CurrencyContext.tsx:674).

### 2. P1 — Category floors cannot reliably reconcile separate bills and duplicates

The calculation largely uses the largest of observed spending, an existing limit, an obligation floor and a subscription floor within a category. That is useful when different records describe the same cost, but it cannot determine whether they actually do.

Two confirmed examples:

- **Missing a distinct cost:** £120 of obligations in Bills and a separate £30 subscription categorized as Bills produce a £120 Bills allocation, although the distinct commitments total £150.
- **Counting one cost twice:** £1,000 rent observed as Housing and the same obligation named “Flat payment,” mapped to Bills, produce £1,000 in each category.

**Proposed change:** reconcile individual commitments and their historical charges before aggregating categories. Add distinct costs. Count a confirmed duplicate once. Separate variable spending from matched recurring charges so adding next month's bills does not add them on top of the same historical bills. Where identity is uncertain, request a focused review and expose the uncertainty instead of claiming complete coverage.

Evidence: [obligation categorization](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/lib/spendingAudit.ts:178), [successive category floors](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/lib/spendingAudit.ts:894), [existing reconciliation foundation](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/lib/commitmentInventory.ts:353).

### 3. P1 — A savings goal can consume an unlogged essential allowance

Saved Food and Transport amounts above tracked spending are treated as available to cut. Goal requirements and saved Savings can force that cut beyond the usual gradual reduction.

Confirmed example: £1,000 income, £600 rent, £300 saved Food limit, £100 Shopping, and a £300 monthly goal requirement. With no logged Food purchases, the proposal becomes **Food £0, Shopping £100, Savings £300**. The numbers fit income, but the food allowance disappeared because it was not logged.

**Proposed change:** confirm essential living floors independently of logging volume. Protect those floors before discretionary goals and generic savings targets. Show an unmet goal contribution or a required deadline change when necessary. Categories alone cannot establish essentialness: work software may be essential, while some spending inside Food may be flexible.

The existing 15% savings aim and 25% gradual-cut rule are product heuristics. Make them explainable defaults, with user preferences and realistic constraints taking precedence. Do not present them as universally appropriate financial rules.

Evidence: [unlogged essential amounts treated as flexible](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/lib/spendingAudit.ts:943), [goal priority and cuts](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/lib/spendingAudit.ts:954).

### 4. P1 — Confidence measures activity more than completeness

The audit excludes months before the first tracked purchase, which is good. Later months with no records still enter the baseline as zero. Enough transactions in earlier months can keep confidence high.

Confirmed example: eight £10 Food purchases in each of January, February and March, followed by no records through September, produce **high confidence, sufficient data, nine covered months and £0 monthly spending**. That cannot distinguish stopping logging from actually spending nothing. Preserving saved limits reduces the damage for established plans, but does not make the confidence claim sound or protect a new plan.

The outlier rule also needs a safer essential-cost exception. With twelve £10 Shopping purchases and a first £1,000 Housing payment in a qualifying partial month, the audit treats Housing as a one-off and returns **£83.33 per month**, with medium confidence. A separate saved limit or obligation can protect rent; without one, this is unsafe evidence for a recurring housing budget.

**Proposed change:** track coverage, recency and uncertainty by account, period and category. Separate confirmed zero-spend periods from unknown periods. A lone large essential payment should prompt “Is this a regular bill?” before being annualized. Present a provisional plan when evidence is incomplete, retaining confirmed essentials and commitments.

Evidence: [baseline month construction](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/lib/spendingAudit.ts:437), [spike handling](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/lib/spendingAudit.ts:498), [one-off reserve and confidence](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/lib/spendingAudit.ts:658).

### 5. P1 — Monthly averages do not establish that payments can be made on time

Subscription floors use monthly equivalents without their next billing date. A £1,200 annual subscription becomes £100 per month even if the full charge is next week. A weekly £50 BNPL plan with only one payment left becomes **£216.50 per month**, although only £50 remains payable. These are confirmed calculation outputs; whether money is short depends on the actual balance and dates.

Obligations use a different rule: monthly set-asides can rise as a due date approaches. The RPC does not subtract an associated pot's balance. Thus the same annual liability can behave differently depending on how it was entered, and an already-funded bill can unnecessarily squeeze the new budget.

**Proposed change:** show two connected views:

- **Ongoing monthly plan:** normal recurring cost and agreed contributions toward irregular costs.
- **Current payment window:** actual charges due, confirmed money arriving, current spendable balances, and funding already allocated to those charges.

For an annual £1,200 bill with £900 reserved, show the **£300 remaining funding gap** and its deadline, alongside the ongoing monthly planning amount. Do not deduct both the full bill and its funded reserve from available cash. Apply each pot allocation only once. End BNPL commitments after their final installment.

Evidence: [monthly subscription conversion](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/lib/subscriptionMath.ts:16), [obligation RPC](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/supabase/migrations/20260527000000_obligation_monthly_by_frequency.sql:52), [dated occurrences and pot allocation](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/lib/commitmentInventory.ts:465).

### 6. P1/P2 — Income, history and goal assumptions need to be explicit and consistent

- **Income:** a positive profile estimate wins without a freshness check in this builder. Otherwise the audit takes the median of months containing positive income. Two £2,000 credits in January and March across a nine-month window produce an estimated **£2,000 monthly income**. Missing months might represent incomplete records or genuinely irregular earnings; neither interpretation supports treating that figure as confirmed future cash.
- **Imported history:** the transaction query starts no earlier than account creation. A newly registered user who imports older statements can therefore lose useful pre-signup history from this feature.
- **Different goal policies:** the editor passes the full personal monthly goal requirement; rebalance caps its input at 25% of income and then reports unmet goals. Shared goals are excluded because the member's contribution is unknown. Excluding an unknown group target is sensible, but a confirmed personal share should eventually be supported.
- **Different learning paths:** the editor uses its transaction audit, while rebalance can use stored forecasts. Users need consistent affordability rules and an explanation when newer evidence changes a recommendation.

**Proposed change:** use one source of planning assumptions across builder, rebalance and downstream explanations. Show the income amount, source and confirmation date; distinguish recurring income from one-off credits. Allow valid imported history before signup. Preserve unknown income as unknown. Use one explicit priority policy for goals, and represent a confirmed shared-goal contribution rather than the group's whole target.

Evidence: [income estimate](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/lib/spendingAudit.ts:571), [account-created cutoff](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/components/EditBudgetModal.tsx:372), [editor goal inputs](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/components/EditBudgetModal.tsx:461), [rebalance goal cap](/Users/ammad/Downloads/Projects/stash-wt-ota-weekly/lib/budgetRestructure.ts:231).

## Proposed calculation contract

Build a deterministic proposal that retains its evidence. AI can explain the result and help explore alternatives; it should not invent missing amounts or override the calculation.

| Input | What the proposal needs |
| --- | --- |
| Spending history | Purchases and matched refunds, category, account, effective date, exclusions, linked commitment and evidence of period coverage. |
| Income | Net amount, cadence, next expected date, reliability, source and last user confirmation. Separate historical income from confirmed future receipts. |
| Commitments | Stable identity, amount and currency, cadence, due date, end date or remaining installments, status, category and source links. |
| Funding | Current spendable balances, balance freshness, earmarked pots and which obligations they fund. Avoid treating credit availability as income. |
| Living costs | User-confirmed minimum Food, Transport, Health and other essential amounts, including costs paid outside tracked accounts. |
| Goals and irregular costs | Remaining target, date, priority, already-funded amount and the user's own contribution. Avoid counting the same sinking fund as both a goal and a bill reserve. |
| Preferences | Saved limits, protected amounts, acceptable reductions and chosen savings/buffer allocation. |

Calculation sequence:

1. Establish the planning period and current payment window. Resolve amounts into the home currency, retaining original amounts and rate dates. Surface unresolved inputs.
2. Reconcile commitments, their historical charges and existing funding. Preserve source-level details before grouping categories.
3. Estimate ordinary variable spending from adequately covered periods. Give recent, persistent changes a path into the estimate; do not let old history permanently dominate. Show ranges where the evidence is weak.
4. Protect due commitments and confirmed essential living costs. Include irregular-cost funding once, in the appropriate period. Display any unavoidable gap.
5. Allocate the remaining money using the user's priorities: realistic flexible spending, goals, optional savings and buffer. Explain any reduction in amount and percentage. A proposal that requires implausible cuts must say so.
6. Check dated cashflow through each payment date. Do not make future income available before it arrives. Show a timing shortfall even when the monthly totals fit.
7. Produce a preview with per-category reasons, unresolved items, projected cashflow and an input version. Recheck changed bills, balances or income before saving a stale proposal.
8. Save the accepted plan separately from future recommendations. Round using the currency's minor units and reconcile totals; the current subscription floor's fixed two-decimal rounding should be replaced.

For the monthly allocation, every amount should have one home:

`confirmed planning income = commitments + essential variable costs + irregular-cost funding + flexible spending + goals/savings + buffer + unallocated money`

This is an accounting check, not proof that the plan is feasible. The dated cashflow check and completeness status remain separate.

## What the user should see

Keep the existing secondary entry point, **Suggest limits from my spending**, inside the budget editor. Start with the useful result and visible financial consequences. Put transaction matching, exclusions and detailed assumptions behind **How this was worked out**. Follow [interaction principles](/Users/ammad/Downloads/Projects/STASH_AI-main/docs/design/interaction-principles.md:1).

An illustrative complete monthly plan:

| Allocation | Monthly amount |
| --- | ---: |
| Rent, bills, debt minimums and subscriptions | £1,270 |
| Essential Food, Transport and Health | £440 |
| Irregular-cost funding | £100 |
| Goals and savings | £200 |
| Buffer | £100 |
| Flexible spending | £290 |
| **Total, against £2,400 confirmed income** | **£2,400** |

Example explanation:

> “Your bills and essential costs are included. This leaves £290 for flexible spending, £70 below your usual £360. The largest change is Shopping. Your £200 savings contribution stays.”

If the current cash position is £500, with £300 of bills and £150 of essential costs before payday plus a £50 buffer, also show:

> “Your monthly plan fits, but there is no flexible money left before payday.”

The monthly plan and the current cash position answer different questions. Make both periods explicit.

Each changed category should show **current limit → suggested limit**, recent spending and the reason. Subscription detail should show **monthly equivalent**, **next charge/date**, and whether a trial, cancellation or final installment changes future costs. Only treat a cancellation as savings when the effective end of payments is known; a suggested cancellation is not money already saved.

For no suggested changes, use **“No changes suggested from the information available.”** The current “Your limits already match your spending” can overstate what the algorithm established when it intentionally preserved saved limits.

### State and action hierarchy

| State | Essential information | One dominant action |
| --- | --- | --- |
| Ready proposal | Income basis, protected commitments, essential costs, changed limits, cashflow result and unresolved warnings | **Save budget** in the editor; keep **Use these limits** secondary, as today. |
| New user / little history | Known bills and confirmed essentials; clearly provisional amounts | **Scan bank app** to improve the evidence; manual entry remains secondary and available offline. |
| Loading | What is being checked; retain the current draft | No competing action; show progress and allow cancellation without losing the draft. |
| Missing bill or exchange rate | Name the unresolved item and its effect on validation | **Review missing bill** or **Try again**, according to the actual cause. |
| Essential-cost shortfall | Exact gap and affected essentials; no fictitious savings | **Review shortfall**; offer deadline or spending changes only where relevant. |
| Offline | Saved draft and last checked time; indicate that validation/save needs connectivity | Continue manual editing; clearly explain save availability. |
| Expanded explanation | Included bills, matched charges, coverage gaps, excluded rows and exchange rates | Keep the existing save action; disclosures do not introduce another primary CTA. |
| Saving / save error | Progress or the existing explicit partial-save status; retain entered values | Disable repeat submissions; restore **Save budget** as the retry action when appropriate. |

Use text as well as color for warnings. Announce loading/error/expanded states, read money with its currency and period, and ensure category reasons and the main action remain usable with large text and a keyboard. Do not hide essential costs or account information in the explanation disclosure.

Remaining hierarchy question: a dedicated suggestion-review sheet could make **Apply proposed budget** its sole primary action, but then it must clearly define whether that action saves. Do not introduce an equally prominent Apply button beside the editor's Save button. This draft recommends keeping the current two-step editor behavior for the first implementation. Preserve the dashboard's eligible Pro promotion/expiry CTA if dashboard changes follow; it should not be duplicated inside the budget task.

## Acceptance checks for implementation

| Scenario | Required result |
| --- | --- |
| £120 bill plus distinct £30 subscription in Bills | £150 of commitments represented, with no overlap hidden by a maximum. |
| Rent present in transactions, obligations and a recurring companion | One future rent commitment; matching history informs the plan without adding it twice. |
| GBP plan with an active EUR subscription | Converted amount and rate date, or an explicit unresolved state. Never silently absent from coverage claims. |
| Currency switched after creating an obligation | Convert exactly once under the documented storage contract. |
| £1,200 annual renewal, £900 already reserved, due next week | £300 unfunded liability in the payment window; annual planning equivalent separately identified. |
| One £50 BNPL installment remains | Exactly £50 outstanding on its due date; no ongoing charge after completion. |
| Saved Food £300, no logged food, goal asks for £300 | Retain the confirmed essential food requirement; report the goal gap. |
| Three active logging months followed by six unknown months | No high-confidence £0 spending claim; prompt for updated coverage or confirmation. |
| First large Housing payment, no recurring record yet | Confirm recurrence before reducing it to an annualized reserve. |
| New user imports three months before signup | Eligible imported history participates, with its actual coverage dates. |
| Irregular income with missing or genuinely unpaid months | Separate coverage uncertainty from income variability; future cash is not inferred from positive months alone. |
| Monthly plan fits, bill falls before payday | Show the dated shortfall and affected bill. |
| Same inputs in Build and Rebalance | Same commitment, essential-cost and goal-priority rules; explain differences in forecast evidence. |
| Bill paid, refunded, canceled or amount changed | Reconcile the correct occurrence; no duplicate reservation or premature release. |
| Draft edited or input data changed while suggestions load | Preserve typing, show current before/after values, and refresh stale assumptions before commitment. |
| GBP, JPY and OMR; large text; offline; failed save | Correct minor-unit totals and accessible, recoverable states. |

These checks supplement the 207 existing tests rather than replacing them. Test the shared input loader and the complete preview-to-save path as well as the pure math. Device checks should cover default, empty, loading, error, expanded and large-text states.

## Delivery order and usefulness measures

1. **Correct the inputs and protections:** shared commitments, identity-based reconciliation, currency handling, funded amounts, essential floors and honest coverage. Add regression cases for the confirmed failures.
2. **Connect monthly planning to payment dates:** annual renewals, finite BNPL, planned cashflows, irregular income and the current cash window. Keep assumptions consistent with safe-to-spend.
3. **Improve explanations and iteration:** per-category reasons, review of recurring outliers, explicit savings preferences, and suggestions based on fresh, adequately covered spending. Require confirmation for material changes.

Measure whether the plan helps after it is saved: how often users immediately reverse suggestions, repeatedly raise essential limits, encounter missed-commitment corrections, or accept smaller practical changes. Compare proposed versus actual variable spending only for periods with sufficient coverage. Track dated shortfalls identified and resolved separately from monthly budget adherence. A higher savings allocation, fewer logged purchases or more taps on “Build” is not by itself evidence of a better budget.

Proposed analytics should record aggregate outcomes and confidence states, without raw merchant histories or bill names. Validate the language and usefulness with users who have sparse manual logs, regular salaries, irregular income and substantial recurring commitments.

## Reproduction record

Existing-suite command, run in `/Users/ammad/Downloads/Projects/stash-wt-ota-weekly`:

```sh
npm test -- --runInBand --watchman=false --runTestsByPath \
  __tests__/spendingAudit.test.ts \
  __tests__/budgetRealism.test.ts \
  __tests__/budgetBuildRespectsSavedPlan.test.ts \
  __tests__/budgetUnspentLines.test.ts \
  __tests__/budgetRestructure.test.ts \
  __tests__/adaptiveBudgetStress.test.ts \
  __tests__/subscriptionMath.test.ts \
  __tests__/obligationMath.test.ts \
  __tests__/budgetDraft.test.ts \
  __tests__/editBudgetModal.test.tsx
```

Session evidence: [test log](/tmp/budget-build-review-2026-10-30-tests.log), [synthetic probe script](/tmp/budget-build-review-2026-10-30-probes.cjs), [probe output](/tmp/budget-build-review-2026-10-30-probes.json). Temporary files may not persist; the examples and outputs needed to understand the findings are retained above. The probes transpile and import the reviewed calculation modules directly, without connecting to customer accounts.
