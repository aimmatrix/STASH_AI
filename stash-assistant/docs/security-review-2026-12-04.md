# Stash Assistant: security review, 4 December 2026

Reviewed the assistant server at `feat/stash-assistant-product` `38a863ed` and the live demo service (Railway `STASH_AI`, code
`4e339275`). The app, its Supabase functions and the site were reviewed the same day in `docs/security/review-2026-12-04.md` on `main`.

## Result

No way into another person's data was found. Two small code fixes were made, three protections that were already built were switched
on, and four things are left that only the owner can do.

## What was checked

- **Live service, from outside.** The control panel, the admin API and the panel's scripts are not there (404). Every page carries its
  security headers. A made-up `X-Forwarded-For` does not dodge the per-address limits: 66 calls with 66 different made-up addresses got
  60 answers and then 6 refusals, so Railway replaces the header and `TRUST_PROXY=2` is right. `docs/hosting.md` had this as not verified.
- **Live settings.** `SIMULATOR` is unset, `STORE_KEY` and `BANK_TOKEN_KEY` are set, Plaid and TrueLayer are on their sandboxes, no
  Stripe key is set, the two allow-lists hold numbers written by hand (not `*`).
- **Who can reach what.** Every route in `src/server/routes.ts`, `linkRoutes.ts` and `requestRoutes.ts`: the webhooks check a
  signature or shared secret before anything else, link tokens are 128 random bits with an expiry, a POST from another site is refused,
  and a wrong token always gets the same dead-link page.
- **Code added since the 24 November review.** Fena, Lunch Flow, the bank search box, pay requests and group links, "Pay with Stash",
  the send-back page. Lunch Flow reads one key's own banks, and only numbers on `LUNCHFLOW_PHONES` are sent to it.
- **Pictures.** Fetched only over https from the provider's own hosts, redirects checked at every hop, size and type decided by the
  bytes.
- **The model.** Bank text and the person's own words go in as data, cleaned, with account numbers, emails and phones masked, and a
  text that reads as an attack is not sent at all. A reply cannot carry a link, code or a figure the engine did not produce.
- **The repository.** No key, real phone number or data file is committed under `stash-assistant/`. The repository is private.
- **Packages.** No high or critical advisory (two moderate ones, in build tooling).

## Fixed in this change

| # | Severity | Finding | Fix |
|---|----------|---------|-----|
| 1 | Low | `POST /webhooks/fena` is unsigned (Fena does not sign), so anyone could call it, and each call with an id made one request to Fena with our key. The only limit was per address, so many addresses together could use up the allowance every person's bank sync shares. | A cap for all callers together (`FENA_HOOK_LOOKUPS`, 120 a minute) and one lookup per consent per minute. Past the cap the notice is still answered 200 and nothing is asked. |
| 2 | Low | The same route wrote the caller's `eventName` into the log as sent. | Letters, figures, dot, dash and underscore only. |
| 3 | Low (wording) | With `SAFETY_ANSWERS_ENABLED=1`, "can you move my money" told someone whose bank cannot pay yet "I only set a payment up when you ask me to". | They keep the beta's "not yet" line (`safetyTurn.ts`, `cannotPay`). This is what made the switch safe to turn on. |

Tests: `test/securityReview1204.spec.ts`.

## Switched on with this change (demo)

- `SECURITY_WATCH_ENABLED=1`: counts dead-link hits, bad webhook signatures and failed checks, and writes one `security:` log line when
  a count passes its limit. Counts only, nothing about a person.
- `SCAM_GUARD_ENABLED=1`: when a message has the shape of a known scam ("my bank told me to move my money to a safe account"), one
  warning line is added to the reply, at most once a day.
- `SAFETY_ANSWERS_ENABLED=1`: "is my data safe", "is this really Stash" and "can you move my money" get a written answer, never a
  model's.

Still off, on purpose:

- `PASSKEY_ENABLED` (Face ID): a passkey belongs to the web address it was made on, and the demo is on a temporary Railway address.
  It waits for the final address (runbook section 10).
- `DORMANT_GUARD`: without Face ID, a quiet number proves itself by signing in to the same bank account again, and a bank can give the
  same account a new id after a new consent, which would lock the real person out. It waits for Face ID.

## The owner's items, done the same evening (4 Dec)

The owner asked for the four items below to be done. What each became:

1. **Backups now leave the volume.** A private Railway bucket (`stash-backups`, Amsterdam; the server runs in US East) holds a copy of
   each verified daily backup, with `erasures.log` beside it. The bucket deletes objects after 30 days (an S3 lifecycle rule, set and
   read back through the S3 API). `BACKUP_S3_*` is set on the demo service. With it on, the volume keeps 7 daily copies, not 30.
   LIMIT: the bucket is in the same Railway account as the server. It survives a lost or wiped volume, not a lost account. Production
   should use a bucket at another provider (`docs/hosting.md` section 6).
