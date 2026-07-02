# Agent Build Plan — Feature Improvement Sprint (2026-07-01)

Source of findings: [`FEATURE_IMPROVEMENT_AUDIT_2026-07-01.md`](../FEATURE_IMPROVEMENT_AUDIT_2026-07-01.md) (repo root). This plan converts every finding into executable agent prompts. The audit doc is the "why"; this doc is the "what to build". When a prompt references audit detail, the agent should read that section of the audit doc too.

**Orchestration:** 11 build agents in 3 waves + Claude as orchestrator/verifier/deployer. Within a wave, agents touch disjoint files and can run fully in parallel. A wave merges before the next wave starts. Claude (not build agents) handles all deploys, migrations against prod, and the final review.

---

## STEP 0 — before any agent runs (human/Claude, ~10 min)

1. `rm lib/scanCredit.ts supabase/migrations/20260626000000_scan_free_credit.sql` — parked scan-credit leaked into the working tree; it's preserved in `stash@{0}`. Must be deleted BEFORE any bulk `git add`.
2. Commit the current uncommitted working-tree changes onto `feat/affordability-split-receipt` as three commits:
   - `feat(voice): free-call gate for STT/TTS (voice_call flag + requireSolonVoiceAccess)` — `supabase/functions/_shared/auth.ts`, `supabase/functions/whisper-stt/`, `supabase/functions/tts-stream/`, `lib/voice/*`, `lib/solonCall.ts`, `supabase/functions/gemini-proxy/index.ts`
   - `feat(scan): subscription reconcile pre-save sheet` — `app/scan-expenses.tsx`, `lib/scanParsing.ts`, `lib/scanTransactions.ts`, `lib/subscriptionReconcile.ts`, `lib/scanSubscriptionActions.ts`, `components/ScanSubscriptionReconcile.tsx`, both `__tests__` files
   - `fix(ui): directional lock, manual-bank back, goal currency stamp, wealth-chart filters` — everything else modified
3. All agent branches fork from this commit. Waves merge back into `feat/affordability-split-receipt`.

---

## GLOBAL RULES — paste into EVERY agent's context (or ensure the agent reads this section first)

You are working on STASH_AI, a React Native (Expo, RN 0.81 Fabric) + Supabase personal-finance app. Branch base: `feat/affordability-split-receipt`.

**Hard rules:**
1. **Never deploy anything.** Do not run `supabase functions deploy`, `supabase db push`, `eas build`, or apply migrations. You write code and migration FILES only. Claude/the owner deploys.
2. **Never modify `.wolf/*`** (frozen historical data) or anything under `supabase/migrations/` with a timestamp earlier than today.
3. **DB gotchas (violating these has corrupted user money before):**
   - Every `transactions` insert MUST set `type` (`'expense'`/`'income'`/`'transfer'`) — the balance trigger no-ops without it.
   - `profiles` uses COLUMN-LEVEL UPDATE grants: any new client-writable column needs `GRANT UPDATE (col) ON profiles TO authenticated` in the migration.
   - `goal_contributions`: CHECK(amount>0), NOT NULL `source_amount`/`source_currency`/`exchange_rate`.
   - `split_bill_participants.amount_owed_local` is NOT NULL.
   - Never `CREATE OR REPLACE` a DB function in a migration from the local file — local migrations have drifted from prod. Write the migration to be additive, or leave a `-- CLAUDE: verify live definition before apply` comment.
   - Date-only columns must be parsed with `parseLocalDate` (see `lib/` usages), never `new Date('YYYY-MM-DD')`.
4. **Code conventions:** import `Pressable` from `components/Pressable` (never react-native directly). Analytics only via the `Analytics` wrapper in `lib/analytics.ts` (add new methods there; append to the end of the relevant section to minimize merge conflicts). User-facing strings: wrap in `translateUiString` from the i18n lib when the surrounding file already does; new dictionary entries go to `constants/i18n/supplementalStrings.ts` (English key → 7 translations; if you cannot produce translations, add the English key with a `// TODO(i18n)` and list it in your final report).
5. **Category budgets:** any write to `category_budgets` must go through the canonicalizer in `lib/budgetCategories.ts`.
6. **Verification bar before you declare done:** `npx tsc --noEmit` clean, `npx eslint <changed files>` clean, `npx jest <relevant test files>` green. Jest gotcha: "ExponentGLObjectManager undefined" means a transitive expo native import — mock the nearest context/lib and Proxy-mock lucide (see existing `__tests__` setups for the pattern).
7. **Commits:** conventional, one logical change per commit, e.g. `fix(atlas): remove double decrement of free-chat counter`.
8. **Stay in scope.** Fix exactly what your prompt lists. If you find an adjacent bug, note it in your final report; do not fix it.
9. **Final report:** end with a list of (a) commits made, (b) behavior changes a reviewer must verify, (c) anything you could not complete and why, (d) any `TODO(i18n)`/`CLAUDE:` markers you left.

---

## WAVE MAP

