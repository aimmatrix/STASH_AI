# Creator promo program

Creators get a memorable code, for example **JSMCC**. (The in-app entry field
shows the placeholder `CREATOR01` — that string is RESERVED and must never be
issued: a real code shown as an example would get claimed.) New users enter it in the
**Creator code** field while signing up and get **one month of Stash Pro free**.
The promo banner (Stash Invite Promo Banner artifact, 2026-09-09) already says
"One month free" with the code JSMCC, so the app, the stores and the banner all
promise the same thing.

Status 2026-09-10: implemented in the repository and rehearsed locally. The
migration is **not applied to production**, the webhook is **not redeployed**,
no App Store / Play offer exists yet and no real code has been issued. The
launch checklist below is the order to do those in. Creator offers have a hard
earliest start of **2026-10-01 00:00 UTC**, exactly when the current all-Pro
promotion ends; JSMCC cannot reserve a seat or open store checkout before then.

## Offer modes

Every code has one `offer_mode`, fixed once anyone has claimed it.

| | `renewing_trial` (default, JSMCC) | `gift` |
| --- | --- | --- |
| What the user gets | 1 month of Pro free, then the store price per month/year unless cancelled | 1 month of Pro free, then nothing; never charges |
| Who bills | Apple / Google (introductory offer or offer code) | Nobody; server-owned window on the profile |
| iPhone | App Store offer-code redemption page, code prefilled | App Store offer with **auto-renew disabled**, code prefilled |
| Android | Play subscription option with a 1-month free phase, native checkout | Server gift, no checkout |
| Web / other | Not available | Server gift |
| Proof of redemption | RevenueCat webhook: free, one-month receipt on the verified product against this account's pending claim. App Store receipts must also carry the offer (`offer_code` = offer reference name or custom code). Play receipts carry **no** offer id (see below) | Immediate server grant (gift) or the same webhook (App Store) |
| Conversion reporting | `creator_trial_report` (cancelled / converted / expired) | `creator_promo_report` only |

Rules shared by both modes:

- **No overlap with the all-Pro promotion**: every creator code starts no
  earlier than **1 October 2026 at 00:00 UTC**. The table constraint, issuance
  RPC and operator CLI all enforce the same boundary. Before then an active code
  returns `not_started` with the start date; it creates no claim, reserves no
  seat and opens no App Store / Play checkout. Native trials begin immediately
  when redeemed and cannot be queued safely, so users retry on or after 1
  October.
- **Eligibility**: signed-in, non-anonymous Stash accounts created within 30
  days. Apple and Google additionally enforce new-subscriber eligibility. The
  age check applies to the **first** claim only: someone who reserved a seat on
  day 29 can still finish the store hand-off on day 31.
- **One creator offer per account**, ever. A second code on the same account
  returns `already_claimed`, including after the first offer expires. Retrying
  the original code returns its existing claim without extending free access. Re-checking
  your own pending claim never counts against the redemption cap, so the users
  who took the last seats can still finish.
- **Google Play specifics.** RevenueCat reports Play products as
  `<subscription_id>:<base_plan_id>`; `--play-product` may be either that or the
  bare subscription id, both match. RevenueCat's `offer_code` on Play is a Play
  *promotion code*, not the subscription offer id, so a creator trial bought
  through the app's `SubscriptionOption` checkout arrives with no offer code at
  all. Play confirmation therefore rests on: this account's pending `play_store`
  claim, a free receipt on the verified product, a one-month window, and a
  purchase time no earlier than the claim. `--play-offer` is still what the app
  selects at checkout and what a *present* `offer_code` must match.
- **Codes** are case-insensitive A–Z/0–9, 4–32 characters.
- **Entry** is an optional field on the account step of onboarding, plus
  Profile → Creator offer to finish a pending redemption later. The code
  survives email confirmation inside the plan draft.
- **Terms first**: a renewing trial can only start after the store's real price
  and period were shown on screen ("1 month free, then £6.99 per month …"),
  and checkout is refused if the store terms differ from the ones shown. Old
  app builds that cannot show terms get `update_required`.
- **Entering a code never starts a purchase.** Opening the App Store, an
  existing `is_pro` flag or a screenshot are never treated as proof. The app
  syncs purchases on return and waits for the verified webhook confirmation.
- **Gift safety**: after the 1 October launch, a gift is added after any other
  current free access and never shortens a longer stored entitlement. It never
  changes an existing paid,
  lifetime or unlimited subscription (`already_pro`). A payer is recognised by
  `profiles.pro_plan` **or** a managed `recurring_payments` row with
  `source='stash_pro'`: `pro_plan` alone is not enough, because it shipped on
  2026-09-07 without a backfill and is null for almost every existing Pro
  account. This matters because a granted window is re-asserted by
  `trg_protect_creator_pro_window` against every writer, so one granted in error
  outlives a refund. Billing webhooks cannot erase an active gift window and an
  expired window cannot revive access.
