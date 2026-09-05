# Neo giveaway vs UGC: CAC, LTV and what is likely to happen

**Date:** 2026-09-05 · **Purpose:** decision doc for the mentor session · **Interactive version:** published as a Claude artifact (same numbers, sliders for every assumption).

## The answer first

1. **Neither channel pays for itself today.** An install is worth ~£1.28 in lifetime revenue at our 2.7% download→paid rate, £5.94 net per month and an assumed 8-month subscriber life. Max affordable CAC at 3:1 is ~£0.43. No UK fintech channel is that cheap.
2. **The giveaway is cheaper per install but cannot be repeated or measured.** ~£700 for ~400 entrants (base). It leans on a referral loop with 1 redemption in 273 users, and a MacBook attracts UK competition hunters who install, enter and leave.
3. **UGC costs more per install but is the only option with a scale dial.** A £1,000 pilot yields a measured CPI, hook CTR and reusable ad assets. Spending more on a giveaway means buying another MacBook.
4. **September is dead for both.** Everyone has free Pro until 1 Oct (no paid conversions possible) and AppsFlyer attribution is built but not shipped. Recommendation: shelve the Neo, run the UGC pilot in October with kill criteria, spend September on attribution and conversion.

## Ground truth (pulled live 2026-09-05)

| Metric | Value | Source |
|---|---|---|
| Sign-ups since March | 273 | auth.users |
| Sign-ups May · Jun · Jul · Aug · Sep (5d) | 123 · 71 · 6 · 16 · 23 | auth.users |
| Logged a transaction last 7 / 30 days | 26 / 48 | transactions |
| May+Jun cohorts (194) still logging after D7 / D30 | 20% / 16.5% | transactions |
| May+Jun cohorts active in last 14 days | 1.5% (3 users) | transactions |
| Paying subs · MRR | 6 + 1 trial · £37–40 | RevenueCat 29 Jun / late Jul |
| Download → paid | 2.7% (7/260) | FUNDING_PLAN 2 Jul |
| Pro price · net of Apple 15% | £6.99 · £5.94 | App Store |
| Referral redemptions ever | 1 | profiles.referred_by |
| Free-Pro promo ends | 2026-10-01 | promo migration |
| AppsFlyer attribution | built, not shipped | needs 2 EAS vars + rebuild |
| Burn | £244/mo | Aug audit |

Note: `auth.users.last_sign_in_at` is useless as a retention proxy (sessions persist; it returned 0% D7). Transactions are the honest signal.

## LTV per install

`LTV/install = conv% × net £/mo × months retained`

| Scenario | Conv | Net £/mo | Months | LTV/install | Max CAC @3:1 |
|---|---|---|---|---|---|
| Pessimistic (free-user curve) | 1.5% | 5.94 | 4 | £0.36 | £0.12 |
| **Base** | 2.7% | 5.94 | 8 | **£1.28** | **£0.43** |
| Benchmark (RevenueCat finance, 9% monthly churn) | 4.0% | 5.94 | 11 | £2.61 | £0.87 |

Subscriber lifetime is the weakest input: 6 June payers were still paying late July (n=6). Finance benchmark ≈ 11 months is the ceiling, not the base.

## Option A: MacBook Neo giveaway (built, pulled back 4 Sept)

**Cost:** prize £599 (£499 education) + £0–300 promo; engineering already sunk; ops = founder time (review queue, winner verification, shipping).

| Scenario | Entrants | Cost | CAC | Payers* | 8-mo revenue | LTV:CAC |
|---|---|---|---|---|---|---|
| Low (own network) | 150 | £700 | £4.67 | 2 | £96 | 0.14 |
| **Base** (student societies) | 400 | £700 | £1.75 | 5 | £257 | 0.37 |
| High (comping forums) | 1,500 | £800 | £0.53 | 20 | £962 | 1.20 |

\*Half normal conversion (1.35%) because the install was prize-motivated. The high row is the least trustworthy: extra volume comes from MSE competitions board / Loquax / Facebook comping groups, whose conversion is ~0.

**Facts, not guesses:** referral leg unproven (1 redemption); window closes 1 Oct = the day the paywall appears; no attribution so no reusable CAC; no kill switch once announced; reach does not scale with prize value.

**Genuinely good:** 26-day daily-log mechanic = the exact habit the app needs; quests drive activation actions; zero marginal build cost, reusable later as a small-prize retention draw (year-of-Pro prize already configured).

## Option B: UGC creator videos

**Cost:** UK creators £80–150 (beginner) / £150–350 (established) per video; platform micro-creators ~£100–120 with organic rights; paid usage +30–50% of fee per month. Pilot = 5 videos × £120 + £100 rights + £300 Spark Ads ≈ £1,000. CPI benchmarks: TikTok fintech $3.50–8 eCPI, UK 20–40% cheaper, UGC creative and Spark each −20–30% → working range £2–5; funding-plan kill line £3.

