# STASH_AI audit-fix sprint — hack-build plan

**Source PRD:** `AUDIT_REFERRAL_SOLON_COST_PERF_2026-07-02.md` (repo root)
**Demo goal:** one EAS-buildable commit where: referral loop closes end-to-end in the sim, Solon greets/ends calls properly, dashboard tab-switch is instant, AI calls are 3-6x cheaper.
**Streams:** Claude (orchestrator + gemini-proxy) + 5 Cursor agents.

## File ownership matrix

| Stream | Owns (create/edit ONLY these) | Highlights |
|--------|------|------------|
| **Claude** | `supabase/functions/gemini-proxy/index.ts`, `supabase/functions/process-csv/index.ts`, new cron migrations, ALL deploys | Solon/Atlas prompt rewrite, thinking configs, flash-lite, cron relaxation |
| **Agent 1 — Referral revive** | `lib/referral.ts`, `lib/analytics.ts`, `components/onboarding/OnboardingFlow.tsx`, `app/(tabs)/profile.tsx`, `app/add-friend/[username].tsx`, new `components/referral/**`, new `supabase/functions/notify-referral/**`, new migration `supabase/migrations/20260702*_referral_notify.sql`, `constants/i18n/**` | clipboard capture, celebration, referrer push, reward-status UI, funnel events |
| **Agent 2 — Dashboard perf** | `app/(tabs)/index.tsx`, `hooks/useDashboardData.ts`, `app/(tabs)/obligations.tsx`, `components/SubscriptionCarousel.tsx`, memo-wrapping: `components/CategoryBudgetProgress.tsx`, `MonthlyReviewCardNew.tsx`, `DebtSummaryCard.tsx`, `HabitChangeCard.tsx`, `BudgetRebalanceCard.tsx`, `SolonFlagsCard.tsx`, `FirstWinsCard.tsx`, `SolonCallCard.tsx`, `MoneyProfileTile.tsx`, `BalanceHeader.tsx` | focus staleness gate, waterfall fix, realtime merge, skeletons |
| **Agent 3 — AI cost (client)** | `app/(tabs)/audit.tsx`, `lib/gemini_v2.ts`, `app/assistant/[id].tsx`, `components/AIWhisper.tsx`, `components/SubscriptionAuditCard.tsx`, `lib/subscription.ts`, `context/CurrencyContext.tsx` | slim ai_insights payload, history cap, entitlement dedup, getSession swaps |
| **Agent 4 — Solon voice UX** | `lib/voice/**` (speakableText.ts, voiceTurnLogic.ts, + new files), `app/solon-call.tsx`, `lib/solonCall.ts` | per-language currency speech, greeting, latency filler, memory window |
| **Agent 5 — Startup & cleanup** | `babel.config.js`, `app/_layout.tsx`, `lib/notificationService.ts`, `app/(tabs)/_layout.tsx`, DELETE: `lib/gemini.ts`, `lib/test-gemini.ts`, `app/modal.tsx`, `components/EditScreenInfo.tsx` | lucide transform, dead-code deletion, log sweep |

## Locked shared contracts (edited by NO agent)
- `package.json` / lockfile — `babel-plugin-transform-imports` already added in the spine commit; `expo-clipboard` already present. **No agent adds deps.**
- `supabase/functions/gemini-proxy/**` and `supabase/functions/_shared/**` — Claude's. Client streams call existing actions with existing payload shapes; the ONE payload change (slim ai_insights transactions) is client-side only and the server accepts it as-is (it stringifies whatever it gets).
- `lib/proFeatures.ts`, `lib/serverGrant.ts`, `supabase/migrations/*existing*` — frozen.
- `redeem_referral` RPC signature and `lib/analytics.ts` existing event names — extend, never change.
- No agent deploys anything (no `supabase functions deploy`, no `eas`, no migrations applied). Files only. Claude deploys.

## Cross-stream data-flow pins (so nobody guesses)
- Agent 1's celebration modal is triggered from inside `lib/referral.ts`'s `granted` branch via a new exported listener (`onReferralGranted(cb)`) — Agent 1 owns both sides, no other file needed.
- Agent 2's staleness gate must NOT drop the existing realtime-driven refetch path — realtime stays the freshness mechanism.
- Agent 3's slim transactions shape is `{ merchant: string, amount: number, category: string, date: string }` — declared in `lib/gemini_v2.ts`.
- Agent 4's spoken strings live in a new `lib/voice/voiceStrings.ts` 8-language table keyed by `profiles.language` — NOT in `constants/i18n/` (that's Agent 1's).

## Build order
1. Spine (DONE — committed: dep + this plan + prompts).
2. Claude's gemini-proxy module (in progress this session).
3. Agents 1-5 in ANY order, fully parallel — ownership is disjoint.
4. Integration pass (Claude): tsc + lint + jest, sim smoke, deploy gemini-proxy/process-csv/notify-referral + cron migration, then EAS build.

## Integration checklist (Claude runs at the end)
- [ ] `npx tsc --noEmit` clean, lint clean, jest green
- [ ] `git log --stat` — no agent edited a locked file or another agent's file
- [ ] Sim smoke: dashboard tab-switch (no refetch storm), referral share→paste→celebration, Solon call greeting + goodbye, audit regenerates from slim payload
- [ ] Deploy: gemini-proxy, process-csv, notify-referral; apply cron + referral-notify migrations (pull live functiondef first per project rule)
- [ ] PostHog: new events visible (`referral_link_opened`, `kind` on code_entered, `source` on redeemed)
