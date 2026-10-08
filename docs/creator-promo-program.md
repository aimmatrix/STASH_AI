# Creator promo program

Creators get a memorable code, for example **JSMCC**. (The in-app entry field
shows the placeholder `CREATOR01` — that string is RESERVED and must never be
issued: a real code shown as an example would get claimed.) New users enter it in the
**Creator code** field while signing up and get **one month of Stash Pro free**.
The promo banner (Stash Invite Promo Banner artifact, 2026-09-09) already says
"One month free" with the code JSMCC, so the app, the stores and the banner all
promise the same thing.

Status 2026-09-19: **JSMCC is a `gift` code, claimable from today, with its free
month scheduled to begin on 1 October 2026** — see "Claiming before launch"
below. It needs no App Store or Play offer, no payment method and no renewal, so
none of the store setup in the checklist applies to it. A `renewing_trial` code
still needs all of it, and still cannot be redeemed before 1 October.

Nothing has to run on launch day: the gift writes `profiles.creator_pro_until`
at claim time and `trg_protect_creator_pro_window` re-asserts the entitlement
against every writer while that window is in the future — including
`promo-end-reconcile`, which finds no RevenueCat subscription for a server gift.
`promo-expiry` and the dashboard promo banner both exclude live gift windows, so
a claimer is never told their free Pro is ending three days before it starts.

## Launching JSMCC (staged 2026-09-19 — not yet fired)

The code is built and rehearsed but **nothing is live**: `creator_promo_codes`
is still empty in production, so JSMCC returns `invalid_code` today. Fire these
in order, checking each before the next.

1. **Migration.** Apply `20260919134520_creator_promo_prelaunch_gift` to
   production. It replaces two functions and one view and adds one helper; it
   creates no tables and grants nothing new to `authenticated`.
   Verify: `select public.creator_promo_effective_delivery('JSMCC','app_store');`
   returns `app_store` before the code exists and `gift` after step 3.
2. **Edge functions.** `supabase functions deploy creator-promo-redeem`
   (gmail canonicalisation), `promo-expiry` and `promo-end-reconcile` (both now
   exclude live gift windows). Confirm `CREATOR_PROMO_RISK_SECRET` is set and at
   least 32 characters, or every redemption returns `risk_unavailable`.
3. **Issue the code.** Dry run first, then `--apply`:
   `node scripts/creator-promos.mjs issue --name "JSMCC" --code JSMCC --contact "@jsmcc" --mode gift --gift --starts-at 2026-10-01T00:00:00Z --limit 1000 --expires 2026-12-31T00:00:00Z --activate`
4. **OTA the client** so redeemers see "Your free month is saved" instead of a
   bare end date six weeks out. Follow `docs/deploy/ota-safety.md` —
   `npm run test:release`, `npm run ota:prepare`, `npm run ota:publish`; never a
   bare `eas update`. Confirm first that the live production OTA on runtime
   2.2.6 actually carries the creator-offer screen: it was published as a
   narrow fix-only group on 18 September, and the served manifest is the only
   ground truth.
5. **Test one real redemption** on a release device before the creator posts,
   and check `node scripts/creator-promos.mjs report --apply` shows it under
   `offer_windows_scheduled`, not `offer_windows_active`.

Steps 1–3 deliver the promise on their own: a claim made after them is banked
correctly whatever the client shows. Step 4 only changes what the claimer reads.

## Offer modes

Every code has one `offer_mode`, fixed once anyone has claimed it.

| | `renewing_trial` (CLI default) | `gift` (JSMCC) |
| --- | --- | --- |
| What the user gets | 1 month of Pro free, then the store price per month/year unless cancelled | 1 month of Pro free, then nothing; never charges |
| Who bills | Apple / Google (introductory offer or offer code) | Nobody; server-owned window on the profile |
| iPhone | App Store offer-code redemption page, code prefilled | App Store offer with **auto-renew disabled**, code prefilled |
| Android | Play subscription option with a 1-month free phase, native checkout | Server gift, no checkout |
| Web / other | Not available | Server gift |
| Claimable before 1 Oct 2026 | No — the store starts the month on redemption | **Yes** — the month is banked and starts on the code's start date |
| Proof of redemption | RevenueCat webhook: free, one-month receipt on the verified product against this account's pending claim. App Store receipts must also carry the offer (`offer_code` = offer reference name or custom code). Play receipts carry **no** offer id (see below) | Immediate server grant (gift) or the same webhook (App Store) |
| Conversion reporting | `creator_trial_report` (cancelled / converted / expired) | `creator_promo_report` only |

Rules shared by both modes:

- **No overlap with the all-Pro promotion**: every creator code's window starts
  no earlier than **1 October 2026 at 00:00 UTC**. The table constraint, issuance
  RPC and operator CLI all enforce the same boundary.
  - A **store delivery** (`app_store`, `play_store`) cannot be redeemed before
    then at all: Apple and Google start the free month the instant the code is
    accepted, so it would drain away while Stash is already free for everyone.
    It returns `not_started` with the start date, creates no claim, reserves no
    seat and opens no checkout. Users retry on or after 1 October.
  - A **gift** can be claimed from today. It is a server-owned window, not a
    store purchase, so the claim is recorded now and `starts_at` is set to the
    later of the code's start date, the end of the claimer's current free access
    and now. During the all-Pro promotion every profile's period end is
    2026-10-01, so a claim made today reads `1 Oct 2026 → 1 Nov 2026`.
