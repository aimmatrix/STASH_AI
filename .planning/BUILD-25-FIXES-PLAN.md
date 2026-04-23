# Build #25 Fixes — Plan

> Generated 2026-04-23. Addresses 7 user-reported issues from Build #24 testing.
> Issue #5 (account deletion) confirmed working — no action.

## Context Summary

| # | Issue | Severity | Domain | Known-bug? |
|---|---|---|---|---|
| 1 | Pro features (Weekly Recap, AI Whisper unlimited) gated despite Pro badge showing | **High** | Entitlement | No (new) |
| 2 | Monthly audit says "Subscribe to Stash Pro" for Pro users | **High** | Entitlement | No (new) |
| 3 | Bank statement import fails with "AI couldn't read" error for PDF/TXT/CSV | **High** | Edge fn | Regression from bug-075 fix |
| 4 | Free users (new & existing) get "24h limit" on Atlas without ever sending a message | **High** | Atlas quota | Bug-050 regressed or DB state |
| 5 | ~~Account deletion broken~~ | — | — | Fixed |
| 6 | SubscriptionConfirmModal has no yearly option | Medium | UI | No |
| 7 | Yearly Stash Pro subscription doesn't appear in tracked-subs list | Medium | RevenueCat sync | Regression |
| 8 | Shared-goal join: biometric covers animation; nav away after join; no pre-join progress preview | Medium | UX | No |

### Key diagnostic signals
- **Issue 1+2:** Pro badge = `getSubscriptionStatus().isPro=true` works, but individual gates (`FeatureGate`, audit-screen Pro check, AIWhisper free-tier gate) read stale/cached/different state. AI Whisper currently 3x/day even for Pro — product expectation is **unlimited for Pro**.
- **Issue 3:** Error copy is the new bug-075 actionable alert, but underlying Gemini parse failure returned. `maxOutputTokens=24576` + repair + retry still fails. Likely: prompt bloat after `bug-047` category unification, or Gemini model drift.
- **Issue 4:** 24h countdown **rendering** means `resetAt` has a value. Per cerebrum, `canUseAtlas()` should return `resetAt: null` before first message. Something is writing `atlas_messages_reset_at` at signup, or a stale row is carrying over.
- **Issue 7:** `syncStashProSubscription` per cerebrum uses upsert with `onConflict: 'user_id,merchant'`. For yearly, it likely writes `billing_cycle=monthly` by default or skips entirely — needs inspection.

---

## Workstream Allocation

Four parallel workstreams, serialized only where file ownership overlaps (`lib/subscription.ts`).

### Workstream A — Subscription Entitlement & Atlas Quota
**Issues:** 1, 2, 4, 7
**Files:** `lib/subscription.ts`, `components/FeatureGate.tsx`, `app/(tabs)/audit.tsx`, `components/SubscriptionAuditCard.tsx`, `components/AIWhisper.tsx`, `context/AuthContext.tsx`, `supabase/migrations/*`
**Model:** **Opus 4.7** (cross-cutting reasoning, touches RevenueCat + DB + UI + 4 feature gates)
**Agent type:** `gsd-debugger` → findings → in-context fix (same session, sequential)
**Why Opus:** Requires synthesizing evidence across RevenueCat entitlement flow, Supabase `atlas_messages_reset_at` state, and 4 independent gate implementations. One wrong call on where "source of truth" lives bricks all Pro features.

### Workstream B — Yearly Billing Cycle UI
**Issue:** 6
**Files:** `components/SubscriptionConfirmModal.tsx`, `components/SubscriptionCarousel.tsx`
**Model:** **Sonnet 4.6** (scoped UI addition, existing monthly pattern to mirror)
**Agent type:** `gsd-executor`
**Scope:** Extend `CYCLE_OPTIONS` in `SubscriptionConfirmModal.tsx` to include `yearly` (and likely `weekly` for completeness). Update carousel summary math to handle yearly billing (÷12 for monthly equivalent display). No backend changes — schema already supports arbitrary `billing_cycle` string.

### Workstream C — Bank Import Regression
**Issue:** 3
**Files:** `supabase/functions/analyze-bank-statement/index.ts`, `components/BankImportScreen.tsx`
**Model:** **Opus 4.7**
**Agent type:** `gsd-debugger` → fix
**Why Opus:** 3 prior rounds of fixes (bug-021, bug-027, bug-075) didn't stick. Needs real investigation of what actually fails — could be prompt bloat, truncation at 24k, or a Gemini model regression. Wrong guess = more bandaid fixes.
**Test inputs expected:** Small (< 500-line) PDF, TXT, and CSV. Confirm all three fail currently.

