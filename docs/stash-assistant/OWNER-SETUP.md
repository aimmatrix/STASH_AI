# Stash Assistant: what the owner has to set up

Nothing here can be done by the build agents: each step needs your login, your
card or your approval. Part 1 is the list. Part 2 is a prompt you can paste into
Codex (with computer use) to click through most of it while you watch.

Do these after the overnight build (run 5) has finished, because it adds the
template sending, the public sign-up and the launch-date setting these steps use.

## Part 1: the list

### A. Secrets you generate yourself (5 minutes)
Run this three times and save each value in your password manager **and** one
offline backup. Never paste them into a chat or commit them.

    openssl rand -hex 32

| Name | What it is | If you lose it |
|---|---|---|
| `STORE_KEY` | encrypts the whole database | every person's data is unreadable |
| `BANK_TOKEN_KEY` | encrypts bank connections | every person must link their bank again |
| `ANALYTICS_KEY` | hides user ids in the metrics | old metrics no longer join up |

### B. Stripe (dashboard.stripe.com)
1. Use the STASH AI LTD account in **live** mode. Copy the secret key → `STRIPE_SECRET_KEY`.
   Stash now cancels subscriptions itself (when someone deletes their data or is
   fully refunded), so if you use a restricted key it must be allowed to write
   subscriptions, Checkout sessions and the customer portal; a read-only key is
   enough only for the early-access buyers script.
2. Developers → Webhooks → Add endpoint: `https://<your-domain>/webhooks/stripe`.
   Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_succeeded`,
   `invoice.payment_failed`, `charge.refunded`. Copy the signing secret → `STRIPE_WEBHOOK_SECRET`.
3. Settings → Billing → Customer portal: switch it on, allow "cancel subscription"
   and "update payment method".
4. The Nigerian price is ₦6,000 a month, built in. Only set `PRICE_NG_MONTHLY`
   (in kobo, e.g. `600000`) if you want to change it. Check your Stripe account
   can charge in NGN (Settings → Payments → currencies); if it cannot, tell the
   build session before launch.
5. Do one test payment in **test** mode first, then refund it in full, and check
   the server log shows the refund was placed and that the test subscription is
   now cancelled in Stripe (a full refund cancels it at once; if the cancel fails
   the log has one line saying billing needs a manual cancel). Do the same once
   with a second test payment and "delete my data". Both cancel calls are
   unverified against real Stripe.

### C. Twilio WhatsApp (console.twilio.com)
1. Upgrade the account from trial (a trial account refuses normal WhatsApp messages).
2. Messaging → Senders → WhatsApp senders: register your number with a Meta
   business account for STASH AI LTD (company no. 17428170).
3. Copy Account SID and Auth Token → `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`;
   the sender → `TWILIO_WHATSAPP_FROM`.
4. Set the sender's "when a message comes in" webhook to
   `https://<your-domain>/webhooks/twilio` (HTTP POST).
5. **Templates.** WhatsApp only lets a business text someone freely for 24
   hours after that person's last message. Outside that, you may only send
   message formats Meta has approved in advance ("templates"), and Meta charges
   per template sent. Stash's morning text, Sunday review, free-week, founder and
   billing notes all need one. There are 34 templates (33 for Stash, plus the
   waitlist welcome), each created twice, in `en_GB` and in `en`: 68 in all. The
   texts are in
   `stash-wt-assistant-product/stash-assistant/docs/whatsapp-templates.md`.
   In Twilio: Messaging → Content Template Builder → create each one exactly as
   written (name, language, category, body with `{{1}}` variables), submit for
   WhatsApp approval, and copy each approved template's SID (`HX…`) into the env
   var that document names (the pattern is `WA_TEMPLATE_<NAME>_<EN_GB or EN>`, for
   example `WA_TEMPLATE_WEEKLY_RECAP_EN_GB`; `.env.example` lists all 68). Seven
   have a pay button and are submitted as MARKETING, the rest as UTILITY. A
   template with no SID is never sent: what it carried waits. Submit
   `waitlist_welcome` before running `npm run waitlist:welcome -- --send`.
   Approval usually takes minutes to a day.

### D. LoopMessage (iMessage)
1. A paid sender name. Copy the API key → `LOOPMESSAGE_API_KEY`; the sender → `LOOPMESSAGE_SENDER`.
2. Webhook URL: `https://<your-domain>/webhooks/loopmessage`; set a webhook
   secret value and put the same value in `LOOPMESSAGE_WEBHOOK_SECRET`.