- **The delivery is decided by the code, not the caller's phone.** Clients send
  their own platform (`lib/creatorPromo.ts` `platformDelivery()`: iOS
  `app_store`, Android `play_store`, web `gift`).
  `creator_promo_effective_delivery()` rewrites that to `gift` for a
  `gift_enabled` gift-mode code unless the code has its own verified Apple
  no-renew offer, so a gift works identically on every platform. Both
  `redeem_creator_promo_screened` and `redeem_creator_promo_unchecked` apply the
  same helper — if they disagreed, an iPhone re-entering its own gift code would
  be told the offer belongs to another claim.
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
   option whose free phase is not exactly one month. **Tag the offer
   `rc-ignore-offer`.** RevenueCat's `purchasePackage` buys the product's
   default option, which is the longest free trial among untagged offers. An
   untagged one-month offer would then be what every paywall buyer gets, and
   the paywall would advertise it. The creator flow buys the offer by id, so
   the tag does not affect it. The Play student offer (`student-annual`) needs
   the same tag, for the same reason.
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
   run, then `--apply`. Keep `--starts-at 2026-10-01T00:00:00Z` (it is also the
   default); the CLI and database reject an earlier start. JSMCC is a **gift**,
   so steps 1–3 of this checklist — the App Store and Play offers — do not apply
   to it. Nothing in this step depends on the stores.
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

JSMCC is a gift, so it needs no store flags at all:

```sh
node scripts/creator-promos.mjs issue \
  --name "JSMCC" --code JSMCC --contact "@jsmcc" \
  --mode gift --gift \
  --starts-at 2026-10-01T00:00:00Z \
  --limit 1000 --expires 2026-12-31T00:00:00Z --activate
```

A store-billed code instead needs a verified offer on at least one store:

```sh
node scripts/creator-promos.mjs issue \
  --name "Other creator" --code OTHERCODE --contact "@handle" \
  --apple-code OTHERCODE --apple-offer CREATOR1M --apple-product YOUR_REAL_PRO_PRODUCT_ID \
  --apple-trial-verified \
  --play-product YOUR_REAL_PRO_PRODUCT_ID --play-option YOUR_OPTION_ID --play-offer YOUR_OFFER_ID \
  --play-trial-verified \
  --starts-at 2026-10-01T00:00:00Z \
  --limit 1000 --expires 2026-12-31T00:00:00Z --activate
```

Both print a dry run. Add `--apply` to execute. `--apple-trial-verified` /
`--play-trial-verified` mean an operator actually redeemed the store offer and
saw "1 month free, then <price>"; they do not configure the stores. Omit
`--activate` to prepare a draft, or leave out one store's flags to launch on
the other first. The command prints a creator handoff draft.

**A gift code's terms freeze on the first claim.** `lock_claimed_creator_terms`
allows only `status`, `starts_at`, `expires_at` and `redemption_limit` to change
afterwards, so JSMCC can never be upgraded to an App Store no-renew offer once
anyone has entered it. If a store-backed JSMCC is ever wanted, create the ASC
offer first and issue the code with `--no-renew-verified` from the start.

```sh
node scripts/creator-promos.mjs activate --code JSMCC --apply
node scripts/creator-promos.mjs report --apply
node scripts/creator-promos.mjs pause --code JSMCC --apply
```

The CLI spells the default mode `--mode trial`; `renewing_trial` is the value
stored in the database, not a flag value.

Gift codes: `--mode gift --gift` enables the server gift, which is served on
**every** platform — iPhone included — because the redemption resolves the
delivery from the code rather than the caller's phone. Add
`--apple-code … --apple-offer … --apple-product … --no-renew-verified` only if
you want iPhone users to go through an App Store offer with auto-renewal
disabled instead.

To stop distribution, pause the Stash code **and** deactivate the code in App
Store Connect / Google Play: the database cannot stop a direct store redemption
URL. Pausing stops new in-app claims and leaves granted access intact; late
valid store confirmations are still recorded. Do not rename or reconfigure a
distributed code: terms are frozen once claimed, so create a new code instead.

## Creator handoff

> Your Stash code is **JSMCC**. It can be entered now, and the free month starts
> on **1 October 2026**. Your audience enters it in the **Creator code** field
> while signing up. Eligible new users get **one month of Stash Pro free**, with
> no automatic charge. It is for people in their first 30 days with Stash, which
> is everyone who joins from your post. It works on iPhone, Android and the web:
> the month is granted in the app, with no store step and no card. The code is
> valid until [date], subject to availability. Please test it before your post
> goes live.

Generate this from the CLI rather than editing it by hand —
`node scripts/creator-promos.mjs issue …` prints the draft for the code's actual
configuration, so it can never promise a platform or a date the code does not
serve.

