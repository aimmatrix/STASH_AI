# Promo end (1 Oct 2026): re-gating check and the £3.99 first-month offer

Built 28 Sep 2026. Steps 1 (App Store Connect offer code) and 2 (RevenueCat metadata) are DONE, so the offer goes live on 1 Oct 00:00 UTC for every build that has the update. The remaining numbered steps are yours, in this order.
Design canvas: https://claude.ai/artifact/5LQpCXwDoVKk41kS93iF9C

## 0. What is already true (verified 28 Sep, read-only)

**Gating comes back on its own. Nothing needs to run for the promo to end.**

| Layer | At 00:00 UTC 1 Oct | Risk |
|---|---|---|
| Client (`lib/serverGrant.ts`, `lib/subscription.ts`): 2.2.6 and 2.3.0 both honour the period end | Promo users read as not-Pro on the next foreground | none |
| Edge Pro gates (gemini-proxy PRO_ACTIONS, scans, Solon, whisper-stt, tts-stream, analyze-bank-statement) | `profileEntitlementActive` needs `is_pro`, an OK status **and** a period end in the future. The RevenueCat fallback only grants on a real entitlement and fails closed | none |
| Atlas 5/day (`consume_atlas_message`) and C8 caps (`consume_free_action`) | Skip the cap on `is_pro` alone, so they stay open until `promo-end-reconcile` flips the row: about 00:05–01:05 for 266 users | low |
| Signup trigger `promo_grant_on_signup` | Guard is `now() < 2026-10-01 00:00+00`, so it does nothing from 00:00 | none |
| Atlas prompt promo line | Gated on the server clock, so it disappears | none |

- **Live cron (checked):**
  - `promo-end-reconcile-aug2026` runs `5-55/10 0-3 1 10 *`: 24 batches of 40 on 1 Oct. It checks RevenueCat and restores each user's pre-promo snapshot.
  - `promo-cleanup-aug2026` runs `0 4 2 10 *`.
  - `reconcile-stale-pro` runs nightly at 03:00 as the fallback.
- **Live Pro today:** 284 profiles, all with a snapshot.
  - 266 go free.
  - 12 are restored to a past period end, so client and edge already treat them as free.
  - 1 annual payer keeps Pro.
  - 1 referral holder keeps Pro to 15 Oct.
  - JSMCC has 0 redemptions, so no creator month is banked.
- **Live function sources match origin/main:** promo-end-reconcile, gemini-proxy, `_shared/auth.ts`, winback-monthly and creator-promo-redeem.

## 1. App Store Connect: offer code — DONE (28 Sep, via Chrome, owner-requested)

- **Offer:** "Stay with Stash - first month 3.99" on `stash_ai_pro_monthly` (6760988673).
  - Pay as you go, first month, auto-renews at the normal price.
  - For New and Expired subscribers, in 175 countries.
  - Offer page: `.../subscriptions/6760988673/pricing/offer-codes/ac4a4fdf-c2ae-4a64-8b38-9c2148a5d9bd`.
- **Custom code `STAYWITHSTASH`:** limit 1,000, expires 31 Oct 2026, created 28 Sep. The redemption link is:
  `https://apps.apple.com/redeem?ctx=offercodes&id=6760971684&code=STAYWITHSTASH`
- **Apple's automatic prices** (not hand-edited):
  - GBP £3.99; USD $3.99 in the US and 85 other USD countries, but **$4.99 in 22**; EUR €4.99 (Montenegro €3.99); CAD $4.99; AUD $5.99.
  - CHF 3.00; TRY ₺199.99; AED 14.99; SAR 17.99; INR ₹399; PKR Rs 1,100; NGN ₦6,900.
- **ASC says "Introductory Offers: Yes, eligible customers can get both".** So someone who redeems the code may also get the 7-day free trial first. Test with a sandbox code before promising "trial then £3.99" to new users.

## 2. RevenueCat: offer switched on — DONE (28 Sep, owner via ChatGPT; verified by Claude)