2. **Alerts reach a phone.** New setting `ALERT_TEXT_TO` (the owner's own number): a change into or out of degraded and each
   `security:` line are sent to it as an iMessage (`src/server/alerts.ts`); the `security:` lines now reach the alerts and not only the
   log. At most 6 texts an hour, never the daily summary, the number is never logged. LIMIT: when iMessage itself is down the text
   cannot arrive. `ALERT_WEBHOOK_URL` (Slack or Discord) is still unset and still worth adding, with an uptime monitor on `/api/health`.
3. **The xAI key is off the server.** `XAI_API_KEY` and `XAI_MODEL` were deleted on Railway, so "do you train AI on my data" now gets
   the written answer. STILL FOR THE OWNER: revoke the key itself at xAI (console.x.ai, API keys); only the account holder can.
4. **The sign-up email is no longer given to Stripe.** Decision: Stash does not ask for the email in the chat (one more question for
   everyone). The checkout simply carries no `customer_email`, and Stripe asks the person paying for theirs. The sign-up email is
   still stored (the data export shows it; Mono needs one in Nigeria), and Stash itself sends no email.

## Still for the owner

- Revoke the xAI key at xAI.
- A chat webhook (`ALERT_WEBHOOK_URL`) and an uptime monitor, so an alert does not depend on iMessage.
- For production: a backup bucket at another provider, and a rehearsed restore (`docs/hosting.md`, checklist item 10).
- The runbook's section 12 list (two-factor sign-in everywhere, ICO fee, data agreements, a penetration test) still stands.

## Second pass, the same day (4 Dec, evening)

The owner asked for the security to be reviewed again and made better. This pass looked for what the first two left.

**Checked again, nothing new found.** Every route against the route table; the live demo from outside (the admin and control-panel
routes answer 404, a path with `..` answers 400, unsigned Twilio and LoopMessage webhooks answer 403, the Stripe webhook answers 503
while its secret is unset, a cross-site sign-up answers 403); the link tokens, the rate limits, the replay guard, the Dockerfile and
the Railway settings. No new way into another person's data was found.

**What was weak: the scam guard only talked.** `SCAM_GUARD_ENABLED=1` added one warning line as the LAST line of the reply, and a
reply that returned early (a written answer) carried no warning at all. A person being coached by a scammer could read the warning
and still be walked through "send £250 to sort code ..., account ...". The money limits were the only stop.

**Fixed in this change (all inside `SCAM_GUARD_ENABLED`; unset, nothing changes):**

1. **The warning leads the reply**, and is its own message when the two do not fit in one (`src/brain/router.ts`).
2. **The scam hold.** A message with a scam's shape starts a 24-hour hold (`state.flags.scamHold`, a time only, never the words). While
   it lasts Stash sets up no payment to anyone new: typed details, a name it does not know, Pay with Stash, a payee saved less than a
   day ago, and a booked payment that falls due all get one plain line (`SCAM_HOLD_LINE`). It saves no new payee either. A payee
   saved more than a day ago is paid as before. No reply lifts the hold (the scammer writes the replies too); a hold whose time
   cannot be read still holds. The check is in `execute()`, the one place every payment passes, and at each place a payee is saved.
3. **A "safe account" is never a payee.** A name, an account name or a reference that says safe, secure, safety, holding or protected
   account is refused and starts the hold, with or without an earlier warning (`SCAM_PAYEE_NAME`).
4. **The owner hears about it.** With `SECURITY_WATCH_ENABLED=1` a refused payment sends one `security:` line an hour to the alerts
   (and so to `ALERT_TEXT_TO`): someone may be being scammed right now. `/api/health` counts scam-shaped messages and refused
   payments for the hour. No name, number or word of the message is in the line or the count.
5. **Three more headers on every page**: `X-Frame-Options: DENY` (older browsers ignore `frame-ancestors`),
   `Cross-Origin-Opener-Policy: same-origin`, and a `Permissions-Policy` that grants nothing (no camera, microphone, location or
   Payment Request sheet). Face ID does not need any of them.

Tests: `test/sendMoneySecurity.spec.ts` (the hold), `test/scamGuard.spec.ts` (the line leads), `test/pageHeaders.spec.ts` (the
headers), `test/securityClaims.spec.ts` (the new public claim `scam-hold`).

**Looked at and left alone, with the reason:**

- Locking out an address after bad webhook signatures: with `TRUST_PROXY` unset every caller shares one address, so one bad caller
  would lock out the real provider. The secrets are long; the rate limit already covers guessing.
- `DORMANT_GUARD` and `PASSKEY_ENABLED`: unchanged, for the reasons above.
- A notice when a number first texts from a second app (iMessage and WhatsApp): worth doing next, but it changes what every tester
  sees, so it is the owner's call. (Built on 5 Dec 2026 at the owner's request: see the end of this note.)

**What the hold does not do.** It reads the person's own words by fixed rules, so a scam described in other words is not caught. It
cannot stop a payment made in the bank's own app. The limits (£250 a payment, £500 a day, £100 to a payee saved today) still apply
to everyone.

## 5 Dec 2026: the second-app notice (`SECOND_APP_NOTICE_ENABLED=1`; unset, nothing changes)

**The gap.** Stash knows a person by their phone number, on WhatsApp and on iMessage. A number that moves to someone else (a SIM
swap, a recycled number) can text in on the app the real person never used, and nothing told the real person.

**What it does.** When a number that has texted on one app texts for the first time on the other, the person is told once, on the
app they already use: "Your number just texted Stash on iMessage for the first time. If that was you, there's nothing to do. If it
wasn't, email support@stashai.co.uk." The owner gets one `security:` line (the first in the hour, `SECURITY_WATCH_ENABLED=1`), and
`/api/health` counts them for the hour. No name, number or word of a message is in the line or the count.

**What it does not do.** It holds and refuses nothing: money still has its own checks (approval at the bank, the limits, the scam
hold, Face ID when that is on). When the first app is WhatsApp and their last text there is more than 24 hours old, WhatsApp does
not let the notice through; the owner's line is still written. A person told once about an app is not told about it again.

Code: `src/transport/outbox.ts` (the first text is marked as it is recorded), `src/transport/trust.ts` (`firstAppOf`),
`src/brain/secondApp.ts` (the notice; it never throws into the turn), `src/transport/index.ts` (`SendOptions.channel`).
Tests: `test/secondAppNotice.spec.ts`, `test/securityClaims.spec.ts` (the public claim `second-app-notice`).