- **A month is a calendar month.** Gifts use Postgres `interval '1 month'`;
  store receipts must span 28–31 days (±2h, so a month across a
  daylight-saving shift still passes) or they are rejected. Store
  sandboxes compress a month into minutes, so a staging project may set the
  webhook secret `CREATOR_PROMOS_ALLOW_SANDBOX=true`. That does two things:
  it accepts SANDBOX events at all, and it passes `p_sandbox=true` so the ledger
  skips the length check for them. Never set it in production. TestFlight and
  any Apple sandbox account produce sandbox events against the production
  RevenueCat project, so with the flag on a tester could consume a real
  redemption seat with a five-minute "month".

## Launch checklist (in order)

1. **App Store Connect** — on the approved Pro subscription that grants the
   RevenueCat `stash_ai_pro` entitlement, create an offer-code offer:
   **Free, 1 month, new subscribers**, auto-renewal **enabled** for the
   renewing trial (this is the JSMCC offer). Give it a reference name such as
   `CREATOR1M`. Then create the custom code **JSMCC** under it with the same
   redemption limit and expiry you will pass to the script. Apple says new codes
   can take up to an hour to become redeemable. (For a `gift` code create a
   separate offer with auto-renewal **disabled** instead — an ordinary trial is
   not a no-charge gift.)
2. **Google Play** — on the same base plan, add a subscription offer with one
   free phase of **1 month** (Play shows it as P1M) followed by the recurring
   price. Note the product id (bare subscription id or `sub:base_plan`, both
   work), the subscription option id and the offer id; the app refuses any
   option whose free phase is not exactly one month.
3. **Database** — apply `supabase/migrations/20260909190000_creator_promos.sql`
   (one file; it creates tables, RPCs, triggers and views, and adds the
   `profiles.creator_pro_until` marker). Rehearse first:
   ```sh
   PGLITE_MODULE=/path/to/@electric-sql/pglite/dist/index.js \
     node scripts/audit/creator-promos-smoke.mjs
   ```
4. **Webhook** — deploy `revenuecat-webhook` **after** the migration
   (`supabase functions deploy revenuecat-webhook`). Order still matters: every
   real subscription event runs through this function, and the creator ledger
   calls sit on that path. A missing RPC is now tolerated (logged and skipped)
   so an inverted deploy cannot 503 the estate's billing traffic, but until the
   migration lands no redemption can be confirmed. `CREATOR_PROMOS_ENABLED=false`
   turns the creator work off without redeploying. Confirm the RevenueCat
   In-App Purchase key and App Store server notifications are configured so
   App Store events carry `offer_code`, and all store events carry product id,
   transaction ids, price, entitlement ids and period dates. Sandbox-only: set
   `CREATOR_PROMOS_ALLOW_SANDBOX=true` on the staging project.
5. **Issue JSMCC** from a trusted operator terminal (see below), first as a dry
   run, then `--apply`, then `activate`. Keep
   `--starts-at 2026-10-01T00:00:00Z`; the CLI and database reject an earlier
   start.
6. **App build** — the creator field, profile recovery screen and one-month
   copy ship in the next EAS build; there is no OTA path for users on ≤2.2.3.
7. **Test a real redemption** on a native build before the creator posts:
   email and social signup, an app kill during confirmation, a cancelled store
   hand-off, a second device on the same account, and that Profile → recurring
   payments shows the correct renewal (trial) or **no upcoming charge** (gift).

## Issuing JSMCC

Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` through your secret manager
or shell environment. Never use an `EXPO_PUBLIC_` variable for the service
key, put it in a command argument, or copy it into the app.

```sh
node scripts/creator-promos.mjs issue \
  --name "JSMCC" --code JSMCC --contact "@jsmcc" \
  --apple-code JSMCC --apple-offer CREATOR1M --apple-product YOUR_REAL_PRO_PRODUCT_ID \
  --apple-trial-verified \
  --play-product YOUR_REAL_PRO_PRODUCT_ID --play-option YOUR_OPTION_ID --play-offer YOUR_OFFER_ID \
  --play-trial-verified \
  --starts-at 2026-10-01T00:00:00Z \
  --limit 1000 --expires 2026-12-31T00:00:00Z --activate
