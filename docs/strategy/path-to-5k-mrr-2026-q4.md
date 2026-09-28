# Path to £5K MRR by 31 December 2026

Set 2026-09-28, decisions updated the same night. Target: **£5,000 MRR in RevenueCat on 31 Dec 2026**. Overshoot to £10K welcome. 1,000 registered users is a floor, not the goal. Apple keeps 15% (Small Business Program), so £5K MRR ≈ £4,250 cash per month.

## 1. The physics

MRR = active payers × ARPU. Nothing else.

| ARPU per payer | Payers for £5K | Installs at 2% paid | at 4% | at 8% (top decile) |
|---|---|---|---|---|
| £6.99 (monthly-first) | 715 | 36K | 18K | 9K |
| £5.50 (realistic blend) | 910 | 45K | 23K | 11K |
| £3.75 (yearly-default, £44.99/yr) | 1,335 | 67K | 33K | 17K |

Lineup (owner decision 2026-09-28): **monthly £6.99, yearly £44.99 (US $49.99), and the student plans** (student yearly £19.99, student monthly £3.99; UK prices read from App Store Connect 2026-09-28). Family plan removed. Lifetime was never approved by Apple and is switched off. Monthly and yearly carry a 7-day free trial that takes a card up front. The paywall defaults to yearly. Finance apps convert install→paid at 2–4% (7-day trial, soft paywall); 8% is top decile.

**So £5K by 31 Dec means roughly 20–30K installs in Q4 through a 3–4% funnel, or ~11K installs through a top-decile one.** 1,000 users cannot get there at any conversion rate. The plan is therefore an acquisition plan at 10x the scale we have been operating, with conversion work to keep the installs-needed number small.

Baseline 28 Sep: £32 MRR, 8 payers, ~267 users, sign-ups ~1/week, 0 trials, 0 real typed purchases in September. 258 promo-Pro users lose Pro on 1 Oct. Nothing about conversion is known yet: the promo made every user Pro, so the first real trial→paid rate arrives in the second week of October.

## 2. Monthly checkpoints (working backwards, ×3–4 per month)

| Date | MRR | Payers (£5.50) | Installs that month at 3.5% | Cumulative installs |
|---|---|---|---|---|
| 31 Oct | £400 | ~70 | ~1,900 | ~2,000 |
| 30 Nov | £1,600 | ~290 | ~6,300 | ~8,300 |
| 31 Dec | £5,000 | ~910 | ~17,700 | ~26,000 |

Two things make December the biggest month rather than the hardest. First, compounding: whatever channel is found in October runs at full scale for all of December. Second, budgeting apps have their best week of the year from 26 Dec to 7 Jan (new phones, New Year resolutions). The plan should be built so the machine is fully running by 20 Dec.

Churn is ignored above. Finance apps lose ~8–12% of monthly payers a month; at 900 payers that is ~90 replacements a month, which the December install volume covers.

## 3. The three levers and what moves each

### Installs (the lever that decides this)
Sequence decided 2026-09-28:
1. **Week 1 (1–7 Oct): organic only, learn.** The owner's own videos plus creator videos (JSMCC from 1 Oct). Every link carries a source. The only question this week: which videos drive installs and trials, not views.
2. **Week 2 (from 8 Oct): paid on what worked.** Spark Ads (TikTok / Instagram boost) on the best one or two videos from week 1, and Apple Search Ads on category terms at the same time, so the two channels can be compared on cost per trial. Start small (£10–20/day each) and scale only what beats ~£15 per paying user.
3. **ASO**: the store listing must make the promise the winning video makes. Screenshots and subtitle go in the next native release.
4. **Referral** is a multiplier on the above, not a channel. Since 2026-09-28 a referred friend gets the 7-day store free trial (card up front, nothing charged until it ends), not free Pro. The referrer still earns Pro days when the friend logs their first expense.

