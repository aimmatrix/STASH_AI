# 2.3.1 Update 3 candidate `ota-nyEnb4` — verification, 5 October 2026

Branch `ota/2.3.1-fixes-u3` @ `56797dd3` (code), descends from the live runtime-2.3.1 update `4ba5daee` (= `16bcdd90`, confirmed with `eas update:view`). iOS export `dist/ota-nyEnb4`, launch bundle `index-4924860de575677a36b6896c9baee9dc.hbc`, SHA-256 `31e5b82e00602a252292cd865e432b1d5379d0a40df4924547d8fb02bbedd297`. Native diff vs `16bcdd90` empty (package.json, lockfile, app.json, app.config.js, eas.json, ios, android, plugins).

Contents: App Store review ask at win moments (10th committed expense, first split paid back; never at launch; held when the user moved on; final re-check right before the native sheet), account-currency minor units (OMR ×1000 incl. legacy offline-queue rows), currency-aware money parsing on comma-decimal keyboards (2-decimal currencies unchanged; 316-case matrix), OMR onboarding spend precision, Pressable press delay removed, honest promo intro price (eligibility-checked), first-charge price in analytics, toast plan-snapshot gating, stale allowance after a plan change (cache restore + 20 s timeout paths), per-user dashboard cache (no cross-account restore; cleared on sign-out), redesigned Home Friends tile (from the friends-design session, 479e80bb).

Gates: tsc 0; eslint 0 errors; full jest 773 suites / 19,621 passed / 11 skipped; test:release 20/20. Codex adversarial review: 3 passes (all findings fixed: 3 + 2 + 1); the pass-3 fix (O) is covered by 13 mutation-checked tests, no 4th pass (loop limit). Residual: an overlay opened on the same route as the win is not detected.

Simulator (patched 2.3.1/143 host, fresh install): launch PID 25623, Settings → back same PID, terminate → cold relaunch PID 25736 alive, onboarding renders; no crash reports in the window. Bundle bytes: "Then try Pro free for 7 days" 0, "7 days free" 0, "Create an account to keep your plan." present.

Owner device checks: Home with a pending friend request and on an iPhone SE (Friends tile); 10th expense → sheet ~6.5 s after the toast, not if you open the scanner or sign out meanwhile; offline + pull to refresh after a plan edit shows "Allowance unavailable"; OMR account amounts.
