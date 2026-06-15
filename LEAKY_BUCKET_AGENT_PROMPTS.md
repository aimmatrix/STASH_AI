# STASH AI — Parallel Agent Prompts (remaining growth-plan work)

Hand these to separate Claude Code agents to finish the 90-day plan's app + measurement track in parallel. Each is self-contained.

**Status as of 2026-06-14 (branch `pro-tier`, commits `1595bc8`..`a0915c0`):**
DONE — #1 aha CTA · #2 onboarding aha · #3 instrumentation · #4 ungate weekly + reword push · #5 daily-insight streak.
REMAINING — #7 free Solon · #6 referral loop · #8/#9 paywall tuning · §6 OneSignal lifecycle · §8 PostHog dashboard.

---

## How to run these (read first)

1. **One worktree/branch per workstream.** From the repo root:
   `git worktree add ../stash-ws1-solon pro-tier` (repeat per WS). Each agent works in its own worktree off `pro-tier` so they don't trample each other, then you merge them back one at a time.
2. **For each agent, paste the SHARED CONTEXT block below, then the workstream prompt.** (Two copy-pastes.)
3. **Recommended parallelism & merge order** (by collision risk):
   - Run in parallel: **WS1 (#7 Solon)**, **WS2 (#6 referral)**, **WS4 (§6 OneSignal)**, **WS5 (PostHog)** — mostly different feature areas.
   - Run **WS3 (#8/#9 paywall) last / solo** — it edits `app/assistant/[id].tsx` and `lib/notificationService.ts`, which WS1 and WS4 also touch. Doing it after they merge avoids the worst conflicts.
   - **Merge order:** WS1 → WS2 → WS4 → WS3, resolving the two known additive-conflict files each time (see below).
4. **Known additive-conflict files** (every WS appends here — keep BOTH sides on merge, never pick one):
   - `lib/analytics.ts` — new events appended to the `Analytics` object.
   - `constants/i18n/supplementalStrings.ts` — new keys appended per language block.
   To minimize pain, each prompt tells the agent to add its analytics events and i18n keys in a clearly-commented dated block.

---

## SHARED CONTEXT — paste at the top of EVERY agent

```
You are working in the STASH AI app: an Expo / React Native 0.81 (New Architecture / Fabric) iOS-first money app, on git branch `pro-tier`. cwd is the repo root. Do NOT run the OpenWolf protocol; this project uses the `graphify` skill for knowledge-graph work only.

NON-NEGOTIABLE HOUSE RULES:
- Analytics: capture ONLY via the wrapper in `lib/analytics.ts` (call `Analytics.someEvent(...)` or `track('snake_case', props)`), never `posthog.capture` directly. Add any NEW events to the `Analytics` object in a dated comment block at its end.
- i18n: user-facing strings must be added to `constants/i18n/supplementalStrings.ts` for ALL 7 languages (ar [RTL], de, fr, es, it, nl, tr), under each language block in a dated comment block. The custom `components/Text` auto-translates static string children via exact English-key match — so the English in your JSX must match the supplementalStrings key character-for-character (em-dash —, straight apostrophes, emoji). `accessibilityLabel` and any non-<Text> string (e.g. a value passed to a route) need an explicit `translateUiString(...)` from `lib/i18n/translationStore`. Keep brand names "Atlas"/"Stash"/"Solon" untranslated. "Solon" is rendered "سولون" in Arabic; "Atlas" stays Latin.
- UI: import `Pressable` from `components/Pressable` (NOT react-native) — works around a Fabric first-render paint bug. `Date.now()`/`new Date()` are fine in app code.
- Supabase `profiles` has COLUMN-LEVEL update grants. A new CLIENT-WRITABLE column needs an explicit `GRANT UPDATE (col) ON profiles TO authenticated`, or writes fail with "permission denied for table profiles". Entitlement/limit columns must be SERVER-ONLY: withhold the UPDATE grant and rely on the existing `trg_guard_profile_entitlement` BEFORE-UPDATE trigger pattern (see migration `20260610000000`).
- Migrations: the local `supabase/migrations/` has DRIFTED from prod. Before any `CREATE OR REPLACE FUNCTION`, pull the LIVE definition first (`pg_get_functiondef`) via the Supabase MCP and edit from that — do not regress prod. New additive migrations are fine.
- Pro-gating coupling: any server-side Pro/limit enforcement (in the `gemini-proxy` edge function) must ship WITH the client that respects it — if you deploy the server gate ahead of the client, you break free users; if you ship the client ahead, the cap is fail-open until the server lands. Call this out and let the human decide deploy timing; do NOT deploy edge functions without explicit say-so.
- RevenueCat is the source of truth for subscriptions; PostHog can't see trials. Don't assume promo codes exist — they must be pre-created in the RC dashboard by the human.
- Supabase project: `inilmwnucqhxdnznlidt` (eu-north-1). PostHog project 156279 (eu.posthog.com). Pro split source of truth: `lib/proFeatures.ts`.

DONE BAR (every task): `npx tsc --noEmit` clean · `npx eslint <changed files>` no NEW errors · `npx jest` green (779 tests today) · verify in the iOS simulator where the change is visible (a sim is usually booted; `npx expo start` for Metro, relaunch the app to load a fresh bundle — Fast Refresh leaves StyleSheet/structural changes stale). Commit per logical fix with a clear message; end commit messages with:
Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
Do an adversarial self-review of your own diff before declaring done.

Before editing, READ the relevant files to get exact line numbers — anchors below are approximate and the tree moves.
```

---

## WS1 — #7: One free Solon call in week 1 + visible/celebratory caps

```
TASK (growth plan #7): Solon (the AI voice call) is currently 100% Pro-locked. Give every NEW user ONE free Solon call in their first 7 days, and make Atlas/Solon caps feel visible and celebratory ("1 free call left", "3 of 5 free chats today") rather than hard walls.

CURRENT STATE (verify before editing):
- The Solon call is gated CLIENT-ONLY in `app/assistant/[id].tsx` (~line 1682): the Phone button does `getSubscriptionStatus({forceSync:true})` → if `!isPro` shows the paywall (`Analytics.paywallViewed({trigger:'solon_call'})`), else `router.push('/solon-call')`.
- There is NO server-side Solon gate: in `supabase/functions/gemini-proxy/index.ts` (~lines 77-87) the `solon` persona is NOT in PRO_ACTIONS, so the brain call is reachable with just an anon key. (Atlas caps ARE server-enforced via the `consume_atlas_message` RPC.)
- Atlas cap pattern to MIRROR: `profiles.atlas_messages_this_month` + `atlas_messages_reset_at`; `canUseAtlas()` in `lib/subscription.ts` (~335-410); consumed server-side. Solon access flag lives in `lib/proFeatures.ts` (`solonCall` key, ~line 34).
- Already done (do NOT re-add): `app/solon-call.tsx` fires `markActivatedOnce('solon_call')` + `solon_call_started`/`solon_call_ended` on mount/teardown.

BUILD:
1. Migration (additive, prod-safe): add `profiles.solon_free_call_used boolean default false` (or `solon_calls_used_this_week int` + `solon_calls_reset_at`). SERVER-ONLY — withhold client UPDATE grant; let the entitlement guard trigger cover it.
2. `consume_solon_call(p_user_id)` RPC: allow the call iff `is_pro` OR (`created_at > now() - interval '7 days'` AND not yet used) — checking `created_at` SERVER-side (never trust client time). Mark used atomically. Return `{allowed, reason}`.
3. `lib/subscription.ts`: add `canUseSolonCall()` mirroring `canUseAtlas()` (read-side; returns `{allowed, isFreeCall, resetAt}`); keep referral/other concerns out of this file.
4. `app/assistant/[id].tsx` Phone button (~1682): replace the hard `!isPro` gate with `canUseSolonCall()`. If a free call is available, show a small celebratory banner ("1 free Solon call — try it") and proceed; else paywall. Fire `solon_call_started` already happens on the call screen.
5. Celebratory caps: where the free Atlas cap is shown, render "N of 5 free chats today" positively instead of a wall (find the existing cap banners in `app/assistant/[id].tsx` and the Atlas reset countdown via `formatTimeUntilReset`).
6. Server gate (gemini-proxy): add a Solon-access check that consumes/validates via the RPC. ⚠️ COUPLING: do NOT deploy this edge function until the client in this WS ships — coordinate with the human; until then the free cap is fail-open.
7. i18n (×7) + analytics: add `solon_free_call_offered` / `solon_free_call_taken` events.

FILES: new `supabase/migrations/<ts>_solon_free_call.sql`, `lib/subscription.ts`, `lib/proFeatures.ts`, `app/assistant/[id].tsx`, `app/solon-call.tsx` (banner only if needed), `supabase/functions/gemini-proxy/index.ts`, `constants/i18n/supplementalStrings.ts`, `lib/analytics.ts`.
GOTCHA: `app/solon-call.tsx` is delicate (recorder races) and ParticleOrb edits need a COLD app relaunch to verify. Keep solon-call.tsx edits minimal.
```

---

## WS2 — #6: Real referral loop + attribution (dual-sided 14-day Pro)

```
TASK (growth plan #6): Build a referral loop. A user shares an invite; the friend installs and ACTIVATES; both get 14 days of Pro. Credit the reward on the friend's ACTIVATION, not install.

CURRENT STATE (verify before editing):
- Deep-link receiver exists: `app/add-friend/[username].tsx` parses `stashai://add-friend/{username}` and `https://stashai.app/u/{username}`.
- `lib/shareProfile.ts` (~line 16) builds those links; `lib/storyShare.ts` does story-card sharing.
- `profiles` has NO `referred_by` / `referral_code` (the `invite_code` columns are only on `goals`/`split_bills`, unrelated).
- `is_pro` + `subscription_*` on `profiles` are SERVER-ONLY (guard trigger `trg_guard_profile_entitlement`); a nightly `reconcile-stale-pro` pg_cron respects `subscription_period_end`.

BUILD:
1. Migration (additive): add `profiles.referral_code text unique` (generate at signup; 8-12 char, unguessable), `profiles.referred_by uuid references auth.users`, `profiles.referral_reward_granted_at timestamptz`. All SERVER-SET (no client UPDATE grant). Add a public `get_user_id_by_referral_code(code)` RPC (security definer) so an installing user can resolve a code without broad profile read access.
2. Reward mechanism — PREFER server-granted Pro over RevenueCat promos (avoids RC config dependency): a `redeem_referral(p_code)` RPC that, on the NEW user's activation, sets `referred_by`, and grants BOTH users a 14-day Pro window by writing `is_pro=true` + `subscription_period_end = now()+14d` (server-side, so the entitlement guard allows it) — idempotent, one reward per referred user. The existing reconcile cron will expire it. (If the human prefers RC promos instead, note it and stop — promos must be pre-staged in RC.)
3. Capture: in `app/add-friend/[username].tsx`, read an optional `?ref={code}` (extend `lib/shareProfile.ts` to append it). Store as a PENDING referral in AsyncStorage; apply via `redeem_referral` when the user ACTIVATES (reuse the activation signal — `markActivatedOnce` in `lib/analytics.ts`, or first Atlas message).
4. Share UX: trigger the invite ask at peak emotion (after a goal hit / audit reveal / Solon call) and from the existing share-card flow. Lead with "invite a friend to a shared goal".
5. Keep referral logic in a NEW `lib/referral.ts` (do NOT bloat `lib/subscription.ts`).
6. i18n (×7) for reward copy + analytics: `referral_link_shared`, `referral_redeemed`.

FILES: new `supabase/migrations/<ts>_referrals.sql`, new `lib/referral.ts`, `lib/shareProfile.ts`, `lib/storyShare.ts`, `app/add-friend/[username].tsx`, the profile/share screen that surfaces the invite, `constants/i18n/supplementalStrings.ts`, `lib/analytics.ts`.
GOTCHA: iOS `Share.share()` can drop the URL; also encode the ref in the message text as a fallback. RLS: a user reads their OWN referred_by but never writes it.
```

---

## WS3 — #8/#9: Soft paywall at a value-moment + trial-at-aha (RUN LAST)

```
TASK (growth plan #8/#9): (#8) Fire a SOFT paywall right after a value moment — a great Atlas answer or the free Solon call — framed "Want this every day?", to feed the paywall A/B with a warm trigger. (#9) Make the trial start at the aha, not a cold wall, and add a Day-2 "2 days left, here's what you'd lose" push.

CURRENT STATE (verify before editing):
- `components/ProPaywallModal.tsx` is the in-app paywall; `Analytics.freeTrialStarted()` fires there on a purchase with an intro/trial price.
- A great Atlas answer lands in `app/assistant/[id].tsx` `executeSend` success (~line 1389, right after `Analytics.atlasMessageSent`). The free Solon call ends in `app/solon-call.tsx`.
- Local pushes live in `lib/notificationService.ts` (daily check-in ~line 318, weekly ~line 412). There's a RevenueCat-hosted paywall A/B (experiment `prexp01673ed922`, `default_redesign`) whose EXPOSURE events do NOT reach PostHog — a measurement gap worth closing.
- RUN THIS LAST: it edits `app/assistant/[id].tsx` and `lib/notificationService.ts`, which WS1/WS4 also touch — merge those first.

BUILD:
1. Soft paywall trigger: after N successful Atlas answers (e.g. the 2nd-3rd great answer) and/or right after a free Solon call ends, present `ProPaywallModal` with a warm "Want this every day?" variant — but only once per user per window (gate with a nudge key via `lib/featureNudges.ts` so it's not nagging). Fire `paywall_viewed({trigger:'value_moment'})`.
2. Trial-at-aha (#9): ensure the trial CTA appears at these warm moments, not just cold walls; add a Day-2 loss-framed local push in `lib/notificationService.ts` ("2 days left — here's what you'd lose", referencing their score).
3. Close the A/B blind spot: fire a PostHog event when the paywall is presented and when a trial/purchase completes, including which arm (so the `default_redesign` experiment is evaluable in PostHog, not just RevenueCat).
4. i18n (×7) + analytics events.

FILES: `components/ProPaywallModal.tsx`, `app/assistant/[id].tsx`, `app/solon-call.tsx`, `lib/notificationService.ts`, `lib/featureNudges.ts` (new nudge key), `constants/i18n/supplementalStrings.ts`, `lib/analytics.ts`.
```

---

## WS4 — §6: OneSignal server-side push + lifecycle sequence (the biggest retention lever)

```
TASK (growth plan §6 — "where 3% → 20% is won"): The app only uses LOCAL `expo-notifications` today, so there's no server-driven lifecycle. Wire OneSignal server-side push and the D0–D7 + win-back sequence.

PREREQUISITES (human must provide — ask, don't guess): a OneSignal app + App ID + REST API key; APNs auth key uploaded to OneSignal; decision on the email provider for the email arm (e.g. Resend/Klaviyo). Do NOT proceed past the client SDK wiring without these.

CURRENT STATE (verify before editing):
- `lib/notificationService.ts` = local notifications only. App init in `app/_layout.tsx`. Soft opt-in pre-prompt exists on the dashboard (`app/(tabs)/index.tsx`, `notif_preprompt_seen`).

BUILD:
1. Add `react-native-onesignal` + config plugin in `app.json` (this needs a native rebuild — flag it; the human runs `eas build`).
2. Initialise OneSignal in `app/_layout.tsx`; tag users with `user_id`, locale, is_pro, activation state so messages can target cohorts.
3. Soft-ask for push permission AT FIRST VALUE (not cold) — reuse/extend the existing dashboard pre-prompt; 55-70% opt-in vs 30-40% cold.
4. Server-side sequence (a Supabase edge function on a pg_cron schedule, or OneSignal Journeys) implementing: D0 +30min "Want your AI team to nudge you?"; D0 eve "Solon's ready to call you"; D1 "Your Strategic Audit is ready"; D2 (no-aha) "1 step from your first AI insight"; D3 (trial) loss-framed; D6-D7 + weekly "money check-in"; D8-D14 dormant win-back "Atlas spotted 2 things". Days 0-7 = habit only, ZERO promo.
5. Email arm (5 touches): welcome→aha, D1 setup, D3 trial-conversion w/ their score, D7 habit + invite-a-friend, D14 win-back.
6. Keep the existing LOCAL daily/weekly notifications as a fallback or migrate them; don't double-send.

FILES: `app.json`, `app/_layout.tsx`, `lib/notificationService.ts` (or a new `lib/pushService.ts`), new `supabase/functions/lifecycle-push/`, `lib/analytics.ts`.
GOTCHA: this is the highest-leverage retention work but also the heaviest and most account-dependent. Land the SDK + opt-in + D0-D2 first; the rest can follow.
```

---

## WS5 — §8: PostHog measurement dashboard (no app code)

```
TASK (growth plan §8): Build the weekly KPI view in PostHog so the Tier-A/B activation work is measurable. REQUIRES the PostHog MCP connected to project 156279 (eu.posthog.com); if it isn't, stop and tell the human.

The events now exist in the app (added 2026-06-14): `aha_cta_shown`, `aha_cta_tapped`, `atlas_message_sent`, `atlas_limit_reached`, `paywall_viewed{trigger}`, `solon_call_started`, `solon_call_ended{duration_sec,turns,error_count,end_reason}`, `activated{first_action}`, `onboarding_ask_atlas`, `insight_streak_milestone{days}`.

BUILD (as PostHog insights + one dashboard):
1. Activation funnel: `dashboard_viewed` → `aha_cta_shown` → `aha_cta_tapped` → `atlas_message_sent` → `activated`.
2. D7 retention (the binding metric) via a retention insight; target ≥28-30%, red line <20%.
3. Session-1 activation %: share of new users who reached Atlas (`atlas_message_sent`) OR Solon (`solon_call_started`); target ≥45%.
4. Solon health: calls/day, avg duration & turns, error_count distribution, end_reason split.
5. Streak adoption: `insight_streak_milestone` by `days`.
6. Assemble into one "Activation & Retention" dashboard. NOTE in the description that trials / trial→paid / the paywall A/B are NOT in PostHog — pull those from RevenueCat.
```

---

## What I'm keeping / can do directly
- **WS5 (PostHog)** I can build right now from this session if you want — say the word.
- The non-code marketing/ops items (TikTok cadence, ASO refresh, micro-influencers, Android 12-tester opt-in, the RevenueCat re-pull, OneSignal/email accounts) are yours; they're not in these prompts because they aren't code.
