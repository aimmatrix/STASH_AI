# Stash Assistant

Stash as an assistant you text instead of an app you open. A person signs up, links their bank
(read-only), and then talks to Stash on WhatsApp (Twilio) or iMessage (LoopMessage). Stash works out
what they can spend this week and about a day, sends a recap every Sunday, warns when a day goes over,
and answers short texts ("what can I spend today?", "spent 12 on lunch", "undo"). When it is not sure
what a payment is, it asks. It never moves money without the person's approval at their bank: with
`SEND_MONEY_ENABLED=1` it can set a payment up when asked in chat ("send £20 to Jay"), and the person
approves it in their own bank's app; unset, it makes no payment request at all (PLAN.md section 17).
With `HOME_COUNTRY_ENABLED=1` it searches shops in the country the person lives in: assumed from their bank, asked once, and
saved when they say ("I live in Canada"); once said, messages also follow that country's time (one question picks the zone where a
country has several). The bank, currency and price do not change (PLAN.md section 17).
With `NORTH_AMERICA_BANKS_ENABLED=1` Canadian and US banks link through Plaid: Canada and the US join the country question
(a +1 number is asked which), money shows as "$", and there is no price there yet ("coming soon"); send money, pay-back details
and basket prices stay UK/Nigeria only and say so in one line. Unset, only the UK and Nigeria, exactly as before.

It is one Node process (Fastify web server, one SQLite file, one timer) in this folder. Nothing in it
imports the app. A model (OpenAI, Claude or Gemini) is optional; with no key the rules and the written
templates answer everything. The demo uses four made-up people (Sam, Priya, Jay, Alex).

- `PLAN.md`: how it works now (read this to understand the product).
- `REPORT.md`: where it stands, the known limits, and a 5-minute walkthrough.
- `reports/`: the phase-by-phase build record. `docs/whatsapp-templates.md`: the WhatsApp template texts.

## Run it

You need Node 22.5 or newer (the store uses `node:sqlite`).

1. `npm ci`
2. `cp .env.example .env`. `.env` is git-ignored: never print or commit it. A server without `SIMULATOR=1` refuses to start unless `STORE_KEY` is set (32 random bytes, for example `openssl rand -hex 32`); with `STORE_KEY` set and nothing else it starts with no control panel and no sign-up page.
3. For the demo, simulator and control panel set `SIMULATOR=1` and an `ADMIN_SECRET` of at least 16 characters (for example `openssl rand -hex 24`) in `.env`. With `SIMULATOR=1`, a missing or short `ADMIN_SECRET` stops the server at start; `STORE_KEY` is then optional (values are kept unencrypted and marked). `ADMIN_SECRET` without `SIMULATOR=1` does nothing. Without `SIMULATOR=1` only the webhooks, `/waitlist` and the link pages are served.
4. `npm run dev` (restarts on change) or `npm start`, then open http://localhost:4400 and enter the admin secret once.
5. For a live server set `CLOCK_MODE=real`, plus `STORE_KEY` (32 random bytes, for example `openssl rand -hex 32`), `PUBLIC_BASE_URL`, `TRUST_PROXY` and the provider keys you use. Without `CLOCK_MODE=real` nothing ticks, so no reminder or scheduled message is sent; a live server (no `SIMULATOR=1`) on the virtual clock logs a warning at start, and `GET /api/health` with the `X-Health-Secret` header (`HEALTH_SECRET`, see docs/hosting.md) shows the clock as `real` or `virtual`. Without `STORE_KEY` the server refuses to start (except with `SIMULATOR=1`).

Real WhatsApp needs a **paid (upgraded) Twilio account**: trial accounts refuse free-form WhatsApp
messages (error 21654). For a sandbox test: join the Twilio WhatsApp sandbox from your phone, set the
four Twilio settings below (your own number in `ALLOWED_WHATSAPP_NUMBERS`), run `npm run tunnel`
(needs `cloudflared`), set `PUBLIC_BASE_URL` to the printed URL, paste that URL + `/webhooks/twilio`
into the sandbox's "When a message comes in" field, and text "Hi Stash" first: Stash sends nothing to a
number until that number has texted it. More in `PLAN.md` sections 4 and 12 and `REPORT.md`.

## Settings (`.env`)

Names and meanings are in `.env.example`; `PLAN.md` section 12.5 explains them.