Attribution: Apple Search Ads installs, trials and revenue are credited in RevenueCat once the app sends the AdServices token (added on branch feat/q4-monetisation, ships with the next OTA) and the Apple Search Ads integration is switched on in RevenueCat. Creator and video installs are read from the source on each link.

### Conversion (install → trial → paid)
The launch review found logging spending is the only thing that retains anyone, and 12 of 266 users ever typed a purchase. Someone who never logs never hits a paywall worth paying for. So conversion work is activation work:
1. Ship the balance check-in and the "one action until checked in" home (built, OTA prepared, see `docs/deploy/retention-plan-2026-09-28.md`).
2. Measure the funnel as one line: install → account → first check-in/log → aha gate seen → trial start → paid. One PostHog dashboard, no others.
3. From 12 Oct, one conversion experiment a week, chosen by the biggest drop in that line. No feature work that is not the top drop.

### ARPU
1. **Paywall test: yearly vs monthly-only.** Arm A is the `default` offering (monthly, yearly, student), yearly preselected. Arm B is a `monthly_only` offering (monthly and student monthly), which makes monthly the only regular plan. It works on every app build with no code change, because the app always preselects yearly when yearly exists and monthly otherwise. Decide on 31 Oct by MRR per install, not by conversion rate. See §8 for the setup steps.
2. The yearly button now leads with "Start 7-Day Free Trial" for trial-eligible users; it used to say "Get Annual — Best Value" and hide the trial on the default plan.
3. Student plans stay off the default, as decided 5 Sep.

## 4. What is already built and waiting (fire before 1 Oct 09:30 UTC)
Per `docs/deploy/retention-plan-2026-09-28.md`: site, lifecycle 3.3, winback-monthly, and the check-in OTA (`ota:publish` from `../STASH_AI-retention/dist/ota-ThSmzt`). The promo-expiry emails (pro_ending, finish_setup_pro) are on main at 02ccec7b. Creator promo code system is live behind the 1 Oct DB gate.

## 5. Decisions
Made 2026-09-28: organic week 1, paid (Spark Ads + Apple Search Ads) from week 2; yearly-vs-monthly paywall test; lineup = monthly, yearly, student; family removed; referral = card-backed 7-day trial.

Also decided 2026-09-28 (owner, the recommended options):
1. **Creator code JSMCC: card-backed for new creators from week 2.** Creators already told "one month free" keep JSMCC as it is (no-card gift month, server grant from 1 Oct). New creators from 8 Oct get an App Store custom offer code (one month free on monthly, card up front) and share the store redeem link, the same shape as STAYWITHSTASH. No app change: the store handles redemption. See §8 step 8.
2. **Student trials: yes.** Student yearly and student monthly get the same 7-day free trial as monthly and yearly, so a referred student who picks a student plan is not charged on day one. See §8 step 5.

## 6. Cadence
- Monday: RevenueCat MRR, payers, trial starts, installs by source, the funnel line. One number per stage, in `/weekly`.
- One acquisition experiment and one conversion experiment per week. Kill anything that does not move its lever in two weeks.
- 12 Oct: first re-forecast with the measured trial→paid rate. 31 Oct: paid-spend decision at scale. 30 Nov: December machine locked; no new features after this.

## 7. What we are not doing
No features that do not move installs, conversion, or ARPU. No new email campaigns beyond the cap. No bank linking work. No B2B or custody pivots. No native releases except the one that carries ASO assets and the first-session cut.

## 8. Owner checklist for 29–30 Sep (what could not be done overnight)
Done overnight (2026-09-28): App Store Connect checked (monthly, yearly, student yearly and student monthly are all Approved; nothing waits on Apple). RevenueCat: the family offering and its hosted paywall are inactive, the lifetime offering is inactive, so every app build now shows monthly + yearly (+ student when eligible). Code on branch feat/q4-monetisation.

