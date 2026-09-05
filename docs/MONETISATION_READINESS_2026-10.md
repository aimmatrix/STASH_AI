# Monetisation readiness — free-Pro promo ends 1 October 2026

Built 2026-09-05. Companion docs: `docs/PROMO_EXPIRY_RUNBOOK_2026-09.md` (the countdown + pushes), `docs/MARKETING_NEO_VS_UGC_2026-09-05.md` (why conversion comes before acquisition).

## What is in the app now (ships with the next EAS build)

| Piece | Where | State |
|---|---|---|
| Promo-expiry countdown, Keep Pro, post-expiry soft landing | dashboard banner | built, see runbook |
| Pro catalog sells only what is reachable | `lib/proFeatures.ts` → paywall, profile card, welcome sheet | built. Bank sync hidden until a UK provider is live; tax / debt / family hidden with the cut-to-the-spine flags; receipt splits + Money Profile hidden with `unprovenNav` |
| Runway history + statement score breakdown lead the paywall list | `lib/proFeatures.ts` | built |
| Statement score breakdown is Pro | `components/score/BreakdownLocked.tsx` (self-gating) | built — headline score free, one insight free, rest veiled, CTA → paywall |
| Runway history & leak analysis is Pro | `app/runway.tsx` ProGate `runwayHistory` | already live |
| Atlas 5 messages/day free, paywall on the cap | `app/assistant/[id].tsx` trigger `atlas_limit` | already live |
| Cashflow forecast, voice, Solon, screenshot scan, net worth, simulator | ProGates | already live |
| Paywall: annual default, student annual plan, catalog from `getProFeatures()` | `components/ProPaywallModal.tsx` | built — student package appears when the RevenueCat offering contains a package whose identifier includes `student` |
| Trial/intro price | read from RevenueCat `introPrice` | code ready; products are yours (below) |
| Monitoring | PostHog project 156279, four dashboards | live |

The free tier after 1 October: runway (start + daily number), manual logging, budgets, dashboard, 3 pots / 3 goals, 5 Atlas messages a day, headline statement score, one breakdown insight, the tax calculator. Everything else is Pro.

## Your pre-launch checklist (in order)

1. **App Store Connect — products.** In the Stash AI Pro subscription group:
   - Add **Student annual** (suggested £29.99/yr, ~£2.50/mo). Product id containing `student` (e.g. `stash_ai_pro_student_annual`).
   - Set the **free trial** on the individual monthly (and annual) to **7 days** (RevenueCat's 2026 data: trials under 4 days convert far worse in finance).
   - Optionally add an **introductory price** on monthly (e.g. £2.99 first month). The promo-expiry banner advertises it automatically.
2. **RevenueCat — offering.** Add the student product to the current offering as a package whose package identifier includes `student` (custom identifier is fine). Attach it to the `stash_ai_pro` entitlement. The paywall will default to it when present, else annual.
3. **EAS build + release** containing the commits from 2026-09-05 (catalog, score gate, paywall, promo-expiry). Everything above is client code.
4. **Deploy `promo-expiry`** and follow the runbook for the 28 / 30 September pushes.
5. **Sanity pass on a non-Pro test account** (not the comped demo account): score breakdown locks after a statement scan, runway history locks, Atlas stops at 5, paywall lists 14 features with runway history first, student card shows when the offering has it.

## What to read, and when

All in PostHog (eu.posthog.com, project 156279):

| Dashboard | Read it for | Cadence |
|---|---|---|
| What sells — gates → paywall → paid | which feature people hit the gate on, which trigger converts, paid by product | weekly from 24 Sept |
| Feature usage — reach | what the ~50 active users actually touch (registry-backed, zero rows included) | weekly |
| Feature usage — depth & retention | activation funnel, monetisation funnel, retention by first-week feature | fortnightly |
| Product health | DAU/WAU/MAU, unmapped events | monthly |

Truth for money stays **RevenueCat**: active subscribers, MRR, trial → paid. PostHog's `subscription_started` carries `product_id` and `trigger`, so "which gate sold it" comes from PostHog and "how much" from RevenueCat.

**The one number for October:** of the ~41 users active in September, how many are paying on 15 October with zero marketing spend. That is the conversion baseline the Neo-vs-UGC decision was waiting on. Read it from RevenueCat + `promo_expiry_keep_pro_tapped → subscription_started`.

## Decision rules for November

| Signal (30 days after 1 Oct) | Do |
|---|---|
| Score-breakdown gate is the top gate AND converts ≥ 5% | make the statement scan the first thing every new user does; consider a hard paywall with 7-day trial at that moment |
| Runway history gate is top but converts < 2% | the runway is the hook, not the sale — keep it free, sell the forecast/scenarios instead (build "what if I spend £X") |
| Atlas cap gate converts best | raise Atlas in the paywall order, lower the free cap to 3/day |
| Student package takes > 60% of purchases | make it the only annual shown to `.ac.uk` sign-ups; consider a student monthly |
| Overall paid conversion < 2% of actives | conversion is not the constraint yet — go back to activation/retention before any paid acquisition |

## Deferred (not built, deliberately)

- Hard paywall variant behind a flag — you chose soft; revisit with the October baseline.
- "What if I spend £X" runway scenarios as a Pro feature — the most promising new Pro surface, but it is a new feature (Algorithm step 2: prove the existing gates sell first).
- Post-Oct-1 win-back sequence for users who did not convert — the expired banner covers 14 days; a push at day 7 after expiry is a 20-line addition to `promo-expiry` if the banner alone under-performs.
- Trial-ending reminder tuning — exists (`scheduleTrialEndingReminder`); check its copy once the 7-day trial is live.
