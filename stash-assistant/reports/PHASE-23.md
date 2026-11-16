# Phase 23: new features (run 9)

| Task | Commit | Switch | Tests |
|---|---|---|---|
| 23.1 big payment note (£100 / ₦50,000 default, per-person threshold and off/on) | 16a9b648 | `LARGE_PAYMENT_ENABLED` | `test/run9LargePayment.spec.ts` |
| 23.2 Skimlinks affiliate links on find results, never Amazon | cafe5e1a | `AFFILIATE_ENABLED` + `SKIMLINKS_ID` | `test/run9Affiliate.spec.ts` |

23.1: `src/brain/largePaymentTurn.ts`, copy `src/copy/largePayment.ts`, template `stash_large_payment` (not yet approved: no registered
WhatsApp sender, see PHASE-24.md). Outside the window it waits for the window until a SID is set.
23.2: `src/search/affiliate.ts` wraps after ranking; disclosure line once per conversation day; wrapped links never stored or sent to a model.
