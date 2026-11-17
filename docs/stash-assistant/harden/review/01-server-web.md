# Review 01: HTTP surface and browser pages (Stash Assistant, commit bc4b7025)

Scope read end to end: `src/server/*` (routes, inbound, linkRoutes, verifyRoutes, splitRoutes, stripe, waitlist, adminAuth, rateLimit, replayGuard, liveGuard, lockdown, pageHeaders, proxy, sse, health, foundersRefresh, earlyAccessBuyers, securityCounters, index), the senders and verifiers in `src/transport/*`, `web/*.js`, `src/split/page.ts`, `Dockerfile`, `railway.json`, `scripts/docker-entrypoint.sh`. Read-only; nothing run against a live service. Paths below are relative to `stash-assistant/`.

Headline: the surface is better than most. Webhooks fail closed with no secret, comparisons are constant-time, every page escapes server data, CSP/no-referrer is on every HTML page, and token pages answer one generic 404. The real weaknesses are long-lived bearer tokens (billing above all), a shared-secret LoopMessage webhook, and rate limits that rest on an unverified `TRUST_PROXY=2`.

---

## (a) Route table

Auth key: **none** = anyone on the internet. **token** = unguessable 128-bit token in the path (24 base64url chars, `randomBytes(16)`, `brain/identity.ts:13`). **sig** = provider signature. **admin** = `ADMIN_SECRET` (header, bearer, or HMAC cookie), and only registered when `SIMULATOR=1`. Per-address limits use `req.ip` (IPv6 by /64) and depend on `TRUST_PROXY`.

| Method + path | Authentication | What it exposes or does | Limit |
|---|---|---|---|
| GET `/api/health` | none | commit SHA (12 chars), which providers are configured (booleans), uptime, `clock` real/virtual, store ok; with `SECURITY_WATCH_ENABLED=1` also hourly counts of failed Face ID checks, dead-link hits, bad webhook signatures, alerts since start. 200/503 | none |
| GET `/waitlist` | none | static page | none |
| GET `/assets/*` | none, except `app.js`, `onboard.js`, `chat.html`, `onboard.html` (admin only, else 404); `split.js/css` only with `SPLIT_ENABLED=1`; `verify.js` only with `PASSKEY_ENABLED=1` | everything else in `web/` (waitlist scripts, three.js vendor, bank SVGs, logos) | none |
| POST `/api/waitlist/checkout` | none | creates a waitlist entry for a typed phone and a Stripe Checkout session; returns `{url}` or `{already:true}` (**see SRV-3**) | 10/h per IP, 5/h per phone; 503 without Stripe key |
| GET `/api/waitlist/checkout/:sessionId` | Stripe session id (`cs_live_…`, regex checked, must match a stored entry) | `{status, position}`; may call Stripe retrieve | none |
| POST `/api/signup` | none (CORS: allowed origins only, no `Origin` passes) | public sign-up, same answer for everyone; background `onboard` only when number is listed or a beta founder (**SRV-6**) | 10/h per IP, 3/h per phone, 4 KB body, rate limit runs before validation |
| OPTIONS `/api/signup` | none | CORS preflight, 403 for unlisted origin | none |
| POST `/webhooks/twilio` | sig: HMAC-SHA1 over `PUBLIC_BASE_URL`+path+sorted params, constant-time. 403 if no config, no base URL, or bad sig | inbound WhatsApp to door/brain/holding | 30 texts/min per sender after sig |
| POST `/webhooks/loopmessage` | **static shared secret** in `Authorization`, constant-time, 403 if secret unset (**SRV-2**) | inbound iMessage, delivery failures | 30/min per sender after auth |
| POST `/webhooks/stripe` | sig: HMAC-SHA256 `t.rawBody`, 5 min tolerance, constant-time, 503 if no webhook secret; replay-guarded by event id | billing events, waitlist paid/refunded | none (cheap) |
| GET `/link/:token` | token (relink, add-bank, or onboarding link) | 302 to bank provider, or generic pages; demo banks only with `SIMULATOR=1` | 600/min per IP, shared with all link pages |
| GET `/link/:token/back` and the `TRUELAYER_REDIRECT_URI` path (`state` = token) | token; `state` must equal token if present | finishes bank link, rotates the token **before** asking the provider, shows result, may queue background import | same |
| GET `/pay/:token` | token (pay token, 14 days, reusable) | Stripe Checkout redirect, "all set", founder or price pages; `?session_id=` can apply a paid session | same |
| POST `/pay/:token/test` | admin, and only `SIMULATOR=1` with no Stripe key | "pretend I paid" | admin limiter |
| GET `/billing/:token` | token (the **same** pay token) | 303 to a fresh Stripe Customer Portal session (**SRV-1**) | same |
| GET `/billing/back` | none | static page | same |
| GET `/send/back` | none (`SEND_MONEY_ENABLED=1` only) | static page | same |
| GET `/protect/later` | none (`PASSKEY_ENABLED=1` only); optional token in `?t=` ends an `enrol` link | static page | same |
| GET `/s/:token`, `/s/:token/:ref` | token (split, 60 days) | first names, amounts, the asker's bank details or pay links (`SPLIT_ENABLED=1` only) | 30/min per IP |
| POST `/s/:token/:ref/paid` | token in path and in body (same value), cross-origin refused | marks that person "claimed", queues a chat note to the asker (**SRV-7**) | same |
| GET `/verify/:token`, POST `/verify/:token/options`, `/result` | token (10 min, single use, 5 fails kills it) plus passkey ceremony (`PASSKEY_ENABLED=1` only) | enrol or use a passkey; runs the action (export, reveal, remove, etc.) | 30/min per IP |
| POST `/admin/login` | admin secret in form or JSON (**only with `SIMULATOR=1`**) | sets cookie `stash_admin` | 10 failures/min per IP |
| GET `/`, `/chat` | admin (`SIMULATOR=1` only) | simulator pages | admin limiter |
| GET `/api/start-links`, `/api/personas`, `/api/scenarios`, `/api/clock` | admin | config values | admin limiter |
| POST `/api/onboard`, `/api/sim/inbound`, `/api/scenario`, `/api/clock`, `/api/reset`, `/api/users/:id/whatsapp`, `/api/users/:id/imessage` | admin, cross-site browser POSTs refused | create accounts, inject texts as a user, run scenarios, move the clock, **wipe one or all users**, toggle channels | admin limiter |
| GET `/api/users`, `/api/users/:id/state`, `/api/users/:id/thread` | admin | every user's name, phone, full state and message thread | admin limiter |
| GET `/api/stream` | admin cookie | SSE of every message and event (no connection cap) | admin limiter |
| anything else | none | JSON 404 | none |

