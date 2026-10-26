# Design pass: weekly number, calmer screens (25 Oct 2026, evening)

Built from the "Stash 14-day journey" design canvas and the owner's notes on it: the weekly safe to
spend everywhere (decided 6 Oct, `docs/design/weekly-safe-to-spend.md`), a smaller ending-soon card,
a recap with the person's own numbers, and no card that stays on Home after it has been read.

**Status:** built in this worktree, tested, checked on the `STASH-vnext SE` simulator against the local
backend. Not committed, not pushed, not deployed.

## What changed

| Screen | Before | Now |
|---|---|---|
| Welcome | "£33.28 a day, until your next payday" | "£232.96 a week", "About £33.28 a day" |
| Your plan | "£X a day, until Fri 6 Nov · 12 days" | "You can spend £331 a week", "About £47.36 a day · until Friday 13 November" |
| Save | "£X a day until 6 Nov" | "£331 a week", "About £47.36 a day · until 13 Nov" |
| Home (plan accounts) | daily ring, "a day until 6 November" | the weekly ring the budget hero already had: "Left this week £34.97 of £47.37", "About £X a day until Sunday" |
| Start notice | timeline, three "what's included" rows, a closing sentence, the reminder line | timeline and the reminder line (the allowance sentence only when that switch is on) |
| After the first expense | toast with "You can spend £X a day until …" and a card "1 expense saved. £A → £B a day" with the source chips, the check-in line and Add an expense, kept until answered (up to 7 days) | toast "£12.40 logged · Undo" (a plan that is now short still says so); the card only asks ("How did you hear about Stash?", then the reminder question when there is no reminder), is not drawn when there is nothing to ask, and is drawn on one visit only |
| Home, last 3 days | amber card: title, time line, personal line, two-line prices, cancel line, Keep Pro, See my recap | one amber strip: "Free Pro ends Wed 28 Oct at 17:03", "£3.99 first month, then £6.99 a month", a small Keep Pro |
| Membership (free days) | "So far" counts | what Pro includes (the rows that left the start notice) |
| Recap | bullet sentences | "You've spent £X less than your plan allowed" (only when under, after 3+ days, going by what was logged), then rows: expenses saved, days you logged spending, bills, goals |
| Expense sheet, free allowance | three locked tiles, a plain count line | dots for the week's free expenses, "3 of 5 free expenses left this week"; used up: the same words in a soft box; one quiet "Scan or speak it with Pro" link |

## Decisions made in the build

- **Plan accounts get the weekly hero** (`lib/weeklySafeToSpend.planWeekFigure`, the budget week's maths over the
  plan's own money and payday). The week starts no earlier than the day the plan was saved.
- **The reveal states the plan by the week** (`planSpendingAmount`, whole pounds), not "left this week": on a Sunday
  "this week" is one day, which made the reveal say £47 for a £331-a-week plan. Home shows what is left of the
  current week, so a Sunday sign-up sees "£47.37 of £47.37 · Last day of this week" and £331 from Monday.
- **The recap's comparison** rewinds the plan's money the same way the weekly figure does and leaves out bill
  payments the plan had set aside (planned cash flows recorded as transactions) and auto-billed subscriptions.
  It never claims a saving: it says "less than your plan allowed" and "Going by the spending you logged".
- **Keep Pro stays on Home in the last 3 days** (docs/design/interaction-principles.md keeps the expiry CTA near the
  top), as a small button in the strip. The recap is linked from the membership screen.

## Evidence (`screenshots/design-*.png`, iPhone SE size unless noted)

01 Welcome · 02 Your plan · 03 Save · 04 start notice · 05 Home day 1 · 06 the card asking, after the first expense ·
07 the same Home after leaving and coming back (card gone) · 08 ending-soon strip (`__DEV__` fixture prices) ·
09 membership · 10 recap (real local data, plan under 3 days old so no comparison) · 11 free allowance dots
(fixture) · 12 allowance used up (iPhone 17, real local data) · 13 expired Home with the weekly figure (iPhone 17).

Checks: `tsc` clean; ESLint 0 errors on the changed files; full Jest 1,108 suites pass, the one failure is
`storeBilledI18n` (fails on this branch without these changes too). New tests: `planWeekFigure`,
`accessRecapPlanCompare`, `stashJourneyI18n`, and updated access, onboarding and first-use suites.

## Not verified or not done

- The recap's "less than your plan allowed" line on a simulator (needs a plan saved 3+ days ago); covered by tests.
- Arabic and the largest text size on the new strip, recap rows and allowance dots.
- Native-speaker review of the 10 new strings (`constants/i18n/stashJourneyStrings.ts`, first pass).
- The Home Screen widget still shows a plan account's daily figure (`lib/widgetSnapshot.widgetHeroOverrideFor`).
- A plan saved mid-week on an account that already logged spend that week counts that spend in its first week.
- Local QA: new local-only account `qa+e2e4@stash.test` (login in `~/.stash-qa/sbl-1025/test-user-e2e4.json`),
  signed in on `STASH-vnext SE`; the e2e2/e2e3 grants were moved to ending soon and back.

## 26 Oct follow-up: calmer Stash Bot, optional statement step

Canvas: claude.ai/artifact/6pBPKPsogSnSc82FUN5TbW (now vs three dock options, Home, the statement step, bills after an upload).

- **Dock bot (option C, owner's pick):** the standing bot (body, arms, glowing ring, cheeks, 70pt, rising over Home)
  is replaced by `StashBotMark` — the face as a line icon (helmet, antenna, two eyes) in the tab colour, 24pt, with a
  "Stash" label like every tab. Screenshot: `screenshots/bot-01-dock-face.png` (dev `EXPO_PUBLIC_STASH_PET_DEMO=1`,
  since the bot is Pro-only).
- **"Got a bank statement?" (vNext, after the date):** one filled button "Upload a statement" (the same pre-account
  statement scan as the bills list's row; its review sheet adds the bills and lands on the bills list) and a quiet
  "Later, I'll add bills myself" that goes straight to the bills list, where "Find bills from a statement" stays.
  Screenshots: `statement-01-step.png`, `statement-02-later-bills.png`. Picker opens; cancelling shows no error.
- 7 new strings in `constants/i18n/stashJourneyStrings.ts` (first-pass translations; "Got a bank statement?" already
  existed in onboardingStatementStrings). vNext screen indices shift by one from `payments` on (vNext is unshipped).