The `default` offering (ofrng9e027ce4d5) Metadata was `{}` and now holds exactly this. I re-read it on 28 Sep and it parses, with 11 currencies and no USD:

```json
{
  "promo_offer": {
    "code": "STAYWITHSTASH",
    "ends_at": "2026-10-15T23:59:59+01:00",
    "prices": {
      "GBP": "£3.99", "EUR": "€4.99", "CAD": "$4.99", "AUD": "$5.99", "CHF": "CHF 3.00",
      "TRY": "₺199.99", "AED": "AED 14.99", "SAR": "SAR 17.99", "INR": "₹399.00",
      "PKR": "Rs 1,100.00", "NGN": "₦6,900.00"
    }
  }
}
```

- **Why USD is left out:** 22 USD storefronts pay $4.99, not $3.99. A USD line would show some people a lower price than Apple charges. USD users keep today's paywall. EUR is listed at €4.99: Montenegro, the one euro exception, pays less than that, never more.
- **Nothing shows before 1 Oct** whatever the metadata says. Deleting the `promo_offer` key switches the offer off in every build.
- **With the Q4 test running:** the app always reads the offering whose identifier is `default`, even when the yearly vs `monthly_only` experiment in `docs/strategy/path-to-5k-mrr-2026-q4.md` serves arm B. Don't copy the key onto `monthly_only`.

## 3. The app update (you; your call when to publish)

What it contains (landed on main):

- **When it shows:** only from 1 Oct 00:00 UTC to the offer's `ends_at`. The countdown banner before then is unchanged.
- **Home offer card, 1–15 Oct:**
  - An amber price badge ("£3.99 / First month"), "We don't want to see you go", and "Then £6.99 a month. Offer ends 15 October."
  - A chevron, plus a small dismiss button that has its own "closed" memory.
  - Tapping the card opens the offer screen.
- **Offer screen** (`app/promo-offer.tsx`, a slide-up modal):
  - "YOUR OFFER · ENDS 15 OCTOBER" and "We don't want to see you go".
  - "Your free Pro has ended, and everything you set up is still here."
  - A price card: **£3.99** first month with ~~£6.99~~ struck through, and "Then £6.99 a month. Cancel any time."
  - Three things you keep, then one green button, **Keep Pro for £3.99**, which opens the App Store with the code filled in.
  - Small print "Renews at £6.99 a month until you cancel", then "Not now".
  - It re-checks the offer and the account itself:
    - offer switched off → it closes and the normal paywall opens;
    - a subscriber or comped account → it just closes.
- **Paywall:** a quiet row above the plans, "Your offer: first month £3.99 / Then £6.99 a month. Offer ends 15 October." It goes straight to the App Store, because the paywall is already a buying moment.
- **Who sees it:** iOS accounts created before 1 Oct with no real subscription, no open-ended comp and no other running grant. The offer is also hidden when RevenueCat can't be read, or when the monthly package isn't `stash_ai_pro_monthly`.
- **Returning from the App Store:** the app re-reads RevenueCat once and tells the app the subscription changed, so the card hides itself.
- **Events (`pro_paywall`):**
  - `promo_offer_shown {surface: screen|paywall}`
  - `promo_offer_redeem_tapped`
  - `promo_offer_returned {entitled}`
  - `promo_offer_dismissed`
  - plus `has_offer` on the banner events.
- **Strings:** all new strings are translated into all 7 languages.

**Reach:** the update only reaches iOS 2.3.0. People still on 2.2.6 see the old banner, which opens the paywall at £6.99 with a 7-day trial. The email in step 4 reaches everyone, because redemption happens in the App Store, not the app.

**Publishing:** see the OTA section at the bottom, which covers which candidate to publish (the logging pass has one too). The RevenueCat metadata from step 2 can go live any time before 1 Oct: nothing shows until then.

## 4. The offer email (you: deploy, dry run, decide on the cap, send on or after 4 Oct)

