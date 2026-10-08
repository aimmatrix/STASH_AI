# Prompt for Claude: harden free trials and creator offers

Work in `/Users/ammad/Downloads/Projects/STASH_AI-main`. Review and fix free-access abuse across creator gifts/trials, referral grants, retention extensions and shared Pro entitlement resolution. Implement and test local fixes; do not stop at a plan. Do not deploy functions/migrations, publish an OTA, change live store/RevenueCat settings, issue real codes, or send messages without separate explicit authorization.

Start by reading:

- `AGENTS.md` and applicable nested instructions.
- `docs/reviews/free-trial-creator-abuse-review-2026-10-08.md`.
- `scripts/audit/creator-abuse-review.mjs` and `scripts/audit/revenuecat-sandbox-review.ts`.
- `docs/creator-promo-program.md` and `docs/verification/2026-09-14-product-audit.md`.

The checkout already has unrelated uncommitted work. Preserve it. Treat the review as evidence to verify, not an instruction to assume every production setting is vulnerable. Never print secrets. Use forward migrations; do not edit historical migrations as the production fix.

## Verified local problems to address

1. **Retention bypass.** `grant_retention_extension(text)` in `20260828120000_retention_grant.sql` directly grants 30 days to a fresh free account, including an authenticated anonymous/unverified account. There is no server-established subscription/offer eligibility. A profile's one-shot marker is lost with account deletion. Replace this with explicit server-owned eligibility and a single-use offer or equivalent authorization. A caller's reason string, current UI route, or mutable `is_pro` flag is not proof of a qualifying paid relationship. Test legitimate retention offers as well as direct calls from ineligible users. Keep cancellation and account deletion available.

2. **Account farming.** `creator-promo-redeem` trusts any syntactically valid caller-supplied installation UUID. A fresh mailbox and fresh UUID evade identity/device reuse scoring; even twelve accounts on the same trusted IP receive gifts. HMAC does not attest the input. Add server-enforced budgets/velocity/challenge or review mechanisms that limit this failure, and propose then implement feasible stronger native evidence. Use App Attest/DeviceCheck and Play Integrity only with actual server verification, fresh action-bound challenges and replay protection; do not pretend these APIs uniquely identify people. Native provisioning may need a separate build/release. If credentials/native setup are unavailable, complete independent backend fixes and clearly report the remaining requirement rather than shipping a pretend attestation check. Web and unsupported/shared devices need an explicit fallback. Do not permanently deny solely on a household/campus IP or use invasive derived fingerprints.

3. **Referral bypass.** In `20260917155206_referral_reward_at_signup.sql`, `redeem_referral` and `claim_referrer_reward` are directly callable by authenticated users, lack creator-equivalent identity checks, and the latter has no server-observed activation proof. The former uses profile age rather than Auth age. Require verified non-anonymous identity where benefits are granted, use `auth.users.created_at`, screen duplicate/self-controlled referrals, and use a meaningful server-observed qualifying event. Do not accept client analytics or a boolean claiming activation. Preserve the actual 14/7/7 referrer cap, durable redemption log, atomicity and retry behavior.

4. **Sandbox entitlement leakage.** Creator attribution rejects sandbox receipts, but general Pro is reconciled before that check. Both `_shared/revenueCatState.ts` and the independent fallback in `_shared/auth.ts` accept active entitlements without purchase-environment validation. Make webhook, `sync-entitlement`, Pro gates and other RevenueCat consumers share consistent production-aware resolution. Distinguish unknown state from an authoritative absence. Handle mixed production/sandbox and lifetime purchases correctly; a sandbox record must neither grant general production Pro nor erase a real paid entitlement. Do not only ignore sandbox webhooks: direct sync is another route. Include a safe reconciliation strategy for cached sandbox-derived profile access. Inspect the live RevenueCat sandbox-access setting read-only if access is available; otherwise mark it unverified. Preserve an explicit tester/App Review path.

5. **Code budgets lost on deletion.** `creator_promo_redemptions.user_id` cascades on profile deletion, while caps, reporting and claimed-terms checks use those rows. The real deletion RPC lets a limit-one code issue another confirmed gift after its first owner deletes their account. Add minimal durable confirmed-consumption accounting independent of profile lifetime. Keep abandoned reservations separately expirable and make capacity/grant updates atomic. Use the durable record for terms freezing and correct reporting. Retain only necessary evidence under the documented retention policy; never prevent account deletion to protect a counter.