Not present: no debug, test or sandbox route outside the admin group. The simulator transport (`transport/simulator.ts`) is a no-op that returns `ok` and is only the outbox mirror. The Dockerfile never sets `SIMULATOR`, `docs/hosting.md:23` says not to set it on Railway, and `liveGuard.ts` refuses `SIMULATOR=1` beside live Plaid/Stripe/TrueLayer/Mono settings. It does **not** check Twilio, LoopMessage or LLM keys, so a demo with `SIMULATOR=1` and real messaging keys still exposes the admin routes (behind the secret only).

---

## (b) Findings

### SRV-1 high: the pay token doubles as a 14-day reusable key to the Stripe billing portal
- File: `src/server/linkRoutes.ts:457-472` (`/billing/:token`), `src/brain/linking.ts:60-78` (`billingUrl` / `liveToken`), `src/brain/identity.ts:37-38` (`PAY_TOKEN_TTL_MS`).
- What is wrong: the billing link carries the same token as the pay link. It is created once and only replaced when near expiry (14 days). Every GET on `/billing/<token>` mints a new Stripe Customer Portal session for that person's customer id, with no check that the opener is the person (no Face ID step-up, not single-use).
- Failure scenario: a subscriber's billing text is forwarded, screenshotted, shown in a lock-screen preview, read from an access log, or is in the person's browser history. Anyone with the URL opens `https://<host>/billing/<token>` on any day for 14 days and gets a live portal: card last four, billing name/address/email, invoices, "Cancel subscription", "Update payment method". The token also sits in the Stripe `success_url` and in the edge access log (SRV-5).
- Fix: give the portal its own token: short life (15 min), single use, minted fresh each time the person texts BILLING. Never accept the pay token on `/billing`. When `PASSKEY_ENABLED=1` and the person has a passkey, put the portal behind a verify link action. In the Stripe portal configuration, turn off anything you do not need (plan changes, address edit).
- Tester check (harmless, own account only): subscribe the demo account on a Stripe test key, text BILLING, open the link, then open the **same** URL again from a different browser a day later. Expected today: both 303 to `billing.stripe.com`. After the fix: second open returns the generic expired page. Without a subscriber the route answers 404 "nothing to manage", which cannot be tested.
- Confidence: confirmed in code.

