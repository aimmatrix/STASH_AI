# Overnight report — 2026-08-24/25

**Brief:** use `docs/STUDENT_RESEARCH_AND_STRATEGY_2026-08-24.md` to make STASH AI more inclusive/better for uni students. Built the doc's §9 recommendation end-to-end: the forecaster + student framing, the two switching-blocker fixes, tone + visa-compliance guardrails, peer-tactics content, full i18n. **12 commits, all local on `main` — nothing pushed** (overnight rules: no pushes without explicit authorization).

**Gate:** tsc clean · eslint clean · **223 suites / 3,376 jest tests green** (baseline was 219/3,295 — 4 new suites, 81 new tests) · simulator-verified on iPhone 17 Pro against real prod data (proof: `docs/verification/forecast_card_sim_2026-08-24.png`, `docs/verification/exclude_from_budget_sim_2026-08-25.png`).

**Update 2026-08-25:** the migration and the gemini-proxy deploy are **applied and verified on prod** — details in the "Prod steps — DONE" section below.

---

## ✅ Done (commit order)

| Task | Commit | What shipped |
|---|---|---|
| Research doc committed | `ba546209` | The strategy doc itself |
| T2 Forecast engine | `5d2813d3` | `lib/balanceForecast.ts` — pure day-by-day projection (subs incl. BNPL caps, obligations, income events), expected vs guaranteed tracks, honest zero **zone** instead of a confidently wrong single date. 27 tests |
| T1 Date editing | `c5b524a0` | Date field in EditTransactionSheet (switching blocker §5.2; data-fidelity bug for every TrueLayer user). Keeps time-of-day, never touches `recorded_at` or balances |
| T4 Loan cadence | `58c2762c` | `lib/loanCadence.ts` — termly instalment estimates (England/Wales/NI verified for 2026/27; Scotland is monthly ≈ the 7th, so cadence detection stops termly framing firing for SAAS students), term allowance, loan-deposit detection, rent-crunch detection. 23 tests |
| T3/T5/T6 Calendar | `94ce3e89` | Balance line on the calendar (the feature 3 populations asked for by name), student "£X/week until your next instalment (~date)" framing, one-shot "loan landed → try Runway" strip, rent-before-instalment strip carrying the accommodation **re-timing** advice |
| T7 Exclude flag | `68ae53db` | "Keep out of budgets" toggle + `Not in budgets` badge; chokepoint in `lib/transactionFilters`; **migration STAGED, not applied** (see below) |
| T8 Tone + compliance | `815e6186` | 8 get-money entries carry self-selecting visa caveats; both AI system prompts gain a mandatory STUDENT VISA SAFETY block (no public-funds routing, no "more shifts", never raise loan debt in day-to-day money talk); weekly-budget red → orange, "over budget" → "past the plan"; Solon's "digs the hole deeper" line replaced |
| T9 Peer tactics | `6bee78f0` | Olio, **GP social-prescriber food banks (not means-tested — the research gem)**, laptop-loan schemes — added to the student catalogue, framed as normal practice |
| T10 i18n | `aace6515`, `eebd4d71` | 34 new source keys × 7 languages (ar/de/fr/es/it/nl/tr), placeholders intact, compliance facts preserved |
| Review fixes | `e87bde16`, `eaac0b85` | See below |

## 🔍 Adversarial review (3 agents) — found and fixed

The money-math reviewer caught **4 real majors**, all fixed + regression-tested in `eaac0b85`:
1. Daily rate used the FULL budget while bills also landed as dated charges → every subscription counted twice (sim showed the fix: same account went from "£16,018 left" to "£18,066 left").
2. Payday loop was capped at 5 iterations → weekly earners lost 3 of 8 paydays and got false runs-out warnings.
3. A configured weekend payday + `working_days_only` shift could emit the same salary twice, days apart.
4. Weekly-declared earners with no payday anchor fell back to a monthly schedule but kept the per-week amount → income understated ~4.3×.

