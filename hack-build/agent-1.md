# Agent 1 — Referral loop revival

**Product (one line):** STASH AI — a React Native (Expo, RN 0.81) + Supabase money-coach app, live on the iOS App Store (~225 users).
**Your mission:** the refer-a-friend loop is shipped but has had ZERO redemptions ever in production (verified: 15 share taps in 45 days, 0 codes entered, 0 `referred_by` set). The server side is hardened and correct — DO NOT rebuild it. You fix the recipient side (capture without typing) and make success loud (celebration + referrer push + status UI).

## Files you OWN (create/edit only these)
- `lib/referral.ts`
- `lib/analytics.ts` (ADD events only — never rename existing ones)
- `components/onboarding/OnboardingFlow.tsx`
- `app/(tabs)/profile.tsx`
- `app/add-friend/[username].tsx`
- `components/referral/**` (new directory — celebration modal, reward-status card)
- `supabase/functions/notify-referral/**` (new edge function — file only, do NOT deploy)
- `supabase/migrations/20260702120000_referral_notify.sql` (new file only, do NOT apply)
- `constants/i18n/**` (add missing referral strings)

## NEVER touch
- `package.json`, lockfiles, `app/_layout.tsx`, `lib/serverGrant.ts`, `lib/subscription.ts`, `lib/proFeatures.ts`
- `supabase/functions/gemini-proxy/**`, `supabase/functions/_shared/**`, any EXISTING migration
- `app/(tabs)/index.tsx`, `hooks/useDashboardData.ts`, `components/AIWhisper.tsx`, `lib/voice/**`, `app/solon-call.tsx`, `babel.config.js`, `lib/notificationService.ts`
- Do NOT change the `redeem_referral` RPC or the entitlement columns/triggers.

## How it works today (already committed — read these before coding)
- Code: `profiles.referral_code`, 8-char. Share: `shareInvite()` `lib/referral.ts:205-245` → link `https://stash.astraai.co.uk/add-friend/<username>?ref=<CODE>` with the code also embedded as plain text.
- Capture: deep-link regex in `app/_layout.tsx:765-776` (NOT yours) + add-friend screen mount + onboarding "Were you invited?" field (`OnboardingFlow.tsx:413-483`). Code stashed in AsyncStorage `pending:referral_code`, first-valid-wins with self-code-poison reclaim (`lib/referral.ts:86-109`).
- Redeem: `redeemPendingReferral({force:true})` fires at activation moments (first Atlas message, Solon call, transaction add, scan import). Server RPC `redeem_referral` grants BOTH parties 14d Pro (`referral_pro_until`), idempotent, self/invalid/30-day-eligibility checks, 50-referral cap. Returns `{ status, pro_until, referrer_rewarded, reward_days }` — the client currently DISCARDS `pro_until`.
- On `granted`, `lib/referral.ts:182-189` fires analytics + `notifySubscriptionsChanged()` and nothing else. Silent to both parties.

## Tasks

### 1. Clipboard capture (kills the deferred-deep-link loss)
App Store installs drop `?ref`. On onboarding mount (inside `OnboardingFlow.tsx`, NOT `_layout`), if no pending code exists: use `expo-clipboard` (already a dependency, v8) — on iOS use `Clipboard.hasStringAsync()` first so the paste-permission toast only appears when there IS a string, then `getStringAsync()`, regex `\b[A-HJ-NP-Z2-9]{8}\b` (the code alphabet excludes I/O/0/1/L), and if matched pre-fill the invite field with a dismissible "We found an invite code — use it?" confirm. Also add a one-tap "Paste code" button next to the invite input. Track source: extend `capturePendingReferralCode` (or equivalent) to record `source: 'deeplink' | 'clipboard' | 'typed'` alongside the code in AsyncStorage.

### 2. Loud success — referee side
Add an exported subscription in `lib/referral.ts`: `onReferralGranted(cb: (r: {proUntil: string; rewardDays: number}) => void): () => void`, invoked in the `granted` branch with the RPC's returned `pro_until`. Build `components/referral/ReferralGrantedModal.tsx` — a celebration modal ("You've unlocked 14 days of Pro 🎉 — until {date}") — and mount/subscribe it from `app/(tabs)/profile.tsx`'s tree is WRONG (grant can fire anywhere); instead register the listener inside the modal component and render the modal from `app/add-friend/[username].tsx` AND export a small headless host component `<ReferralGrantedHost/>` that you mount in `profile.tsx` — accept that grants fired on other screens surface next time profile mounts by ALSO persisting an `unseen:referral_granted` AsyncStorage flag in `lib/referral.ts` and checking it in the host on mount. Match the app's existing modal styling (see `components/` for patterns; import Pressable from `components/Pressable.tsx` — RN 0.81 Fabric quirk).

