# Email System — Design

**Date:** 2026-08-13
**Status:** Awaiting review
**Scope:** Fix the Supabase bounce warning; arm and extend the existing (inert) email machinery for transactional + account-lifecycle email. Newsletters/campaigns are explicitly deferred to a second phase.

---

## 1. Why

Two problems, one root cause.

**Problem A — Supabase deliverability warning (2026-08-12).** Supabase warned that project `inilmwnucqhxdnznlidt` has a high rate of bounced transactional emails, and threatened to restrict sending. Restriction would silently break password reset for real users.

**Problem B — no product email exists.** No welcome, no subscription receipt, no cancellation or deletion confirmation, no way to reach users outside a push notification.

Both trace to the same thing: email was scaffolded but never armed, and nothing has ever validated that an address is real.

---

## 2. Evidence

Gathered from the live database and auth logs on 2026-08-13. All figures are ground truth from `auth.users` / `logs`, not inferred from repo state.

### Send volume is tiny, which is why the *rate* is bad

| Metric | Value |
| --- | --- |
| Total users | 239 |
| Users who have ever been sent a password reset | 8 |
| Users ever sent a signup confirmation | 0 |
| `mail.send` events in last 24h | 2 |

Signup confirmation is **auto-confirmed**: mean delta between `created_at` and `email_confirmed_at` is 0.01–0.06 seconds across all 239 users, and signup logs carry `immediate_login_after_signup: true`. Nobody has ever clicked a confirmation link because none has ever been sent.

With a lifetime denominator around 10 emails, **one or two hard bounces is a 10–25% bounce rate** — well past the ~5% industry threshold that triggers this warning. The project did not blast anyone; it tripped a ratio.

### The bounce sources

1. **Junk addresses in the user table (11 accounts).** `example.com` ×3, `stashai.test`, `stashai-qa.test`, `testing.com`, `gmai.con` (typo of gmail.com), `icoud.com` (typo of icloud.com), `sdfg.vh`, `gmjy.com`, `gn.com`.

2. **Ongoing test signups from the developer's own IP.** In the 24h before the warning, `testing123@gmai.conms` (00:01) and `casja@fasma.com` (01:30) were created from `86.24.253.29` — the same IP the owner's personal accounts sign in from — and subsequently deleted via the Admin API (`404: User not found` on both user IDs). Because deletion removes the row, this churn is invisible in `auth.users` and the true historical volume of junk sends is higher than the 11 surviving accounts suggest.

3. **Email-change testing.** Two `mail.send` events fired at the identical instant `2026-08-12T22:02:25Z`. That is the signature of `auth.updateUser({ email })`, which sends to the old *and* new address simultaneously — implemented at `components/ChangeEmailSheet.tsx:147`. A pending "Change-Email template check" was in flight at the time. One test with a fabricated new address produces two sends and at least one hard bounce.

### The larger risk is ahead, not behind

**52 of 239 users (22%) have `@privaterelay.appleid.com` addresses**, and 2 further Apple users have **no email at all** (`NULL`). Apple's private relay **hard-bounces mail from any domain not registered** under Sign in with Apple → Email Communication, and registered domains must pass SPF or DKIM. Sending a welcome email or newsletter to the full list without registering first bounces 22% of it instantly — a far worse event than the current warning.

### Audience shape (constrains copy and targeting)

| Fact | Value | Consequence |
| --- | --- | --- |
| Profiles with a name set | 3 of 234 | Greeting must be "Hi there"; no first-name personalisation |
| Profiles with `is_pro` true | 234 of 234 | August promo inflates this — **never** use `is_pro` to detect a paying customer |
| Distinct languages | 1 (`en`) | Multi-locale copy already exists but is unused in practice |
| Profiles with timezone | 13 of 234 | Send-time optimisation impossible; use one fixed UK-time slot |
| Gmail users | 151 of 239 (63%) | DMARC is effectively mandatory |
| Email/password users | 68 of 239 (28%) | Only these are affected by enabling confirmations |

---

## 3. What already exists

The inventory found that **email is already built and simply switched off**. This substantially reduces the work.

| Component | Location | State |
| --- | --- | --- |
| Resend HTTP send | `supabase/functions/lifecycle-push/index.ts:228` (`sendResendEmail`) | Written; inert |
| Branded HTML template | `supabase/functions/lifecycle-push/index.ts:206` (`renderEmailHtml`) | Written; table-based, brand green `#10B981`, escaped, plain-text alternative at `:436` |
| `List-Unsubscribe` + `List-Unsubscribe-Post` (RFC 8058) | `supabase/functions/lifecycle-push/index.ts:228-261` | Written |
| One-click unsubscribe endpoint | `supabase/functions/lifecycle-unsubscribe/index.ts` | **Deployed live** (v11) |
| Email copy catalogue, 8 locales | `supabase/functions/_shared/lifecycleTouches.ts` (`EMAIL_TOUCHES`, `EMAIL_COPY`) | Written |
| Consent flag | `user_notification_prefs.notify_lifecycle_email` (default `true`) | Live; flipped false by the unsubscribe function |
| Send/dedupe log with channel column | `lifecycle_messages (channel, touch_key, user_id, sent_at)` | Live; contains `push` rows only |
| Cohort targeting | `get_lifecycle_cohort()` RPC — joins `auth.users` for email, respects opt-out | Live |
| Subscription events | `supabase/functions/revenuecat-webhook/index.ts` | Live; handles `INITIAL_PURCHASE`, `CANCELLATION`, `EXPIRATION`, `BILLING_ISSUE`; sends no email |
| Account deletion | `supabase/functions/delete-user/index.ts` | Live |

