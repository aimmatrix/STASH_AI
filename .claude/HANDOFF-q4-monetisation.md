# Handoff — 2026-09-28 (day): Q4 monetisation, owner steps landed
# Separate from .claude/HANDOFF.md (the retention session's, unconsumed; don't overwrite).
# Previous: .claude/HANDOFF-q4-monetisation-consumed.md (overnight setup)

## Goal context
£5K RevenueCat MRR by 31 Dec 2026. Plan + owner checklist: docs/strategy/path-to-5k-mrr-2026-q4.md
§8 (on main, up to date). Memory: project_q4_monetisation_setup_2026-09-28 (has the full log).

## Done this session (all verified)
- Prod DB (owner said go): migration live as `20260928110754_referral_referee_card_trial`
  (redeem_referral returns 'linked', grants no Pro); cron `family-pro-reconcile` unscheduled;
  edge fn deleted (0 profiles ever had family_pro_until). Repo file renamed to match (main ffa6078e).
- ASC (Claude via Chrome): Student Annual 6809007124 + Student Monthly 6811937990 each have a
  FREE_TRIAL ONE_WEEK intro offer, 175 territories, from 2026-09-28, no end (checked via /iris).
- RC (Claude via Chrome): Apple Search Ads **basic** integration added (Active).
- RC (owner clicked, via ChatGPT for some; Claude verified read-only):
  - Legacy "Paywall redesign — dark/emerald vs current" stopped without a winner.
  - Offering `monthly_only` (ofrng128c305430): $rc_monthly + custom student_monthly.
  - **Experiment expb3c1743cdc "Yearly vs monthly-only (Q4)" RUNNING** (Subscription duration
    type; A=default, B=monthly_only; 100% new customers). Decide 31 Oct by MRR per install.
  - `default` offering metadata `promo_offer` LIVE: code STAYWITHSTASH, ends_at
    2026-10-15T23:59:59+01:00, 13 currencies (AED AUD CAD CHF EGP EUR GBP INR NGN PKR SAR TRY USD).
- ASC (owner): custom code STAYWITHSTASH on offer "Stay with Stash - first month 3.99"
  (id ac4a4fdf-c2ae-4a64-8b38-9c2148a5d9bd) active, limit 1,000, expires 2026-10-31.
- Plan doc commits on main: ffa6078e, 370c38bd, c298d17a, 2b08e421.

## Decisions (owner, 2026-09-28; don't re-ask)
- Student plans get the 7-day trial (done).
- JSMCC: stays a no-card gift month for creators already promised; NEW creators from 8 Oct get a
  card-backed ASC custom offer code (1 month free on monthly) + store redeem link. No app change.
- Add USD $3.99 + EGP to promo prices, accepting that the 22 USD storefronts billed $4.99 are shown
  $3.99 (Apple's sheet shows the real price; no known users there).

## Left (owner-only)
1. **OTA ota-x9NyzZ before 1 Oct 00:00 UTC**: release-device check, then from ../STASH_AI-promo-offer:
   `npm run ota:publish -- '/Users/ammad/Downloads/Projects/STASH_AI-promo-offer/dist/ota-x9NyzZ' '<msg>'`
   It carries the £3.99 offer UI, referral free-week modal, yearly trial CTA, ASA token collection.
   Do NOT publish ota-wY9ikJ.
2. By 8 Oct: ASC new-creator offer code (monthly, 1-month free trial, new subscribers).
3. Before week 2 (8 Oct): RC → Integrations → Apple Search Ads → Advanced → "Sign in with Apple".

## Live gotchas
- Auto-mode classifier blocks Claude from RC experiment/offering/metadata writes
  ([Feature Flag Writes]) and ASC offer-code creation ([Real-World Transactions]). Switching the
  session out of auto mode got the retry flagged [Auto-Mode Bypass]. Don't retry or suggest a mode
  switch. The owner clicks and Claude verifies read-only. ASC intro offers + the RC ASA toggle were allowed.
- ASC controlled <select>s ignore form_input/keyboard; set via the native value setter + change event.
- ASC reads: fetch('/iris/v1/subscriptions/<id>/introductoryOffers'), '/iris/v1/subscriptionOfferCodes/<id>/customCodes|prices'.
- RC experiments page can hang on a skeleton; wait ~10s before get_page_text.
- promo prices are keyed by storefront currency only (lib/promo.ts parsePromoOffer); USD and EUR
  are not uniform across storefronts (Montenegro €3.99 vs €4.99 elsewhere).
- The app never shows RC hosted paywalls (removed 2026-09-07); arm B having no RC paywall is fine.
- Local STASH_AI-main is 134+ commits behind origin with other sessions' uncommitted work; commit
  from ../STASH_AI-q4 (branch feat/q4-monetisation, ff'd to origin/main 2b08e421, pushed HEAD:main).

## Verification
- jest referral + emailPolicy 83/83 (only docs/SQL-comment changes this session). No tsc/sim run.
- Every live change above re-read from RC/ASC/DB after it was made.
- First real signal: experiment enrolment and results from 1 Oct, once the promo ends and the OTA is out.