### SRV-2 medium (high if send money is on): LoopMessage webhook is a static bearer secret, no body signature, no timestamp
- File: `src/server/routes.ts:943-984`, `src/transport/loopmessage.ts:79-85` and the header comment at `:15-16` and routes `:938-941` ("UNVERIFIED scheme").
- What is wrong: authenticity is "the `Authorization` header equals `LOOPMESSAGE_WEBHOOK_SECRET`". Nothing binds the secret to the body, so whoever learns the value (LoopMessage staff or dashboard, anyone with Railway variable access, a leaked log or screenshot) can post any `message_inbound` with any `contact` and act as that person. A forged message without `message_id` and `webhook_id` also bypasses the replay guard completely (`routes.ts:950,964`), and there is no age check on an event.
- Failure scenario: with the secret, `POST /webhooks/loopmessage` with `{"event":"message_inbound","contact":"+44…","text":"YES"}` while a send-money confirmation is pending confirms it for the real person, or sends `DELETE MY DATA` or a new-payee message in their name. The bank approval step still stands between a payee and the money, and the replies go to the real person's phone, so the harm is forged actions rather than data theft. This is why it is rated by what send money adds.
- Fix: check whether LoopMessage can sign the body (HMAC) or lists source IPs; if so verify that or allow-list the IPs at the edge. If neither, keep the secret long and random, require `message_id` on every `message_inbound` (refuse without), reject events whose `timestamp` is old, and rotate the secret on any suspicion. Keep the 403-when-unset behaviour (that part is right).
- Tester check (harmless): `curl -i -X POST $BASE/webhooks/loopmessage -H 'content-type: application/json' -d '{}'` and again with `-H 'authorization: wrong'`: both must be 403 `This request was not sent by LoopMessage.` Do not try a real secret.
- Confidence: confirmed in code for the scheme. Suspected for what LoopMessage can offer (not checked, no network).

### SRV-3 medium: unauthenticated oracle: does this phone number already hold a paid early-access place?
- File: `src/server/routes.ts:572-587`, `src/server/waitlist.ts:98-105`.
- What is wrong: `POST /api/waitlist/checkout` returns `{"already":true}` when the phone has a paid entry and `{"url":…}` otherwise. `/api/signup` goes out of its way to answer identically for everyone (`routes.ts:605-611`: "a page that said you're in for a typed number would tell anyone who is a founder"); this route breaks that rule.
- Failure scenario: an attacker (or an ex-partner, or a journalist) posts a target's number and learns whether they paid for early access, one number at a time (5 per phone per hour, 10 per IP per hour). A miss also creates a pending entry and a Stripe session for the stranger's number.
- Fix: answer the same way for paid and unpaid (always `{url}`, and let Stripe or the success page handle "already paid"), or require the number to be proved first. Skip creating a new entry until the person comes back from Stripe.
- Tester check: on a build with a Stripe key, `curl -s -X POST $BASE/api/waitlist/checkout -H 'content-type: application/json' -d '{"phone":"<your own number that HAS paid>"}'` gives `{"already":true}`; with a number that never paid it gives `{"url":…}`. Use only your own numbers. Without `STRIPE_SECRET_KEY` the route answers 503 first and the oracle cannot be seen.
- Confidence: confirmed in code.

### SRV-4 medium: every per-address limit rests on a `TRUST_PROXY=2` that the docs call "not verified"
- File: `src/server/proxy.ts`, `docs/hosting.md:30,45`, uses at `routes.ts:430` and every limiter.
- What is wrong: behind Railway, a wrong hop count either makes all callers one address (case 1) or lets a caller choose their address (case 2). Case 1 is the likely failure and is a denial of service: 10 sign-ups per hour for the whole world (the limiter counts before validation, so empty `{}` posts use it up), 10 wrong admin tries per minute lock the owner out, 30 `/s` or `/verify` hits per minute for everyone, 600 link-page hits per minute for everyone.
- Failure scenario: one script posting 11 empty bodies to `/api/signup` stops all real sign-ups from the shared bucket for an hour.
- Fix: read the caller from the header Railway documents (`X-Real-IP`), as the docs already plan; run the documented two-minute check after each deploy that touches the proxy; count the sign-up limit after validation or by phone first.
- Tester check: run the exact check in `docs/hosting.md:45` ONCE (eleven empty sign-ups: expect ten 400 then 429). **Warning: this blocks the form for that address's bucket for an hour; do it last.** Then, from a second network, repeat with a different `X-Forwarded-For: 203.0.113.7` header on each request. If any of those succeed after the first 429, case 2 (spoofing) is real. If a request from a *different* real network also gets 429, case 1 is real.
- Confidence: suspected (depends on live Railway header shape, not visible from the code).