**The single reason nothing sends: `RESEND_API_KEY` is unset.** It is a Supabase Edge Function secret, so it is absent from `.env`/`.env.example` and invisible to `scripts/check-env.js`, which only scans client-side `EXPO_PUBLIC_*` reads.

`profiles` has **no `email` column**; email is read live from `auth.users` via join. This is correct and should be preserved — a copied email column would drift.

### Related bug found, deliberately out of scope

`lifecycle_messages` has no row since **2026-07-11**, despite the `lifecycle-push` cron firing hourly (`cron.job` id 8, `0 * * * *`). Lifecycle push has been silently dead for a month. `supabase/config.toml` documents a prior incident where this exact function silently 401'd for ~20 days after a deploy reset `verify_jwt` to `true`. Same signature, likely same class of cause. **Tracked separately — not part of this build.**

---

## 4. Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Provider | **Resend** | Already integrated in code; free tier (3,000/mo, 100/day) far exceeds 239 users |
| Sending domain | **`stash.astraai.co.uk`** | Already the coded default (`DEFAULT_EMAIL_FROM`, `lifecycle-push/index.ts:50`); zero code change |
| Stream separation | **Transactional and marketing on separate subdomains** | A spam-flagged newsletter must never be able to break password reset |
| V1 scope | **Foundation + transactional only** | Ship a correct spine before bulk sending on a domain with no warming history |
| Signup verification | **Enable email confirmation**, gated behind validation | Closes the hole the junk addresses came through |
| Welcome email trigger | **On `email_confirmed_at` transition, not on signup** | A confirmed address has proven it can receive mail; makes a welcome bounce nearly impossible |

### Stated assumption

Enabling confirmations **without** address validation would *increase* bounce volume — today a fake signup sends zero emails; with confirmations on it sends one that bounces immediately. Validation is therefore treated as a **prerequisite of** enabling confirmations, not as optional extra scope. Confirmations are not switched on until Phase 3 validation is deployed.

### Deferred cost note

Resend's free tier permits **one verified domain**. V1 needs only `stash.astraai.co.uk`. Adding the separate marketing stream (`news.stash.astraai.co.uk` or similar) in Phase 2 requires either Resend Pro (~$20/mo) or a second provider. No cost today.

---

## 5. Architecture

### Sending

```
Auth email (reset, email change, confirmation)
    └── Supabase Auth ──SMTP──> Resend ──> stash.astraai.co.uk

Product email (welcome, Pro, cancellation, deletion, promo-end)
    └── edge function ──> _shared/email.ts ──HTTPS──> Resend ──> stash.astraai.co.uk
                              │
                              ├── suppression check (blocks known-bad)
                              ├── consent check (notify_lifecycle_email, marketing only)
                              └── log to lifecycle_messages (channel='email')

Resend bounce/complaint webhook ──> email_suppressions (never retry)
```

Both paths leave the Supabase shared SMTP pool, which is what clears the warning.

### The send helper

`sendResendEmail()` currently lives inside `lifecycle-push`. It is extracted to **`supabase/functions/_shared/email.ts`**, mirroring the established `_shared/expoPush.ts` pattern, so every sender goes through one place that enforces:

1. **Suppression check** — hard-bounced or complained addresses are never sent to again. This is the mechanism that prevents the warning recurring.
2. **Consent check** — `notify_lifecycle_email` respected for marketing-class mail; transactional mail (password change, deletion receipt) bypasses consent by design, as it is service correspondence.
3. **Logging** — one row per send in `lifecycle_messages` with `channel='email'`, reusing the existing dedupe/claim semantics.
4. **Unsubscribe headers** — existing `List-Unsubscribe` behaviour, pointed at the already-deployed `lifecycle-unsubscribe` function.

`lifecycle-push` is refactored to import the shared helper rather than owning its own copy. Net new surface stays small; behaviour is unchanged.

### New schema

```sql
create table email_suppressions (
  email          text primary key,
  reason         text not null,   -- 'hard_bounce' | 'complaint' | 'manual'
  detail         text,
  suppressed_at  timestamptz not null default now()
);
```
Service-role only, no RLS exposure to clients. Written by the Resend webhook; read by `_shared/email.ts` before every send.

### Triggers for each email