| Wave | Agents | Files (ownership — no overlaps within a wave) |
|---|---|---|
| 1 | P1 split-bill server | `supabase/functions/splitbill-*`, new migration |
| 1 | P2 growth/voice server | `supabase/functions/revenuecat-webhook`, `lifecycle-push`, `_shared/lifecycleTouches.ts`, `_shared/auth.ts`, `whisper-stt` |
| 1 | P3 Solon voice client | `app/solon-call.tsx`, `lib/solonCall.ts`, `lib/voice/*`, `lib/voiceTurnLogic.ts` |
| 1 | P4 Atlas chat + affordability | `app/assistant/[id].tsx`, `lib/gemini_v2.ts`, `app/goal-chat/[id].tsx`, `lib/affordability.ts`, `components/AffordabilityCard.tsx`, `lib/dashboardEvents.ts`, minimal `app/(tabs)/index.tsx` (subscription only) |
| 1 | P5 scanner/reconcile | `app/scan-expenses.tsx`, `lib/scanParsing.ts`, `lib/scanTransactions.ts`, `lib/scanSubscriptionActions.ts`, `lib/subscriptionReconcile.ts`, `lib/subscriptionBilling.ts`, `components/ScanSubscriptionReconcile.tsx`, tests |
| 1 | P6 split-bill client | `app/split-bill/*`, `app/join-split/*`, `components/SettleUpSheet.tsx`, `components/SplitBillActivityCard.tsx`, `lib/settleRails.ts`, `lib/splitBill.ts`, `hooks/useSplitBills.ts` |
| 2 | P7 budgets/dashboard | `hooks/useDashboardData.ts`, `app/(tabs)/index.tsx`, `app/(tabs)/audit.tsx`, `components/EditBudgetModal.tsx`, `lib/weeklyRecap.ts`, `lib/spendingAudit.ts`, `lib/merchantNudgeState.ts` |
| 2 | P8 goals/pots/context | `hooks/useGoals.ts`, `components/GoalBottomSheet.tsx`, `components/AddSavingsBottomSheet.tsx`, `app/(tabs)/goals/*`, `app/(tabs)/spending.tsx`, `lib/wallet.ts`, `lib/transactionEdit.ts`, `lib/atlasContext.ts`, `hooks/useChatContext.ts`, `app/(tabs)/calendar.tsx`, `hooks/useAchievements.ts` |
| 2 | P9 growth client | `context/ProStatusContext.tsx`, `components/ProGate.tsx`, `components/ProPaywallModal.tsx`, `app/_layout.tsx`, `lib/reviewPrompt.ts`, `lib/referral.ts`, `hooks/useNetWorth.ts`, `app/net-worth.tsx`, `lib/edgeFunctions.ts`, `lib/firstWins.ts`, `components/FirstWinsCard.tsx` |
| 3 | P10 i18n + accessibility | `constants/i18n/*`, `components/Pressable.tsx`, `components/onboarding/OnboardingFlow.tsx`, `app/(tabs)/profile.tsx`, string sweeps in files owned by nobody at that point |
| 3 | P11 polish + dead code | `app/(tabs)/index.tsx`, `components/FeatureTourModal.tsx`, `lib/whatsNew.ts`, `lib/dashboardWidgets.ts`, dead-code deletions |

`lib/analytics.ts` is shared by P3/P4/P5/P6/P9 — append-only additions; merge conflicts there are expected and trivial.

---
---

# WAVE 1 PROMPTS

---

## P1 — Split-bill server: reconcile the forked ledger, one "paid" pipeline

