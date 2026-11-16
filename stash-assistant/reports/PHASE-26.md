# Phase 26: photos with context, splitting from a photo (run 10)

Switches: `PHOTO_SPLIT_ENABLED` (26.1, 26.2), `PHOTO_WAIT_ENABLED` + `PHOTO_WAIT_MS` (26.3, 26.4). Builder: Opus. Reviewer: fresh Opus.
Commits: 89788beb (build), 6a170919 (review round 1), 41feda9e (final review fix 1).

- 26.1 split after the photo: done. A1 regression (receipt just read beats an earlier card payment) and the three cases; nothing saved before yes; 31 minutes later it no longer points at the receipt. `test/photoSplit.spec.ts`.
- 26.2 split from a bank screenshot: done. `pickSplitRow`, "Which one…?" with `splitAsk.options`, linked bank uses the stored payment, older day saved as a split that stands alone. Works with `SCREENSHOT_ENABLED` off (the demo). `test/screenshotSplit.spec.ts`, 2 cases in `test/mediaRead.spec.ts`.
- 26.3 the wait: done, timers injectable, onClose flush, STOP/delete during the wait drop the photo unfetched. `test/photoWait.spec.ts`.
- 26.4 words first, photo second: done (60 s). `test/photoWait.spec.ts`.
- Always-on fix: split candidates skip payments the engine reads as the person's own (found by the Part B builder). `test/splitEngineOwn.spec.ts`.

Review round 1 (CHANGES): a screenshot split with no linked bank logged a payment already counted (+£84 for £42). Fixed: `linkFor` used with or without a bank. Round 2: PASS.
Final review fix 1: words sent during the wait joined the photo as its caption even when they were "pause" or "daily off" (lost). Now only split words or a spend amount join; anything else is its own turn after the photo.
Known limit (REPORT.md): a photo held during the wait is lost if the server crashes.