New `adhoc-email` campaign `pro_offer`. Onboarded accounts created before 1 Oct that are not Pro now; payers, comped accounts and running grants are excluded. It is not filtered by platform: Stash is not on Play, so this should be iOS-only in practice. The campaign refuses to run until the code secret is set.

```bash
supabase secrets set PROMO_OFFER_CODE=STAYWITHSTASH
```

```bash
supabase functions deploy adhoc-email --use-api
```

Dry run, then a preview to your own inbox:
```sql
select net.http_post(
  url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/adhoc-email',
  headers := jsonb_build_object('Content-Type','application/json','Authorization', public.cron_bearer('adhoc-email')),
  body := '{"campaign":"pro_offer","dry_run":true}'::jsonb,
  timeout_milliseconds := 60000);
-- then: select status_code, content from net._http_response order by id desc limit 1;
-- preview: body '{"campaign":"pro_offer","only_user_id":"73d332d3-fa1c-4d4a-a58a-245857dde35a"}'
```

**Decision needed: the 30-day campaign cap.** The retention plan's D1 rule (27 Sep) blocks any second campaign within 30 days, and `pro_ending` went out on 27 Sep, so the dry run will report almost everyone as capped.

- **A (recommended):** make this one campaign exempt from the 30-day rule while keeping the 7-day rule, and send on 4 Oct. It is the only email this year with a concrete reason to act.
  - How: in `supabase/functions/_shared/emailPolicy.ts`, have `isCampaignTouch` return false for `adhoc:pro_offer:2026-10`, then redeploy.
- **B:** don't send. Rely on the banner, the paywall row and the 30 Sep push.

Then send with `{"campaign":"pro_offer","limit":80}` and re-fire until nothing is left. Already-sent recipients are skipped.

## 5. Before 1 Oct: dry-run the promo-end reconcile (you, 2 minutes)

```sql
select net.http_post(
  url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/promo-end-reconcile',
  headers := jsonb_build_object('Content-Type','application/json','Authorization', public.cron_bearer('promo-end-reconcile')),
  body := '{"dry_run": true, "limit": 100}'::jsonb,
  timeout_milliseconds := 120000) as request_id;
-- ~60 s later: select status_code, content from net._http_response where id = <request_id>;
```

- **What to expect:** `rc_unknown_retry` is 0, and `kept_rc_active` roughly matches the RevenueCat payer count (5 active subscriptions).
- **Scope:** it checks the first 100 of the 280 candidates and marks nothing.

## 6. Decisions only you can make

1. **New users (design canvas, board "New users"):** Apple allows one introductory offer per plan, so "7 days free, then £3.99, then £6.99" cannot be one purchase.
   - **A, recommended:** keep the live 7-day free trial.
   - **B:** replace it with a £3.99 first month and no trial.
   - A chained version (trial, then a promotional offer applied to the next renewal) is possible only with a sandbox test first. I did not build it.
2. **3-day vs 7-day trial A/B test: recommend not now.**
   - The 7-day trial has been live on monthly and yearly since 5 Sep.
   - RevenueCat's paywall experiment (prexp01673ed922) has enrolled 100% of new customers for 114 days and still can't call a winner (2.86% vs 1.87%).
   - At about 1 sign-up a week, a second split would take many months to read.
   - A trial-length test also needs a duplicate product (a new ASC product and review), because the trial is part of the product.
   - Revisit when installs are over about 100 a week.
3. **4aae4873 (dormant, not internal)** is Pro forever from an old open-ended comp: `is_pro=true`, `inactive`, no period end. The edge treats them as free, but client and SQL gates say Pro. To end it:
   `update profiles set is_pro=false where id::text like '4aae4873%' and subscription_current_period_end is null and subscription_status='inactive';`
   647b28e0 and 6d0600bd (internal) are the same shape. Confirm they are intended.
4. **Demo account 73d332d3 (Alex, marketing screenshots):**
   - Unless RevenueCat shows it active, the reconcile restores it to `is_pro=true` with a period end of 2026-08-07.
   - `reconcile-stale-pro` skips owner emails, so it stays half-Pro: no edge Pro features, but unlimited Atlas.
   - To keep it fully Pro for marketing, comp it on purpose after 1 Oct 04:00 (open-ended: `subscription_current_period_end = null`, `is_pro = true`).
