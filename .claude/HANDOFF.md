# HANDOFF — 2026-07-06

## Status: audit rounds 3+4 COMPLETE, shipped, live. No open task.
Full app quality/security/privacy audit + orchestrated fixes done, pushed, prod-applied.
Fresh session has nothing pending unless the user opens a new thread.

## Shipped this session (all on origin/main, gate green: tsc 0 / lint 0 / jest 1484/1484)
Round 3 commits `2492cda..0db46ce`, Round 4 `7be947f` (privacy) + `36deac0` (round2 cluster).
- Money: shared-goal FX withdrawal conversion; subscription due-window guard; payday
  multi-cycle catch-up; OMR 3-decimal minor units (currencyMinorUnitFactor + roundMoney);
  split-bill edit amount_owed_local; optimistic-success write guards.
- Data/UI: dashboard shared-goal total; 6 directionalLock scrolls; 2 Pressable wrappers;
  bank-account manual delete.
- Privacy: analytics amount banding + PII drop; identify email removed; delete-user wipes
  avatars storage.

## Prod state (APPLIED + verified live — do NOT re-apply)
- Migration 20260706120000: redeem_referral lifetime-Pro CASE + avatars_public_read DROP.
- Migration 20260706121000: pay_debt_from_source OMR factor.
- Edge fn delete-user REDEPLOYED **v32** (avatars storage cleanup). ACTIVE.
- Verified: 0 avatar listing policy, 2 avatar write policies intact, 0 ERROR advisors.
- Client changes still need an EAS build to reach users.

## Decisions locked (don't re-ask)
- Gemini full-financial-context: KEPT (deliberate feature, not a leak).
- OMR DB backfill: NOT needed — verified 0 OMR rows across all tables.
- splitMath currency-aware change kept despite my skip-attempt (agent verified parity-safe).

## Live gotchas found this session
- Cross-agent SendMessage steering is UNRELIABLE: 2 sonnet agents rejected my mid-task
  messages as suspected prompt-injection (good hygiene). Bake full scope into INITIAL prompt.
- Sub-delegation chains (Explore agents spawning children) flood parent with intermediate
  "still waiting" notifications — noise, not results. Prefer flat single-purpose agents.
- get_advisors output is huge (170k+ chars) — jq-filter from the saved tool-result file.
- zsh eats bracketed paths in git add — quote 'app/(tabs)/...[id].tsx'.

## Known residual
- ~~split-bill server OMR parity~~ CLOSED round 5: commit f26b382 pushed; splitbill-create
  v24 / respond v12 / finalize v4 / self-claim v4 DEPLOYED. Parity test extended with 3dp
  scenarios (1486/1486 green). Full-session adversarial review (d70f72f..HEAD) found NO
  regressions across currency threading / offlineQueue / subscriptions / FX / analytics.
- identifyUser() in lib/analytics.ts is dead code that forwards arbitrary props — audit
  before wiring a call site.

## Deferred (pre-existing, not this session's scope)
- i18n gaps (Arabic ~741 keys, hardcoded dashboard/paywall/profile strings) — English fallback.
- round2→roundMoney only where currency threadable; roundupSweep/merchantInsights left.

Full detail: memory project_quality_security_audit_2026-07-06.md (updated).
