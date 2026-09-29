# How we watch what students do

Four tools. Each answers a different question. Nothing here needs code skills.

| Question | Where to look |
|---|---|
| Which screens do people open, where do they tap, where do they give up? | PostHog dashboard |
| What did people actually save, and did they come back? | The weekly SQL |
| Is the app crashing? | Sentry |
| What is the live state of the business right now? | Stash Pulse |

## 1. PostHog: what people do on screen

Open the dashboard called **"Launch — what students do (start here)"** in the
Astra AI project (eu.posthog.com, project 156279). It shows:

- Screens: which screens get opened, and how much time is spent on each.
- Taps: what people press, and where.
- Rage taps: people hammering the same spot. That is a broken or confusing button.
- Exits: the last screen someone saw before leaving.
- Feature reach: how many people ever touched each feature.

PostHog misses most people who log spending, so it tells you about attention,
not about saved data. Never use it to count loggers.

## 2. The weekly SQL: what they actually saved

File: `scripts/metrics/weekly_digest.sql`. It is one read-only query with no
settings. Ask Claude to "run the weekly digest" (it runs through the Supabase
connection) or paste it into the Supabase SQL editor. You get a table:
section, metric, this week, last week, note. Weeks are the last 7 full days
against the 7 before.

It answers:

- Sign-ups, and how many logged a real expense on day 0.
- The north star: of people who signed up 7 to 14 days ago, how many logged on
  2 or more different days in their first week.
- How many people logged this week, how many expenses each, and by which route.
- AI use: which features, how many people.
- Goals, pots, shopping lists, split bills and bills created.
- Of last week's loggers, how many logged again this week.
- Emails and pushes sent, and who logged within 2 days afterwards.
- The "never activated" pool: accounts 14 to 60 days old that never logged.

Things it cannot tell you (the file header says so too):

- Quick add, voice and Atlas all save as "manual", so they cannot be split.
- Email opens and clicks read 0 for now. That is a tracking gap, not zero
  interest. It fixes itself once the email functions are redeployed.
- Paying customers are not here. Use RevenueCat, never the database.
- Numbers are tiny right now (single digits most weeks). Read direction, not
  percentages. One person importing a bank statement can swing "expenses per
  logger" hugely, so look at people first, expenses second.

Other queries in the same folder: `uk_activation_week1.sql` (week-1 activation
by market and source) and `lifecycle_message_effect.sql` (per-message effect).

## 3. Sentry: crashes

Sentry lists every crash and error the app hits on real phones. An hourly
automatic routine already checks it and tries fixes, so most weeks you only
look to confirm nothing is on fire. Look for: a new error that many people hit,
or any crash on launch. A launch crash is a stop-everything problem.

## 4. Stash Pulse: the live picture

https://claude.ai/artifact/EqUF5tCDRvzPVCiyXBCRkw is a dashboard that reads the
live database. Use it for a quick "how are we doing today" between weekly
reviews: users, activity, recent movement.

## The 15-minute weekly routine

Same day each week (Monday morning works, the digest counts whole days).

1. **Digest (5 min).** Run the weekly SQL. Read section 1 first, then 2.
   - Look for: did sign-ups and day-0 loggers move? Did "people who logged"
     go up or down? Is the never-activated pool growing?
2. **PostHog (5 min).** Open "Launch — what students do (start here)".
   - Look for: the screen with the most exits, any rage taps, and features
     that almost nobody reaches.
3. **Sentry (2 min).** Look for new errors with many users, or launch crashes.
4. **Decide (3 min).** Pick at most three things and write each as one line:
   - **Do more:** something students use and come back for. Make it easier to
     find, mention it in the onboarding, promote it.
   - **Fix:** something broken or confusing (rage taps, errors, a big exit
     spike, people who start a flow and never save).
   - **Remove:** a feature almost nobody reaches, or that adds clutter to the
     path to logging. Deleting beats polishing.
   - **Improve:** something used but weak, for example many start, few save.

The one number to protect is the north star: new sign-ups who log on 2 or more
days in their first week. If a change does not plausibly raise it, it can wait.