### SRV-5 medium: bearer tokens travel in URL paths, so they land in access logs and in the provider's `state`
- File: `src/server/linkRoutes.ts:280,364,381,457`, `splitRoutes.ts:113`, `verifyRoutes.ts:164`, `linkRoutes.ts:116` (`callbackUrl` and `state` = token), `src/server/stripe.ts` `success_url`.
- What is wrong: `/link/<token>`, `/pay/<token>`, `/billing/<token>`, `/s/<token>`, `/verify/<token>` put the credential in the path, so Railway's HTTP logs, any log drain, and browser history hold live credentials (24 h to 60 days). The first-link callback also sends the token to TrueLayer/Plaid/Mono as OAuth `state` (`back()` checks `state === token`), which turns the bank provider's logs into another copy. The app itself logs none of this and no-referrer is set (good).
- Failure scenario: anyone with access to Railway logs or a drain reads `/pay/<token>` for a person and then uses SRV-1.
- Fix: for pay/billing and the bank callback use a separate short-lived `state` that maps to the token server-side; shorten lifetimes; accept the logs as sensitive and restrict who can read them. For split pages, which must stay linkable, accept the risk but shorten 60 days.
- Tester check: nothing safe to send. Check Railway's log retention settings.
- Confidence: confirmed in code for the URL shapes. Suspected for what the host logs.

### SRV-6 low: a stranger typing a known number can make Stash text that person and flip a pending account
- File: `src/server/routes.ts:632-685`, `src/brain/onboard.ts:178-212` (`signUpAgain`), `:137-154`.
- What is wrong: `/api/signup` is public. When the number belongs to an account that has texted Stash, `signUpAgain` sends "You're already set up. Just text me anytime." (once a day per number, not in quiet hours). When the account has not texted yet and has nothing at stake, anyone can change its app choice and consent time and clear its name and email (`CLEAR_DISPUTED_SIGN_UP = true`), which also rewrites the held welcome to "Hey there".
- Failure scenario: a stranger enters a founder's number and gets that person an unwanted text each day; or enters a friend's pending number with a different name and wipes it. Limits: 3 per phone per hour, 10 per IP per hour (see SRV-4). The design note says this is deliberate and bounded, so this is a griefing risk and a cost, not a data leak.
- Fix: drop the "already set up" text for sign-up form calls (the person is already texting Stash), or send it only if the sign-up came with a signed-in proof; stop letting a form change a pending account's channel at all.
- Tester check (own number only): with a test account that has texted Stash, `curl -X POST $BASE/api/signup -H 'content-type: application/json' -d '{"name":"T","phone":"<own number>","email":"t@example.com","app":"imessage","country":"GB","consent":true}'` returns the usual `ok:true` page; within a minute your phone gets "You're already set up. Just text me anytime." once, and not again for 24 h.
- Confidence: confirmed in code. It needs the number to be on the allow-list or a beta founder for an account to exist.

### SRV-7 low: any person on a split link can mark any other person's share as paid
- File: `src/server/splitRoutes.ts:123-148`.
- What is wrong: `/s/<token>` lists every person with their ref, and `POST /s/<token>/<ref>/paid` needs only the path token plus the same token in the body, so one participant can post the tap for another. The asker then gets "Jay says they've paid £20. Has it arrived?" about someone who did not. The page also gives every link holder the asker's bank details for 60 days; that part is by design.
- Fix: accept that the link is a group secret and say so, or give each person their own per-person token and verify it on the POST (the path already has a per-person ref; make it unguessable and the only thing the POST accepts for that person). Offer "cancel link" on the asker's side.
- Tester check (own split only): create a split of £2 with two named people on the demo, `curl -i -X POST $BASE/s/<token>/<other-ref>/paid -d t=<token>` with no `Origin` header returns 303 and the asker's chat gets the claim note. No money moves.
- Confidence: confirmed in code.

