# STASH — Backlog Triage & Sequenced Release Plan
**Date:** 2026-06-30 · Based on a 5-dimension audit (branches, release gap, backend deploys, feature backlog, gated features).

---

## TL;DR — the one finding that matters

**The bottleneck is shipping, not building.** ~2 weeks and **~31 feature commits** are built, committed, and backend-deployed but **stuck behind one overdue App Store build.**

- **Live on App Store:** 2.0.4 / iOS build **82** (2026-06-17)
- **Current code:** 2.0.7 / iOS build **86** — builds 83/84/85/86 were bumped but **never shipped**
- **What's stuck in that gap:** complaint assistant, roundups/payday/pot-lock, affordability engine, BNPL/debt, receipt-split, money-personality (all 3 phases), merchant nudges, dashboard customization, affiliate, share-cards, compare screen, referral UX, inactivity win-back, lifecycle drip — **plus** this session's PMF activation work.
- **Backend is already live** for almost all of it (edge functions deployed, migrations applied). The client UX is the only half not in users' hands.

**Stale-memory corrections from the audit:** pro-tier is **fully merged into `main`** (2026-06-24) — it's not a separate unshipped branch. Lifecycle push **is deployed** (memory said "written, not deployed"). Money Personality client **is committed**. BNPL migration **is applied**. Nearly every "uncommitted / needs eas build" note is now just "committed, needs the build."

---

## Phase 0 — Pre-release reconciliation (do first; ~30–60 min)

1. **Pick the release branch & merge.** `feat/affordability-split-receipt` (HEAD `85fc71e`, the PMF activation work) is **7 ahead / 3 behind `main`**. The PMF work is *not* in main; main has 3 commits not in the branch. **Merge `main` into the branch** (or the branch into main) so the release build has *both*. Build from the reconciled tip.
2. **Fix the Android versionCode regression.** It dropped **9 → 1** on the v2 line — a Play submission would be rejected as a downgrade. Bump to ≥10 (or decide this release is iOS-only).
3. **Decide the scan-free-credit WIP.** It's the *only* genuinely uncommitted feature (`lib/scanCredit.ts` + `20260626000000_scan_free_credit.sql` + uncommitted `gemini-proxy` edits, **its proxy half not deployed**). **Recommend: park it** (don't let a half-wired feature ride the release) — or finish it: commit, deploy gemini-proxy, apply the migration, then build.
4. Clean up the duplicate `chore(release): bump to 2.0.7` commits (`e060c1a` / `f718d94`) — cosmetic.

## Phase 1 — SHIP (the highest-leverage action in the whole backlog)

5. **EAS production build (iOS) + submit.** One build ships ~31 features + the activation work. No new iOS capability since the last live build, so non-interactive signing should work (else run interactive once per the capability-sync gotcha).
6. **Paste the repositioned App Store metadata** (`APP_STORE_LISTING.md`) into App Store Connect with the submission — name → "Stash AI: Stop Overspending", new subtitle/keywords/description.
7. **Deploy the marketing site:** `cd marketing-site && npx vercel --prod`.

## Phase 2 — Flip the dormant levers (mostly no build)

8. **Inactivity win-back** — once build 86 is live and `last_active_at` has real data, set the Supabase edge-fn secret `INACTIVITY_PUSH_ENABLED=true` (dashboard, no build).
9. **Trial A/B** — set up 3-vs-7-day in RevenueCat (dashboard; client already tags `trial_length`).
10. **Pin `deferOnboardingPaywall`** into `app.config.js` extra.featureFlags so you can actually toggle it later (today it only rides the code default — can't be turned off via dashboard).

## Phase 3 — Security hardening (real; do soon, independent of the build)

11. **Fix the 1 advisor ERROR:** `public.user_activity_feed` is a SECURITY DEFINER view → redefine as SECURITY INVOKER (or justify).
12. **Audit the SECURITY DEFINER RPC exposure** (~146 RPCs callable via PostgREST). Most authenticated ones are the normal pattern, but verify sensitive ones aren't **anon-executable** (`delete_user_data`, `add_income_to_account`) and `REVOKE EXECUTE FROM anon` where unintended. *Needs verification, not panic — but it's a genuine surface.*
13. Enable auth leaked-password protection; fix the 10 mutable `search_path` functions.

## Phase 4 — Hygiene / cleanup (low priority)

14. **Prune 8 stale worktrees** (5 `claude/*` agent + the v2-m5 milestone + v2-m4 + fix/atlas worktrees — all merged into main) — reduces the recurring "which worktree is Metro running" confusion.
15. **Delete 7 retired edge functions** with no source (teller, truelayer-auth, goal-invite, invite) — keep `yapily-*` if parking for EU expansion.
16. Archive the 23 legacy no-timestamp migration files; drop the abandoned local `pro-tier` branch.

---

## Then — the actual goal: the PMF loop

Once the activation build is live:
- **Watch:** session-1 activation (8% → target 20%), the Activation→W4 retention insight, the Sean-Ellis survey, and **dikko's renewal (~Jul 2)**.
- **Build the missing lever:** a repeatable **acquisition** channel (revenue is a one-time launch spike, flat since). ASO is now better-positioned; pick one channel and test.

---

### The single most important next action
**Reconcile the branch and ship an EAS build.** Everything else — months of built features, the activation fixes, the PMF measurement — is gated on it. Until then it's all invisible to users.

*Confidence: branch/backend/backlog findings are high-confidence (git + live Supabase MCP). The one thing the audit could NOT confirm from the repo is whether build 83–86 were ever actually submitted/rejected vs merely built — verify in App Store Connect / the EAS dashboard before rebuilding.*
