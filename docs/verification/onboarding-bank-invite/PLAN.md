# Onboarding bank-link invitation — plan and issue-to-evidence matrix

Worktree `../STASH_AI-onboarding-bank-invite`, branch `codex/onboarding-bank-invite`,
base `origin/main` @ 3a9cca39 (fetched 2026-10-14). Primary checkout untouched.

## Ground truth found before building (project evidence)

| Fact | Evidence |
|---|---|
| Every open-banking provider is OFF in production. | `app.config.js` `featureFlags.openBanking:false` ("hidden per PLAN Decision 3, 22 Sep 2026"), `bankLinking/enableBanking/plaid/saltEdge:false`. `lib/featureFlags.ts` header: "no UK bank works in production". |
| TrueLayer is the only provider described as the production path. | `lib/proFeatures.ts:68` "The one production bank provider (TrueLayer)"; flag comment: must stay false until TL approves the AISP production application (else "Testing mode active" banner). |
| Enable Banking / Plaid / Salt Edge are beta/dev only. | Flag comments; EB disconnect is broken (client-side delete on SELECT-only `bank_connections`, guarded by `bankAccountClientWritesGuard`). |
| Linking is Pro-only on the server. | `truelayer-auth-url` and `truelayer-callback` call `requireProUser` → 402 `pro_required`. |
| A brand-new user is Pro during onboarding only after starting a trial in OfferStep (or a creator/referral gift). | `components/onboarding/OfferStep.tsx`. |
| savePlan sets `has_completed_onboarding:true` on the server before Offer/Reminder. | `lib/plan/planPersist.ts:294`. A cold relaunch after the plan is saved lands on Home (pre-existing for OfferStep too). |
| Route guard sends a real, not-yet-onboarded user on any non-onboarding route back to `/(auth)/onboarding`. | `lib/authRoute.ts decideAuthRoute`. A lost-auth-session deep link to `/truelayer-callback` during onboarding would be bounced and REMOUNT onboarding (step state resets to `plan`). |
| Duplicate TL callback cannot double-insert a connection: code exchange happens before insert and a TL code is single-use. Account rows upsert on `(connection_id, external_account_id)`. | `supabase/functions/truelayer-callback/index.ts`. Relinking the same bank later creates a second connection (pre-existing; out of scope). |

**Consequence:** with today's production flags the invitation must never render, so
shipping this code changes nothing users see until TrueLayer production access is
approved and `openBanking` + `bankLinking` are turned on. That is criterion 2 working
as specified, not a bug. Turning the flags on is a separate founder/provider decision.

## Design (restrained)

Insertion point: new `'bank'` step in `app/(auth)/onboarding.tsx` between `offer` and
`remind`. Here the account is real, the plan is saved, and the OfferStep has just
decided Pro (the server permission TrueLayer needs). The free-scan announcement
(session 05) is a Home popup, so it can never be on screen at the same time.

`components/onboarding/BankLinkStep.tsx` finishes at once without rendering unless ALL hold:
`isBankLinkingEnabled()` (openBanking && bankLinking), real non-anonymous account,
planSaved true, Pro now, online, supported region (device region / currency → one of
TrueLayer's countries used by Connected accounts), and no non-revoked bank connection.
Eligibility reads share one short deadline; slow = skip (never a spinner wall).

Screen: title, two short lines (benefit; access + "can't move money", password never
seen, 90-day access removable in Accounts), country shown, primary **Link a bank**,
quiet **Skip for now**. Reuses `connectTrueLayer` (TrueLayer hosted consent in the
system auth browser); no in-app credential form.

States: invite → linking (single-flight) → linked (link and initial sync shown as
separate lines; sync runs in background, never blocks Continue) | failure (cancelled,
denied, expired, pro_required, timeout, offline, provider outage) with a specific line
and retry or continue. Results that arrive after unmount or for a different user id are
ignored.

Shared fixes: `connectTrueLayer` single-flight + in-flight probe; `/truelayer-callback`
fallback does not re-run the callback when the in-app session owns it, and returns to
onboarding (not Connected accounts) for a not-yet-onboarded user; the guard lets a real
not-yet-onboarded user stand on `/truelayer-callback` (pure, tested).

## Issue-to-evidence matrix

| # | Report / requirement | Reproduction | Code path | Cause | Owner | Acceptance | Status |
|---|---|---|---|---|---|---|---|
| 1 | Tester: bank linking is not discoverable in onboarding | Walk onboarding; no bank mention | onboarding.tsx steps plan→offer→remind | No step exists; providers hidden | Sonnet builder | Invite with one primary + skip at a ready point | open |
| 2 | Show only when eligible | n/a | featureFlags, ProStatus, bank_connections | — | builder | pure `decideBankInvite` table-tested; prod flags → never shown | open |
| 3 | Reuse consent flow, no credential form, honest copy | n/a | lib/banking/trueLayer.ts | — | builder | uses connectTrueLayer; copy reviewed | open |
| 4 | Callback/cancel/deny/expiry/dismiss/background/timeout/outage/duplicate/existing | jest + sim harness | trueLayer.ts, truelayer-callback.tsx, authRoute.ts | Guard bounce remounts onboarding; fallback route can re-run callback | builder | each case tested; no reset, no trap | open |
| 5 | Link vs sync truthful; no duplicates; never blocks | jest stress 20+ cycles | BankLinkStep | — | builder | counts stable; Continue always reachable | open |
| 6 | i18n en/nl (+6), large text, a11y focus | jest i18n test + sim | constants/i18n | — | builder | all 8 languages; sim large text | open |