### SRV-8 low: the admin cookie is a fixed HMAC of the secret with no server-side expiry or logout
- File: `src/server/adminAuth.ts:42-44,84-89,113-117`.
- What is wrong: the cookie value never changes while `ADMIN_SECRET` stays the same, `Max-Age=8h` is only a browser hint and the server never checks age, and there is no logout. A copied cookie works for ever. The failure counter is per address, so on a shared address (SRV-4 case 1) a scanner can lock the owner out. Only applies when `SIMULATOR=1`.
- Fix: put an issue time and a random id in the cookie and check expiry on the server; add `/admin/logout`; rotate on login.
- Tester check: `curl -i $BASE/` — a JSON 404 means the simulator is off (expected on a live demo per `docs/hosting.md:23`); a 401 login page means it is on and this finding and the admin routes in the table apply. `curl -i $BASE/api/users` should be 404 (off) or 401 (on), never 200.
- Confidence: confirmed in code.

### SRV-9 low: `/api/health` tells strangers more than needed
- File: `src/server/routes.ts:531-542`, `src/server/health.ts`.
- What is wrong: it shows the commit SHA, which of Stripe, LLM, TrueLayer, Mono, WhatsApp and iMessage are configured, the uptime, and whether the clock is `virtual`. With `SECURITY_WATCH_ENABLED=1` it also shows how many bad webhook signatures and failed Face ID checks were counted this hour, which tells a prober whether its probing is noticed.
- Fix: return only `{ok}` to the public and keep the detail behind the admin secret or a separate monitoring token (Railway's check only needs the status code).
- Tester check: `curl -s $BASE/api/health`.
- Confidence: confirmed in code.

### SRV-10 low: rotate-on-claim lets any link holder burn the person's link, and re-link even hands back the new token
- File: `src/server/linkRoutes.ts:195-229` (`relinkBack`), `:326-362` (`back`).
- What is wrong: `/link/<token>/back` replaces the token before the provider is asked, with no provider code needed. Anyone who holds the old URL can call it to kill the person's live link. On the re-link path the failure page then prints `Try again` pointing at the **new** token (`:227-228`), so the caller keeps access after rotation. On the first-link path `failLink` sends the person a fresh link by text.
- Fix: only rotate after the provider returns a valid code for this token; never print a replacement token to the caller.
- Tester check (own account): with your own re-link or first-link URL, open `/link/<token>/back` with no query. Expected today: page says it did not link and, for re-link, offers a new `/link/<newtoken>`; the old token no longer works.
- Confidence: confirmed in code. Whether each provider's `finish` also binds the code to the start (PKCE or Plaid link token) is outside this scope and not traced.

### SRV-11 low: unauthenticated waitlist writes grow a flat file with a synchronous rewrite
- File: `src/server/waitlist.ts:98-105,70-82`, `routes.ts:572-587`.
- What is wrong: each new phone adds an entry and rewrites the whole `data/waitlist.json` with `writeFileSync` on the event loop. Nothing caps the number of entries.
- Failure scenario: a spread-out sender posts many different numbers (10 per IP per hour, more with many IPs) and the file and each write grow without bound, blocking requests during writes.
- Fix: cap pending entries and expire them (for example 30 days), move to SQLite, or create the entry only when Stripe says the session started.
- Tester check: none that is safe; check the file size on the volume.
- Confidence: confirmed in code.

### SRV-12 low: every token lookup is a linear scan of all users
- File: `src/brain/linking.ts:80-167`, `src/split/token.ts:45-60`, `src/lock/verifyLink.ts:61-72`, `linkRoutes.ts:281` (up to four scans plus the dormant scan per `/link/<token>`).
- What is wrong: a dead-token request costs O(number of users) several times, and the limits are per address (600/min on link pages).
- Failure scenario: a distributed flood of random `/link/<garbage>` costs CPU proportional to the user base and slows real people's replies on the single process.
- Fix: keep `Map<token, userId>` indexes updated where tokens are issued and cleared.
- Tester check: not worth probing on the demo.
- Confidence: confirmed in code. Impact grows with users.

### SRV-13 low: a handful of free-text and third-party items worth a decision
- Door lines: `DOOR_LINES_PER_DAY` is 500 in total (`rateLimit.ts:116`), so an attacker with many numbers can use up the day's budget and real prospects then get no reply, and each line is a paid send (`routes.ts:692-701`).
- The waitlist page loads CSS from Google Fonts and Fontshare (`pageHeaders.ts:38-42`, `waitlist.html:9-12`), so visitors' IPs go to two third parties, with no integrity hash (dynamic CSS cannot have one). Self-host the fonts if the privacy page says otherwise.
- The first `enrol` Face ID link (`verifyRoutes.ts:173-184`) lets whoever opens it in its 10 minutes add the first passkey; it is single use, but a forwarded link works. This is the documented trust in the chat channel and `PASSKEY_ENABLED` is off by default.
- Confidence: confirmed in code.

---

## Checked and fine (do not re-check)

- Twilio: 403 when `TWILIO_AUTH_TOKEN`, `PUBLIC_BASE_URL` or the signature is missing; HMAC-SHA1 over base+path+sorted params; length check then `timingSafeEqual` (`transport/twilio.ts:131-147`); `Host`/`X-Forwarded-Proto` fallback only with `SIMULATOR=1`. Allow-list, replay on `MessageSid` (inside signed data), sender limit all run after the signature.
- LoopMessage secret unset gives 403 for every request, in the simulator too; comparison is constant-time (length mismatch short-circuits, which leaks only length).
- Stripe: signature checked on the raw body with 300 s tolerance and `timingSafeEqual`, 503 with no webhook secret, replay guard by event id, amount and currency checked before a waitlist place or a subscription grant (`routes.ts:558-569`, `linkRoutes.ts:405-418` rechecks the metadata token).
- Admin routes are not registered unless `SIMULATOR=1` and a 16+ char secret; the server refuses to start half-set or beside live Plaid/Stripe/TrueLayer/Mono settings; the secret is never accepted in a URL; cross-site browser POSTs to admin routes are refused (`fromAnotherSite`).
- `@fastify/static` 10.1.6 normalises `.`, `//`, `\` and `..` before `allowedPath` runs (`node_modules/@fastify/static/index.js:274-300,653-690`), so the panel-asset block cannot be bypassed; `npm audit --omit=dev` reports 0 vulnerabilities in this checkout.
- XSS: every server value in `linkRoutes.ts`, `verifyRoutes.ts` and `split/page.ts` goes through `esc()`; payee URLs are https-only and host-checked in `split/rails.ts:345-349`; no `innerHTML` anywhere in `web/` (`app.js:3` and a grep confirm), and `verify.js` writes reveal text with `textContent`.
- Headers: a CSP with `default-src 'none'`, `frame-ancestors 'none'`, `base-uri 'none'`, `no-store`, `nosniff`, noindex on every HTML page, a catch-all strict set for any unlisted page, HSTS on https, `no-referrer` on token pages, and `nosniff` + `no-store` on every non-HTML answer (`routes.ts:449-466`).
- CORS: only `/api/signup` answers CORS, and only for listed origins; `Origin: null` is refused. Cross-site form posts to `/api/signup`, `/s/.../paid` and `/verify/*` are refused by Origin / Sec-Fetch-Site.
- Token pages answer the same generic 404 whatever the reason, tokens are 128-bit, the split token must match `^[A-Za-z0-9_-]{22}$` and be unique, verify links are single use with a 10-minute life and 5 failures, link tokens last 24 h.
- No open redirect: redirects go only to provider URLs returned by the providers or to fixed same-origin paths; `/protect/later` ignores its `app` query for anything but a tip line.
- Error handling: `setErrorHandler` turns all 4xx into one fixed sentence and 5xx into "Something went wrong on our side" with only `errorName` logged; no stack trace reaches a caller. Only admin routes echo `err.message` (`routes.ts:312-318`).
- Media fetch: https only, host allow-list on every redirect hop, credentials sent only to `api.twilio.com`, byte cap (`media/fetch.ts`).
- Dockerfile: no secret copied (`.dockerignore` removes `.env*`, `data/`, `out/`), runs as `node` after `setpriv`, `SIMULATOR` not set, node as PID 1 with health check. `RUN_BEFORE_START` runs only with Railway variable access.
- SSE `/api/stream` is admin only; no connection cap but behind the secret.
- Webhook flood cost: signature check precedes everything and costs one HMAC; 256 KB global body limit; `/api/signup` 4 KB.
