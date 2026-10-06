# Weekly safe to spend (2026-10-06)

The home hero headlines the **week**, not the day. One number: what is left to spend
this week. The daily average drops to one quiet line under the ring.

Design source: the "Weekly Safe to Spend" canvas (on track / tight week / overspent),
built from the live hero's own tokens, so it looks like the rest of the app.

## What the user sees

| State | Ring | Number | Line under the ring |
| --- | --- | --- | --- |
| On track | emerald | `£124.50` "Left this week", "of £210.00/week" | About £31.13 a day until Sunday |
| Tight (under 40% left) | amber | `£38.40` | About £9.60 a day until Sunday |
| Over | empty, red | `−£24.60` "Over this week" | Next week starts at £X |
| Nothing left, not over | grey | `£0.00` | Nothing left until Monday |
| No allowance (no budget, budget used up, no cash) | grey | `£0.00` | the same zero reason the daily hero gave |

Tapping the daily-average line opens "Why this number": the week (allowance, spent so
far, left, average a day), then "How today's amount adds up" (the daily breakdown, as before).

## The model (lib/weeklySafeToSpend.ts, built inside `deriveSafeToSpend`)

The daily engine is still the only rule for how much money may be spent. The weekly
figure re-reads its pool over the Monday–Sunday week (cut at payday; for someone paid
weekly the week is the pay cycle, for stretch mode there is no payday):

```
poolAtWeekStart = pool now + spent since the week began (+ days assumed spent at the usual pace)
rate            = poolAtWeekStart ÷ (cycle days left + days of the week gone)
allowance       = rate × days in the week          ← fixed for the week; the ring's "of £X"
left            = allowance − spent this week − spent today
```

- Money not spent on Monday is still there on Friday (the daily figure instead spreads
  each unspent day over the whole cycle).
- **Carry-over (owner decision, 6 Oct):** an overspend comes out of the pool, so next
  week's rate is lower by itself. It is spread over the cycle days still to come, not
  all taken from one week: `nextWeek = pool left ÷ cycle days after this week × min(7, those days)`.
- Tracked subscription / auto-billed charges are not spend here (the engine reserved
  them), planned big days add what they move into the week.

## Where it lives

- `lib/weeklySafeToSpend.ts` — pure: `weekWindow`, `buildWeeklyFigure`, `addWeeklySpend`.
- `lib/safeToSpend.ts` — `result.weekly` (one more field, no existing number changed).
- `hooks/useDashboardData.ts` → `DashboardData.weekly`; `lib/offlineOverlay.ts` drains it
  for expenses queued offline.
- `components/BalanceHeader.tsx` — `weekly` prop; `app/(tabs)/index.tsx` passes it only
  when the hero figure is the ordinary budget one (`heroFigure.source === 'budget'`).
  A runway, a weekly plan, an unavailable allowance or a snapshot cached before this
  existed keeps the daily hero exactly as it was.
- `components/SafeToSpendWhySheet.tsx` — the week block; `components/tour/TourArt.tsx` —
  the tour's opening scene.
- Copy: `constants/i18n/weeklySafeToSpendStrings.ts` (all 8 languages).

## Every surface that shows the hero's figure is weekly now

All of these read `result.weekly` (or the same figure through the hero), so they can never
disagree with the ring:

| Surface | What changed |
| --- | --- |
| Home hero | the week: left, "of £X/week", one daily-average line |
| Home hero, account pages (owner request, 6 Oct) | every current account (and the main account) reads exactly like the budget page: "Weekly Safe to Spend", left this week (signed), "of £X/week" (its own weekly allowance), the same draining ring, and the same line under it ("About £X a day until Sunday", "Next week starts at £X"), in the account's own currency. The account's pool is its balance; `accountWeekFigure` runs it through `buildWeeklyFigure` with the account's own spend this week (`weekSpendByAccount` in lib/accountPagerPages.ts: rows with no account are the main account's). The line is not a button ("Why this number" is the budget's). Cards ("Available Credit"), savings ("Balance") and an overdrawn account (its signed balance) are not money spread over days and keep their figure. |
| Widget account picker | the same account week and "of £X/week" line (JS snapshot, works on shipped builds) |
| "Why this number" | week block first, then "How today's amount adds up" |
| Home-screen widget (JS snapshot, works on shipped builds) | `safeRemaining` = week left (signed), "of £X/week" / "Next week starts at £X", ring = week progress, labels "Left this week" / "Over this week" |
| Widget (native, next build) | Edit Widget picker "Safe to spend this week" (+ 7 languages), fallbacks |
| Siri | "You have £X left to spend this week, about £Y a day until Sunday"; a runway keeps its daily sentence; the intent type keeps its name so saved Shortcuts survive, old phrases still work |
| Statement PDF | cover and page 2 print the weekly figure ("LEFT / OVER THIS WEEK") |
| Atlas (text + voice), Solon, chat context | `safe_to_spend_week` {left, of, spent, status, days_left, ends, average_per_day, over_by, next_week_starts_at}; server prompts call it THE safe to spend, today stays the purchase-check slice; the opener says "Your safe-to-spend this week is £X." |
| AI Whisper card | "Weekly safe to spend (the figure on the home screen): …" plus "Left of today's allowance" (the legacy "Safe to spend this week:" label an older server relabels as today's is not reused) |
| Affordability card | "you'll still have about £X a week" / "Your weekly safe-to-spend drops from … to …" (daily × 7) |
| Recalibrate card | "Your plan says £X/week. Reality says £Y." (still triggered by consecutive over-days) |
| Tour, widget tip, colour-picker hint, Money-profile "Today" blurb, Atlas "where to tap" | reworded |

**Server deploy owed:** `supabase/functions/_shared/atlasPrompt.ts`, `whisperPrompt.ts` and
`personaCore.ts` changed (the new client works against the old server, it just won't treat
`safe_to_spend_week` as the headline until `gemini-proxy` is redeployed).

## Still daily, on purpose (separate products with their own daily figure)

- **Runway** ("make my money last") and **weekly-plan accounts**: a fixed pot over a date, so
  the hero, widget, Siri and statement stay per-day for them (`heroFigure.source !== 'budget'`).
- Onboarding plan flow ("Show my daily number", "£X a day until DATE"), comeback / big-day
  plans, the goal-reserve notice ("held back per day"), challenge daily caps, the Solon
  impulse rules, the purchase check's "can I spend today" arithmetic.
