# Living abroad + Canadian/US banks: test for Terra (Codex `gpt-6.1-terra`)

The owner may be WATCHING the screen: work in the foreground at a pace a person can follow (about 2 s between steps).
You test PRs #309, #310 and #311 (search and time zone follow where the person lives; Canadian and US banks; their price).
You change NO code and commit nothing. Three parts, in order. A BLOCKED part does not stop the next one.

Report at the end: one table per part with PASS, FAIL or BLOCKED, each step's sent text / action, the full reply or what you saw, and
the time; then each FAIL in full (screenshot path, what differed). Judge wording too: short, plain, at most two sentences and one
question mark per message, no jargon.

## Part A: live iMessage on the demo (the owner's own demo chat)

- `https://stashai-production.up.railway.app/api/health` must show `version` starting `165214f5`; else stop Part A, BLOCKED.
- Follow rules 1, 2, 4, 5 and 8 of `docs/stash-assistant/RUN10-TERRA-TEST.md` in `/Users/ammad/Downloads/Projects/STASH_AI-main`
  (Messages to the Stash demo number only; record sent / full reply / time for every step).
- If Messages reports `cgWindowNotFound` or the screen is locked: `open -a Messages`, activate, wait 3 s, retry up to 3 times; then
  stop Part A BLOCKED and say the owner must unlock the Mac / open a Messages window.
- Replies can take up to ~40 s. Wait for each reply before the next step.
- MUST END RESTORED: whatever happens, finish Part A with A9 so the demo account lives in the UK again.

| ID | Send | Expect |
| --- | --- | --- |
| A0 | `where do you think I live?` | Says the UK (from the UK bank), or the UK they already confirmed. |
| A1 | `I live in Canada` | Acknowledges Canada, then asks once: "What time is it there right now?" (Canada has several time zones.) |
| A2 | the current Vancouver time, e.g. from `TZ=America/Vancouver date +"%-I:%M%p"` (like `2:05am`) | Confirms Pacific / Vancouver time. |
| A3 | `what time zone am I in?` | Pacific (Vancouver) time. |
| A4 | `find me a kettle` | Results priced in dollars from Canadian shops (`.ca` sites or CA$ prices), not £ or UK shops. Note each shop. An honest "couldn't find any" is a PASS with a note; UK shops or £ prices are a FAIL. |
| A5 | `my time zone is Eastern` | Switches to Eastern (Toronto) time. |
| A6 | `I live in Germany` | One zone, no time question: like "Got it. I'll search shops in Germany and use German time from now on." |
| A7 | `what time zone am I in?` | German (Berlin) time. |
| A8 | `find me a kettle` | Prices in € from German/EU shops, or an honest "couldn't find any". £ prices are a FAIL. |
| A9 | `I live in the UK` then `what time zone am I in?` | Back to the UK and UK time. REQUIRED even after a FAIL. |

## Part B: a Canadian and a US bank, end to end, in the local simulator (Plaid sandbox)

A real Canadian or US number can't text the demo, so this runs the same code locally with Plaid's sandbox.

1. In `/Users/ammad/Downloads/Projects/stash-wt-na-price/stash-assistant` (dependencies are installed). Read
   `src/server/adminAuth.ts`, `src/server/liveGuard.ts` and `.env.example` to see how the simulator and control panel start.
2. Get `PLAID_CLIENT_ID` and `PLAID_SECRET` with `railway variables -s STASH_AI --kv` run from
   `/Users/ammad/Downloads/Projects/stash-wt-home-country/stash-assistant`. NEVER print them, paste them in chat or the report, or
   write them inside the repo. Put them in a file in a scratch folder outside the repo (chmod 600) and load it only into the server's
   environment.
3. Start the server locally (`npm start` / `bash scripts/run.sh src/server/index.ts`) with: `SIMULATOR=1`, an `ADMIN_SECRET` you
   generate, `PLAID_ENV=sandbox`, the two Plaid values, `NORTH_AMERICA_BANKS_ENABLED=1`, `HOME_COUNTRY_ENABLED=1`, `BALANCE_ENABLED=1`, `SEND_MONEY_ENABLED=1` (the demo has both on), a throwaway store in
   the scratch folder, and NO LoopMessage, Twilio, Stripe, TrueLayer or Mono keys (the live guard refuses SIMULATOR beside live keys;
   that refusal is correct, don't work around it). Do not touch Railway variables.
4. In the browser, open the control panel / simulator, sign in with your `ADMIN_SECRET`, and run:

| ID | Action | Expect |
| --- | --- | --- |
| B1 | Start a new person with `+1 416 555 0123` | Asked whether they bank in Canada or the US (a +1 number never decides). Choose Canada. |
| B2 | Link a bank: in Plaid Link pick a Canadian sandbox bank that does NOT use OAuth, log in `user_good` / `pass_good` | "Bank linked"; the chat carries on. If no Canadian sandbox bank is offered, BLOCKED with what Link showed. |
| B3 | `what's my balance` and `how much did I spend this week` | Amounts in `$`, never `£`. |
| B4 | `send $20 to Jay` | One honest line that sending money isn't available for Canadian banks yet. Nothing set up. |
| B5 | Open the person's pay page (the panel shows or links it) | "Keep Stash for $8.99 a month" (no Stripe here, so no checkout: that is expected). |
| B6 | Repeat B1–B5 for a new person `+1 201 555 0123`, choosing the US and a US sandbox bank | Same, with `$6.99 a month` on the pay page. |

5. Stop the server, then delete the scratch folder (the Plaid values and the throwaway store). Say in the report that you did.

## Part C: Plaid production access for Canada and the US

Goal: real Canadian and US banks can link. The app only uses READ products (Transactions, plus Auth where a bank supports it).

1. Open `https://dashboard.plaid.com` in the browser that is already signed in. If it asks for a password or 2FA, stop Part C, BLOCKED:
   the owner must sign in. Never type, ask for or record a password or code.
2. Find Production access / the countries and products the account is approved for. Record what it shows for Canada and the US.
3. If enabling Canada and the US for Transactions (and Auth) is a simple request (choose countries/products, short use-case text),
   submit it. Use case text: "Stash is a money assistant over iMessage and WhatsApp. People link their own bank account read-only so
   Stash can show their spending, budgets and balance. No money movement for Canada or the US." Company: STASH AI LTD.
4. STOP and report instead of submitting if the form asks you to sign or accept a contract or new terms, give payment details, upload
   documents, or answer anything about the company or compliance you don't know from this page. List exactly what it asks for.
5. Record the final state (submitted and pending / already enabled / blocked and why), with a screenshot path.