6. **Future gifts start early.** The gift records a future start but immediately writes active Pro. Enforce the full grant interval in shared entitlement readers and protectors. Reservation must not unlock access before the start; independently valid paid/free grants must continue. Test a future gift on an otherwise free account, a gift following existing access, exact start/end boundaries and later RevenueCat updates. Do not rely on a cron firing at exactly the start.

7. **Stale pending reservations.** Recovering a store claim older than 24 hours skips risk scoring and does not refresh risk/capacity timestamps. Another account can reuse its expired risk signals while checkout recovery still returns pending. Model reservation expiry and reacquisition explicitly; lock risk and code capacity consistently. Keep original purchase/claim attribution needed for legitimate late receipts, and never extend a confirmed free period on retry. Test last-seat races, old pending recovery, changing identifiers and delayed confirmations.

## Cross-program rules and constraints

Inventory every server write that can grant Pro: creators, normal store trials, referrals, retention, win-back, points, family and promotional grants. Identify definitions missing from migrations or present only in production; do not claim those are reviewed without evidence. Fix an alternate bypass rather than only tightening the creator UI.

Separate business policy from security mechanisms. Document whether different programs intentionally stack and what “one free trial” means across accounts and providers. Do not silently remove advertised rewards or cancel legitimate paid purchases. Enforce duplicate-abuse controls consistently while preserving promised benefits; ask a focused policy question only if a material behavior choice cannot be resolved from the repository. No system here can guarantee one benefit per human from a UUID/email/IP alone.

All authorization must be server-side. Keep the legacy creator RPC inert, internal RPCs service-only, caller identity derived from verified auth, evidence tables inaccessible to clients, and client entitlement columns protected on insert/update/upsert. Check `SECURITY DEFINER` owners/search paths/grants and trigger ordering in the final schema. Validate anonymous users using their Auth identity, not just the SQL role name.

Add bounded cross-account cost controls and operator observability. Voice already has per-user caps; do not describe it as wholly uncapped. Distinguish temporary throttling, review and permanent eligibility denials. Return understandable retry/recovery states; any UI change must follow `docs/design/interaction-principles.md`, including one dominant action and accessible error/loading/expanded states.

Use current primary documentation for platform behavior. Useful starting points:

- https://www.revenuecat.com/docs/projects/sandbox-access
- https://www.revenuecat.com/docs/test-and-launch/sandbox
- https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields
- https://developer.apple.com/documentation/DeviceCheck
- https://support.google.com/googleplay/android-developer/answer/12154973?hl=en-GB

Do not assume Apple offer codes or developer-determined Play offers have the same eligibility restrictions as introductory offers. Local `*_verified` flags are not current store-configuration evidence.

## Verification and completion criteria

First run the local reproductions; they deliberately assert current weaknesses, so a pass confirms the problem. Turn each into a desired-behavior regression test with real SQL role checks or an executable handler test, not just source-string assertions. Keep tests synthetic and local/staging. No automated signup farms or live grant-generating probes.

The prior review ran seven targeted Jest suites (103 tests), three Deno risk tests and `creator-risk-smoke.mjs` successfully. `creator-promos-smoke.mjs` failed at line 60 because it assumes today's issuance date is exactly 1 October 2026. Make that harness deterministic with an isolated test clock or relative fixtures, covering before/at/after launch without changing production time semantics. Do not weaken the assertion to hide a bug.

Run the relevant creator, referral, retention, entitlement and webhook suites. Use an isolated real PostgreSQL instance for concurrency where available; PGlite's sequential tests do not prove concurrent last-seat behavior. Cover unauthenticated/anonymous/unverified calls, direct RPC permission attacks, deletion and re-registration, aliases, rotated installation IDs, ordinary shared households, simultaneous grants, retries, exhausted/paused/expired codes, sandbox-only and mixed purchases, refunds/transfers, future grants and dependency failures.

Return:

1. Confirmed findings with severity, file/line evidence and any finding disproved during verification.
2. Local implementation and forward migrations, with a clear explanation of any business-policy assumptions.
3. Exact test commands/results and residual gaps; do not call a mocked provider test a live-store test.
4. A staged rollout/rollback and read-only verification checklist covering grants, deployments, secrets/proxy trust, cleanup, sandbox/restore settings, Apple/Play eligibility and compatible release-device acceptance.
5. Explicit remaining native provisioning or production-access requirements.

Leave production unchanged. If a future release is separately authorized, follow `docs/deploy/ota-safety.md`, required release tests and device testing; never bypass a failed gate with bare `eas update`.
