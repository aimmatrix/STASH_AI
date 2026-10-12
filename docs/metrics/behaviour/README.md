# Stash behaviour measurement (analytics schema 2)

Start here. This folder explains how Stash measures what people try to do, what they actually do, when, where
they get stuck, whether they come back and pay, and what they say they wanted. It also says what we still
cannot know.

**Status on 12 Oct 2026:** built and tested in the branch `feat/behaviour-intelligence-2026-10` (worktree
`../STASH_AI-behaviour-intel`, base `origin/main` f1dcad5b). **Not committed, not released, nothing live
changed.** The new events only start arriving after an OTA or store build reaches people. TypeScript reports
0 errors and the full Jest suite passes (899 suites).

## What you can now measure (once the update is out)

- **Every expense task as one journey**, from first entry to one outcome. It covers Quick Expense,
  scanning a bank-app screenshot, receipts, statement import, voice, Siri text and Atlas cards. For each task
  you can see:
  - where it started (entry point)
  - which method was used, and whether the person fell back from scanning to typing
  - how long it took (active time)
  - which fields were corrected (names only, never the values)
  - the error code, if it failed
  - whether it saved on the server, saved offline, or was only partly saved
- **Offline saves that never reach the server**, and the unsynced expenses that the Profile sign-out
  currently wipes. That sign-out wipe is a real bug (backlog B1).
- **When people log**, in their own local time (hour, weekday, time zone offset). This is measured when the
  action happens, not when the data uploads. You also get how many days late they log (the
  expense's date is never sent).
- **Platform, OS version, OTA bundle and environment** on every event, so iOS and Android, the code version
  and dev/simulator traffic can finally be separated.
- **Corrected weekly scorecard** from the database: weekly money-task users (new, returning,
  churned), activation in the first 7 days, 4-week retention, and timing. This already runs today: in the week
  of 5 Oct, 7 accounts completed a money task and 5 of them were returning
  ([evidence](evidence/2026-10-12-v2-query-validation.md)).
- **Why people came** (self-reported). This is an optional one-tap question after a typed expense, and a
  one-time "how did you hear about Stash" question. Both are **off** until you switch them on.

## What stays unknowable or weak

- **Motivation from clicks.** Reasons are only what people choose to tell us. Everything else is labelled
  observed or hypothesis.
- **Acquisition source.** Almost every install is "unknown" today, and iOS App Store campaigns are invisible
  to the app.
- **Notification delivery.** We know the push provider accepted a notification, and we know when someone opened it.
  "Delivered" is not available.
- **AI helpfulness, paywall journeys and non-expense tasks in PostHog.** These are deferred to a later
  catalogue version. Until then the database is the source for non-expense tasks.
- **Anything before the update.** Old data is not backfilled by guessing. Old and new figures are never
  chained together.
- **Small numbers.** About 8 accounts log spending in a month, so most rates are not readable yet. The
  reports show counts behind every percentage.

## Read in this order

| File | What it is |
|---|---|
| [01-audit-2026-10-11.md](01-audit-2026-10-11.md) | What we could and couldn't know before this work, with call sites |
| [02-measurement-plan.md](02-measurement-plan.md) | Questions → decisions → metric definitions, time and habit rules, volume and cost |
| [04-baseline-2026-10-11.md](04-baseline-2026-10-11.md) | Today's numbers, each with its source and caveats |
| [05-weekly-review.md](05-weekly-review.md) | The 30-minute weekly routine, decision matrix and templates |
| [06-improvement-backlog.md](06-improvement-backlog.md) | Code defects vs product hypotheses vs missing evidence |
| [11-rollout-and-owner-actions.md](11-rollout-and-owner-actions.md) | What is local vs live, the release and QA steps, and your actions |
| [08-event-catalogue.md](08-event-catalogue.md) | Every new or changed event and property (machine form: `docs/analytics/catalogue.json`) |
| [09-dashboards-and-queries.md](09-dashboards-and-queries.md) | The two v2 PostHog dashboards, the scorecard queries and how to run them safely |
| [03-privacy-identity-data-quality.md](03-privacy-identity-data-quality.md) | What is never sent, identity, deletion, retention, data quality |
| [07-feature-matrix.md](07-feature-matrix.md) | Per feature: eligibility → exposure → use → repeat, and what not to conclude |
| [10-feedback-prompt.md](10-feedback-prompt.md) | The optional self-report card (off by default) and the interviews it can't replace |
| [design/](design/) | The design record and adversarial reviews that the code implements |
| [evidence/](evidence/) | Dated, aggregate-only query text and results behind every number |

## The three decisions that matter most next

1. **Ship it.** Review the branch, commit it, and publish it per runtime through `npm run ota:prepare` and
   `npm run ota:publish` after the release checks in 11. Without an update, none of the new evidence exists.
2. **Fix the sign-out data loss (B1) and the early "Saved" in Quick Expense (B2).** They lose real expenses,
   and the new events will show how often.
3. **Replace the PostHog personal API key, then apply the dashboards.** The key in the local `.env` was
   rejected (403) on 12 Oct. After that, run `node scripts/posthog/setup.mjs --dry-run` and
   `--verify`, then `--apply`. Also decide on the GeoIP filter.
