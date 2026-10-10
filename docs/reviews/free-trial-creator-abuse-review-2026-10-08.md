# Free trials and creator offers: abuse review

Date: 8 October 2026. Verdict: **do not sign off the current implementation as resistant to deliberate free-access abuse.** Several useful controls exist, but other grant routes bypass them and some accounting rules are incomplete.

This review examined the current local checkout, including existing uncommitted changes. No production configuration, secrets, data, offers or deployments were changed. Findings below describe repository behavior; they do not establish which migrations/functions/settings are deployed or whether anybody has exploited them. Local tests use synthetic identities and receipts only.

## Highest-priority findings

### R1 — High: retention RPC grants 30 days without retention eligibility

Evidence: `supabase/migrations/20260828120000_retention_grant.sql:123`, `:153`, `:177`; `lib/retentionGrant.ts:34`.

`grant_retention_extension` is callable by the authenticated role. It requires a profile, insufficient existing coverage and an unused per-profile marker. It does not require a verified non-anonymous account, a current/former qualifying subscription, a server-issued retention offer or creator risk screening. A reason string is not evidence of eligibility.

**Reproduced:** a fresh anonymous/unverified Auth fixture with no subscription and no creator claim received `granted`, 30 days, by directly invoking the real RPC as `authenticated`. Anonymous Supabase sessions are authenticated-role sessions; revoking SQL `anon` alone does not exclude them. The client has an anonymous signup path in `lib/plan/statementScan.ts:69`; live Auth configuration was not inspected. Ordinary signed-in free users also satisfy the RPC's predicates.

Impact: an alternative free month without any creator code, receipt or creator anti-abuse checks. The one-shot marker is on the profile, so it is not a person-level defence against deletion/re-registration or multiple accounts.

Fix: make retention awards require server-established eligibility and a single-use offer tied to an eligible identity, with atomic redemption and retained abuse evidence. Preserve legitimate promised retention access and cancellation access. Screen other free-grant routes so the weakest route cannot bypass the intended policy.

### R2 — High: caller-controlled installation evidence does not stop account farming

Evidence: `supabase/functions/creator-promo-redeem/index.ts:18`, `:26`; `supabase/functions/_shared/creatorPromoRisk.ts:2`; `supabase/migrations/20260919134520_creator_promo_prelaunch_gift.sql:235`; `lib/creatorPromoInstallation.ts`.

The handler validates only UUID-v4 syntax, then hashes the caller's `installation_id`. HMAC prevents recovery of the stored raw value; it does not prove that the input identifies a real device. A modified client can choose another valid ID without reinstalling. A different verified mailbox supplies the second fresh signal. Gmail alias canonicalisation helps for one provider but does not establish personhood.

**Reproduced:** twelve fresh email/installation signal pairs on the same IP all received gifts. The twelfth scored 40, below the rejection threshold of 80. There is no cross-account grant budget or stronger challenge in this route. IP scoring is disabled unless explicitly configured; enabling it does not fix this result.

Impact: repeated gifts on new accounts, consumption of a creator's seats, and multiplied AI usage. The attacker still needs eligible accounts and available code capacity. This does not imply one unchanged account can redeem repeatedly.