| Scenario | Installs | Cost | CAC | Payers* | 8-mo revenue | LTV:CAC |
|---|---|---|---|---|---|---|
| Low (CPI £5, organic flops) | 90 | £1,000 | £11.11 | 2 | £115 | 0.12 |
| **Base** (CPI £3) | 200 | £1,000 | £5.00 | 5 | £257 | 0.26 |
| High (CPI £2, one video travels) | 350 | £1,000 | £2.86 | 9 | £449 | 0.45 |

\*Normal 2.7% conversion; these installs saw the product before tapping.

**Facts:** loses money at today's LTV too (pilot = measurement, not growth); organic micro-creator reach unreliable (Spark leg is the measured part); needs AppsFlyer live first.

**Genuinely good:** it has a dial (scale = budget line); assets compound (Reels/Shorts re-cuts, re-run when product improves); hook-level CTR validates "make your loan last" before we commit ASO/site; kill criteria are cheap (stop at £300 if CPI > £3 or D7 of paid installs < 15%).

## What must be true to scale either

Scale test: LTV/install ≥ 3 × CPI. At a realistic £3 CPI an install must be worth £9.

| Lever | Today | Needed | How it moves |
|---|---|---|---|
| Download → paid | 2.7% | ~14% at 11-mo life (4.6% for 1:1 break-even) | hard paywall after the aha (RevenueCat: 5× D35 trial conversion with hard paywall), 7-day trial |
| Subscriber lifetime | unknown (assume 8) | 11+ | annual default (83% renew vs ~40% monthly), habit past week 4 |
| Net £/mo | £5.94 | fine | price is not the problem |
| CPI | unmeasured | ≤ £3 | only UGC yields a measured number |

Break-even at £3 CPI is within reach of the activation work already built. 3:1 is not, this year. So the first spend must be small and measured.

## Recommendation: Option B, sequenced

1. **September:** ship AppsFlyer (2 EAS vars + rebuild); confirm trial→paid readable in RevenueCat; let the promo expire 1 Oct and record how many of the ~41 active users convert with zero marketing (cleanest conversion baseline we will ever get).
2. **October:** brief 5 student creators on the runway hook; run the 2 best as Spark Ads with £300; read CPI, CTR per hook, D7 of paid installs after 2 weeks.
3. **November:** CPI < £3 and D7 > 15% → £600/mo and continue. Otherwise stop spending, return to activation.
4. **The MacBook:** keep the budget. If the pilot shows people stay, run a small-prize retention draw for existing users on the built system. Nothing about a giveaway gets worse by waiting; a lot gets better once users can actually pay.

## Questions for the mentor

1. Is 8 months a fair base subscriber life for a £6.99 finance app with six payers of evidence, or model on the free-user curve until proven?
2. Both channels lose money today: is a £1,000 pilot the right size, or smaller?
3. Have they seen giveaway-acquired users convert near organic rates, or is halving too generous?
4. Is there a distribution partner (student society, uni money adviser, a creator) that would make giveaway reach a fact? That is the one thing that changes Option A.
5. Should paid acquisition wait for hard-paywall + annual-default changes, or run in parallel to measure them?

## Sources

- Live: Supabase prod (auth.users, transactions, profiles, giveaway_entries) 2026-09-05; RevenueCat snapshots 2026-06-29 and late Jul.
- Internal: FUNDING_PLAN_2026-07-02.md, MARKETING_PLAN_ORGANIC_2026-07-06.md, PMF_REPORT_2026-06-29.md (in the sts-expand worktree), docs/GIVEAWAY_BTS_2026.md.
- UGC rates: https://whito.co.uk/research/influencer-ugc-rates-uk/ · https://fluxnote.io/guides/ugc-content-rates-uk · https://influee.co/blog/ugc-price
- CPI / TikTok: https://thesocialoutline.com/blog/mobile-app-cpi-benchmarks-2026 · https://www.admetrics.io/post/tiktok-ads-costs-complete-2026-pricing-guide · https://tenjin.com/blog/tiktok-ads-for-mobile-apps-spark-ads-and-best-practices-for-creatives/
- Subscription benchmarks: https://www.revenuecat.com/state-of-subscription-apps · https://www.revenuecat.com/blog/growth/average-subscription-renewal-rates-by-app-category
- MacBook Neo UK pricing: https://www.techradar.com/computing/macbooks/you-can-get-the-macbook-neo-for-just-usd499-gbp499-with-this-easy-to-miss-education-discount-at-apple
