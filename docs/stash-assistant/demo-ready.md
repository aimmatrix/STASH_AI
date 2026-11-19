# Demo ready: a persona account, two small fixes, leaner replies (19 Nov 2026)

Branch `fix/assistant-demo-ready` from `feat/stash-assistant-product` @ 38056795. No dependency changes, no new feature flags; the only new
env vars are the three `DEMO_SEED_*` read by the one-shot script. `replyRead.ts`, the guard's checks and every consent decision are
unchanged.

## Job 1: a stable demo account

### Run it on the demo server

With the server stopped (Railway: set the variables below and `RUN_BEFORE_START`, deploy, then remove them all):

```
DEMO_SEED_PHONE=<the owner's number, E.164> DEMO_SEED_PERSONA=sam bash scripts/run.sh scripts/seed-demo-persona.ts
```

That is a dry run: it prints what it would do and writes nothing. Add `DEMO_SEED_CONFIRM=1` to do it. As a one-shot before start:
`RUN_BEFORE_START="bash scripts/run.sh scripts/seed-demo-persona.ts"` with the three `DEMO_SEED_*` set. It backs the database up beside
itself first (`data/demo-seed-backup-<time>.sqlite`, same STORE_KEY).

### What it does

- Refuses, writing nothing, unless `PLAID_ENV` and `TRUELAYER_ENV` are unset or `sandbox` (and `MONO_SECRET_KEY` unset or a test key),
  unless the number is E.164, the persona exists, and exactly one user has that number.
- Removes that user and signs them up again with the same id (the panel's Welcome replay), as persona `sam` by default.
- Keeps: user id, name, number, email, app and its settings, consent time, time zone and home country, pause/stop, trial, payment,
  subscription and founder state, daily-reminder and big-payment settings, reply style, Face ID and lock state, today's model and search use.
- Drops: bank links and their stored credentials, payments, goals, splits, owed items, payees and pay links, requests and the pay page,
  notes and knowledge, open flows and questions, baskets, send records, and the conversation thread.
- Adds two made-up GBP banks with no credential: Oakbridge Bank (Current Account, where the pay lands and the rent leaves; Easy Saver)
  and Fernway Card (a credit card, £142.50 owed). The current balance is £350 carried plus every payment since the last pay.
- The welcome and the first set-up question are written as held: the next text releases them, as for a new sign-up. Nothing is sent.
- A second run on a seeded account writes nothing and says so, so a forgotten `RUN_BEFORE_START` never resets the demo again.
- Prints counts, a masked user id and the fixture's bank names only.
- The shared category library is not touched (it is shared by everyone; the owner's old answers stay in it).

### Why it stays alive without SIMULATOR

`scheduler.ts` `bankFeed` returned before the persona feed whenever `state.bank` was set. Now, while every bank a person has is a demo
one with no credential (`fixtures/demoBanks.ts demoBanksOnly`), the 13:00 persona feed and the missed-day catch-up run as for a persona
with no bank, the current account moves by each fed day's net, and every bank's "as of" becomes the feed time. Any plaid, truelayer or
mono bank (or a demo record holding a credential) takes exactly the old path (`test/demoBanks.spec.ts`).

### What cannot work on a persona account

- **"send £20 to Jay"**: "Sending money needs a linked UK bank first." Send money needs a Plaid-linked bank (sendMoneyTurn.ts).
- **Pay requests and the pay QR**: "I'll make your £20 request as soon as I know where the money should go. How should people pay you
  back? …". The seed drops the saved pay-back details, so they are asked for once; a monzo.me link works.
- **"add a bank"**: the usual add-a-bank link. Linking a real sandbox bank on top lands that bank's sandbox history beside the persona's
  (the MOCK / Royal Bank of Plaid figures come back), and from then on the person has a non-demo bank, so the persona feed stops and
  only that bank syncs. Running the seed script again resets it (it is no longer "already seeded").
- **The 13:00 feed** needs nothing SIMULATOR provides: the persona history and feed are generated in code (fixtures/generate.ts), the
  demo provider is never called, and the real clock (`CLOCK_MODE=real`, the image default) drives it. Like any persona, the fed spending
  can trigger the usual proactive messages (at most one a day, never in quiet hours).

## Job 2

- **"never mind" at the correction ask**: one bubble, "Okay, it stays at £20." The stray-reply "Okay. Text "help"…" is no longer sent
  after a way-out let the ask go (router.ts `letGoAck`). Hunt table (22 items × 323 texts, 7,106 cells, base 38056795 vs this branch):
  no saved-state column (data, open, started) changed anywhere; replies changed in 20 cells, all at the correction ask, all a way out
  losing its second bubble (pay links differ by their random token only).
- **Words about a photo with no photo**: neither adapter can tell a photo is coming (a LoopMessage text webhook carries no attachment
  count or link to the photo; on WhatsApp the caption is inside the picture's own message). `PHOTO_QUESTION_WAIT_MS` = 4 s for words
  about a picture (twice the slowest caption-to-photo gap seen live, 1 to 2 s); a split sentence keeps 8 s; a lower `PHOTO_TEXT_WAIT_MS`
  still wins.

## Job 3: leaner reply requests

- Goals once: CONTEXT's top-level `goals` is left out when moneyFacts is sent (moneyFacts.goals holds every figure and the pace).
- Bills once: each bill's amount and next day are in `billsByMonth` (the form the rules name); `bills` keeps how often and the weekly share,
  plus amount and day for a bill not due within billsByMonth's 60 days.
- Sent only to questions that can use them (openChat.ts `NEEDS`, the question and the last turn): `comparisons`, `dayByDay`,
  `moneyMovedLastSevenDays`, `bankBalancesAsLastRead` (also when a linked bank is named). The raw comparison sums are still worked out
  for the code answers. A group not sent adds no figure for the guard, so the guard allows exactly what the model sees
  (`test/leanReplyFacts.spec.ts`).
- Order: the groups sent only to some questions come after the ones always sent; the running groups stay last (266a393d). Shared prefix on
  the cache fixture: 0.591 (0.593 before).
- Not cut: `allowedDates` (the guard rule tells the model to use only those days).
