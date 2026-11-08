# Stash Assistant (prototype)

Stash as an assistant you text instead of an app you open. This folder is a
standalone prototype: synthetic bank data, real WhatsApp via the Twilio sandbox,
a local chat simulator and a control panel that simulates any moment of the week.

- `PLAN.md`: the full spec and build plan.
- `ORCHESTRATOR_PROMPT.md`: paste into a fresh Opus session to build it overnight.
- `REPORT.md`: what was built, how it was verified, open blockers and a 5-minute walkthrough. **Read this first.**

## Before the overnight run (optional, ~10 minutes, for real WhatsApp)
Without these the build still finishes and works in the local simulator.

1. Create a free Twilio account → Messaging → Try it out → **WhatsApp sandbox**.
2. From your phone, send the sandbox's join code (e.g. `join some-words`) to the
   sandbox number.
3. Create `stash-assistant/.env` with:
   ```
   TWILIO_ACCOUNT_SID=AC...
   TWILIO_AUTH_TOKEN=...
   TWILIO_WHATSAPP_FROM=whatsapp:+14155238886   # the sandbox number Twilio shows you
   ALLOWED_WHATSAPP_NUMBERS=+44...              # your own number only
   ```
4. `brew install cloudflared` (for the public webhook URL).

## Run it
Real WhatsApp needs a **paid (upgraded) Twilio account**: trial accounts refuse
free-form WhatsApp messages (error 21654). Everything else runs locally.

`cd stash-assistant && npm install && npm run dev` → open http://localhost:4400.
For real WhatsApp: `npm run tunnel`, paste the printed URL + `/webhooks/twilio`
into the sandbox's "When a message comes in" field. Full walkthrough in REPORT.md.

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