| Group | Settings |
|---|---|
| Live server | `CLOCK_MODE`, `STORE_KEY`, `DATA_DB`, `PUBLIC_BASE_URL`, `TRUST_PROXY`, `HOST`, `PORT`, `GIT_SHA`, `ANALYTICS_KEY` |
| Demo and panel | `SIMULATOR`, `ADMIN_SECRET`, `ALLOW_TEST_PAY`, `START_AT` (virtual clock start) |
| WhatsApp (Twilio) | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`, `ALLOWED_WHATSAPP_NUMBERS`, `TWILIO_WHATSAPP_JOIN_TEXT` |
| WhatsApp templates | `WA_TEMPLATE_<NAME>_EN_GB` and `WA_TEMPLATE_<NAME>_EN`: one Twilio Content SID per template (en_GB for everyone, en for Nigerian numbers), listed in `.env.example`; a template with no SID is never sent |
| iMessage (LoopMessage) | `LOOPMESSAGE_API_KEY`, `LOOPMESSAGE_WEBHOOK_SECRET`, `LOOPMESSAGE_HANDLE`, `LOOPMESSAGE_SENDER`, `ALLOWED_IMESSAGE_NUMBERS`, `LOOPMESSAGE_CAN_INITIATE` |
| Public sign-up | `SIGNUP_ALLOWED_ORIGINS`, `SIGNUP_PAGE_URL`, `WAITLIST_PAGE_URL` |
| Beta and launch | `LAUNCH_DATE`, `WAITLIST_MODE`, `EARLY_ACCESS_BUYERS_FILE`, `WA_TEMPLATE_WAITLIST_WELCOME_EN_GB` / `_EN` |
| Banks | `BANK_TOKEN_KEY`, `TRUELAYER_CLIENT_ID`, `TRUELAYER_CLIENT_SECRET`, `TRUELAYER_REDIRECT_URI`, `TRUELAYER_ENV`, `MONO_SECRET_KEY`, `BANK_PROVIDER_<COUNTRY>` |
| Billing (Stripe) | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PORTAL_RETURN_URL`, `PRICE_NG_MONTHLY` (kobo; default N6,000) |
| A model (optional) | `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_REASONING_EFFORT`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `ANTHROPIC_EFFORT`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `LLM_PROVIDERS` |

`WAITLIST_MODE=1` is the holding mode for the time the system is live but the beta is not open: every
text, from anyone, gets one holding reply ever and then nothing (no model, no account). In that mode the
public sign-up (`POST /api/signup`) makes no account and answers with one fixed note in its `beta` field
("Stash isn't open yet. If you're on the waitlist, we'll message you as soon as it opens."), and "delete
my data" is actioned: a number with an account gets the normal delete flow, a number with none has its
record cut down to its opt-out and gets one confirmation.

## Commands

Run from this folder.

| Command | What it does |
|---|---|
| `npm run dev` / `npm start` | Start the server (`dev` restarts on change); both load `.env` through `scripts/run.sh`. |
| `npm test` | The tests (vitest). |
| `npm run typecheck` | TypeScript check, no output files. |
| `npm run e2e` | The scripted week for each demo person, offline; rewrites `out/demo-*.md` and `out/guard.log`. |
| `npm run migrate:json -- <state.json> <db>` | Copy an old JSON state file into the database (the file is renamed `.migrated`). Stop the server first. |
| `npm run backup -- <dest>` | A consistent, still-encrypted copy of the database, safe while the server runs. |
| `npm run metrics` | Activation and week-2 reply rate from the stored events (reads the database read-only). |
| `npm run eval:replies` | Reply-quality check of the 12 fixed prompts. Prints prompt sizes with no key; with a model key it makes 12 real model calls, so it is for the owner only. |
| `npm run waitlist:welcome` | A dry run of the one welcome to each paid-waitlist buyer; add `-- --send` to really send. Stop the server first. |
| `npm run tunnel` | `cloudflared` tunnel to http://localhost:4400, for webhooks. |

## iMessage (LoopMessage)
Stash answers on whichever app the person last texted it on: WhatsApp (Twilio) or
iMessage (LoopMessage). Sign-up asks which one ("Where should I text you?") and then
shows **Text Stash to start**: an "Open iMessage" / "Open WhatsApp" button with the
first message ready, plus the number for people signing up on a laptop.

iMessage can't be texted first, so Stash **holds** the welcome and first question
until the person sends "Hi Stash", then sends them in order. Replies to someone who
texted in the last 24 hours go at once; messages to someone quieter than that are
spaced 2 minutes apart (LoopMessage's limit), so the scheduler never waits on them.

Set up (free sandbox, up to 5 contacts):
1. Sign up at dashboard.loopmessage.com → API → Settings: copy the API key into
   `.env` as `LOOPMESSAGE_API_KEY`.
2. Sandbox: add your own mobile number as a sandbox contact, and put it in
   `ALLOWED_IMESSAGE_NUMBERS`. Put the sandbox sender's address (or a paid sender's
   number) in `LOOPMESSAGE_HANDLE`.
