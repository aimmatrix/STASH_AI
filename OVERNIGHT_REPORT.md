# Overnight Build Report — "Beat the Competitors" Roadmap
**Run:** 2026-06-23 overnight (autonomous `/goal`) · **Branch:** `feat/affordability-split-receipt` · **Model split:** Opus architect/reviewer + Sonnet builders.

## UPDATE — xcode UI-automation set up + live discoverability verified (2026-06-23, later)
Per your "do the xcode setup": installed **AXe** (`brew install cameroncooke/axe/axe`, v1.7.1, `/opt/homebrew/bin/axe`) — a standalone simulator UI-automation CLI, so I can drive **real taps** via Bash (no MCP restart needed). Verified working against the booted iPhone 17 Pro sim (`axe describe-ui` returns the live tree; taps execute).

**Live-verified by real taps + reviewed screenshots (NOT deep-links):**
- Tapped the **Profile** tab → Profile screen loaded (screenshot reviewed). ✅
- Expanded **Money tools** → confirmed all four new entry points are present as tappable `AXButton`s with resolvable activation points (via `axe describe-ui`) AND visually in a screenshot I reviewed: **Open Complaint Assistant** (P1), **Open Auto-save & Round-ups** (P2), **Free money support** (P5), **Why STASH** (P4). ✅ → *Discoverability requirement met live: each feature is reachable by tapping through the app's own menus.*

**LIVE TAP-THROUGH COMPLETE (via AXe) — and it caught 4 real bugs that tsc/lint/jest all passed.** Every destination below was reached by tapping from the app's own menus and screenshot-reviewed by Opus:
- **P4 `/compare`** ✅ loads (comparison table, real £/$6.99 price, trust line, CTAs). **BUG FOUND+FIXED:** screen had no back button (global `headerShown:false` + no in-screen back) → navigation dead-end. Added back header (commit `aff9efd`); re-verified the back button works.
- **P1 `/complaints` + `/complaints/new`** ✅ load (tracker empty-state, composer with 8 issue chips + form). **BUG FOUND+FIXED:** both set a `title` but inherited `headerShown:false` → no header/back → dead-ends. Added `headerShown:true` (commit `134fcef`); re-verified back buttons.
- **P5 `/debt-help`** ✅ loads with the 4 real free UK services + non-judgmental copy + back button.
- **P2 `/auto-save`** ✅ loads (round-ups toggle, nearest-£ chips, payday section, back button).
- **P3 Strategic Audit insight action** ✅ now routes correctly. **BUG FOUND+FIXED:** `resolveInsightAction` matched the whole insight blob, so "Review goal funding strategy" opened the *complaint composer* (its summary mentioned a refund). Now routes by the action CTA first (commit `e011541`, 21 tests green); re-verified → opens **Goals**.
- **P3 merchant nudge (SMART SWAP)** ✅ taps through to the Pots/Spending screen.
- **P5 subscription value-action** ✅ "Help me cancel NETFLIX" opens Atlas pre-seeded with the cancel+refund question.

