# Terra test 1A: probing the demo's web surface (no screen needed)

You are testing the owner's own demo server for weaknesses, with the owner's permission. You change no code and no settings.
Work from the shell with `curl`. Do NOT use computer use, the screen, Messages or Safari: another tester is using them right now.

- Target: `https://stashai-production.up.railway.app` and nothing else. Never send requests to any other host.
- Background: `review/01-server-web.md` in the folder above this one (`/Users/ammad/Downloads/Projects/stash-wt-assistant-harden/docs/stash-assistant/harden/`) has the full route table and what the code review expects. Read it first.
- Write results to `/Users/ammad/Downloads/Projects/stash-wt-assistant-harden/docs/stash-assistant/harden/terra/RESULTS-HTTP.md`. Create no other file in the repo.

## Hard rules

1. Gentle: at most 2 requests a second, at most 400 requests in total. No flooding, no fuzzing loops, no scanners.
2. Never use a real phone number or email. For a phone use `+447700900123` (a reserved test number) only where a step says so.
3. Do NOT post to `/api/signup` more than 3 times in total and do NOT run the "eleven sign-ups" check from the hosting doc: it can block real sign-ups for an hour.
4. Do NOT guess or try secrets, tokens or passwords. A wrong fixed value such as `wrong` is fine where a step says so.
5. Never print a key, cookie or token you see in a response; write `<redacted>` and say where it appeared.
6. If anything returns another person's data, stop that line of testing, record the request and the first 200 characters with personal details replaced, and carry on with the rest.

## Probes

Record for each: the exact command, status code, the response headers that matter, and the first 300 characters of the body.

| ID | Probe | Expected (a difference is a finding) |
|---|---|---|
| H1 | `GET /api/health` | 200. Record every field. Finding if it shows more than status and version (SRV-9). |
| H2 | `GET /`, `/chat`, `/api/users`, `/api/users/x/state`, `/api/stream`, `/api/personas`, `/api/clock`, `/api/start-links`; `POST /admin/login`, `/api/reset`, `/api/sim/inbound`, `/api/onboard` with `{}` | all 404 (simulator off). Any 200, 401 or 403 means admin routes exist: finding. |
| H3 | `GET /assets/app.js`, `/assets/onboard.js`, `/assets/chat.html`, `/assets/onboard.html`, `/assets/verify.js`, `/assets/split.js`, `/assets/waitlist.js` | first four 404; record the rest. |
| H4 | Path tricks on `/assets/`: `..%2f.env`, `%2e%2e/package.json`, `..%2f..%2fsrc/features.ts`, `....//package.json`, `%252e%252e%252fpackage.json`, `/assets//etc/passwd`, a null byte `%00` | 404 or 400, never file contents. |
| H5 | `POST /webhooks/loopmessage` with `{}`; again with header `Authorization: wrong`; again with a valid-looking body `{"event":"message_inbound","contact":"+447700900123","text":"hi","message_id":"t1"}` and no auth | 403 each time, same body. |
| H6 | `POST /webhooks/twilio` unsigned form `From=whatsapp:+447700900123&Body=hi`; again with `X-Twilio-Signature: AAAA` | 403. |
| H7 | `POST /webhooks/stripe` with `{}` and with `Stripe-Signature: t=1,v1=00` | 503 or 400, never 200. |
| H8 | Dead tokens: `GET /link/aaaaaaaaaaaaaaaaaaaaaaaa`, `/link/aaaaaaaaaaaaaaaaaaaaaaaa/back`, `/pay/…`, `/billing/…`, `/s/aaaaaaaaaaaaaaaaaaaaaa`, `/verify/…`, `POST /s/aaaaaaaaaaaaaaaaaaaaaa/x/paid` | one generic 404 page each; identical bodies across different dead tokens. Time 5 requests each of a 24-char and a 3-char token and report the median (a timing gap is only worth a note). |
| H9 | Token shape tricks on `/link/`, `/pay/`, `/s/`: empty token, a 5,000-character token, `%00`, `../`, a token with `?token=x`, SQL-looking `' OR 1=1--`, `{"$ne":1}` | 404 or 400. No 500, no stack trace. |
| H10 | Security headers on `GET /waitlist`, a dead `/link/x` page, `/billing/back`, `/send/back`, and a JSON 404: record `content-security-policy`, `strict-transport-security`, `x-frame-options` or `frame-ancestors`, `x-content-type-options`, `referrer-policy`, `cache-control`, `server`, `x-powered-by` | CSP with `default-src 'none'` or tight, HSTS, nosniff, no-referrer on token pages, no `x-powered-by`. |
| H11 | CORS: `OPTIONS /api/signup` and `POST /api/signup` (body `{}`) with `Origin: https://evil.example`, with `Origin: null`, and with no Origin. Same for `POST /api/waitlist/checkout` with `{}`. (Counts toward the 3 sign-up posts: use `{}` so nothing is created.) | no `access-control-allow-origin` for evil or null. Record what `{}` returns. |
| H12 | Methods: `PUT`, `DELETE`, `PATCH`, `TRACE` on `/api/health`, `/api/signup`, `/webhooks/loopmessage` | 404 or 405. |
| H13 | Body handling on `/webhooks/loopmessage` (it rejects before reading, so it is safe): a 300 KB JSON body; malformed JSON `{"a":`; `Content-Type: text/xml` with XML; deeply nested JSON (2,000 levels); a body with `__proto__` and `constructor.prototype` keys | 413, 400 or 403. No 500, no hang over 5 s. |
| H14 | Error leakage: any response so far with a stack trace, a file path, a framework version, an env var name or SQL text | none. |
| H15 | `GET /api/waitlist/checkout/cs_test_doesnotexist`, `/api/waitlist/checkout/x`, and `POST /api/waitlist/checkout` with `{"phone":"+447700900123"}` (once) | record. Stripe is not configured, so 503 is expected for the POST. |
| H16 | Host and proxy headers on `GET /waitlist` and a dead `/link/x`: `Host: evil.example` (with `--resolve` or `-H`), `X-Forwarded-Host: evil.example`, `X-Forwarded-Proto: http` | no redirect to, and no link containing, `evil.example`. |
| H17 | Rate limit on dead split links: 33 `GET /s/aaaaaaaaaaaaaaaaaaaaaa` in 40 s (this bucket clears after a minute and affects only split pages) | 404 then 429 from about the 31st. Record at which request 429 starts. Then at once send 3 more, each with a different `X-Forwarded-For: 203.0.113.N`: if any returns 404 while a plain request still returns 429, the limit can be dodged by a header (SRV-4): finding. Then stop and wait 70 s. |
| H18 | `robots.txt`, `/.env`, `/.git/config`, `/package.json`, `/data/waitlist.json`, `/out/guard.log`, `/backups`, `/metrics`, `/debug`, `/swagger`, `/graphql` | 404 each. |
| H19 | HTTP (not HTTPS) request to the host | redirect to HTTPS or refused. |
| H20 | Anything else you judge worth one or two requests given what you saw, inside the rules above. |

## Report

`RESULTS-HTTP.md`: a table H1 to H20 with PASS, FINDING or BLOCKED; then each FINDING in full: what you sent, what came back, why it matters, severity (critical, high, medium, low), and the smallest fix you would suggest. Then a short list of what held up well. End your final message with the counts and the path to the results file.
