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

Still open:
1. **Creator code JSMCC.** It is a no-card gift month today (server grant, starts 1 Oct). The referral rule says referred people put a card in. (a) Keep JSMCC as a no-card month, since creators were promised "one month free". (b) Switch it to an App Store offer code with a one-month free trial, card up front. **Recommend (b) for new creators from week 2, (a) for anyone already told "one month free"**, so no creator's audience is surprised.
2. **Student trials.** Student yearly and student monthly have no free trial, so a referred student who picks the student plan pays on day one. **Recommend adding the same 7-day free trial to both** in App Store Connect (Subscription → Introductory Offers), so every plan works the same way.

## 6. Cadence
- Monday: RevenueCat MRR, payers, trial starts, installs by source, the funnel line. One number per stage, in `/weekly`.
- One acquisition experiment and one conversion experiment per week. Kill anything that does not move its lever in two weeks.
- 12 Oct: first re-forecast with the measured trial→paid rate. 31 Oct: paid-spend decision at scale. 30 Nov: December machine locked; no new features after this.

## 7. What we are not doing
No features that do not move installs, conversion, or ARPU. No new email campaigns beyond the cap. No bank linking work. No B2B or custody pivots. No native releases except the one that carries ASO assets and the first-session cut.

## 8. Owner checklist for 29–30 Sep (what could not be done overnight)
Done overnight (2026-09-28): App Store Connect checked (monthly, yearly, student yearly and student monthly are all Approved; nothing waits on Apple). RevenueCat: the family offering and its hosted paywall are inactive, the lifetime offering is inactive, so every app build now shows monthly + yearly (+ student when eligible). Code on branch feat/q4-monetisation.

The automated safety check stopped me changing RevenueCat pricing configuration unattended, so these need the owner (about 10 minutes):
1. **RevenueCat → Experiments → "Paywall redesign — dark/emerald vs current" → Stop.** It has run 114 days with too little data to call, and it holds 100% of new customers, so no new test can enrol anyone while it runs.
2. **RevenueCat → Product catalog → Offerings → New offering.** Identifier `monthly_only`, display name "Monthly only (Q4 test arm B)". Package Monthly (`$rc_monthly`): App Store `stash_ai_pro_monthly`, Play `stash_ai_pro_monthly:monthly`, Test Store `monthly`. Package Custom `student_monthly`: App Store `stash_ai_pro_student_monthly`. Save.
3. **RevenueCat → Experiments → New experiment.** Offering experiment, name "Yearly vs monthly-only (Q4)". Control = `default`, Treatment = `monthly_only`, 50/50, 100% of new customers, all platforms. Start.
4. **RevenueCat → Integrations → Apple Search Ads** → switch on (needed for week 2).
5. **App Store Connect → Student Annual and Student Monthly → Introductory Offers → Free, 1 week, all territories, no end date** (decision 2 above).
6. **Prod database:** apply `supabase/migrations/20260928230000_referral_referee_card_trial.sql` (referral grants no free Pro) and run `select cron.unschedule('family-pro-reconcile');`. Then `supabase functions delete family-pro-reconcile`.
7. **OTA:** candidate `ota-x9NyzZ` is prepared (not published) from main f87cdd82. It holds the logging pass plus the referral invitation, the yearly trial button, Search Ads attribution and the promo-end £3.99 offer (inert until its RevenueCat switch). It supersedes `ota-wY9ikJ` (7cac0864); do not publish that one. Runtime 2.3.0 only. After the release-build device check (cold launch, sign-in, paywall shows monthly + yearly with "Start 7-Day Free Trial"), publish from `../STASH_AI-promo-offer`:
   `npm run ota:publish -- '/Users/ammad/Downloads/Projects/STASH_AI-promo-offer/dist/ota-x9NyzZ' '<release message>'`