### 3. Referrer push — new edge function + trigger (files only, no deploy/apply)
- `supabase/functions/notify-referral/index.ts`: POST `{ referrer_id, referee_display_name }` called with service-role from a DB webhook/trigger; look up the referrer's Expo push token the same way the existing `supabase/functions/notify-*` functions do (copy their token-lookup + Expo push POST pattern exactly — read one, e.g. the friends or goals notifier) and send: title "Your invite worked! 🎉", body "{name} just joined from your invite — you both get 14 days of Pro."
- Migration `20260702120000_referral_notify.sql`: AFTER UPDATE trigger on `profiles` firing when `referral_reward_granted_at` transitions NULL→NOT NULL, calling the function via `pg_net` `net.http_post` (copy the pattern from an existing migration that wires a notify-* function — grep `net.http_post` in `supabase/migrations/`). Comment the header with what it does. Use `SECURITY DEFINER` conventions matching existing triggers.

### 4. Reward-status UI
Replace the static invite card in `app/(tabs)/profile.tsx:950-964` with `components/referral/ReferralStatusCard.tsx`: shows referral code, share button (existing `shareInvite`), and live status — query `profiles` for own `referral_pro_until` and count of rows where `referred_by = auth.uid()` (this SELECT is permitted by existing RLS on own profile; for the count use a dedicated lightweight RPC ONLY if a plain count select fails RLS — if so, name it `count_my_referrals`, SECURITY DEFINER, add to the same new migration). Display: "N friends joined · Pro until {date}" or the invite pitch when N=0.

### 5. Honest onboarding copy + failure feedback
- `OnboardingFlow.tsx:1519`: change "Invite applied — you'll both get 14 days of Pro 🎉" → "Code saved — we'll unlock 14 days of Pro for you both once you're set up." (keep translated via the i18n system — add the new string to `constants/i18n/` supplemental strings for all 8 languages; follow the existing file's structure).
- In `lib/referral.ts`, when the RPC returns a terminal failure (`not_eligible`, `referrer_capped`, `invalid`), persist an `unseen:referral_failed:{reason}` flag; surface a one-time, low-key toast/banner via the same `<ReferralGrantedHost/>`.

### 6. Analytics (extend `lib/analytics.ts`, additive only)
- `referralLinkOpened(props: { via: 'deeplink' | 'add_friend_screen' })` → `referral_link_opened` — fire from `app/add-friend/[username].tsx` mount when `ref` param present.
- Add `kind: 'referral' | 'goal' | 'split'` prop to the existing `referral_code_entered` call sites in `OnboardingFlow.tsx:446,458,470`.
- Add `source: 'deeplink' | 'clipboard' | 'typed'` to `referralRedeemed`.
- Add `capture_source` to `referralLinkShared` only if trivial; skip otherwise.

### 7. i18n
"Were you invited?" (`OnboardingFlow.tsx:1496`) and its helper text have no entries in `constants/i18n/` — add them for all 7 non-English languages (de, fr, es, it, nl, tr, ar — check the actual language list in the i18n files), plus all new strings you introduce. Follow the existing supplemental-strings structure exactly.

## Gotchas (project law — violating these breaks prod)
- `profiles` has COLUMN-LEVEL UPDATE grants; you should not need any new client-writable column. Entitlement columns are server-only (guard trigger) — never write them from client.
- Every pushed screen needs its own back button.
- Import Pressable from `components/Pressable.tsx`, never react-native.
- Jest: transitive expo native imports crash — mock nearest context/lib, Proxy-mock lucide (see existing test setup).

## Definition of Done
- In the iOS simulator: copy a valid referral code to clipboard → fresh onboarding detects it, pre-fills, redeems at first transaction add → celebration modal shows with the real `pro_until` date; profile card shows "1 friend joined".
- `notify-referral/index.ts` + migration exist and mirror the notify-* pattern (deploy is NOT yours).
- `npx tsc --noEmit` clean; existing jest suite green; new strings render via i18n.
- Commits prefixed `feat(referral):`.

## If you need a change to a locked/shared file
STOP and ask the human. Do not edit package.json, _layout.tsx, gemini-proxy, or another agent's files.