Share the normal app download link plus the code and where to type it. Sharing
the App Store redemption URL directly bypasses Stash attribution. No deferred
install attribution is promised. This implementation does not send outreach or
set up creator commissions, payouts or a public creator dashboard.

## Trial length (`trial_days`) — card-backed trials shorter than a month

A renewing (store-billed) trial is one calendar month by default. `creator_promo_codes.trial_days`
(migration `20261007235900_creator_trial_days`, applied by the name `creator_trial_days`) gives one
code its own length, first used by **QUIET = 7 days**. NULL keeps the month, so JSMCC and every code
issued before it are unchanged. It is the card-backed counterpart of `gift_days` (which is a server
gift that never charges).

- **What the user does:** types the code in the Creator code field (onboarding account step, or
  Profile → Creator offer), taps **Start your free trial**, and Apple's redeem page opens with the
  code filled. They need a payment method on their Apple ID. At day 7 Apple charges the normal price
  unless they cancel at least 24 hours before. The card says "7 days free, then £6.99 per month…"
  before the App Store opens, and refuses to start if the store's live terms differ.
- **iPhone only.** The database refuses `trial_days` together with a verified Play trial, because
  the app only starts one-month Play phases. Android users get "not available on your device yet".
- **Receipt check:** `confirm_creator_store_promo` accepts a receipt of `trial_days` ± 2 hours for
  that code (a month code still needs 28–31 days). The webhook helper only drops receipts shorter
  than about a day or longer than a month and leaves the exact window to the database.
- **Needs an App Store Connect offer first:** FREE, the same length (3 days or 1 week), on the
  monthly product, new subscribers, with ONE custom code. An operator must redeem it once and see
  "7 days free, then <price>" before `--apple-trial-verified` is passed.
- **Issue it:** `node scripts/creator-promos.mjs issue --name "Quiet" --code QUIET --trial-days 7
  --apple-code QUIET --apple-offer "QUIET 7 day free trial" --apple-product stash_ai_pro_monthly
  --apple-trial-verified --apply` creates a DRAFT; `activate --code QUIET --apply` opens it. Only 3
  and 7 are accepted (14 needs its own wording).
- **The same custom code can also be shared as a link** (`store-code`, below). The link path is
  attributed by the store ledger only; the in-app path is attributed by both.
- **Roll out in this order:** apply the migration → deploy `revenuecat-webhook` → OTA the app →
  `activate`. An installed app that has not received the OTA would show a 7-day code as "a free
  month", so do not activate before the OTA is live.

## Store offer codes (from 8 Oct)

A separate, simpler track from the in-app codes above. The creator shares an
App Store link and the offer is redeemed in the App Store. The app is never
involved, so the attribution warning above does not apply: these codes are
attributed from RevenueCat's store event instead. They use their own ledger
(migration `20260928224832_creator_store_codes`, applied by the name
`creator_store_codes`). None of the in-app tables are touched.

1. **Owner, in App Store Connect:** create one offer per creator on the
   subscription, with ONE custom code (e.g. `SARA`). Claude cannot create ASC offers.
2. **Register it** (dry run first, then `--apply`):
   `node scripts/creator-promos.mjs store-code --creator "Sara" --code SARA --offer-ref "<ASC offer reference name>" --apply`
   or via MCP: `select public.register_creator_store_code('Sara', 'SARA', '<reference>');`
   It reuses the oldest creator partner with that name (case-insensitive) or
   creates one. It refuses a code or reference that already belongs to someone
   else. Re-running it for the same creator is safe, and is how `--offer-ref`
   gets added later.
3. **Links for the creator:**
   - Redeem: `https://apps.apple.com/redeem?ctx=offercodes&id=6760971684&code=SARA`
   - Download counts: `https://apps.apple.com/app/apple-store/id6760971684?pt=<provider token>&ct=<creator>&mt=8`.
     Downloads show in App Store Connect → App Analytics → Campaigns. Apple
     only counts users who opted in to sharing analytics, so this undercounts.

**Reading the numbers:** run `node scripts/creator-promos.mjs store-report --apply`
(or `select * from public.creator_store_code_report;`). You get one row per
code, counting PRODUCTION subscriptions only:
- `redemptions`: subscriptions whose first offer-code event matched the code
  or its reference.
- `paid`: subscriptions with a charge above zero. A discounted first month
  counts.
- `renewed`: subscriptions with a paid RENEWAL.
- `cancelled`: subscriptions where the user turned off auto-renew
  (CANCELLATION with reason UNSUBSCRIBE).
- `expired`: subscriptions that reached EXPIRATION.

The webhook records every event that carries an offer code, plus every later
event of the same subscription. Sandbox rows are stored but never counted.

**First-redemption check:** we do not yet know whether Apple reports the custom
code or the offer's reference name. After the first real redemption, run
`select * from public.store_offer_codes_unmatched;`.
- If the creator's reference name shows up there, re-run `store-code` with
  `--offer-ref` set to that exact value. Its history then moves into the report.
- If nothing shows up and the report's `redemptions` went up, the code matched
  directly.

Other offer codes land in this view too (STAYWITHSTASH, the in-app trial
offers, Play promotion codes). That is expected.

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