Fix: use validated platform evidence where feasible, bind challenges to account/action/request with replay prevention, and add server-enforced grant velocity and cost budgets. App integrity and device state are separate signals; neither guarantees one human. Provide an explicit supported fallback/review policy for web, unsupported devices and shared phones. Avoid an IP-only permanent ban: shared networks are legitimate. Apple documents DeviceCheck as a fraud-reduction mechanism, not a guarantee that all fraud can be eliminated: [DeviceCheck](https://developer.apple.com/documentation/DeviceCheck).

### R3 — High: referrals bypass creator screening and activation is client asserted

Evidence: `supabase/migrations/20260917155206_referral_reward_at_signup.sql:165` (`redeem_referral`), `:257` (`claim_referrer_reward`); `lib/referral.ts:321`.

Both grant RPCs are directly callable by authenticated clients. Redemption checks account UUID, profile age and a different referrer's UUID, but not verified identity, device reuse, account farming or creator risk evidence. `claim_referrer_reward` does not query evidence of a qualifying activation; calling it is enough. Client-side “first expense / Atlas / Solon” orchestration does not enforce that rule.

**Reproduced:** an anonymous/unverified fixture received 14 days and immediately awarded the referrer 14 days without recording any activation. An Auth account aged 100 days with a newly dated profile also passed: eligibility reads `profiles.created_at`, unlike creator eligibility's Auth date. Profile timestamp updates have been revoked in another migration, so this age test demonstrates reliance on the wrong source, not a proven arbitrary timestamp-write exploit.

Impact: alternate accounts can collect free periods and reward a principal account without the creator safeguards. The existing referrer cap remains real: 14/7/7 days over three rewarded referrals. Do not describe it as unlimited days on one unchanged referrer. New referees still get their own grants.

Fix: verified non-anonymous identities, Auth signup dates, risk screening appropriate to the referral relationship, server-observed qualifying activation, and deletion-resistant redemption evidence. Keep the existing atomic cap and idempotency. Document whether creator, referral and retention benefits are intentionally stackable; separate ledgers currently do not provide one policy across all programs.

### R4 — High if sandbox access is unrestricted: sandbox purchases can become general Pro

Evidence: `supabase/functions/_shared/revenueCatState.ts:21`; `_shared/auth.ts:159` and its entitlement fallback; `revenuecat-webhook/index.ts:354` calls entitlement reconciliation before creator-specific sandbox checks; `sync-entitlement/index.ts`.

Creator receipt attribution rejects sandbox events by default. General Pro reconciliation independently trusts an active RevenueCat entitlement and does not inspect the purchase environment. Rejecting creator attribution therefore does not prevent the same sandbox purchase from granting general Pro. Ignoring sandbox webhook events alone would leave on-demand entitlement sync exposed.

**Reproduced:** the real shared RevenueCat resolver returned `isPro: true` for a mocked subscriber containing only a sandbox subscription. This was a local fixture, not an actual store purchase. The on-demand resolver has the same missing environment distinction by source inspection.

Production exposure depends on RevenueCat configuration and test-purchase availability. RevenueCat documents that sandbox purchases grant entitlements by default, and offers “Allowed App User IDs only” and “Nobody” restrictions: [Sandbox Testing Access](https://www.revenuecat.com/docs/projects/sandbox-access). Its customers can have both production and sandbox purchases: [Sandbox Testing](https://www.revenuecat.com/docs/test-and-launch/sandbox).

Fix: verify and restrict the production project's sandbox policy, and implement consistent environment-aware entitlement resolution for webhook, sync and other callers. Preserve legitimate production/lifetime purchases when both environments exist. Define an explicit tester/App Review path. Reconcile previously cached sandbox-derived profile access; changing RevenueCat settings alone may leave the current DB fast path active until its stored expiry.

### R5 — Medium: deleting an account restores a spent creator-code seat

Evidence: `supabase/migrations/20260909190000_creator_promos.sql:75`; `supabase/migrations/20260919134520_creator_promo_prelaunch_gift.sql:126`; `supabase/migrations/20260417020000_fix_delete_user_account_goal_cleanup.sql`.

The redemption table cascades on profile deletion. Code capacity is calculated from that table, not a durable count of confirmed grants. Risk evidence survives deletion but carries no code ID and is not used for code accounting.

**Reproduced using the actual deletion RPC:** a limit-one code was exhausted after its first confirmed gift; deleting that account left its risk evidence intact but let a different eligible account receive a second confirmed gift.

Impact: a configured lifetime redemption budget can be exceeded over time and reports undercount consumed offers. Combined with R2 this weakens the principal program-wide cost bound. Deletion also removes the rows used to decide whether terms have ever been claimed.

Fix: retain a minimal immutable confirmed-consumption record or atomic spent counter, independent of account/profile lifetime, while expiring abandoned reservations separately. Use it for caps, reporting and terms-freeze decisions. Respect deletion and established evidence-retention policies; do not retain whole financial profiles to solve this.

### R6 — Medium: scheduled gifts unlock Pro before their start

Evidence: `supabase/migrations/20260919134520_creator_promo_prelaunch_gift.sql:155` and `:162`; `supabase/migrations/20260909190000_creator_promos.sql:154`; `supabase/functions/_shared/auth.ts:110`; `lib/serverGrant.ts:43`.

The gift records a future `starts_at`, but immediately writes `is_pro=true` and the future end date. The protector and entitlement readers check the end, not the start.

**Reproduced:** a free account claiming a code scheduled 90 days ahead immediately had an active profile entitlement lasting through the eventual month. A caller cannot set the code's start date: this depends on a future-dated operator offer. The old all-Pro promotion masked the problem because users already had access until launch.

Fix: distinguish reservation from an active grant and enforce `starts_at <= now() < ends_at` consistently, while preserving independently valid paid/free access. Test start/end boundaries without depending on a scheduler running at the exact instant.

### R7 — Medium: old pending checkouts recover without renewed risk reservations

Evidence: `supabase/migrations/20260919134520_creator_promo_prelaunch_gift.sql:210`, `:227`, `:262`; `supabase/migrations/20260909190000_creator_promos.sql:340`.

Existing same-code claims skip new-claim scoring. After 24 hours pending risk evidence stops counting, yet recovery leaves it unchanged (`ON CONFLICT DO NOTHING`). The old pending claim's capacity timestamp is also unchanged. Store confirmations remain valid after this point.

**Reproduced:** a recovered two-day-old store claim returned pending, then a second account using the same email/device signal hashes received a gift. In a real identity scenario, same-mailbox reuse requires an alias or account-email change; two users cannot simply register the identical active Auth email. Shared-device reuse alone is also no longer counted once the original reservation ages out.

Fix: explicitly expire/reacquire reservations atomically across risk and capacity, without extending a confirmed benefit or denying an already valid purchase. Test delayed receipts and recovery alongside concurrent last-seat requests. Store-side offer limits remain essential because public store redemption can bypass in-app reservation.

## Controls that are already useful

- Creator handler authenticates with `auth.getUser`, rejects anonymous/unverified users, derives identity server-side, and fails closed on missing risk configuration.
- Raw emails/IPs are not stored by the creator risk path; HMAC namespaces separate signals. Gmail dots/plus aliases are canonicalised in the handler.
- Direct unchecked/screened creator RPCs are service-only; the legacy RPC returns `update_required`.
- Creator eligibility uses Auth age; one ledger entry per account spans codes; profile/code/advisory locks and unique constraints prevent ordinary duplicate awards.
- Creator original-receipt ownership survives account deletion; receipt validation checks product/store/free price/duration and offer where available.
- Profile entitlement write guards prevent the obvious direct client self-upgrade. Active gifts are protected against later billing writes.
- Voice proxies reserve server-side per-user usage before provider calls, including for Pro. This reduces per-account spend, but account farming multiplies those budgets.

These are source-level/local-test observations, not an attestation of live grants or deployed code.

## Evidence and testing

- Existing targeted Jest suites: **7 suites, 103 tests passed** (`creatorPromo`, `creatorPromoWebhook`, `revenuecatWebhookAudit`, `trialEligibility`, `entitlementServerSync`, `referral`, `creatorPromoCli`). Expected injected-error logs appeared in webhook failure tests.
- Existing `scripts/audit/creator-risk-smoke.mjs`: passed in isolated PGlite.
- Existing `creatorPromoRisk_test.ts`: **3 Deno tests passed**.
- New `scripts/audit/creator-abuse-review.mjs`: **7 local reproductions confirmed**, including real account deletion. It uses actual migration functions with a minimal surrounding schema, not a complete Supabase installation or a concurrency simulator.
- New `scripts/audit/revenuecat-sandbox-review.ts`: confirmed sandbox-only mocked subscriber accepted by the actual resolver, with no network calls.
- Existing `scripts/audit/creator-promos-smoke.mjs`: **failed** at line 60 because it expects issuance to start exactly on 1 October even when run after launch. It stops there; the remaining assertions were not executed. Fix the date-dependent harness before treating it as a release gate.

The reproduction scripts deliberately assert present unsafe behavior. Convert them into desired-behavior regression tests during remediation; a passing reproduction is not a security pass.

## Production checks still required

1. Compare actual migrations, RPC bodies/owners/grants, RLS, trigger order and edge deployments with this checkout. Local docs explicitly mention historic live-only schema drift; the complete points-grant implementation is not reproduced by the inspected migration files.
2. Verify creator codes/modes/start dates/caps, risk-secret presence without exposing values, verified proxy-header overwrite, retention cleanup scheduling, and alerting on missing RPCs/risk errors. Do not rotate the HMAC key without an evidence-matching transition.
3. Inspect RevenueCat sandbox-access and restore/transfer settings, actual Apple offer eligibility and subscription groups, and Play offer eligibility. Google distinguishes store-evaluated acquisition offers from developer-determined offers where it does not evaluate eligibility: [Google Play offer eligibility](https://support.google.com/googleplay/android-developer/answer/12154973?hl=en-GB). A local `*_trial_verified` boolean does not prove current store configuration.
4. Verify real signup/anonymous/CAPTCHA/rate-limit settings and observe aggregate grant/provider costs. Per-user quotas alone cannot bound account-farm spend.
5. Exercise compatible release devices and a staging database: valid purchases/restores, deleted-account recreation, concurrent claims, delayed/refunded receipts, future gifts and real shared households. Do not run destructive or grant-generating probes against production customers.
6. Review the remaining points/family/win-back paths and live-only functions against the same cross-program policy. Win-back's signed/single-use mechanism is stronger by inspection; this review does not claim an exhaustive runtime test of those separate programs.

The creator implementation reviewed here provides offer attribution and trial-conversion reporting; it does not implement creator commissions or payouts. No claim about payout security is made.
