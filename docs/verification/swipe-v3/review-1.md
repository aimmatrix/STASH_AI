# Codex Adversarial Review

Target: branch diff against origin/main
Verdict: needs-attention

Do not ship: normal non-GBP amount entry breaks, and the rollback switch can change without invalidating OTA verification.

Findings:
- [high] Keep amount-entry bounds independent of the current input (lib/plan/swipeV3.ts:80-82)
  For non-GBP rows, the maximum depends on row.unit, which updates after every valid keystroke. Typing 500 accepts '5', shrinks the maximum to 50, accepts '50', then rejects '500' against a maximum of 150. The stored amount remains 50 and Save becomes disabled. This affects mandatory amount entry across non-GBP plans; the existing test enters complete strings and misses the failure.
  Recommendation: Use a stable monetary validation ceiling independent of slider bounds and the current value. Add a regression test entering 500 through successive '5', '50', and '500' changes.
- [medium] Bind the rollback switch to the OTA verification receipt (app.config.js:112-114)
  The new environment variable changes the shipped feature flag, but scripts/ota-release.js hashes only public variables and CONFIG_NAMES, which excludes STASH_SWIPE_ONBOARDING. A read-only reproduction confirmed identical configuration hashes for values '0' and '1'. Since publishing re-resolves app.config.js, preparing with the switch off and publishing with it unset or enabled can pass verification while undoing the tested rollback.
  Recommendation: Include this switch in the receipt's configuration inputs and production environment handling, or seal the resolved feature flags. Verify that changing or removing it after preparation blocks publishing.

Next steps:
- Fix both issues and add the targeted regression tests before shipping.