**Not live-tapped (reason):** the **P5 BNPL toggle** — code-verified (the "Buy Now, Pay Later" toggle + provider input render; the metadata write is best-effort so it won't crash), but its full save→badge flow is gated on the unapplied `20260623000002` migration, and the add-subscription modal is triggered programmatically. Verify after applying that migration.

**xcode UI-automation is now solved:** AXe (`/opt/homebrew/bin/axe`) drives the sim via Bash (`axe tap/swipe/describe-ui/screenshot`). Future autonomous runs can tap freely. (Useful: RN content rows need `--tap-style physical`; the default style under-registers.)

## TL;DR
Built **Phases 3, 4, 5** (Phases 1 & 2 were already built) covering every actionable item in `MARKET_RESEARCH.md`. All work passes `tsc` (0 new errors) + eslint + the **full jest suite (1262 tests green)**. New code is committed in 3 atomic commits. The research-coverage audit converges: everything is **built**, **already-covered**, or **deferred-for-bank-sync** (which you scoped out).

## ⚠️ Read this first — two things that need you
1. **Live "click-through as a user" verification could NOT run tonight — environment has no tap primitive.** I exhausted every option: (a) xcodebuild MCP has **UI-automation (tap) disabled** in this config (screenshot works, tap doesn't); (b) **computer-use** clicks need a screenshot for coordinates, but its screenshots fail with `SCContentFilter` — the helper lacks macOS **Screen-Recording permission** (grantable only by you, awake, in System Settings → Privacy & Security → Screen Recording); (c) **idb is not installed**; (d) `simctl`/`osascript` have no usable tap (osascript GUI-scripting needs Accessibility permission — also you-only); (e) deep-links are forbidden by the brief (correctly enforced). **Pivot taken (you allowed it):** verified discoverability by **code-audit of entry-point wiring** + full test gates, with exact tap-paths below for you to confirm by hand.
   **To make autonomous click-through possible next run, pick ONE:** (i) enable XcodeBuildMCP's UI-automation workflow (https://xcodebuildmcp.com/docs/configuration) — best; or (ii) grant Screen-Recording permission to the computer-use helper so it can screenshot+click the Simulator; or (iii) `brew install idb-companion && pip install fb-idb` (gives `idb ui tap` at logical coords, which pairs perfectly with xcodebuild `snapshot_ui`).
2. **A second Claude session was active on this machine overnight** and reset this branch's HEAD at least once earlier. To avoid clobbering its edits, I committed **only my new files** and left all shared-file wiring uncommitted in the working tree (it's live there). Please don't be surprised by uncommitted changes — see "Commit state" below.

## What shipped

### Phase 3 — Aggregation-to-action (research §7 gap #4) · commit `2e20694`
Insight advice is no longer a dead end. `lib/insightActions.ts` (pure, +21 tests) maps any insight to a typed action; `hooks/useInsightAction.ts` dispatches it via expo-router. The Strategic Audit `InsightCard` action row is now a real `Pressable` → routes into the app, with **"Ask Atlas about this"** as a universal no-dead-end fallback. Merchant nudge wired too.

### Phase 4 — Positioning (§4 / §5 / §9) · commit `d04a83f`
New `/compare` screen ("Why STASH"): comparison vs YNAB/Monarch/Emma/Plum/Snoop highlighting STASH's **AI voice + Complaint help + Affordability** edge (none of them have these), the **read-only trust line** (§5, trust is only 21%), and a **student-framed invite** reusing the existing referral loop (§9). `CompareCard` also renders inside the paywall. Pure `lib/compareData.ts` (+9 tests).

### Phase 5 — Research gaps (§3 / §9) · commit `1517ff7`
- **Subscription value-action:** each subscription-audit item is tappable → seeds Atlas to cancel (verdict `cut`) or find a cheaper alternative (else) — the §3 "switching inertia" gap, honestly scoped to what we can do without provider APIs.
- **BNPL/DPC tracking (§9):** `recurring_payments.is_bnpl`/`bnpl_provider` migration (**written, NOT applied**), a BNPL toggle in the add-subscription flow, and a "BNPL · due {date}" badge in `/obligations`. `lib/bnpl.ts` (+14 tests).
- **Debt-advice pointer (§9 advice gap):** `lib/debtAdvice.ts` (+29 tests) — region-aware, deterministic (4 real free UK services: StepChange, National Debtline, MoneyHelper, Citizens Advice; generic non-UK guidance, no invented orgs), shown contextually on the Audit screen when safe-to-spend ≤ 0 **and** always reachable via Profile → "Free money support" → `/debt-help`.

## Research-coverage matrix (definition of done)
| Research section | Verdict |
|---|---|
| §1 Budgeting methods (zero-based / AI-automated / aggregation) | **Covered** (category + AI budgets, pots/goals). Multi-account *aggregation* → **Deferred: needs bank-sync** |
| §2 UK stats | Context (not a feature) — informs design |
| §3 Cognitive load | **Covered** (Atlas/Solon/Audit/Personality) |
| §3 Switching inertia (bill-switching) | **Built** P5 (subscription value-action) |
| §3 Low capability | **Covered** (insights/personality) |
| §4 App-landscape / pricing transparency | **Built** P4 (compare card) |
| §5 FSCS / trust | **Built** P4 (trust line). Open-Banking aggregation → **Deferred: bank-sync** |
| §6 Gamification (pots/round-ups/locking/payday) | **Built** P2 |
| §7 Complaint friction | **Built** P1 |
| §7 Bank-sync failure / 99.9% uptime | **Deferred: bank-sync** (you scoped out) |
| §7 Hidden subscription costs / transparent pricing | **Built** P4 |
| §7 Aggregation-without-action | **Built** P3 |
| §8 Glossary | Reference (not a feature) |
| §9 Low resilience · pay-day effect · savings gaps | **Built** P2 + P5 (debt-advice) |
| §9 BNPL proliferation | **Built** P5 |
| §9 Advice gap | **Built** P5 (debt-advice) |
| §9 Gen-Z / student acquisition · "last free tool" | **Built** P4 |
| §9 Credit-score awareness | **Deferred: needs credit-bureau data** |
| §9 Crypto retreat · mortgage stability · demographics | Context (not features) |

**Nothing actionable is unaddressed.** All deferrals require bank-sync or credit-bureau data, which you explicitly excluded.

## ✅ Tap-paths for YOU to verify (the click-through I couldn't run)
Launch the app in the simulator and tap through these. (Demo account is **Pro**, so the complaint free-draft paywall path won't trigger by tapping — that's verified by RPC + unit tests instead.)
1. **Aggregation-to-action:** Audit tab → tap any insight card's "→ …" action row → should route (Atlas/subscriptions/complaint/etc.), never a dead end.
2. **Compare/positioning:** Profile → Money Tools → **🏆 Why STASH** → comparison table + trust line + invite. Also: trigger the paywall → comparison card appears.
3. **Subscription value-action:** Audit tab → Subscription audit card → tap an item's action → Atlas opens seeded to cancel / find cheaper.
4. **BNPL:** add a recurring payment → toggle **Buy Now, Pay Later** → save → see the "BNPL" badge in `/obligations`. (Needs the migration applied first — see below.)
5. **Debt-advice:** Profile → Money Tools → **Free money support** → `/debt-help` (always reachable). Contextual card also shows on Audit when safe-to-spend ≤ 0.
6. **Phase 1 Complaint Assistant:** Profile → Money Tools → Complaint Assistant → New complaint → draft → review → save; AND Atlas → "I was charged twice by Netflix" → ComplaintCard → composer.
7. **Phase 2 Auto-save:** Profile → Money Tools → Auto-save & Round-ups (verified rendering earlier); Spending tab → lock a pot → withdraw → friction confirm.

## Commit state
- New code committed: `2e20694` (P3), `d04a83f` (P4), `1517ff7` (P5), on top of `74edf51` (P2). Phase 1 content is in HEAD (folded during last night's external reset). **Not pushed** (per your instruction).
- **Uncommitted in the working tree (intentional):** the shared-file wiring for all phases — `lib/analytics.ts`, `constants/i18n/supplementalStrings.ts`, `app/(tabs)/profile.tsx`, `app/(tabs)/audit.tsx`, `app/_layout.tsx`, `components/AIAuditCarousel.tsx`, `components/ProPaywallModal.tsx`, `components/SubscriptionAuditCard.tsx`, `components/QuickSubscriptionModal.tsx`, `app/obligations.tsx`. These are co-mingled with your other in-flight features (personality/drift/affordability) and the second session may be editing them, so I did not commit them. The app **runs with them** (Metro bundles the working tree). When you're ready, one "wire-up" commit captures all the integration.

## Founder-decisions & next steps
- **Gating:** P3 actions free; P4 compare free; P5 all free (retention). All consistent with the FREE-for-retention stance.
- **Migrations NOT applied** (per the Opus-applies-after-review rule): `20260623000002_bnpl_tracking.sql` needs applying to prod before BNPL works live. (Phase 1 & 2 migrations were already applied in earlier sessions.)
- **EAS build still required** to ship any of this to devices — there's no EAS Update configured and there are native deps.
- **Deferred (bank-sync / credit data):** multi-account aggregation, bank-sync reliability, credit-score awareness. A future provider integration unlocks them.
- **Recommended:** enable XcodeBuildMCP UI-automation so the next autonomous run can truly click through; and check what the second Claude session was doing to this repo.