5. **App Store Server Notifications are not configured.** ASC has no production or sandbox URL, and RevenueCat reports "No notifications received". Renewals and cancellations then reach RevenueCat late.
   - Fix: paste RevenueCat's Apple notification URL (RevenueCat, then the iOS app, then App Store Server Notifications) into App Store Connect, then App Information, then App Store Server Notifications, for both Production and Sandbox.
   - RevenueCat also flags its App Store Connect API key as "Credentials need attention", and the vendor number is empty.
6. **Optional hardening:** make `consume_atlas_message` and `consume_free_action` also require a future period end, which closes the roughly one-hour window: `COALESCE(is_pro,false) AND (subscription_current_period_end IS NULL OR subscription_current_period_end > v_now)`. Not needed for the promo end; pull the live definitions first.
7. **Not verified tonight:** the current RevenueCat offering `default` contains `student_monthly` (£3.99) and `student_annual` (£19.99), both approved and purchasable. Check on a non-Pro device that the paywall filters them out while `student_pricing_settings.enabled = false`. If it doesn't, anyone can buy £3.99 a month forever.

## 7. After 1 Oct

```sql
select count(*) from profiles where referral_pro_until = '2026-10-01 00:00+00' and is_pro;  -- about 0 after ~01:30 UTC
select count(*) filter (where rc_active) kept, count(*) filter (where reverted_at is not null) reverted from promo_aug2026_snapshot;
```

- **Conversion read:**
  - PostHog: `promo_offer_redeem_tapped`, then `promo_offer_returned {entitled:true}`.
  - RevenueCat: new subscriptions carrying the offer code, 28 Sep to 31 Oct.
- **Rollback:** delete the RevenueCat metadata key (instant), and deactivate the offer code in ASC if needed.

## 8. Store facts found on 28 Sep (they correct older notes)

- **Monthly:** £6.99 / $6.99.
- **Yearly:** **£44.99** in the UK, $49.99 in the US.
- **Student monthly:** £3.99. **Student annual:** **£19.99**. Both approved.
- **Lifetime `stash_ai_pro_lifetime`:** Missing Metadata, not purchasable.
- **Only existing offer code:** `JSMCC14TRIAL` (14-day free trial) with **0** codes generated.
- **RevenueCat:** current offering is `default`. Overview: 5 active subscriptions, £32 MRR, 0 trials.

## OTA

- **Candidate:** `ota-nLyDgZ`, prepared (NOT published) on 28 Sep from main **ec661c9d** with `npm run ota:prepare -- --platform ios`. `test:release` passed 20/20 and the source maps are on Sentry.
- **What's in it:** everything in the earlier candidates, which are the logging pass (10061eb9), the retention work and the Q4 monetisation (7cac0864), plus the promo-end offer card, offer screen and paywall row.
- **Supersedes:** `ota-x9NyzZ` (f87cdd82, older offer banner, no screen), `ota-wY9ikJ`, `ota-yu2LuF` and `ota-ThSmzt`. Publish only this one.
- **Not in it:** later commits on main, such as d6c53550 (friend requests from Home). To ship those in the same release, re-prepare from an up-to-date main checkout and publish that candidate instead.
- **Runtime 2.3.0 only.** Nothing in `package.json`, `app.json`, `eas.json`, plugins or native code has changed since build 140 (097f23a2).
- **Before publishing, check on a release build:**
  - cold launch;
  - sign-in;
  - the paywall shows monthly and yearly with "Start 7-Day Free Trial";
  - the dashboard is normal.
- **Publish** from this worktree, because the receipt is tied to its checkout:

```bash
cd /Users/ammad/Downloads/Projects/STASH_AI-promo-offer
npm run ota:publish -- '/Users/ammad/Downloads/Projects/STASH_AI-promo-offer/dist/ota-nLyDgZ' '<release message>'
```