3. Webhooks: `npm run tunnel`, then set the inbound webhook to
   `<tunnel URL>/webhooks/loopmessage` and give it an Authorization header of your
   choosing; put the same value in `LOOPMESSAGE_WEBHOOK_SECRET`.
4. Restart, sign up at http://localhost:4400 choosing iMessage, tap **Open iMessage**
   (or text "Hi Stash" from your iPhone). The welcome arrives in Messages.

Limits to know: the sandbox only lets Stash reply within 24 hours of your last
message (a paid sender doesn't have that window). For the beta, a shared sender for
AI assistants is about $20/month for 50 contacts; check current prices. LoopMessage
is not an Apple product: it runs real Apple devices, and people tapping "Report Junk"
can stop delivery, so only text people who signed up.

## Paid waitlist (early access, £4.99)
http://localhost:4400/waitlist: a 3D phone with an example chat, shown as WhatsApp
or iMessage (switch under the phone; `?app=imessage` opens on iMessage), and one
action, **Pay £4.99 and join**. Each entry keeps which app they had on screen
(`channel`), a hint for which to build first. Paying gets beta access before launch and 3 months
of Stash free at launch. Payment is a Stripe Checkout one-off (cards, Apple Pay,
Google Pay); Stripe emails the receipt.

Set up (Stripe dashboard, test mode first):
1. Developers → API keys → copy the **secret key** into `.env` as
   `STRIPE_SECRET_KEY` (`sk_test_...`). A restricted key with *Checkout Sessions:
   write* is enough.
2. Webhook (records payments even if someone closes the tab before returning):
   - Local: `stripe listen --forward-to localhost:4400/webhooks/stripe`, then put
     the printed `whsec_...` in `.env` as `STRIPE_WEBHOOK_SECRET`.
   - Live: Developers → Webhooks → add `https://<your domain>/webhooks/stripe`
     with events `checkout.session.completed`,
     `checkout.session.async_payment_succeeded` and `charge.refunded`; copy its
     signing secret into `STRIPE_WEBHOOK_SECRET`.
3. Set `PUBLIC_BASE_URL` to the address people open (Stripe sends them back there).
4. Restart, then pay with test card `4242 4242 4242 4242`, any future date, any CVC.

Without the webhook the success page still confirms the payment by asking Stripe
directly. Who paid is in `data/waitlist.json` (gitignored): number, email, place,
payment id. A full refund in Stripe takes them off the list. The price lives in
`src/server/stripe.ts` (`EARLY_ACCESS_PENCE`); a test fails if the page shows a
different one.

## Early access buyers (stashai.co.uk/early-access)
The live page sells early access through a Stripe Payment Link, so the list of
who paid lives in Stripe. The buyers are the founders (matched by phone only).

The running server keeps the list fresh by itself: with `STRIPE_SECRET_KEY` set it
reads the buyers from Stripe at start and about every 10 minutes (read-only) and
rewrites `data/early-access-buyers.csv` (or `EARLY_ACCESS_BUYERS_FILE`), so a new
buyer is let in without anyone running anything. A refresh that fails, or comes
back empty while the file holds buyers, keeps the last good list.

A founder who already has a live subscription is not charged during the founder
period: the server pauses collection on it at Stripe until the end of their last
free day (not yet checked against real Stripe).

To pull the list by hand (read-only):

`npx tsx scripts/early-access-buyers.ts` → prints e.g. "12 paid, 1 refunded, 11
owed beta access + 3 free months (WhatsApp 8, iMessage 3, unknown 0)" and writes
`data/early-access-buyers.csv` (gitignored: it holds numbers and emails; or
`EARLY_ACCESS_BUYERS_FILE`). Needs `STRIPE_SECRET_KEY`; for this script a restricted
key with read access to Payment Links, Checkout Sessions and Charges is enough (the
server's key also needs to update and cancel Subscriptions).

What each buyer is owed (the page's terms, `/early-access#terms`):
1. **Beta invite** by text to the number they gave Stripe, before public launch.
2. **3 months of Stash AI by text free**, starting the day their account is
   switched on; tell them that day.
3. **Before the 3 months end**, tell them the price; they opt in to continue.
   Nothing is ever charged by the £4.99 payment.
4. **Refunds**: any reason within 14 days of paying (Stripe dashboard → payment →
   Refund); everyone gets a full refund if Stash AI by text doesn't launch, and
   iMessage buyers can choose a refund if iMessage isn't available when their
   access starts. Refunded buyers drop out of the list automatically.
