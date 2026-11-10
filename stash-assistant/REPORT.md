# Stash Assistant prototype: build report

Built 8 Nov 2026 on branch `feat/stash-assistant-prototype` (worktree
`.claude/worktrees/stash-assistant`, from `origin/main` @ 33eef132). Nothing
outside this folder changed except the two root exclusions. No production
systems were touched.

## Where it stands

**Works, and proven by running it:**

| What | How it was proved |
|---|---|
| Typecheck, 1,524 tests (33 files), scripted-week demo | `npm ci && npm run typecheck && npm test && npm run e2e`: every exit code 0 (1 test deliberately skipped: an 8-week spending-mix check pinned to the demo date only) |
| Sam's welcome is exactly the plan's: £230 a week, about £32 a day, £239 set aside | `test/copy.spec.ts`, `test/budget.spec.ts`, `test/golden/welcome-sam.md` |
| Every persona ambiguity becomes a question and isn't silently counted | `test/questions.spec.ts`, `test/e2e.spec.ts` ("every expected question kind is asked") |
| The number guard throws out invented figures | `test/guard.spec.ts` (incl. 18 adversarial formats from the fresh review), `out/guard.log` from `npm run e2e` shows 4 rejected replies |
| Anti-spam: no messages 21:30-08:00, one unprompted message a day (plus opt-in daily texts and over alerts), one question per message | `test/e2e.spec.ts`, `npm run e2e` prints "0 problems" for all four people |
| Sign-up page, chat simulator and control panel in a real browser | Signed up "Jay" through the form at 375px wide, then clicked every scenario button across Jay and Priya (two runs, nine virtual weeks) |
| App build unaffected | `git diff --stat origin/main -- . ':!stash-assistant'` = only `tsconfig.json` + `eslint.config.js`; root `jest --listTests` and root `tsc --listFilesOnly` include 0 prototype files; root `package.json`/lockfile unchanged |
| No secrets in git | `git grep` for Twilio SID/token patterns, `AIza`, and the owner's actual number, token and SID: none in `stash-assistant/` |

**Not verified:**

- **Real WhatsApp: not working yet. Blocked on the Twilio account.** The sends
  reach Twilio and are refused with error **21654 "ContentSid Required"**. That
  happens because the account is a **trial**: trial accounts deliver only
  Twilio's own messages (your sandbox join reply at 02:34 UTC was delivered and
  read), and refuse free-form messages. Our code isn't the cause: a plain `curl`
  with the same sender gets the same refusal.
  **Fix (your action, about 5 minutes):** upgrade the Twilio account (add a
  card). Then sign up with your number and the welcome goes to your WhatsApp.
  `TWILIO_WHATSAPP_FROM` in `.env` is your account's UK sandbox number, which
  is right; leave it.
- **The live LLM path: not verified.** The `GEMINI_API_KEY` in the repo root
  `.env` returns **402 "prepayment credits are depleted"**. Stash falls back to
  its templates, as designed, so nothing breaks. **Worth checking whether the app's
  own Gemini project is on the same billing.** If it is, Atlas and other AI
  features in production may be failing too.

## What it is

Stash as an assistant you text. Synthetic bank data for four people (Sam,
salaried; Priya, student; Jay, gig worker; Alex, paid four-weekly with a
mortgage). Stash reads 12 months, works out money in, bills already spoken
for and usual spending, asks about anything it isn't sure of, then texts a
weekly budget, a daily amount, over-budget heads-ups, an end-of-day rebalance,
an optional 08:30 reminder, goals and a Sunday review.

- `src/engine/`: pure maths (detection, questions, budget, day, week, goals).
  This is the part that would port into the app or Supabase.
- `src/brain/`: understands replies (rules first, Gemini only when unsure),
  the number guard, onboarding and reactions to new transactions.
- `src/scheduler/`: the virtual clock and every timed message, plus the 26
  control-panel scenarios.
- `src/transport/`, `src/server/`, `web/`: Twilio, the HTTP API, live updates
  and the two pages.

How it was built: Wave 1 (fixtures, detection, budget maths, copy), Wave 2
(questions, brain, server, web) and Wave 3 (scheduler, scenarios, e2e) were
built by Sonnet agents in parallel. I checked and committed each wave, then a
fresh Opus reviewer read `engine/` and the guard without seeing my conclusions.
I fixed its 7 defects myself and added regression tests (`test/review-fixes.spec.ts`).

## Bugs found and fixed after the agents finished

From the fresh review:
- An answer about money **from** a person also stopped setting aside money
  **to** them (a £650 payment dropped out). Rules now carry a direction.
- "Yes, a one-off" for one £900 Amazon order removed **every** Amazon purchase
  from usual spending. It now removes only that order.
- People whose names contain a shop name ("LEON SMITH", "R COSTA") were treated
  as shops, so their money was counted without a question.
- Two month-end paydays were read as four-weekly (×13), overstating income by 8%.
- The guard let through "fifty pounds", `_250_`, `GBP300`, Arabic-Indic digits,
  "1 000", "7 pounds", "32%" and more. It now rejects any digit it can't match.

From reading the transcripts and clicking through:
- After Jay said "yes, plan on £194 a week", the figure silently drifted to
  £146 a week. Agreed amounts are now pinned.