The automated safety check stopped me changing RevenueCat pricing configuration unattended, so these need the owner (about 10 minutes):
1. ~~Stop the legacy experiment~~ **DONE 2026-09-28:** "Paywall redesign — dark/emerald vs current" stopped without a winner (Completed); its customers return to `default`.
2. ~~Create `monthly_only`~~ **DONE 2026-09-28** (ofrng128c305430): Monthly `$rc_monthly` (App Store `stash_ai_pro_monthly`, Play `stash_ai_pro_monthly:monthly`, Test Store `monthly`) + custom `student_monthly` (App Store `stash_ai_pro_student_monthly`). No metadata, no hosted paywall (the app has used its own paywall since 7 Sep).
3. ~~Start the experiment~~ **RUNNING since 2026-09-28:** "Yearly vs monthly-only (Q4)" (expb3c1743cdc, type Subscription duration), A = `default`, B = `monthly_only`, 100% of new customers, All customers audience. Decide 31 Oct by MRR per install.
4. ~~RevenueCat → Integrations → Apple Search Ads~~ **Basic integration DONE 2026-09-28** (Active; the app sends the AdServices token from the next OTA). Still yours before week 2: the **Advanced integration → Sign in with Apple** on that page, for campaign and keyword data.
5. ~~Student intro offers~~ **DONE 2026-09-28:** Student Annual and Student Monthly each have a 1-week free trial in 175 countries (incl. UK), from 28 Sep, no end date (checked through ASC /iris).
6. ~~Prod database~~ **DONE 2026-09-28 ~11:08 UTC:** referral migration live as `20260928110754_referral_referee_card_trial` (`redeem_referral` now returns `linked`, grants no Pro); cron `family-pro-reconcile` unscheduled; edge function deleted (0 accounts ever had family Pro). Until the OTA below is out, a referred friend on the served build sees no modal (it only knows `granted`). That makes no difference before 1 Oct, when everyone is Pro.
7. **OTA:** candidate `ota-nLyDgZ` is prepared (not published) from main ec661c9d. It holds the logging pass plus the referral invitation, the yearly trial button, Search Ads attribution and the promo-end £3.99 offer card and offer screen (live from 1 Oct). It supersedes `ota-x9NyzZ` and `ota-wY9ikJ`; do not publish those. Later commits on main (e.g. d6c53550, friend requests from Home) are NOT in it: if you want them in the same release, re-run `npm run ota:prepare -- --platform ios` from an up-to-date main checkout and publish that instead. Runtime 2.3.0 only. After the release-build device check (cold launch, sign-in, paywall shows monthly + yearly with "Start 7-Day Free Trial"), publish from `../STASH_AI-promo-offer`:
   `npm run ota:publish -- '/Users/ammad/Downloads/Projects/STASH_AI-promo-offer/dist/ota-nLyDgZ' '<release message>'`
8. **By 8 Oct, App Store Connect → Stash AI Pro Monthly → Offer Codes → custom code for new creators:** free trial, 1 month, new subscribers, card up front. Give each new creator the redeem link `https://apps.apple.com/redeem?ctx=offercodes&id=6760971684&code=<CODE>` (decided card-backed, §5 item 1). Creators already told "one month free" keep JSMCC.
9. ~~STAYWITHSTASH~~ **DONE 2026-09-28:** custom code `STAYWITHSTASH` on the "Stay with Stash - first month 3.99" offer (active, limit 1,000, expires 2026-10-31). `default` offering metadata `promo_offer` live with 13 currencies (AED AUD CAD CHF EGP EUR GBP INR NGN PKR SAR TRY USD), all matching ASC. Known imprecision: prices are keyed by currency only, so the 22 USD storefronts billed $4.99 (e.g. Morocco, Nepal, Mauritius) and Montenegro (billed €3.99) are shown the $3.99 / €4.99 figure; Apple's redeem sheet shows the real price before purchase. No users with a known region are in those countries.