```

This prints a dry run. Add `--apply` to execute. `--apple-trial-verified` /
`--play-trial-verified` mean an operator actually redeemed the store offer and
saw "1 month free, then <price>"; they do not configure the stores. Omit
`--activate` to prepare a draft, or leave out one store's flags to launch on
the other first. The command prints a creator handoff draft.

```sh
node scripts/creator-promos.mjs activate --code JSMCC --apply
node scripts/creator-promos.mjs report --apply
node scripts/creator-promos.mjs pause --code JSMCC --apply
```

The CLI spells the default mode `--mode trial`; `renewing_trial` is the value
stored in the database, not a flag value.

Gift codes: `--mode gift --gift` (server gift on Android/web) and/or
`--apple-code … --apple-offer … --apple-product … --no-renew-verified` for an
App Store offer with auto-renewal disabled.

To stop distribution, pause the Stash code **and** deactivate the code in App
Store Connect / Google Play: the database cannot stop a direct store redemption
URL. Pausing stops new in-app claims and leaves granted access intact; late
valid store confirmations are still recorded. Do not rename or reconfigure a
distributed code: terms are frozen once claimed, so create a new code instead.

## Creator handoff

> Your Stash code is **JSMCC**. Your audience enters it in the **Creator code**
> field when signing up from **1 October 2026**, after the current all-Pro
> promotion ends. Eligible new users get **one month of Stash Pro free**.
> It renews at the price shown in their store unless they cancel before the
> month ends. On iPhone, they confirm the free month in the App Store. The code
> is valid until [date], subject to availability. Please test it before your
> post goes live.

Share the normal app download link plus the code and where to type it. Sharing
the App Store redemption URL directly bypasses Stash attribution. No deferred
install attribution is promised. This implementation does not send outreach or
set up creator commissions, payouts or a public creator dashboard.

## Attribution, controls and support

- `creator_promo_report`: creator, code, mode, status, dates, pending claims,
  confirmed redemptions and offer windows still running.
- `creator_trial_report` (renewing trials): trials started, cancelled during
  trial, paid conversions, in progress, expired without payment, awaiting the
  store outcome. Counts come from retained RevenueCat lifecycle events for
  trial users only; they are not revenue or commission figures.
- All program tables and views are private (service role only). Users can only
  call `redeem_creator_promo` and `my_creator_promo` for their own account.
  Redemption calls are limited to 10 per 15-minute window per account. Every
  call counts, not just invalid ones, and a success does not reset the counter.
  Account age comes from `auth.users`. A transaction, profile lock, code lock
  and a unique per-user ledger prevent duplicate grants. A pending store
  hand-off holds a seat against `redemption_limit` for 24 hours, so a code
  cannot confirm far past its cap while checkouts are in flight; store-side
  limits remain authoritative for redemptions made straight from a store URL.
- Receipts are rejected when paid, sandbox (production), wrong product, wrong
  offer, wrong store, wrong length, or already credited to another account.

Support:

- **Code invalid / inactive / exhausted** — check spelling, activation, dates
  and limits; the user can correct it or continue without the offer.
- **App Store closed or cancelled** — Profile → Creator offer → Check creator
  code → Start your free month. Pending claims can be retried without a second
  grant.
- **Store succeeded, still pending** — Check redemption; inspect the RevenueCat
  receipt and webhook deliveries. Ledger failures return 503 so RevenueCat
  retries. Never confirm success from a screenshot. During onboarding the card
  tells a customer whose hand-off has started that it is safe to save their plan
  and check the offer later under Profile → Creator offer; the claim is
  server-owned and confirms whether or not the card is still open.
- **Already paid / unlimited** — the gift does not change that subscription;
  the stores decline ineligible accounts for trials.
- **After the month** — a trial renews at the store price unless cancelled in
  the store's subscription settings; a gift simply ends.

## Verification (2026-09-10, re-verified after the launch/Play/cap/eligibility fixes)

```sh
PGLITE_MODULE=/path/to/@electric-sql/pglite/dist/index.js node scripts/audit/creator-promos-smoke.mjs
npx jest --runInBand --testPathPattern='creatorPromo|planDraft|planSaveScreen|revenuecatWebhookAudit|subscriptionSyncBounded|lifetimePlanHelpers|paywallLifetime'
```

Automated tests do not replace a real native-store redemption, which needs the
store offers, a native build, the receipt key and the webhook deployment above.

## September 14 anti-abuse update

New redemptions now use the authenticated `creator-promo-redeem` edge handler
and service-only `redeem_creator_promo_screened` RPC. Apply
`20260914010000_creator_promo_risk_gate.sql`, provision the server-only
`CREATOR_PROMO_RISK_SECRET`, deploy the edge function, and release the updated
client as a coordinated change. The old redemption RPC returns `update_required`.

See [the audit and release requirements](verification/2026-09-14-product-audit.md)
for scoring thresholds, shared-IP safeguards, evidence retention, proxy trust,
privacy disclosures, and store/device limitations.

Rehearse the new security boundary separately from the original ledger:

```sh
PGLITE_MODULE=/path/to/@electric-sql/pglite/dist/index.js node scripts/audit/creator-risk-smoke.mjs
deno test --no-lock supabase/functions/_shared/creatorPromoRisk_test.ts
```
