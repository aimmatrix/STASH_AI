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