Plus: zero-line overlay geometry corrected (net-worth's constants only hold at its height), chart width fixed, all inline amounts bidi-isolated for Arabic, horizon clamp raised so far-instalment students' committed bills aren't cut short, iOS date picker switched to compact (sheet no longer outgrows an SE), calendar loads in one parallel stage, and a new component test suite pins the card's copy. SQL reviewer passed the migration clean (view column order, `security_invoker` re-assert, grants, no table rewrite).

## ✅ Prod steps — DONE 2026-08-25 (you authorized these)

1. **Migration applied** to `inilmwnucqhxdnznlidt` as `exclude_from_budget`. Drift-checked against the live view definition BEFORE applying (identical to the repo baseline). Verified after: column is `boolean NOT NULL DEFAULT false`, view exposes `exclude_from_budget` **last**, `security_invoker=true` survived the replace, grants are `authenticated=SELECT` only (anon revoked). 1,067 rows, 0 excluded.
   - **GOTCHA — needed a manual `notify pgrst, 'reload schema'`.** `apply_migration` did not refresh the PostgREST schema cache, so the first client write silently dropped the flag (the missing-column retry did its job — the edit saved, the flag didn't). One `NOTIFY` fixed it. **Any environment applying this migration needs that reload.**
2. **`gemini-proxy` deployed**: v111 → **v112**, `verify_jwt` still `false`, import map intact. Drift-checked first — live was stale (deployed 23 Aug, before the promo-extension commit), repo strictly ahead, nothing live-only clobbered. Post-deploy the live source is byte-identical to the repo (2798 lines / 207,094 bytes), with both STUDENT VISA SAFETY blocks present and the stale "31 August 2026" promo copy gone. **Side effect: this fixed a live bug** — the old deploy would have started hiding the free-Pro promo messaging on 1 Sept, six weeks early.
3. **Simulator-verified end to end** (see below).

### Still yours
4. **Push `main`** (15 commits) when you're happy.
5. EAS build to ship the client half (forecast card, date edit, exclude toggle, tone changes are all client-side).
6. **Human-review the 3 visa-note translations** in `supplementalStrings.ts` (compliance copy; machine-translated like the summer batch that needed review).

## 🔬 Simulator verification (2026-08-25, prod demo account)

- **AI deploy is healthy** — Atlas answered "How am I doing this month?" with live figures and persona intact, proving the inserted prompt blocks didn't break the template literal.
- **Exclude flag works end to end** — toggled in the sheet → DB `exclude_from_budget: true` → "Not in budgets" badge renders in the feed, row still visible. `created_at` and `recorded_at` untouched, as designed.
- **It genuinely drives budget math** — controlled A/B on a GBP row: daily safe-to-spend **£16.35 → £28.85** when a £150 expense was excluded, back to £16.35 when restored.
- **The demo account was restored to its exact prior state** (flags `false`, category back to `null`, timestamps unchanged).
- Two findings worth knowing: a first attempt showed no change because the row I picked was a **EUR linked transaction**, already excluded from GBP totals by `isForeignLinkedTxn` — not a bug, but a reminder that foreign linked rows never counted. And the edit sheet's whole modal was reporting as a **single VoiceOver element**, now fixed (`8402a5fd`).

## 📋 Follow-ups discovered (not done — scope discipline)

- **Post-migration exclude-flag sweep:** narrow selects that can't reference the column until it exists in prod — client: `moneyFormPulseLoader`, `loadSpendContext`, `useChatContext`, `atlasContext`, `EditBudgetModal`, `weeklyRecap`, `roastMode`, `runwayStore`/`useRunway`, dashboard card-30d query, `merchantAverages`, `statementPdf`, `offlineOverlay`; server: `cashflow-summary`, `_shared/drift`, `_shared/familyLimits`, `_shared/personality`, `_shared/challengeEval`, `_shared/runwayMath`, notify-* functions. Each edge fn has its own duplicated predicate (pre-existing consolidation debt).
- **Overdraft-as-cushion math** (research §9.2.4): `overdraft_minor` is synced from TrueLayer but never read by safe-to-spend/runway/AI context. Needs a deliberate money-math session, not a 2am change.
- **Chat-side idea cards** (`FindMoneyCard`) never rendered `ageNote` — pre-existing gap that now also hides `visaNote` in chat. The prompt block covers the AI's behavior; the card render is a small follow-up.
- SAAS monthly students inside the forecast card still get the termly "around 25 Sep" copy (deposit-cadence detection exists in `lib/loanCadence` but the card doesn't load 240 days of income history to run it — decide if it's worth the query).
- `cashflow-summary` declares `sts_reserve_basis` that exists nowhere client-side or in migrations — possible drift, worth a look.
- StepChange handoff trigger (maxed overdraft + late BNPL) — prompt rule exists; a detection-driven trigger would be stronger.
- Guaranteed-track chart fill doubles up with the expected track's fill where they diverge (cosmetic nit).
- `${money} past the plan` template literal can't translate — inherited flaw (the old "over budget" string had it too).

## Why this build (one paragraph)

The research falsified the international-student thesis and showed the best student move is NOT a student mode: it's the forecaster (requested by name by the only segment with proven willingness to pay), the already-shipped Runway surfaced to students at the loan-landing moment, the re-timing nudge that defuses the "£17 until October 27th" panic before it happens, and tone/compliance fixes that stop the shame-churn loop and visa-breaching advice. WTP resolves with real RevenueCat data once this ships — not more scraping.