### Workstream D — Shared-Goal Join UX
**Issue:** 8
**Files:** `app/join-goal/[code].tsx`, `components/JoinGoalSheet.tsx`, `components/BiometricVault.tsx`, `hooks/useGoals.ts`
**Model:** **Sonnet 4.6**
**Agent type:** `gsd-executor`
**Scope:** Three independent changes:
1. Delay success animation by `BiometricVault` unlock state (subscribe to unlock event or use `AppState + isAuthenticated` from AuthContext).
2. After join RPC succeeds, navigate to `app/(tabs)/goals/[id]` and **stay** (currently routes back to `index`).
3. Before join: fetch and display the goal's current `saved_amount / target_amount` via a new public-read RPC or existing `shared_goals_detail_rpc`.

---

## Dispatch Order

### Round 1 (parallel, now)
- Agent A1 (Opus, read-only investigation): Subscription + Atlas evidence gathering
- Agent C1 (Opus, read-only investigation): Bank import failure diagnosis
- Agent B (Sonnet, write fix): Yearly billing UI
- Agent D (Sonnet, write fix): Shared-goal join UX

### Round 2 (serialized after Round 1 investigations return)
- Agent A2 (Opus, write fix): Apply subscription fixes (issues 1, 2, 4, 7) based on A1 findings
- Agent C2 (Opus, write fix): Apply bank import fix based on C1 findings

### Round 3 (verification)
- Log all bug entries to `.wolf/buglog.json`
- Update `.wolf/cerebrum.md` with new learnings
- Update `.wolf/anatomy.md` for any new files
- Stage all changes for user review — do NOT commit (user explicitly commits)

---

## Acceptance Criteria

### Issue 1 (Pro features unlock)
- [ ] Weekly Recap opens on tap for Pro user — no paywall
- [ ] AI Whisper shows **unlimited** refresh for Pro (remove 3x/day cap for Pro; keep 1/day for free)
- [ ] Any other feature gates use a single `isPro` source verified consistent

### Issue 2 (Audit Pro gate)
- [ ] Audit screen renders full audit for Pro user, no paywall

### Issue 3 (Bank import works)
- [ ] PDF, TXT, CSV all succeed for a reasonable (< 10-page / < 2MB) statement
- [ ] Error path shows actionable message only when genuinely unrecoverable

### Issue 4 (Atlas false-limit)
- [ ] Brand-new free account: 5/5 remaining, no "24h limit" banner on chat tab open
- [ ] Existing free account who never sent messages: same
- [ ] Existing free account who sent ≥ 5 today: correct countdown

### Issue 6 (Yearly billing UI)
- [ ] `SubscriptionConfirmModal` shows yearly option alongside monthly
- [ ] Logged yearly subscription saves correctly to `subscriptions.billing_cycle='yearly'`
- [ ] Summary card math handles yearly (divide by 12 for monthly view)

### Issue 7 (Yearly Pro syncs)
- [ ] Yearly Stash Pro purchase via RevenueCat writes row to `subscriptions` with `billing_cycle='yearly'`
- [ ] Row visible in user's Subscriptions tab alongside other subs

### Issue 8 (Shared goal join UX)
- [ ] Biometric lock does not cover success animation (delay or post-unlock trigger)
- [ ] After join, user lands on `/goals/[id]` and stays (no auto-redirect)
- [ ] `JoinGoalSheet` shows `X% of £Y target` for the goal being joined

---

## Risk Notes

- **File-overlap risk:** `lib/subscription.ts` is touched by A2 (entitlement), A2 (Atlas fix), and possibly A2 (yearly sync). All three handled by the same agent sequentially to avoid conflicts.
- **RevenueCat sandbox:** Some fixes (yearly Pro sync) can only be fully verified with a live RevenueCat yearly purchase. Document as "needs manual verification in sandbox".
- **Migration:** If `atlas_messages_reset_at` fix requires a DB-level cleanup (e.g. `UPDATE profiles SET atlas_messages_reset_at=NULL WHERE atlas_messages_this_month=0`), a new migration is written under `supabase/migrations/`.
