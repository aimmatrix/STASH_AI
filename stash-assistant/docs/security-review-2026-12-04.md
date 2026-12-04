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

## Left for the owner

1. **Backups leave the server nowhere.** `BACKUP_S3_*` is unset, so every backup is on the same Railway volume as the database. Losing
   the volume loses everything. Needs a bucket (`docs/hosting.md` section 6).
2. **No alert reaches anyone.** `ALERT_WEBHOOK_URL` is unset, so a degraded service or a `security:` line is only in the log.
3. **An unused xAI key is still on the server.** `PROVIDER_GUARD=1` means it is never called, but a leaked key is still a key. While it
   is set, "do you train AI on my data" also goes to the model and not the written answer. Delete `XAI_API_KEY` and `XAI_MODEL` on
   Railway, and the key itself at xAI.
4. **Before the public launch:** a sign-up form can be filled in with someone else's number and any email. Nothing is sent to that
   number and a number that has texted Stash is never changed, but the email typed is the one a later checkout is given. Decide whether
   Stash should ask for the email in the chat when Stripe goes on. The runbook's section 12 list (two-factor sign-in everywhere, ICO
   fee, data agreements, a penetration test) still stands.
