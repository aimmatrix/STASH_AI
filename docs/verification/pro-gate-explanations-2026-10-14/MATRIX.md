# Pro gate explanations: issue-to-evidence matrix

- **Worktree:** `../STASH_AI-pro-gate-explanations`
- **Branch:** `codex/pro-gate-explanations`
- **Base:** `origin/main` @3a9cca39 (fetched 2026-10-14)
- **Dependencies:** `node_modules` is a symlink to `../STASH_AI-scan-discovery/node_modules`. The two checkouts have identical `package-lock.json` files.

## Status values

Each status is one of: open, implemented, tested (unit), tested (sim), integrated, prepared, deployed, live.

## Issues

| # | Report | Reproduction | Code path | Cause | Owner | Acceptance | Depends on | Status |
|---|---|---|---|---|---|---|---|---|
| 1 | "Ask Atlas whatever you want" sounds like technical support. | Open any paywall. The benefit reads "Ask Atlas anything, as often as you like". | `components/ProPaywallModal.tsx:636`, `components/onboarding/OfferStep.tsx:51` | **Confirmed.** Atlas is never introduced as a money coach. | A | Atlas is described as an AI money coach that works with recorded spending. | | tested (unit + sim) |
| 2 | "bank statements controlled and evaluated" sounds as though the app controls a bank account. | Use Italian or Dutch, then open the paywall. The text reads "controllato e valutato" / "gecontroleerd en beoordeeld". | `constants/i18n/paywallSimpleStrings.ts:216,255` | **Confirmed.** There are two problems. "Checked" was translated literally, so it reads as "controlled". The line is also inaccurate: the headline score is free and only the breakdown is Pro. | A | The line names the real Pro outcome (the full breakdown) in all 8 languages, with no "control" verb. | | tested (unit + sim) |
| 3 | Scanning and month-by-month history benefits are unclear. | Open the paywall. "See where your money went, month by month" maps to no Pro feature. | `ProPaywallModal.tsx:638` | **Confirmed.** The line is vague, and the spending history it describes is free. | A | Every benefit line maps to a real gate in `lib/proFeatures.ts` or in the server code. | | tested (unit + sim) |
| 4 | Users don't know what paying unlocks. | Hit any gate (pots, scan, Atlas). The paywall shows the same runway hero and the same three lines. | `ProPaywallModal.tsx:607-648`. `trigger` is analytics-only. | **Confirmed.** `trigger` never selects copy. | A | A known trigger shows one sentence saying why the user is here, plus at most 3 benefits for that gate. Generic triggers keep the current hero with corrected benefits. | | tested (unit + sim) |
| 5 | The scan gate must use the authoritative allowance (approved total: 3). | `free_scan_cap()` is **1** today. The client reads `cap_count`. | `lib/scanAllowance.ts`, `hooks/useScanAccess.ts`, `app/scan-expenses.tsx` | Policy is owned by session 05. As of 2026-10-14 that session has no commits (`codex/three-free-scans` is still at the base). | B | Copy reads the cap and remaining count from the allowance RPC/cache, with no hardcoded 3. No gate shows while `freeLeft > 0`. | Session 05: the server sets `free_scan_cap() = 3`. | tested (unit); cap 3 waits on session 05 |
| 6 | The pending task is lost when the paywall opens. | Use a stale cache that says one scan is left, then pick screenshots. The server returns `PRO_REQUIRED`, `setScreenshots([])` runs, and the cache copies are deleted. | `app/scan-expenses.tsx:451,484` | **Confirmed** by reading the code. | B | Picked screenshots survive the gate. After Pro, one tap scans them. Nothing resubmits automatically and no scan is spent. Leaving the screen deletes the copies. | | tested (unit); owner device check owed |
| 7 | A double tap can start a duplicate purchase or restore. | Two presses in one frame both enter `handleSubscribe` before `isPurchasing` re-renders. | `ProPaywallModal.tsx:381,465` | **Suspected.** The only guard is React state. | A | A ref-based single-flight guard, plus a unit test with two synchronous presses. | | tested (unit) |
| 8 | Already-Pro users and the purchase loop. | n/a | `context/ProStatusContext.tsx` | **Decision: no global guard.** Promo-comped users read as Pro but must still reach the **Keep Pro** CTA (`components/PromoBanner.tsx:274`). | n/a | Unchanged. RevenueCat answers repurchases of a subscription the user already owns. | | decided |
| 9 | Prices and terms must be visible and correct. | n/a | `ProPaywallModal.tsx:498-562` | **Already correct.** It uses the store `priceString` plus trial/intro and renewal lines, and existing tests cover them. | A (regression only) | Existing paywall tests stay green. No hardcoded price. | | tested (unit; prices not loadable on sim) |
| 10 | Gates show mixed languages. | Some `GATE_COPY` strings have no translation, `scanReceipts` among them. | `lib/proFeatures.ts`, `constants/i18n/*` | **Confirmed** by the gate inventory. | A: paywall strings. B: scan gate strings. | Every touched string is translated into ar, de, fr, es, it, nl and tr, with tokens intact. | | tested (unit + sim) |

## Out of scope

These are deliberately unchanged:
- BNPL, theme, and support tickets.
- Prices, products and entitlements.
- The scan quota itself (session 05 owns it).
- `PromoBanner`.
- Onboarding marketing. `OfferStep` only receives the same corrected three lines.

## Evidence (2026-10-14)

- **Jest** (35 suites: the paywall, onboarding offer, i18n, pro feature, scan, quick expense and ProGate suites): exit 0, 885/885 tests passed.
- **`tsc --noEmit`:** exit 2. The only errors are 2 in `__tests__/groupChatLive.test.ts`, which this branch doesn't touch. No `package.json` or lockfile changes.
- **ESLint** on all changed and new TS files: exit 0, 0 errors.
- **Simulator screenshots** in `sim/`: `iphone17e_*` (5) and `iphone17promax_*` (8). They come from a temporary `(auth)/dev-paywall` harness, now deleted, that rendered the real `ProPaywallModal` per trigger on a signed-out dev client.
  - Prices fail to load on these simulators (RevenueCat offerings error), so the existing "Couldn't load prices" state is visible.
  - Pro Max captures are cropped above a system Apple Account prompt.
- **Copy fixes applied after the builders finished:**
  - The scan paywall says "used" only when remaining === 0 and cap !== 0. An unknown allowance or a cap of 0 gets a neutral heading.
  - The Atlas benefit "Plan a budget or a savings goal together" was softened to "Talk through a budget or a savings goal", because Atlas tool calls weren't traced.

## Still owed (needs the owner)

- **Signed-in free account on the simulator or a device** for the end-to-end paths:
  - hitting a real gate, then the paywall, then a purchase in the StoreKit sandbox, then the kept screenshots being scanned with one tap;
  - a pending purchase (Ask to Buy).
- **Native review** of the Dutch and Italian copy.
- **Session 05:** server `free_scan_cap() = 3`. The copy already follows `cap`.
- **Not changed** (a separate issue): quick add hides the scan cards when the allowance is unknown (offline), and nothing says why.