3. `LOOPMESSAGE_HANDLE` = the number or iMessage address people text (the public
   sign-up's "chat with Stash" link uses it).
4. Only if you want the iMessage waitlist welcome: buy LoopMessage's "init
   conversations" option and set `LOOPMESSAGE_CAN_INITIATE=1`. Without it iMessage
   buyers are not welcomed and go in `data/waitlist-unreached.csv` to email.

### E. Banks
1. TrueLayer (console.truelayer.com): a live app, redirect URI
   `https://<your-domain>/callback` → `TRUELAYER_CLIENT_ID`, `TRUELAYER_CLIENT_SECRET`,
   `TRUELAYER_REDIRECT_URI`, `TRUELAYER_ENV=live`. Live access needs TrueLayer's
   approval of the company.
2. Mono (app.mono.co): live secret key → `MONO_SECRET_KEY`.
3. Before switching either on for real people, link one of your own accounts in
   sandbox and check: transactions arrive with the right dates, a re-link
   request is recognised, and "delete my data" revokes the connection.

### F. A model key (optional)
`OPENAI_API_KEY` (gpt-4o-mini is the default). Without a key Stash still
answers from its own rules.

### G. Hosting
One always-on machine (a small VPS or Fly.io / Railway with a persistent disk).
One copy of the server only. It needs:
- Node 22.5 or newer; a disk that survives restarts for `data/`; HTTPS on your domain.
- Env: everything above, plus `CLOCK_MODE=real`, `PUBLIC_BASE_URL=https://<your-domain>`,
  `TRUST_PROXY=1` (if one proxy such as Cloudflare sits in front), `PORT`,
  `LAUNCH_DATE` left empty until the day you officially launch, then set to that
  day as `YYYY-MM-DD` (while it is empty only paid-waitlist people can get in,
  matched by phone number; on that date their 3 free months start and anyone can
  sign up),
  `ALLOWED_WHATSAPP_NUMBERS=*` and `ALLOWED_IMESSAGE_NUMBERS=*` (the single entry
  `*` means "anyone who has signed up"; a number list still works too),
  `SIGNUP_ALLOWED_ORIGINS` set to your marketing site's address (the site's form
  posts to `https://<your-domain>/api/signup`), `SIGNUP_PAGE_URL` (the public
  sign-up page, shown to a stranger who texts Stash) and `WAITLIST_PAGE_URL`
  (the waitlist page; if unset, `PUBLIC_BASE_URL` + `/waitlist` is used).
- The paid-waitlist people are read from `data/early-access-buyers.csv` on the
  host. Make it with `npx tsx scripts/early-access-buyers.ts` (needs
  `STRIPE_SECRET_KEY`) and run that again whenever you want new buyers added.
- While the system is live but the beta is not open, set `WAITLIST_MODE=1`:
  everyone who texts gets one holding reply and then nothing, and no accounts
  are made from texts. Send the one-off welcome to buyers with `npm run
  waitlist:welcome` (a dry run) and `npm run waitlist:welcome -- --send`; stop the
  server first, because the script opens the same database. Unset
  `WAITLIST_MODE` when the beta opens.
- Do **not** set `SIMULATOR=1` on the live server.
- A daily job: `npm run backup -- /backups/stash-$(date +%F).sqlite`, copied off the machine.
- Check `https://<your-domain>/api/health` returns `"status":"ok"`.

### H. Moving from the old server
The server on your Mac (port 4400) runs the old code. When the host is ready:
stop the old one, copy its `data/state.json` to the host, and run
`npm run migrate:json -- data/state.json data/stash.sqlite` once. There is also
a stray test server on port 4410 on your Mac (PID 20267); stop it with
`kill 20267` if it is not yours.

### I. Paystack (later)
Open the Paystack account for STASH AI LTD and get the secret key. No code uses
it yet; the billing code now has one place to plug it in.

### J. Decisions still open
Read the short list at the top of
`stash-wt-assistant-product/stash-assistant/reports/BUILD-SUMMARY.md` after the
overnight run. The ones that need you: the official launch date, whether to email
waitlist buyers an invite, and the wording of the texts people see.

---

## Part 2: prompt for Codex (computer use)

Paste everything below into Codex. Stay at the keyboard: it will stop and ask
you to log in, pass 2FA and confirm anything that costs money.

```
You are helping the owner of STASH AI LTD set up third-party accounts for a
service called Stash Assistant, using computer use in the browser. Read
/Users/ammad/Downloads/Projects/STASH_AI-main/docs/stash-assistant/OWNER-SETUP.md
first and follow Part 1, sections B to E, in order.

Rules:
- Never type, read aloud, paste into chat or save to any file a password, API
  key, token or signing secret. When a page shows a secret, stop and tell me
  which field it is and which env var name it belongs to; I will copy it myself
  into my password manager.
- Stop and ask me before: logging in, any 2FA step, entering card details,
  upgrading a plan, submitting anything for review, or anything that sends a
  message to a real phone number.
- Do not change anything in an account that this list does not name. Do not
  delete or edit existing webhooks, senders, products or templates; add new ones.
- Use test mode / sandbox wherever the list says so.
- My public address is not chosen yet unless I tell you: ask me for <your-domain>
  before creating any webhook, and use exactly what I give you.

Do, in order:
1. Stripe: add the webhook endpoint with the nine events listed in section B,
   then open the customer-portal settings and switch on the portal with
   "cancel subscription" and "update payment method". Tell me where the signing
   secret and the live secret key are shown.
2. Twilio: show me whether the account is still a trial. Open the WhatsApp
   sender page and tell me what is missing. Open
   /Users/ammad/Downloads/Projects/stash-wt-assistant-product/stash-assistant/docs/whatsapp-templates.md
   and create each template in Content Template Builder exactly as written
   (name, category, body, variables), once in `en_GB` and once in `en`. Show me each one before you
   submit it for WhatsApp approval. Afterwards give me a table: template name,
   status, and the env var name its SID goes in (not the SID itself if the page
   marks it as sensitive; otherwise the SID is fine, it is not a secret).
3. LoopMessage: set the webhook URL and tell me where to set the webhook secret.
4. TrueLayer: create the live app entry with the redirect URI from section E
   and tell me what approval steps the console asks for.
5. Mono: open the dashboard and tell me where the live secret key is.

At the end give me one checklist: each step, done / waiting on me / waiting on
the provider, and every env var name I still need to fill in.
```