- An unanswered question blocked every new question forever, so New
  subscription, Price rise and Mystery money looked dead. A question unanswered
  for a day is now skipped and never asked again. When a button rightly
  produces nothing, the panel says why.
- Once the week was blown, Stash sent an over alert **and** an evening message
  every day. After the "you've gone past this week" alert it now stays quiet
  until Sunday, unless daily texts are on.
- Goals never grew ("£0 of £400 saved" weeks later). Each Sunday review now
  credits the week's set-aside amount.
- Copy: "£50 left" next to "move the £49" (rounding), "less than the £349 I
  planned on" when the plan was £194, "from Wages from …", "Got it. Got it.",
  and "£8 on haircut".
- "Answer questions for me" answered an unscripted £75 as income, adding £16 a
  week. It now picks the answer that never adds money.

## Sample: Sam's scripted week (from `out/demo-sam.md`)

```
Mon 09:00 welcome    You've got £230 to spend this week. That's about £32 a day.
Mon 09:00 question   You get about £200 from J SMITH most months. What is it? 1/2/3
Tue 12:00 over_alert Heads up: today's £48 is £15 over your £33 for today. No stress.
                     You've got £153 left for the week, about £30 a day from tomorrow.
Wed 08:30 goal       £400 by 1 Mar is £25 a week. Your week goes from £230 to £205.
Sun 18:00 review     Your week: £158 of £205 🎉 £47 left. ... Move the £47 into Holiday?
```

Arithmetic, checked by hand: Sam's £2,140 monthly salary is £493.85 a week.
Take away £238.84 set aside for bills and the £24.69 buffer, and £230.32 is
left, rounded down to **£230**. On Tuesday: £48 spent against £33 is £15
over, and £153 left over 5 days is £30.60, so **£30** a day.

## Screenshots

These are in `out/screens/` (gitignored, local only):

- `00-signup-375.png`, `01-pick-persona-375.png`, `02-welcome-375.png`: the sign-up page and the first chat at phone width.
- `03-jay-answers-desktop.png`, `04-jay-goal-chip-desktop.png`, `05-priya-after-9-weeks-desktop.png`: the three-column panel.

I didn't screenshot after every single button. Headless Chrome can't capture a
page with a live event stream open. The browser tool can, but each capture is
heavy, so I screenshotted after groups of buttons and logged every button's
result in the session.

## Your 5-minute walkthrough

1. `cd .claude/worktrees/stash-assistant/stash-assistant && npm ci && npm run dev`.
   The startup line shows `http://localhost:4400 (WhatsApp: on, LLM: off|on)`.
2. Open http://localhost:4400 and enter any name and a test number like `07700 900001`. Tick the
   box, tap **Link your bank**, pick **Sam**, tap **Start**.
3. The chat shows the welcome and the first question. Tap a quick reply or
   **Answer questions for me**.
4. Click **Go over today**, then **End of day**, **Daily reminders on**,
   **Morning**, **Set a goal** (then tap "1 Yes, start it") and **End of week**.
   Under the hood shows why each number is what it is.
5. Try typing: "what can I spend today?", "spent £12 on lunch", "why".

To use real WhatsApp, upgrade Twilio first (see above). Then run `npm run tunnel`
and paste the printed URL + `/webhooks/twilio` into the sandbox's "When a
message comes in" field. Set `PUBLIC_BASE_URL` in `.env` to that URL so
signatures verify, restart, and sign up with your own number.

## Open decisions and what's next

- **Twilio:** upgrade, or move to a WhatsApp Business sender with approved
  utility templates. Production needs templates anyway for the Sunday review and
  morning texts, which start outside the 24-hour window (PLAN.md section 12).
- **LLM keys:** add `ANTHROPIC_API_KEY` and/or `OPENAI_API_KEY` to
  `stash-assistant/.env`. With `LLM_PROVIDERS` unset, ONE provider answers: OpenAI
  (`gpt-4o-mini`) if its key is set, else Claude (`claude-opus-5-5`, low effort), else
  Gemini, with no fallback (a failing provider gives a template). Set `LLM_PROVIDERS`
  (for example `openai,gemini` or `claude,openai,gemini`) to turn fallback on; the listed
  providers with a key are tried in that order. A value with no valid name logs a
  warning and counts as unset. `scripts/run.sh` also adds `GEMINI_API_KEY` from the
  repo root `.env`, so a Gemini key can be present without being in this folder's
  `.env`. The server logs which providers are on. All three send the same system
  prompt (`src/brain/prompt.ts`). If Gemini is the only one set and its project is out
  of credit, top it up or point the prototype at a different key; until then free-text
  questions use templates.
- **Known limits:**
  - A single payment from a person answered "income" is spread as weekly income.
  - A subscription confirmed once stays set aside even if it later stops.
  - Over alerts can fire for tiny amounts, like £1.11. A minimum may be kinder.
  - `npm audit` reports 3 moderate advisories in `glob`/`minimatch` via
    `@fastify/static`. This is local-only, and the fix is a newer release once
    it's two weeks old.
- **Next:** pick one persona flow to try with 5-10 real people on the sandbox,
  measuring whether they answer the first question and still reply in week 2.
