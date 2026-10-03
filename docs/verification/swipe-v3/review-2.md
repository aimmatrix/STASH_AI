# Codex Adversarial Review

Target: branch diff against origin/main
Verdict: needs-attention

The three previous fixes are present. One remaining persistence defect blocks approval: localized bill and subscription estimates save into incorrect budget categories. Review included untracked files; no builds or publishing.

Findings:
- [medium] Preserve canonical categories independently of translated labels (lib/plan/swipeV3.ts:69-70)
  Generated payment names are translated here, but savePlan passes them to categoryTrackingLimits, which classifies every non-rent payment using English keyword matching. For example, “Rechnungen & Handy (Schätzung)” and “Abonnements (Estimation)” resolve to Other. Saving a localized six-habit plan therefore puts bill/subscription allocations into Other and writes zero limits for their intended categories, breaking subsequent category spending tracking.
  Recommendation: Carry a canonical category alongside the translated label, or derive generated-payment categories from stable card IDs. Add localized save tests asserting identical Bills and Subscriptions limits across languages.

Next steps:
- Fix category persistence and verify localized six-habit saves before shipping.