| Email | Class | Trigger | Notes |
| --- | --- | --- | --- |
| Welcome | Marketing | `email_confirmed_at` transitions non-null | Not on signup — see §4 |
| Password changed | Transactional | Post-`updateUser({password})` | Security notice; **not** the reset link itself, which Supabase Auth sends |
| Thanks for going Pro | Transactional | `revenuecat-webhook` → `INITIAL_PURCHASE` | **Never** `profiles.is_pro` — promo makes all 234 look Pro |
| Subscription cancelled | Transactional | `revenuecat-webhook` → `CANCELLATION` | Access continues to period end; copy must say so |
| Account deleted | Transactional | `delete-user` | **Must capture address before deletion** — the row is gone afterwards |
| Free Pro ends Sept 1 | Marketing | One-off to the promo cohort | Replaces the moot "you get Pro all August" |

The August-promo announcement email is **dropped**. The promo ends 2026-09-01; announcing it on 2026-08-13 with 18 days left is a weak send. The conversion moment is the *ending*, which the promo-end email captures.

---

## 6. Phases

**Phase 1 — Stop the bleeding (no new email sent)**
1. Verify `stash.astraai.co.uk` in Resend; publish SPF, DKIM, and bounce-domain records.
2. Publish a DMARC record — **currently absent on both `astraai.co.uk` and `stashai.app`**. Gmail requires it from bulk senders and 63% of users are on Gmail.
3. Register `stash.astraai.co.uk` **and** its bounce subdomain with Apple (Sign in with Apple → Email Communication). Apple requires the bounce domain to be registered separately when it differs from the sending domain, which it will here.
4. Point Supabase Auth SMTP at Resend.
5. Set `RESEND_API_KEY` and `LIFECYCLE_EMAIL_FROM` as Edge Function secrets.
6. Purge the 11 junk accounts and seed `email_suppressions` with their addresses.

**Phase 2 — Suppression spine**
7. `email_suppressions` migration.
8. `_shared/email.ts` extracted from `lifecycle-push`, with suppression + consent + logging.
9. Resend bounce/complaint webhook → new edge function → `email_suppressions`.
10. Refactor `lifecycle-push` onto the shared helper; confirm no behaviour change.

**Phase 3 — Close the signup hole**
11. Server-side validation: reject reserved TLDs (`.test`, `.local`, `.invalid`, `.example`), `example.com`, and malformed domains.
12. Client-side typo suggestion in the signup flow — `gmai.con` and `icoud.com` are each one keystroke from a real address; recovering a real user beats creating a dead one.
13. **Then** enable email confirmation in Supabase Auth, activating the existing `app/(auth)/verify-email.tsx` screen that is currently dead UI.

**Phase 4 — The six emails**
14. Templates + wiring per the table in §5, each behind the shared helper.

**Phase 5 (deferred) — Marketing**
Newsletters, product updates, event announcements: audience segmentation, campaign scheduling, second sending domain. Not in this build.

---

## 7. Actions only the owner can perform

These need credentials I do not hold, and each is outward-facing. Exact values will be supplied step-by-step; none will be attempted automatically.

- **Namecheap DNS** — add SPF, DKIM, bounce-domain MX, and DMARC records (values generated per-domain by Resend).
- **Apple Developer** — register the sending and bounce domains under Sign in with Apple → Email Communication.
- **Supabase Dashboard** — set custom SMTP credentials under Auth settings; enable email confirmation (Phase 3, *after* validation ships).
- **Supabase secrets** — `supabase secrets set RESEND_API_KEY=... LIFECYCLE_EMAIL_FROM=...`.
- **Resend** — create the account/API key and add the domain.

Separately outstanding from a prior audit, unrelated but adjacent: `REVENUECAT_WEBHOOK_SECRET` must be set on both sides, and HIBP leaked-password protection enabled.

---

## 8. Risks

| Risk | Mitigation |
| --- | --- |
| Apple relay bounces 22% of the list on first bulk send | Apple registration is Phase 1, before any bulk send. Verify with a test send to a relay address. |
| Enabling confirmations increases bounces | Validation ships first (Phase 3 ordering is load-bearing). |
| Deletion email lost because the row is already gone | Capture address at the start of `delete-user`, send after successful deletion. |
| "Thanks for subscribing" fires for promo users | Driven solely by RevenueCat webhook events; `is_pro` is never consulted. |
| `lifecycle-push` refactor regresses live push | Existing `__tests__/lifecyclePush.test.ts` must stay green; behaviour-preserving extraction only. |
| A deploy resets `verify_jwt` on the new webhook function | Declare the function in `supabase/config.toml` in the same change — this exact failure cost ~20 silent days previously. |
| Local migrations drift from live | Pull live definitions before editing; live is authoritative for this project. |

---

## 9. Out of scope

- Newsletters, product updates, event announcements (Phase 5).
- The `lifecycle-push` silent-death bug since 2026-07-11 — tracked separately.
- Localised email copy beyond English: the catalogue already covers 8 locales, but every current user is `en`.
- Migrating password reset off its 6-digit OTP flow.

---

## 10. Done bar

- `tsc` + `lint` + `jest` green.
- A real send to each of: a Gmail address, an `@privaterelay.appleid.com` address, and a known-bad address (verifying suppression blocks the retry).
- Supabase Auth SMTP confirmed sending via `stash.astraai.co.uk` (check message headers, not just "it arrived").
- `lifecycle_messages` shows `channel='email'` rows.
- Bounce rate observable in Resend rather than inferred.