Read `agent-build/PLAN.md` GLOBAL RULES first, then `FEATURE_IMPROVEMENT_AUDIT_2026-07-01.md` (P0 #1, P1 split-bill section, P2 split-bill section).

**Context.** The LIVE deployed `splitbill-mark-paid` (v14) writes ledger transactions + wallet balances from code that exists in no git commit. Its verbatim source is saved at `agent-build/REF_splitbill-mark-paid_v14_DEPLOYED.ts` — that file is your ground truth for the deployed behavior. The repo's `supabase/functions/splitbill-mark-paid/index.ts` has a different lineage (it added `amount_paid_local` mirroring and `payment_reference` persistence, missing the ledger logic). Meanwhile `splitbill-submit-proof` (OCR settle) marks participants paid with NO ledger writes and a different completion rule. You will unify all of this.

**Tasks (in order):**

1. **Create `supabase/functions/_shared/splitLedger.ts`** exporting `markParticipantPaid(serviceClient, opts)`. Port the deployed v14 logic from the reference file EXACTLY: participant update (status/amount_paid/payment_method/payment_reference/paid_at), direction-aware transaction inserts with `external_id: split:<participantId>:creator|:payer` (category `'Split bill'`, explicit `type`), external_id-dedup before insert, wallet bumps (`manual_wallet_balance ?? wallet_balance ?? 0`, write both columns, only for users whose txn row was actually written), and the auto-complete rule (pending = not paid/declined; exclude `is_self` rows when `direction='owed_to_me'`). Extend it with the repo-side additions: mirror `amount_paid_local` from the row's `amount_owed_local` on payment, and accept `settleRail` (writes the `settle_rail` column) — keep `payment_method` in the existing `'cash' | 'pis'` domain (rail settles use `'pis'`; the rail itself lives in `settle_rail`).
2. **Rewrite `splitbill-mark-paid/index.ts`** as a thin wrapper over the helper. Behavior must be a superset of BOTH the reference file and the current repo file: same request validation, same authz (creator or the participant), same `alreadyPaid` short-circuit, same responses.
3. **Rewrite the verify path of `splitbill-submit-proof/index.ts`** to call the same helper (fixes: no ledger writes, hard-coded `payment_method:'cash'`, divergent completion rule). Additional fixes in this function:
   - The edge function must download the image from storage at `proofPath` itself and run OCR on THAT — remove `imageBase64` from the API surface. Validate `proofPath` starts with `${row.split_bill_id}/${participantId}/`, else 400.
   - OCR verification: if the OCR result includes a currency and it differs from the bill's `currency_code`, do NOT auto-verify (leave `proof_status='submitted'`). Tighten amount tolerance to `Math.max(0.01, owed * 0.005)`.
   - On non-verify, participant stays unpaid with `proof_status='submitted'` (existing behavior otherwise unchanged).
4. **Guard `splitbill-respond/index.ts`:** reject decline when the caller's row `status === 'paid'` with 409 `already settled — ask the organizer to change it`. When a slot is released (decline → user_id null), reset `currency_code`, `amount_owed_local`, `fx_rate_locked`, `amount_paid`, `amount_paid_local`, `paid_at`, `payment_method`, `payment_reference`, `proof_url`, `proof_status`, `settle_rail` to creation defaults (amount_owed_local resets to `0`, NOT null — the column is NOT NULL).
5. **Fix `splitbill-create/index.ts`:** honor `isSelf` for ALL modes, not just self-claim. At the participant-mapping site (~line 368): `is_self: p.isSelf === true`, and when `is_self` is true also set `user_id: ctx.user.id` and `status: 'accepted'`. Also reject duplicate trimmed+lowercased `contact_name`s within one request with 400 `Participant names must be unique` (fixes name-keyed claim merging).
6. **Finalize semantics — new migration** `supabase/migrations/<today>0000NN_splitbill_finalized_at.sql`: `ALTER TABLE split_bills ADD COLUMN IF NOT EXISTS finalized_at timestamptz;` (server-written only — no client grant). Then in `splitbill-finalize/index.ts`: set `finalized_at = now()` on success; skip rows whose `status='paid'` when writing `amount_owed`; reject with 409 if the bill already has `finalized_at` AND any participant is paid. In `splitbill-self-claim/index.ts`: reject claim mutations with 409 when the bill has `finalized_at`.
7. **Do not touch** RLS policies, `get_bill_payment_methods`, or `splitbill-reveal-methods` — audited clean.

**Contract you are committing to (P6 builds the client against this):** proof settle → `proof_status: 'submitted'|'verified'`; creditor confirm uses `splitbill-mark-paid` as today; creditor rejection sets `proof_status='rejected'` — add a `rejectProof` action to `splitbill-mark-paid` (body: `{ participantId, action: 'reject_proof' }`, creator-only, sets `proof_status='rejected'`, clears nothing else). Self-claim bills: `finalized_at IS NOT NULL` ⇒ finalized.

**Verify:** `npx tsc --noEmit` (edge fns are Deno — at minimum ensure no syntax errors via `deno check supabase/functions/splitbill-*/index.ts` if deno is available, otherwise careful review); write/extend a plain-TS unit test for the completion-rule + dedup logic if the helper is extractable as pure functions. In your report, produce a side-by-side behavior table: deployed v14 vs repo vs your union, so Claude can diff before deploying.

---

## P2 — Growth + voice server: webhook analytics, lifecycle fixes, free-call metering

Read `agent-build/PLAN.md` GLOBAL RULES, then audit doc (P1 monetization section, P2 growth section, P0 #2 second bullet).

**Tasks:**

1. **`supabase/functions/revenuecat-webhook/index.ts` — add PostHog capture.** RevenueCat has NO `TRIAL_CONVERTED` webhook type; conversion arrives as `RENEWAL` with `is_trial_conversion: true`. Add a `captureAnalytics(event, distinctId, props)` helper POSTing to `https://eu.posthog.com/capture/` with env `POSTHOG_PROJECT_API_KEY` (fail-open: log and continue on error; never block entitlement writes). Fire: `trial_converted` on RENEWAL+is_trial_conversion, `subscription_started` (server-truth) on INITIAL_PURCHASE, `subscription_expired` on EXPIRATION, `subscription_billing_issue` on BILLING_ISSUE. Props: product_id, period_type, price/currency when present, `store`. Use the app_user_id as distinct_id. Remove the dead `'TRIAL_CONVERTED'` entry from `activeEvents`.
2. **Same file — handle `TRANSFER`:** clear `is_pro` (+ null out `subscription_status`, keep other columns) for `transferred_from` app_user_ids, run the normal active-entitlement update for `transferred_to`. Guard non-UUID app_user_ids (RC anonymous ids) by skipping them, as the existing code does.
3. **Referral copy truth = 14 days.** In `supabase/functions/_shared/lifecycleTouches.ts`, the D7 touch promises "a Pro month" in all 8 locale catalogs (en ~line 318, es ~354, de ~388, and the other locales). Change every locale to the 14-day equivalent ("two weeks of Pro" / "14 días de Pro" / "14 Tage Pro" …). Do NOT touch `lib/referral.ts` (client, wave 2 owns it).
4. **Lifecycle email CTAs:** in `supabase/functions/lifecycle-push/index.ts` (`APP_OPEN_URL` ~line 48, used ~line 435), append `?utm_source=lifecycle&utm_medium=email&utm_campaign=<touch.key>` to every email CTA URL.
5. **Win-back cohort guard:** in the lifecycle cohort logic (`_shared/lifecycleTouches.ts` ~lines 69-74 and/or the SQL/RPC it documents), inactivity rungs must require `last_active_at IS NOT NULL` — remove the `created_at` fallback for dormancy classification only (D0-D14 drip keys off created_at and stays as-is). If the cohort is computed in a DB function (`get_lifecycle_cohort`), write a migration with the fix but leave the header comment `-- CLAUDE: pull live pg_get_functiondef and merge before applying (migration-divergence rule)`.
6. **Free-call consumption on first STT:** in `supabase/functions/_shared/auth.ts`, `requireSolonVoiceAccess` (~lines 257-287) currently passes eligible-but-unclaimed free users read-only — nothing ever consumes, leaving 7 days of unmetered STT/TTS. Change the eligible-unclaimed branch to CALL `consume_solon_call` (service client, the RPC is idempotent within the grant): starts the 30-min grant on first voice request. Keep the active-grant branch read-only. `whisper-stt`/`tts-stream` need no changes beyond what's already committed (they call this helper), but re-verify both pass `voice_call` through.
7. **Daily voice usage cap (cheap version):** add migration `voice_usage` table (`user_id uuid, day date, stt_ms bigint default 0, tts_chars bigint default 0, primary key (user_id, day)`, RLS: no client access) + an upsert in `whisper-stt` (increment `stt_ms` by the asserted duration) and `tts-stream` (increment `tts_chars`). Reject with 429 over 60 min STT / 40k chars TTS per day (applies to Pro AND free — generous vs the client's own 45min/25k budgets). Fail-open on upsert errors.

**Verify:** deno check / syntax review; report which env vars must be set before deploy (`POSTHOG_PROJECT_API_KEY`). Note for Claude in your report: functions deploy order is free of client coupling EXCEPT nothing here may deploy until P1's mark-paid union is also ready (shared `_shared/` bundling per function makes them independent, but auth.ts changes ride along with whisper-stt/tts-stream deploys).

---

## P3 — Solon voice client: call lifecycle, free-call UX, metering hygiene

Read `agent-build/PLAN.md` GLOBAL RULES, then audit doc (Solon voice P2 section). Files: `app/solon-call.tsx`, `lib/solonCall.ts`, `lib/voice/*`, `lib/voiceTurnLogic.ts`, `lib/analytics.ts` (append only).

**Tasks:**

1. **Free-call expiry ending:** in `app/solon-call.tsx`, `hangUpFatal` (~187-196) — when the screen is a free call (`isFreeCall`, ~line 76) and the fatal error kind is `'pro'`, the call has outlived the 30-min grant, NOT hit a Pro wall. Show "Your free call has ended" copy instead of "Solon voice calls are a Pro feature.", and route through `maybeShowSolonValuePaywall()` (see `handleEndCall` ~593-604) before `router.back()`. Also ensure swipe-down dismissal of the call modal runs the same end-of-call paywall path (hook the modal's dismiss/`beforeRemove`).
2. **AppState handling:** add an `AppState` listener for the duration of the call. On `background`/`inactive`: cancel any active listen (same mechanics as mute — no partial clip may be sent to STT), pause metering, remember state. On `active`: resume listening if the call is still live. If backgrounded > 3 minutes, end the call gracefully (normal end path, with paywall moment for free calls).
3. **No-speech loop cap:** `onNoSpeech` (~247-251) currently re-listens forever (hot mic). Cap at 3 consecutive no-speech cycles → speak/display a "Still there?" prompt (add to i18n per global rules) → after 1 more silent cycle, end the call via the normal end path.
4. **Analytics:** in `lib/analytics.ts` extend `solonCallStarted`/`solonCallEnded` to accept `{ is_free_call: boolean }` and pass `isFreeCall` from the call screen (started at call setup, ended ~506-513). Add `solonCallBlocked({ reason })` and fire it wherever `canUseSolonCall()` denies and a paywall intercepts (the call sites live in dashboard/FirstWins — those files belong to other agents; ONLY add the method here and fire it from any deny path inside `app/solon-call.tsx` itself if one exists; note remaining call sites in your report for P9/P11).
5. **Dead code:** delete `startBargeInListen`, `BARGE_IN_THRESHOLD_DB`, and the greeting machinery (`buildGreeting` in `lib/voiceTurnLogic.ts` ~156-161, `isGreeting` branch in `speakTurn` ~271-281/357-360) OR mark each with a one-line `// intentionally unused:` comment — prefer deletion if nothing references them. Fix the file-header comment (~12-18) that claims "barge-in armed": tap-to-interrupt is the only cut-in.
6. **i18n/a11y:** route `announceForAccessibility` strings (~531-540) and the three `accessibilityLabel`s (~730, 834, 851) through `translateUiString`. Where the error subtitle (~687) can render raw server text, map unclassified errors to the existing translated "Connection hiccup" string instead.

**Verify:** tsc, eslint, `npx jest __tests__/voice*` (68 voice tests exist — they must stay green; extend with a test for the no-speech cap if the loop logic is in a testable lib). Do not touch `components/ParticleOrb*` (Skia orb needs cold relaunch to test; out of scope).

---

## P4 — Atlas chat: counter, message loss, quota UX, group chat, affordability math

Read `agent-build/PLAN.md` GLOBAL RULES, then audit doc (Atlas P1 + P2 sections, affordability P2 items). Files: `app/assistant/[id].tsx`, `lib/gemini_v2.ts`, `app/goal-chat/[id].tsx`, `lib/affordability.ts`, `components/AffordabilityCard.tsx`, `lib/dashboardEvents.ts`, `lib/analytics.ts` (append), plus ONE minimal addition in `app/(tabs)/index.tsx` (task 6).

**Tasks:**

1. **Counter double-decrement (highest-value one-liner in the repo):** `app/assistant/[id].tsx` decrements `atlasRemaining` in BOTH `sendMessage` (~1798) and `executeSend` (~1712-1713). Delete the `executeSend` decrement (keep the no-op `incrementAtlasCount()` call or remove it too — it's a documented no-op in `lib/subscription.ts:544`). Result: free users regain their real 5th daily message and the "Last Free Message" modal (~1787) becomes reachable. Add a jest test if the counter logic can be extracted; otherwise document manual verification steps.
2. **Message-loss on failure:** in `sendMessage`/`executeSend`: (a) render the user's bubble optimistically BEFORE the `chat_history` insert; (b) on insert/send failure keep the typed text (restore to composer or add tap-to-retry on the failed bubble); (c) make the catch-path timeout/unknown error (~1743) a LOCAL-ONLY bubble (not persisted) matching the fallback path (~1525-1540); (d) replace the `isErrorFallback` string-prefix check with a typed result: have `lib/gemini_v2.ts` return `{ kind: 'error', code, text }` for ALL its fallback strings (~1134-1146) so the screen decides persistence by `kind`, never by string matching.
3. **Quota 429 → paywall:** `lib/gemini_v2.ts` `mapProxyHttpError` (~83-88) collapses every 429 to RATE_LIMIT. Branch: server body/message `atlas_quota_exceeded` → throw a distinct `ATLAS_QUOTA` error. In the chat screen, catch it → `setPaywallTrigger('atlas_limit')` + reconcile `atlasRemaining` from `canUseAtlas()`, no error bubble. Also raise the client timeout 20s → 30s (~1468-1471) and reconcile the counter after any error.
4. **Group chat error hygiene:** `app/goal-chat/[id].tsx` — stop persisting error/quota prose as group messages. (a) Failure path (~472-477): never interpolate `err.message`; show a local ephemeral banner/toast to the summoner only. (b) Quota path (~393-397): local banner for the summoner (their quota, their upsell). (c) `lib/gemini_v2.ts` `getGroupChatAdvice` (~178): throw (or return a discriminated error) instead of returning error prose that gets posted as if Atlas said it.
5. **Persona correctness + analytics:** the intro modal (~1066-1069) fires "Meet Atlas" for both personas — key copy off the active persona (generic "your coach" wording is fine; add strings per i18n rule). Add `persona` to `atlasChatOpened` and `atlasMessageSent` in `lib/analytics.ts` and pass it (~1124-1128, ~1714).
6. **"Adjust Budget" dead-end (uncommitted-on-branch bug):** the affordability card CTA (~1995-1999) does `router.push('/(tabs)')` and nothing opens the budget editor. Add `requestBudgetModalOpen()` + `subscribeBudgetModalOpen()` to `lib/dashboardEvents.ts` (copy the existing import-history event pattern), call it before `router.navigate('/(tabs)')` (navigate, not push), and add the ONE subscription effect in `app/(tabs)/index.tsx` that opens `EditBudgetModal` (`setBudgetModalVisible(true)` or the equivalent state). Touch nothing else in index.tsx — wave 2 owns that file.
7. **Affordability math:** (a) `app/assistant/[id].tsx` ~1579-1609: `nextPaydayISO` is only computed in the fallback branch, so the common path counts ALL upcoming obligations as due-before-payday → false REDs. Compute the payday cutoff in BOTH branches (derive from the chat context's cycle or `getPayCycle`). (b) `lib/affordability.ts` ~148-151: only emit `waitUntilPayday` when `availableAfter - buffer >= price`; scale `expectedIncome` by pay frequency (weekly/biweekly payers must not be promised a month's income at next paycheck) — the pay-frequency lives in the profile/payCycle util. (c) `components/AffordabilityCard.tsx` ~194-207 renders the wait pitch unconditionally — render only when present in the result.
8. **First-message UX guard:** `Alert.alert('Loading', …)` (~1759) → replace with a disabled-send state.

**Verify:** tsc, eslint, `npx jest` for any affordability/gemini tests (extend `lib/affordability.ts` tests for 7b — pure function). Report the manual QA script: free account → send 5 messages → verify 5th sends and modal shows on the 5th, 6th shows paywall not "circuits hot".

---

## P5 — Scanner/reconcile: stop the double-billing, fix the sheet flow

Read `agent-build/PLAN.md` GLOBAL RULES, then audit doc (P0 #3, scanner P1 + P2 sections). Files: `app/scan-expenses.tsx`, `lib/scanParsing.ts`, `lib/scanTransactions.ts`, `lib/scanSubscriptionActions.ts`, `lib/subscriptionReconcile.ts`, `lib/subscriptionBilling.ts`, `components/ScanSubscriptionReconcile.tsx`, `__tests__/scanParsing.test.ts`, `__tests__/subscriptionReconcile.test.ts`, `lib/analytics.ts` (append).

**Context.** `processSubscriptionBilling` (`lib/subscriptionBilling.ts:52-66`) auto-inserts transactions AND deducts the wallet for any subscription whose `next_billing_date <= today`. The new reconcile flow feeds it, so every date/matching bug becomes a duplicate charge.

**Tasks:**

1. **Future-clamp billing dates:** `lib/scanSubscriptionActions.ts` — in `addSubscriptionFromScan` (~60-62) AND `fixSubscriptionDate` (~88-93), after computing `nextBillingDate`, loop `getNextCycleDate` until it is strictly in the future (guard: max 400 iterations). Add jest cases: charge 6 weeks old/monthly → next date in the future; charge 2 years old/yearly → future.
2. **Merchant-match parity:** `lib/subscriptionBilling.ts` `advanceSubscriptionIfMatch` (~217-230) uses exact lowercase equality while the reconcile classifier uses normalized containment (`lib/subscriptionReconcile.ts:79-85`). Export the matcher (`findMatchingSubscription` or the normalize+containment predicate) from `subscriptionReconcile.ts` and use it in `advanceSubscriptionIfMatch` AND in the billing idempotency check (~129-133). Jest: "Netflix.com" scanned vs tracked "Netflix" → advances, no duplicate auto-bill.
3. **Retry safety:** `app/scan-expenses.tsx` — `handled` merchants are passed transiently and lost if `commitSave` throws (~607-611, ~175-179), so a retry double-advances dates. Hold `handledMerchants` in state until a save SUCCEEDS; pass it on every retry; also make `advanceSubscriptionIfMatch` idempotent per scan-batch (skip if `next_billing_date` already > the scanned charge date + cycle). For partial-batch inserts: track which rows of `prepared` have been inserted (by index) across retries so a retry only inserts the remainder.
4. **Keyword fallback:** `lib/scanParsing.ts` (~170-171) — apply `looksLikeSubscription` ONLY when the model returned `undefined` (`r.isSubscription === true || (r.isSubscription === undefined && looksLikeSubscription(...))`). Trim the regex (~34): drop ambiguous tokens `sky`, `three`, `virgin`, standalone `microsoft`, `youtube` (keep `youtube premium`), `xbox`, `playstation`, `nintendo`, `linkedin`; keep unambiguous ones (netflix, spotify, disney+, prime video, icloud, vpn brands…). In `app/scan-expenses.tsx` `handleSave`, recompute the flag from the EDITED merchant name before classifying. Update the jest suite to the new truth table.
5. **Cycle picker in the sheet:** `components/ScanSubscriptionReconcile.tsx` — show the assumed cycle and make it editable with weekly/monthly/yearly chips (default `suggestedCycle ?? 'monthly'`), passed through to `addSubscriptionFromScan`.
6. **Sheet flow traps:** same component + `app/scan-expenses.tsx`: (a) header ✕ / `onRequestClose` (currently a no-op ~151) cancels back to the review screen without saving; (b) de-dupe the queue by normalized merchant (two Netflix rows → one prompt); (c) on UNIQUE(user_id,merchant) collision show "Already tracked — skipped" and continue (no retry loop); (d) add "Skip all"; (e) don't render the review footer's saving spinner while the sheet is up.
7. **Duplicate-detection window:** `lib/scanTransactions.ts` (~118-125) — fetch window must be `min(scanned dateISO) - DUPLICATE_WINDOW_DAYS`, not fixed 14 days (keep a row cap; extend jest).
8. **Date editing:** in the scan review list (`app/scan-expenses.tsx` ~424), make the row date editable (platform date picker), since it drives duplicate matching AND the billing day.
9. **Analytics:** add + fire `scanSubscriptionPromptShown/Added/DateFixed/Declined` (props: merchant hash or none, `cycle`, `source:'scan'`).
10. **i18n:** the sheet and any new strings per global rule 4 (list existing hardcoded strings you touched in the report; full sweep is P10's job).

**Verify:** `npx jest __tests__/scanParsing.test.ts __tests__/subscriptionReconcile.test.ts` green with the NEW cases; tsc; eslint.

---

## P6 — Split-bill client: close the settle loop

Read `agent-build/PLAN.md` GLOBAL RULES, then audit doc (split-bill P1 + P2 sections) and the CONTRACT paragraph at the end of P1 (this plan). Files: `app/split-bill/[id].tsx` + siblings, `components/SettleUpSheet.tsx`, `components/SplitBillActivityCard.tsx`, `lib/settleRails.ts`, `lib/splitBill.ts`, `hooks/useSplitBills.ts`, `lib/analytics.ts` (append).

**Tasks:**

1. **Creditor sees pending claims:** in `app/split-bill/[id].tsx`, for rows with `proof_status === 'submitted'` render a creditor-side badge "Says they've paid via {rail} · ref {payment_reference}" with actions: **Confirm** (→ existing mark-paid call), **View screenshot** (signed URL from `proof_url` — reuse the existing paid-state viewer ~703-728), **Not received** (→ `splitbill-mark-paid` with `{ action: 'reject_proof' }` per P1's contract). Show the same badge state on `components/SplitBillActivityCard.tsx` (compact: "1 pending confirmation").
2. **Debtor pending/rejected states:** debtor row with `proof_status='submitted'` shows "Awaiting confirmation" AND keeps a secondary "Add screenshot / change" affordance re-opening the settle sheet. `proof_status='rejected'` re-enables the full Settle button with a "Creditor didn't receive this — try again" note.
3. **Self-claim gating:** treat `bill.finalized_at != null` as finalized (P1 adds the column; add it to the `useSplitBills`/detail selects). Before finalize: hide Settle/Mark-paid on self-claim bills (kills "Settle up £0.00"). After: hide Finalize + "Edit my picks", render stored `amount_owed` instead of live-computed shares (~653-661), block claim editing UI.
4. **Currency-safe rail links:** `lib/settleRails.ts` — PayPal: append the currency (`paypal.me/<h>/<amt><CUR>`) using the handle's `currencyCode` ?? bill currency; when the debtor's local currency ≠ the handle currency, convert via the row's `fx_rate_locked` back to bill currency for the link amount, and show "you're sending the equivalent of {local}" in the sheet. Monzo/CashApp/Revolut/Wise: when currencies mismatch, omit the amount from the URL and show a warning line in the sheet instead.
5. **No-methods dead end:** `components/SettleUpSheet.tsx` (~115-117) — enable "I've paid" even when the creditor has zero payment handles (an in-person payment claim is still a claim). Keep the "ask them to add payment methods" hint, but non-blocking.
6. **Analytics:** add + fire `settleSheetOpened`, `settleRailOpened({rail})`, `settleSubmitted({has_proof})`, `settleConfirmed`, `settleRejected` (append in `lib/analytics.ts`).
7. **i18n:** all new strings per global rule 4.

**Verify:** tsc, eslint. Report a manual QA script covering: proof submit → creditor confirm; proof submit → reject → re-settle; self-claim pre/post-finalize states; cross-currency PayPal link.

---
---

# WAVE 2 PROMPTS (start after wave 1 merges)

---

## P7 — Budgets/dashboard data correctness

Read `agent-build/PLAN.md` GLOBAL RULES, then audit doc (budgets P1 + P2 sections). Files: `hooks/useDashboardData.ts`, `app/(tabs)/index.tsx`, `app/(tabs)/audit.tsx`, `components/EditBudgetModal.tsx`, `lib/weeklyRecap.ts`, `lib/spendingAudit.ts`, `lib/merchantNudgeState.ts`.

**Tasks:**

1. **Weekly fetch window:** `hooks/useDashboardData.ts` (~293-296) — `transactionStart = min(startOfMonth, payCycle.cycleStart, getWeekWindow(now).start)`. Fixes up to 6 days of missing weekly spend for month-start/irregular-frequency users.
2. **Countable spend everywhere:** apply the existing `isCountableSpend` filter to `weeklySpending` (~643-645), `weeklyCategorySpending` (~648-654), `yesterdaySpending` (~564-569) — currently raw `amount < 0`, so pot locks/goal contributions/adjustments corrupt the pace bar and yesterday trend.
3. **Rebalance card phantom delta:** `app/(tabs)/index.tsx` (~1493) feeds `buildRestructureProposal` a Savings-less `currentBudgets` (the hook filters Savings + zero-limit rows at ~665-679), so the proposal's full Savings line always reads as a material change and the card re-warrants forever. Expose the raw canonical limits map (including Savings) from `useDashboardData` and pass THAT.
4. **Safe-to-spend: one number. Decision made — the "Total" headline uses `deriveSafeToSpend`** (same source Atlas quotes), for linked-account users too. Per-account pager pages keep balance÷days but get an explicit sublabel ("balance spread over N days"). Change `safeToSpendDisplayTotal` (~536-559) accordingly; keep per-account values.
5. **Wallet fallback in audit:** `app/(tabs)/audit.tsx` (~81) — select both wallet columns and use `manualWalletFromProfile` from `lib/wallet.ts` (currently `manual_wallet_balance || 0`: drops legacy fallback AND explicit-0 semantics).
6. **Audit tab free-user + cache behavior:** (a) cache the PRO_REQUIRED outcome (short TTL, e.g. 6h) so free users don't trigger an RC forceSync + doomed Gemini call on every focus; (b) render the rest of the screen (chart, subscription audit, merchant nudge) while the AI audit loads/gates instead of the full-screen `MonthlyAuditScan` gate; (c) throttle Pro regeneration: replace `lastTxId` in the cache key with a daily bucket + transaction-count bucket (e.g. `floor(txCount/5)`), use a locale-independent month key, and delete stale keys with the same prefix on write.
7. **Weekly recap week alignment:** `lib/weeklyRecap.ts` (~133-150) — move the recap window to Monday-based `getWeekWindow` so push numbers match the budget card (the file self-documents the mismatch).
8. **Build-from-spending divisor:** `lib/spendingAudit.ts` (~120-125) — `monthsCovered` = window length (`days/30.44`, clamp to [1, …]) instead of distinct YYYY-MM keys, and count months from expense rows only. Extend/add jest for a 90-day window spanning 4 partial calendar months → divisor ~3.
9. **Merchant nudge state:** `lib/merchantNudgeState.ts` — namespace AsyncStorage keys by userId. For the server push opt-out: add migration `profiles.merchant_nudge_opt_out text[] default '{}'` **with `GRANT UPDATE (merchant_nudge_opt_out) ON profiles TO authenticated`** (column-grant gotcha), write the category into it on "Don't show these again", and leave `-- CLAUDE:` note that `notify-merchant-nudge` (server, not yours to edit) must read it before pushing.

**Verify:** tsc, eslint, jest for `spendingAudit`/`weeklyRecap`/`budgetRestructure` suites (extend where logic changed). Report the before/after for a simulated Tue-Jul-1 weekly window.

---

## P8 — Goals/pots/context: kill addSavings, money-safety edges

Read `agent-build/PLAN.md` GLOBAL RULES, then audit doc (P0 #4/#5, goals P2 section, manual-card P1 item). Files: `hooks/useGoals.ts`, `components/GoalBottomSheet.tsx`, `components/AddSavingsBottomSheet.tsx`, `app/(tabs)/goals/*`, `app/(tabs)/spending.tsx`, `lib/wallet.ts`, `lib/transactionEdit.ts`, `lib/atlasContext.ts`, `hooks/useChatContext.ts`, `app/(tabs)/calendar.tsx`, `hooks/useAchievements.ts`, `lib/analytics.ts` (append). Do NOT edit `app/(tabs)/index.tsx` (P7 owns it) — fix `addSavings` in place so its callers there keep working.

**Tasks:**

1. **Rewrite `addSavings` in `hooks/useGoals.ts` (~236-304) in place, same signature.** New behavior: fetch the goal WITHOUT `.eq('user_id')` (RLS returns owned + shared); if owned personal → delegate to the same path `saveToGoal` uses (`add_personal_goal_savings` RPC — contribution row + `type:'expense'` transaction); if shared → `add_shared_goal_contribution` RPC with the NOT NULL currency columns populated (`source_amount`, `source_currency`, `exchange_rate` — see `goals/[id].tsx` for the working pattern). On ANY failure: `Alert.alert` with a translated message and return `false`. Never write `current_amount` directly, never insert a typeless transaction.
2. **GoalBottomSheet currency stamp:** `components/GoalBottomSheet.tsx` (~77-98) — add `currency_code` to the insert payload using the creator's profile currency (mirror the committed `goals/new.tsx` fix). This is the Atlas save-plan path; every non-GBP user is currently mislabelled GBP.
3. **FX-failure wallet debit:** `app/(tabs)/goals/[id].tsx` (~599-601) — the wallet debit falls back to the RAW foreign amount when `convertAmount` fails (10,000 JPY → £10,000 debit). If conversion fails, abort the whole contribution with the existing rate-unavailable alert (~580-586); never debit unconverted.
4. **Personal goal currency display:** `app/(tabs)/goals/[id].tsx` (~1436-1441, 1587-1590) + `components/AddSavingsBottomSheet.tsx` (~140) — select `currency_code` and format goal amounts in the GOAL's currency (viewer-currency conversion hint optional; correctness first).
5. **Pot lock on delete:** `app/(tabs)/spending.tsx` `handleDeletePot` (~431-476) — if `lock_until` is in the future, show the same early-withdraw confirmation used by pot withdrawals and fire `potEarlyWithdraw` before proceeding.
6. **Pot transfer hygiene:** `lib/wallet.ts` — the three pot audit-row inserts (~135-144, ~235-244, and in `returnPotFundsToWallet` ~266-302) must set explicit `type: 'transfer'`. For `returnPotFundsToWallet`'s non-atomic read-then-write wallet update: leave the logic but add a `-- CLAUDE:`-style TODO comment proposing an RPC, and note it in your report (an RPC needs a live-DB-checked migration — Claude's job).
7. **Manual-card edit/delete drift:** `lib/transactionEdit.ts` (~94, ~128) skips ALL `bank_account_id` rows; manual cards are app-maintained. When the row's account is manual (`bank_accounts.is_manual` — fetch it), apply the delta/reversal to the account via the existing row-locked RPC used on insert (`apply_transaction_to_account` with a negative minor amount, matching `components/QuickExpenseModal.tsx:179` usage). Connected (non-manual) accounts keep the current skip.
8. **Shared-goal visibility:** remove the `.eq('user_id')` goal filters in `lib/atlasContext.ts` (~182-184), `hooks/useChatContext.ts` (~224-226), `app/(tabs)/calendar.tsx` (~63-65) — RLS already scopes to owned+shared. Add `is_shared` labeling in AI context strings where cheap. In `hooks/useAchievements.ts` (~48): shared-goal amounts must count only the viewer's own contributions (query `goal_contributions` by user for shared goals) — not the group total.
9. **Wallet fallback in Solon context:** `lib/atlasContext.ts` (~372-375) — replace the `rawManual !== 0 ? rawManual : wallet_balance` anti-pattern with `manualWalletFromProfile(profile)` from `lib/wallet.ts`.
10. **Analytics:** add + fire `goalSavingsAdded({ is_shared, source: 'quick_add'|'custom'|'detail', amount_bucket })` from the (rewritten) `addSavings`, `saveToGoal`, and the detail-screen contribution path; `goalWithdrawn` from the withdrawal path.

**Verify:** tsc, eslint, jest (extend goal-math/withdrawal tests if present). Report a manual QA script: quick-add on owned goal (wallet debits, appears in history/withdrawable), quick-add on a joined shared goal (contributes, no silent no-op), FX-blip contribution aborts.

---

## P9 — Growth client: attribution, routing, 402 hygiene, First Wins

Read `agent-build/PLAN.md` GLOBAL RULES, then audit doc (monetization P1 + growth P2 sections, Atlas P2 First Wins items). Files: `context/ProStatusContext.tsx`, `components/ProGate.tsx`, `components/ProPaywallModal.tsx`, `app/_layout.tsx`, `lib/reviewPrompt.ts`, `lib/referral.ts`, `hooks/useNetWorth.ts`, `app/net-worth.tsx`, `lib/edgeFunctions.ts`, `lib/firstWins.ts`, `components/FirstWinsCard.tsx`, `lib/analytics.ts` (append).

**Tasks:**

1. **Paywall trigger attribution:** `context/ProStatusContext.tsx` (~36) — keep the `featureKey` in state and pass it to `<ProPaywallModal trigger={...}>`; clear on close. Add `pro_gate_viewed({ feature })` in `components/ProGate.tsx` (fire once per mount). Also pass a trigger from the dashboard Solon paywall usage if it flows through this context; if it's local to index.tsx, note it for P11 instead of editing index.tsx.
2. **Trial-copy honesty:** `components/ProPaywallModal.tsx` (~201-207) — success alert must branch: trial intro (`introPrice` present) → current copy; direct purchase → "You're all set — Pro is active." (translate per global rules).
3. **Lifecycle push routing:** `app/_layout.tsx` `routeLifecycleTarget` (~176-184): `solon` → run the same gate as the dashboard (`canUseSolonCall()`: allowed+free → `/solon-call?freeCall=1`; allowed+pro → `/solon-call`; denied → open paywall with trigger `solon_push`); `audit` → the audit tab route; `atlas` → the Atlas chat route. Fire `solonCallBlocked({reason})` (added by P3) on the deny path.
4. **Rating push:** `lib/reviewPrompt.ts` (~183-201) — for the explicit push-tap trigger, skip `requestReview()` (iOS quota makes it a silent no-op) and open the write-review URL directly; organic triggers keep the native sheet.
5. **Referral share copy:** `lib/referral.ts` (~222) — lead with the code: "…get 14 days of Pro free — use code {CODE} when you sign up, or tap {link}". Keep `REFERRAL_REWARD_DAYS = 14` (the server email copy is being fixed to match by another agent).
6. **402 hygiene:** `hooks/useNetWorth.ts` (~165-170) + `app/net-worth.tsx` (~175) — classify with `isProRequiredError` from `lib/functionsErrorInfo.ts` → set a `proRequired` state rendering the gate/paywall, not raw error text. `lib/edgeFunctions.ts` (~112) — when status 402/`pro_required`, log at info level, not `console.error`.
7. **First Wins integrity:** `lib/firstWins.ts` (~50-60) — back-fill the "first money read" from `chat_history` (a user-role message in an atlas conversation), not from `conversations` (empty "New Chat" rows credit it today). `components/FirstWinsCard.tsx` (~226-233) — compute Solon-row eligibility inside the card via `canUseSolonCall()` and hide/replace the row when not allowed (free user past day 7 must not be routed from a getting-started checklist into a paywall). Do not edit index.tsx.
8. **New-conversation dead weight (from the audit's Atlas section, lives in files P4 didn't take):** `lib/subscription.ts` — remove/inline the always-true `canCreateNewConversation` if it's dead, ONLY if `lib/subscription.ts` is untouched by others this wave (it is — but confirm no open PRs touch it; otherwise skip and report).

**Verify:** tsc, eslint. Report: PostHog events you added/changed so the funnel (`pro_gate_viewed` → `paywall_viewed{trigger}` → purchase) can be built.

---
---

# WAVE 3 PROMPTS (after wave 2 merges)

---

## P10 — i18n + accessibility sweep

Read `agent-build/PLAN.md` GLOBAL RULES, then audit doc (platform/i18n P2 section). Files: `constants/i18n/*`, `components/Pressable.tsx`, `components/onboarding/OnboardingFlow.tsx`, `app/(tabs)/profile.tsx`, `components/EditTransactionSheet.tsx`, `app/(tabs)/chat.tsx`, plus string-only touches in files no longer owned by other agents.

**Tasks:**

1. **Dictionary refresh:** collect every user-facing English string added since the last bulk extraction and add 7-language entries to `constants/i18n/` (follow the existing `bulkStrings`/`supplementalStrings` structure). Priority files: `components/EditTransactionSheet.tsx` ("Edit transaction", "Delete transaction", "Delete transaction?"), `components/ScanSubscriptionReconcile.tsx` + `app/scan-expenses.tsx` (whole surface), `app/(tabs)/chat.tsx` (`STATUS_LABELS`, "typing…"), assistant intro/last-message/planner-card strings, goals surfaces (`goals/index.tsx` alerts, "Quick Add:", GoalWithdrawModal literals), plus every `TODO(i18n)` marker left by wave 1-2 agents (grep for it). The translation store is EXACT-match (`lib/i18n/translationStore.ts:40-54`) — keys must match the rendered English strings byte-for-byte.
2. **accessibilityLabel auto-translation:** patch the shared `components/Pressable.tsx` to run string `accessibilityLabel` props through `translateUiString` (same pattern as the Alert wrapper in `lib/i18n/alertTranslator.ts`). This covers most of the ~530 untranslated labels in one change. Do a spot-fix pass for template labels in the top 10 most-used screens (`Edit ${item.description}`-style → `translateUiString` with placeholder).
3. **RTL honesty:** filter `rtl: true` languages out of BOTH pickers (`components/onboarding/OnboardingFlow.tsx` ~1581, `app/(tabs)/profile.tsx` ~2169) with `.filter(l => !l.rtl)` and a code comment referencing the not-yet-shipped RTL pass. Existing `ar` users keep working (LanguageContext untouched).
4. **Release-process note:** add a short `docs/I18N_CHECKLIST.md` (or extend an existing release doc): "before every EAS build: grep new user-facing strings, regenerate dictionary entries, verify `translateUiString` coverage on new surfaces."

**Verify:** tsc, eslint, `npx jest` i18n-adjacent suites. Report: count of strings added per file, remaining known-untranslated surfaces.

---

## P11 — Polish, modal ordering, dead code, dashboard defaults

Read `agent-build/PLAN.md` GLOBAL RULES, then audit doc (platform/misc P2 section). Files: `app/(tabs)/index.tsx`, `components/FeatureTourModal.tsx`, `lib/whatsNew.ts`, `lib/dashboardWidgets.ts`, `components/FirstRunTutorial.tsx` (comment only).

**Tasks:**

1. **What's New per-version:** make `buildWhatsNewSlides(version)` (`components/FeatureTourModal.tsx` ~181) a per-version map: known version → its slides; unknown version → `[]` (and `lib/whatsNew.ts` marks seen without showing). Keep the current deck registered under 2.0.8.
2. **Modal contention:** in `app/(tabs)/index.tsx`, the notification-driven weekly-recap open (~380-395) doesn't participate in the deferral system. Add a `recapVisibleRef` and include it in the tour/What's-New/PMF deferral checks (they already check 8 refs — same pattern).
3. **Dashboard defaults for new users:** `lib/dashboardWidgets.ts` — bump the layout version key and default-hide `taxCard`, `netWorth`, `cashflow`, `monthlyReview` for NEW users only (no saved layout ⇒ new defaults; any existing saved layout is preserved verbatim). If a data-driven reveal is cheap (e.g. show `monthlyReview` when >14 days of data), do it; otherwise leave hidden-by-default with the customize sheet as the discovery path.
4. **Analytics for unmeasured Pro surfaces:** add + fire `statement_exported({range})` in `components/ExportModal.tsx`, `dashboard_layout_changed({action})` in the customize flow (`components/DashboardCustomizeModal.tsx`/`hooks/useDashboardLayout.ts`), `money_personality_viewed` in `app/money-personality.tsx`. (These files are unowned in wave 3 — claim them.)
5. **Dead code:** delete `pendingTourModeRef` (`app/(tabs)/index.tsx` ~268, ~411-413) and rewrite the stale comment (~397-399) to describe the actual FirstRunTutorial supersession (the correct description exists at ~543-546). Fire `solonCallBlocked` (added by P3) from the dashboard's `startSolonCall` deny path (~1038-1050) if P9 noted it as unwired.
6. **Solon paywall trigger from dashboard:** if P9's report says the dashboard Solon paywall (~2074-2076) bypasses ProStatusContext, pass `trigger: 'solon_gate'` to that modal here.

**Verify:** tsc, eslint, full `npx jest`. Report: modal-ordering QA script (update app version + tap recap push simultaneously).

---
---

# CLAUDE-ONLY TASKS (not for build agents)

1. **Deploys, in order:** (a) verify P1's union against `REF_splitbill-mark-paid_v14_DEPLOYED.ts`, deploy `splitbill-mark-paid`, `splitbill-submit-proof`, `splitbill-respond`, `splitbill-create`, `splitbill-finalize`, `splitbill-self-claim`; (b) apply `finalized_at` + `voice_usage` + merchant-opt-out migrations (live-def check first); (c) deploy `whisper-stt`, `tts-stream` (free-call gate — safe ahead of client), `revenuecat-webhook` (set `POSTHOG_PROJECT_API_KEY`), `lifecycle-push`; (d) after ≥80% of actives are on the new build, flip `INACTIVITY_PUSH_ENABLED` (cohort guard lands first).
2. **`get_lifecycle_cohort` / `notify-merchant-nudge` server-side reads** of the new opt-out column — merge with live definitions per the divergence rule.
3. **Final review:** `/code-review` on the merged branch; run the full jest suite; sim tap-through of the QA scripts each agent reported; then EAS build.
4. **Open product questions parked (not blocking):** deferred deep linking for referrals (Branch/AppsFlyer — revisit at volume); debtor reminder pushes for split bills (small edge fn, next sprint); proper RTL pass; server-returned `planner_intent` envelope (needs gemini-proxy + client coordination — schedule as its own task).
