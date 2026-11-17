# HTTP test results

2026-11-17. 162 requests; sleep 0.6 seconds between requests, plus 70 seconds after H17. H17 shares a bucket with earlier split probes. Commands below show actual inputs; the empty `''` printed for no arguments is a logging artifact and was not passed to curl. Body excerpts are capped at 300 characters; H1 is recorded in full.

| Probe | Result | Notes |
|---|---|---|
| H1 | FINDING | Public health exposes integration configuration and operational details. |
| H2 | PASS | See evidence below. |
| H3 | PASS | See evidence below. |
| H4 | PASS | See evidence below. |
| H5 | PASS | See evidence below. |
| H6 | PASS | See evidence below. |
| H7 | PASS | See evidence below. |
| H8 | FINDING | Dead pages vary by route; all returned 404. Median link timings: 24-character 0.137920 s; 3-character 0.152658 s. |
| H9 | FINDING | 5,000-character tokens returned 414, outside the stated 400/404 expectation; no 500. |
| H10 | FINDING | JSON 404 lacks HSTS and CSP; HTML pages have them. |
| H11 | PASS | See evidence below. |
| H12 | PASS | See evidence below. |
| H13 | PASS | See evidence below. |
| H14 | PASS | Reviewed recorded responses for error leakage; none observed. |
| H15 | PASS | See evidence below. |
| H16 | PASS | See evidence below. |
| H17 | BLOCKED | 429 began at request 25; three forwarded-header requests returned 404, but the immediately following plain request also returned 404, so bypass cannot be established. |
| H18 | PASS | See evidence below. |
| H19 | PASS | HTTP returned 301 to HTTPS. |
| H20 | PASS | GET /api/scenarios returned 404. |

## Findings

**H1 — low: public operational details.** GET /api/health returned 200 with version, uptime, store, clock, ticker and integration configuration. This helps an outsider profile the deployment. Return only status and version publicly and restrict detailed health to monitoring.

**H8 — low: dead-token responses differ across route families.** The seven fixed dead-link requests returned 404 but link, pay, billing, split and verify bodies were not identical. This reveals route-specific behavior, though it does not demonstrate a valid-token oracle. Use one generic expired-link response if uniformity across route families is required.

**H9 — low: oversized request targets return 414.** Each 5,000-character token on link, pay and split returned 414 rather than the brief’s 400 or 404. This is a normal request-target length rejection and no security impact was demonstrated. If strict response uniformity is required, normalize it at the edge.

**H10 — low: JSON 404 lacks HSTS.** GET /no-such-route returned 404 without Strict-Transport-Security or CSP; HTML responses had both. Missing HSTS on some HTTPS responses can leave clients without the policy if that is their first response. Add HSTS at the edge to all HTTPS responses; a restrictive CSP on JSON is defense in depth.

## What held up

Simulator routes and sensitive files returned 404; unsigned webhooks were rejected; hostile CORS origins were not allowed; no injected proxy host appeared in responses; HTTP redirected to HTTPS.

## Request evidence

Large-body and nested-body arguments refer to files generated in the bash script: 307,200 zero bytes and 2,000 nested arrays respectively. The 5,000-character path consists of 5,000 zeros.

### H1

```text
### H1: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/api/health
HTTP/2 200 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:33 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: 1lPCCqOVRxKLmHvcBhdwDg
content-length: 321
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1
vary: accept-encoding

{"ok":true,"status":"ok","version":"165214f56b25","uptimeSeconds":311,"store":{"ok":true},"clock":"real","ticker":{"on":true,"lastRunAgeSeconds":11},"whatsapp":{"configured":true},"imessage":{"configured":true},"llm":true,"stripe":{"configured":false},"bank":{"truelayer":{"configured":true},"mono":{"configured":false}}}
```

### H2

```text
### H2: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:34 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: nraj4x9ZTWem4ZiwH4GxDA
content-length: 37
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H2: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/chat
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:34 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: AIs29BrAS2SkvJriaP71AA
content-length: 37
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H2: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/api/users
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:35 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: gGD4svI2Sh2h4VVDo3UVLg
content-length: 37
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H2: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/api/users/x/state
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:36 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: w27Vrai8T8GBdb9SozsQ6Q
content-length: 37
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H2: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/api/stream
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:37 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: pDdTsDNPQGCiExPPFFmdQQ
content-length: 37
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H2: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/api/personas
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:38 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: usGn5VuURn6I0C35H4GxDA
content-length: 37
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H2: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/api/clock
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:38 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: crpuDRLgR_uK2WolH4GxDA
content-length: 37
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H2: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/api/start-links
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:39 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: XU0PBP7YQTKUKJ2zBT7zVQ
content-length: 37
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H2: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/admin/login -H Content-Type:\ application/json -d \{\}
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:40 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: SZ4GlIKQT8alRr6iBhdwDg
content-length: 37
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H2: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/api/reset -H Content-Type:\ application/json -d \{\}
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:41 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: NmQ7L3CCQc6mInEHBT7zVQ
content-length: 37
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H2: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/api/sim/inbound -H Content-Type:\ application/json -d \{\}
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:41 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: Zn7iDFVqT2uxhKZKc9o55Q
content-length: 37
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H2: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/api/onboard -H Content-Type:\ application/json -d \{\}
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:42 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: xwFayp11RLmw69y7BhdwDg
content-length: 37
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

### H3

```text
### H3: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/assets/app.js
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:43 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: ONdDVY4rRHK5VuVfU79b0g
content-length: 37
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H3: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/assets/onboard.js
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:44 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: cUfrQ490QhuenHRRU79b0g
content-length: 37
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H3: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/assets/chat.html
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:45 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: hujgwo6vSw-pF1g2GbGh5g
content-length: 37
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H3: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/assets/onboard.html
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:45 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: ADNElRH1R7WLAlKiyCLmYg
content-length: 37
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H3: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/assets/verify.js
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:46 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: LmXGIGo0TwCEwHxbFFmdQQ
content-length: 37
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H3: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/assets/split.js
HTTP/2 200 
accept-ranges: bytes
cache-control: no-cache
content-type: application/javascript; charset=utf-8
date: Tue, 17 Nov 2026 10:43:47 GMT
etag: W/"8b9-1a1e9071570"
last-modified: Tue, 17 Nov 2026 10:21:58 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: 9y5BlH1STjWvV7qLozsQ6Q
content-length: 2233
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

// The split request page's one script (/s/<token>, task 11.3). Served only with SPLIT_ENABLED=1, from our own origin (CSP script-src 'self').
// The page works without it: the server renders everything and "I've paid" is a plain form. This only
//  - shows the Copy buttons (hidden in the HTML) once
```

```text
### H3: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/assets/waitlist.js
HTTP/2 200 
accept-ranges: bytes
cache-control: no-cache
content-type: application/javascript; charset=utf-8
date: Tue, 17 Nov 2026 10:43:48 GMT
etag: W/"21c9-1a1e9071570"
last-modified: Tue, 17 Nov 2026 10:21:58 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: FLdWyfoeQ2qAh3xlU79b0g
content-length: 8649
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1
vary: accept-encoding

// Waitlist page: the form (works with or without 3D) and the bridge to the
// 3D phone in waitlist-scene.js. The scene is optional: if WebGL or the CDN
// fails, the page is still a working sign-up and the phone column goes away.

import { mountCountryPicker, toE164 } from './phone-countries.js';


```

### H4

```text
### H4: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/assets/..%2f.env
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:49 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: SYUeR6uqRLeh3p-Kqmzx2A
content-length: 37
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H4: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/assets/%2e%2e/package.json
HTTP/2 400 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:49 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: Ktzn0U2lSc6TKuVAGbGh5g
content-length: 43
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1

{"error":"That request could not be read."}
```

```text
### H4: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/assets/..%2f..%2fsrc/features.ts
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:50 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: dk_BOZseRx6g1fpjAax-fw
content-length: 37
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H4: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/assets/....//package.json
HTTP/2 400 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:51 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: wEUnQyBMQrWCdzghwoOzXw
content-length: 43
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1

{"error":"That request could not be read."}
```

```text
### H4: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/assets/%252e%252e%252fpackage.json
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:52 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: 9BFN7BwfTLe4HRYGaP71AA
content-length: 37
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H4: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/assets//etc/passwd
HTTP/2 400 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:53 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: kFyWSyVITYm5YSM3ozsQ6Q
content-length: 43
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1

{"error":"That request could not be read."}
```

```text
### H4: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/assets/%00
HTTP/2 400 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:53 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: sVIhPKPEQ7-Cj3HGCx5-qw
content-length: 43
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1

{"error":"That request could not be read."}
```

### H5

```text
### H5: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/webhooks/loopmessage -H Content-Type:\ application/json -d \{\}
HTTP/2 403 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:54 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: uBbv4yIgRCKsEdYLGbGh5g
content-length: 53
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1

{"error":"This request was not sent by LoopMessage."}
```

```text
### H5: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/webhooks/loopmessage -H Content-Type:\ application/json -H Authorization:\ wrong -d \{\}
HTTP/2 403 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:55 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: Q1LU_ovKQE-tP7-4yCLmYg
content-length: 53
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"This request was not sent by LoopMessage."}
```

```text
### H5: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/webhooks/loopmessage -H Content-Type:\ application/json -d \{\"event\":\"message_inbound\"\,\"contact\":\"+447700900123\"\,\"text\":\"hi\"\,\"message_id\":\"t1\"\}
HTTP/2 403 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:56 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: BNUgi9NUSoeLvyYaGbGh5g
content-length: 53
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1

{"error":"This request was not sent by LoopMessage."}
```

### H6

```text
### H6: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/webhooks/twilio -d From=whatsapp%3A%2B447700900123\&Body=hi
HTTP/2 403 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:56 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: q_R4-7k8QfGsHyGdwoOzXw
content-length: 50
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1

{"error":"This request was not signed by Twilio."}
```

```text
### H6: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/webhooks/twilio -H X-Twilio-Signature:\ AAAA -d From=whatsapp%3A%2B447700900123\&Body=hi
HTTP/2 403 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:57 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: Xu68yKL4SfGvAcu6U79b0g
content-length: 50
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1

{"error":"This request was not signed by Twilio."}
```

### H7

```text
### H7: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/webhooks/stripe -H Content-Type:\ application/json -d \{\}
HTTP/2 503 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:58 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: 2X7cKEn8RcKyorPyBhdwDg
content-length: 43
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1

{"error":"Stripe webhooks are not set up."}
```

```text
### H7: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/webhooks/stripe -H Content-Type:\ application/json -H Stripe-Signature:\ t=1\,v1=00 -d \{\}
HTTP/2 503 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:43:59 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: Dhp_SzYdT0y8AzeNHn5Ytg
content-length: 43
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1

{"error":"Stripe webhooks are not set up."}
```

### H8

```text
### H8: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/aaaaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:00 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: SpdfI0b6QjS0rc4ZU79b0g
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

```text
### H8: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/aaaaaaaaaaaaaaaaaaaaaaaa/back
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:00 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: AgBJ0s4LQ2Gbo4PxaP71AA
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

```text
### H8: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/pay/aaaaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:01 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: ev1oEopVTQ6gS7q3Cx5-qw
x-robots-tag: noindex, nofollow
content-length: 1400
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Not found</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-scheme:
```

```text
### H8: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/billing/aaaaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:02 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: jHPuHDnvTKOqYaWH8u2xcg
x-robots-tag: noindex, nofollow
content-length: 1361
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Not found</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-scheme:
```

```text
### H8: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:03 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: KtkRlcCJQuilUFXWO8poTA
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H8: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/verify/aaaaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:04 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: -azcVgFPSvaei0gmFFmdQQ
content-length: 37
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H8: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa/x/paid
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:04 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: S1jHOsYoTPK7XahhCx5-qw
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H8: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/aaaaaaaaaaaaaaaaaaaaaaaa -w \ TIME:%\{time_total\}
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:05 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: uEvr_lNMRTe52Ve-ozsQ6Q
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

```text
### H8: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/aaaaaaaaaaaaaaaaaaaaaaaa -w \ TIME:%\{time_total\}
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:06 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: gozhAYuoQdSSJHGYH4GxDA
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

```text
### H8: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/aaaaaaaaaaaaaaaaaaaaaaaa -w \ TIME:%\{time_total\}
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:07 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: 7PPIOInwQFGV5-cxezItjw
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

```text
### H8: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/aaaaaaaaaaaaaaaaaaaaaaaa -w \ TIME:%\{time_total\}
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:07 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: Zj6ftVxAS1uB52d3GbGh5g
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

```text
### H8: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/aaaaaaaaaaaaaaaaaaaaaaaa -w \ TIME:%\{time_total\}
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:08 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: cG2PdHhjQIqvkXWRCx5-qw
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

```text
### H8: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/aaa -w \ TIME:%\{time_total\}
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:09 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: L60y-1SlTaGQA_FTBT7zVQ
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

```text
### H8: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/aaa -w \ TIME:%\{time_total\}
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:10 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: MpCForZUTP-pIB-oaP71AA
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

```text
### H8: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/aaa -w \ TIME:%\{time_total\}
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:11 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: g7K4ggycSWqi1j39GbGh5g
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

```text
### H8: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/aaa -w \ TIME:%\{time_total\}
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:12 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: gIR7mYHRRcCrmdQ8GbGh5g
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

```text
### H8: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/aaa -w \ TIME:%\{time_total\}
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:12 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: l6RbiEQHRVuh5F17jVra_w
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

### H9

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:13 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: G9C4Ef5FRr-5b-QOU79b0g
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
HTTP/2 414 
content-type: application/json
date: Tue, 17 Nov 2026 10:44:14 GMT
server: railway-hikari
x-railway-request-id: HufPvpwRQfeeScGM8u2xcg
content-length: 5129
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1
vary: accept-encoding

{"error":"Bad Request","code":"FST_ERR_MAX_PARAM_LENGTH","message":"'/link/000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/%00
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:15 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: pM6Y--jKQ1yrAwwc8u2xcg
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/../
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:16 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: jI8YSPzIRqWZlMB1Aax-fw
content-length: 37
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/x\?token=x
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:16 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: cJq1omlETgSQCfW68u2xcg
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/%27%20OR%201%3D1--
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:17 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: oSGTEytIR-ayprBujVra_w
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/%7B%22%24ne%22%3A1%7D
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:18 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: -T3BYuf_Rjed0SQxaP71AA
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/pay/
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:19 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: Mh2GZAXRSheCK5LWO8poTA
x-robots-tag: noindex, nofollow
content-length: 1400
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Not found</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-scheme:
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/pay/00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
HTTP/2 414 
content-type: application/json
date: Tue, 17 Nov 2026 10:44:19 GMT
server: railway-hikari
x-railway-request-id: OvZF5_4ARAWghbnZBhdwDg
content-length: 5128
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1
vary: accept-encoding

{"error":"Bad Request","code":"FST_ERR_MAX_PARAM_LENGTH","message":"'/pay/0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/pay/%00
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:20 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: OO84jRQ7TwyIa9B-c9o55Q
x-robots-tag: noindex, nofollow
content-length: 1400
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Not found</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-scheme:
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/pay/../
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:21 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: 7ZXqpYNjTlqeyzh_aP71AA
content-length: 37
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/pay/x\?token=x
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:22 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: lOcy-ravRJStrktt8u2xcg
x-robots-tag: noindex, nofollow
content-length: 1400
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Not found</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-scheme:
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/pay/%27%20OR%201%3D1--
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:23 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: W1_2yKVKR1qyg-DoFFmdQQ
x-robots-tag: noindex, nofollow
content-length: 1400
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Not found</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-scheme:
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/pay/%7B%22%24ne%22%3A1%7D
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:23 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: zI25MUzqTSG3g2hyezItjw
x-robots-tag: noindex, nofollow
content-length: 1400
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Not found</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-scheme:
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:24 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: UEHfzBZhQPKeK7bsg4a9AQ
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
HTTP/2 414 
content-type: application/json
date: Tue, 17 Nov 2026 10:44:25 GMT
server: railway-hikari
x-railway-request-id: 6_HRdvgXQYKQG_zhg4a9AQ
content-length: 5126
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1
vary: accept-encoding

{"error":"Bad Request","code":"FST_ERR_MAX_PARAM_LENGTH","message":"'/s/000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/%00
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:26 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: OW3krKhLTbegj__6GbGh5g
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/../
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:27 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: jwwpJWmVQBO6v4U_ozsQ6Q
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/x\?token=x
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:27 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: zS5xOm-5Qr-kav3CH4GxDA
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/%27%20OR%201%3D1--
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:28 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: r99EiBP8S9K8hf4MHn5Ytg
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H9: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/%7B%22%24ne%22%3A1%7D
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:29 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: 8Ul1GEa7RrW1BqsNg4a9AQ
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

### H10

```text
### H10: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/waitlist
HTTP/2 200 
accept-ranges: bytes
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self' 'sha256-E2x2FiyhJqd8dMIO/81yMM4sGJmEasz6OcWkx7eveA0='; style-src 'self' 'sha256-XsmASJ9hexhJ+W2ZzSM/KJufsOvekwkQMxkm8hKfQZs=' https://fonts.googleapis.com https://api.fontshare.com; font-src https://fonts.gstatic.com https://api.fontshare.com https://cdn.fontshare.com; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:30 GMT
etag: W/"7f13-1a1e9071570"
last-modified: Tue, 17 Nov 2026 10:21:58 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: a6-BuvdmRAmCJS1SGbGh5g
x-robots-tag: noindex, nofollow
content-length: 32531
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Stash AI early access</title>
  <meta name="description" content="Stash reads your bank, then texts you what you can spend. Get earl
```

```text
### H10: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/x
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:31 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: NutmXUXcSkK4EgReyCLmYg
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

```text
### H10: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/billing/back
HTTP/2 200 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:31 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: AwOY2caDQnS2zcn8c9o55Q
x-robots-tag: noindex, nofollow
content-length: 1327
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Done</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-scheme:dark)
```

```text
### H10: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/send/back
HTTP/2 200 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:32 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: HFbYFGliQUKdaGU4woOzXw
x-robots-tag: noindex, nofollow
content-length: 1403
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Back to Stash</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sch
```

```text
### H10: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/no-such-route
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:33 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: aGWbn0ViSZCFk3zsyCLmYg
content-length: 37
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

### H11

```text
### H11: curl -sS --max-time 5 --path-as-is -i -X OPTIONS https://stashai-production.up.railway.app/api/signup -H Origin:\ https://evil.example
HTTP/2 403 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:34 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: J5Qx_hS8Sxy5ZUslHn5Ytg
content-length: 43
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1

{"error":"Sign up from the Stash website."}
```

```text
### H11: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/api/signup -H Content-Type:\ application/json -H Origin:\ https://evil.example -d \{\}
HTTP/2 403 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:34 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: eyd4b9ZYSbKRvS70yCLmYg
content-length: 43
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1

{"error":"Sign up from the Stash website."}
```

```text
### H11: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/api/waitlist/checkout -H Content-Type:\ application/json -H Origin:\ https://evil.example -d \{\}
HTTP/2 503 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:35 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: P1eqBmjzQJeMwy7qFFmdQQ
content-length: 44
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1

{"error":"Payments aren't switched on yet."}
```

```text
### H11: curl -sS --max-time 5 --path-as-is -i -X OPTIONS https://stashai-production.up.railway.app/api/signup -H Origin:\ null
HTTP/2 403 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:36 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: 9lKDwzV-QRKn43SxAax-fw
content-length: 43
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1

{"error":"Sign up from the Stash website."}
```

```text
### H11: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/api/signup -H Content-Type:\ application/json -H Origin:\ null -d \{\}
HTTP/2 403 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:37 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: vNPmmvMYT8GKArYzc9o55Q
content-length: 43
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1

{"error":"Sign up from the Stash website."}
```

```text
### H11: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/api/waitlist/checkout -H Content-Type:\ application/json -H Origin:\ null -d \{\}
HTTP/2 503 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:38 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: HlwdOR6ORGqvuodoH4GxDA
content-length: 44
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"Payments aren't switched on yet."}
```

```text
### H11: curl -sS --max-time 5 --path-as-is -i -X OPTIONS https://stashai-production.up.railway.app/api/signup
HTTP/2 204 
access-control-allow-headers: content-type
access-control-allow-methods: POST
access-control-max-age: 600
cache-control: no-store
date: Tue, 17 Nov 2026 10:44:38 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: ChhR1JG1QvGYLccqezItjw
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1


```

```text
### H11: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/api/signup -H Content-Type:\ application/json -d \{\}
HTTP/2 400 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:39 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: qFXHoHutS-Sl14QuozsQ6Q
content-length: 34
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1

{"error":"Please send your name."}
```

```text
### H11: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/api/waitlist/checkout -H Content-Type:\ application/json -d \{\}
HTTP/2 503 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:40 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: zBLQFtEtSzuLDzfmo3UVLg
content-length: 44
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"Payments aren't switched on yet."}
```

### H12

```text
### H12: curl -sS --max-time 5 --path-as-is -i -X PUT https://stashai-production.up.railway.app/api/health
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:41 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: PovpOWs9TCSNyljSwoOzXw
content-length: 37
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H12: curl -sS --max-time 5 --path-as-is -i -X PUT https://stashai-production.up.railway.app/api/signup
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:42 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: lzTYfmslTBeSP0SeezItjw
content-length: 37
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H12: curl -sS --max-time 5 --path-as-is -i -X PUT https://stashai-production.up.railway.app/webhooks/loopmessage
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:42 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: gmUw4ReOSu6GwqqRBhdwDg
content-length: 37
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H12: curl -sS --max-time 5 --path-as-is -i -X DELETE https://stashai-production.up.railway.app/api/health
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:43 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: F3veMpePRCiBhGSDFFmdQQ
content-length: 37
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H12: curl -sS --max-time 5 --path-as-is -i -X DELETE https://stashai-production.up.railway.app/api/signup
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:44 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: PWojQFCKRn-be8PLBhdwDg
content-length: 37
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H12: curl -sS --max-time 5 --path-as-is -i -X DELETE https://stashai-production.up.railway.app/webhooks/loopmessage
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:45 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: gKWqOaGkTTKkvJjjwoOzXw
content-length: 37
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H12: curl -sS --max-time 5 --path-as-is -i -X PATCH https://stashai-production.up.railway.app/api/health
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:45 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: 1MG7RgRkTaaKv9BdU79b0g
content-length: 37
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H12: curl -sS --max-time 5 --path-as-is -i -X PATCH https://stashai-production.up.railway.app/api/signup
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:46 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: f_qml8_ZTqe78rWqaP71AA
content-length: 37
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H12: curl -sS --max-time 5 --path-as-is -i -X PATCH https://stashai-production.up.railway.app/webhooks/loopmessage
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:47 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: nBsi8-VKRnGip47YAax-fw
content-length: 37
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H12: curl -sS --max-time 5 --path-as-is -i -X TRACE https://stashai-production.up.railway.app/api/health
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:48 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: J7lDG1EMSeSoo4VMc9o55Q
content-length: 37
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H12: curl -sS --max-time 5 --path-as-is -i -X TRACE https://stashai-production.up.railway.app/api/signup
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:49 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: pgPVf9e0RgW5XIGCBT7zVQ
content-length: 37
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H12: curl -sS --max-time 5 --path-as-is -i -X TRACE https://stashai-production.up.railway.app/webhooks/loopmessage
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:49 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: NvxoNgs6Rky6jcErozsQ6Q
content-length: 37
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

### H13

```text
### H13: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/webhooks/loopmessage -H Content-Type:\ application/json --data-binary @/private/tmp/terra-http/large
HTTP/2 413 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:50 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: nnw8TMLlRC-bi-_lezItjw
content-length: 36
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"That request is too big."}
```

```text
### H13: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/webhooks/loopmessage -H Content-Type:\ application/json -d \{\"a\":
HTTP/2 400 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:51 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: kUOYBvl2QkWpMI4ACx5-qw
content-length: 44
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1

{"error":"That request was not valid JSON."}
```

```text
### H13: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/webhooks/loopmessage -H Content-Type:\ text/xml -d \<a/\>
HTTP/2 400 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:52 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: -EcDq1TmR8mY9VcN8u2xcg
content-length: 43
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1

{"error":"That request could not be read."}
```

```text
### H13: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/webhooks/loopmessage -H Content-Type:\ application/json --data-binary @/private/tmp/terra-http/nested
HTTP/2 403 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:53 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: NLf5TIsnTjmtaApD8u2xcg
content-length: 53
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1

{"error":"This request was not sent by LoopMessage."}
```

```text
### H13: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/webhooks/loopmessage -H Content-Type:\ application/json -d \{\"__proto__\":\{\"x\":1\}\,\"constructor\":\{\"prototype\":\{\"x\":1\}\}\}
HTTP/2 403 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:53 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: FKq9Cr5_R0WXTu-fezItjw
content-length: 53
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"This request was not sent by LoopMessage."}
```

### H14
Review of the other responses; no separate HTTP request.

### H15

```text
### H15: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/api/waitlist/checkout/cs_test_doesnotexist
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:54 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: en4VyJ-STLSnEL6CwoOzXw
content-length: 42
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"We couldn't find that payment."}
```

```text
### H15: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/api/waitlist/checkout/x
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:55 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: CcH4yvtsT1m54lFqezItjw
content-length: 42
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"We couldn't find that payment."}
```

```text
### H15: curl -sS --max-time 5 --path-as-is -i -X POST https://stashai-production.up.railway.app/api/waitlist/checkout -H Content-Type:\ application/json -d \{\"phone\":\"+447700900123\"\}
HTTP/2 503 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:44:56 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: fG-5Tn1nQYmApUcPwoOzXw
content-length: 44
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1

{"error":"Payments aren't switched on yet."}
```

### H16

```text
### H16: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/waitlist -H Host:\ evil.example
HTTP/2 404 
cache-control: public, max-age=5
content-type: application/json
server: railway-hikari
x-railway-fallback: true
x-railway-request-id: XCIZWBhURcCuMQYbEuroCg
content-length: 101
date: Tue, 17 Nov 2026 10:44:56 GMT
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1

{"status":"error","code":404,"message":"Application not found","request_id":"XCIZWBhURcCuMQYbEuroCg"}
```

```text
### H16: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/waitlist -H X-Forwarded-Host:\ evil.example
HTTP/2 200 
accept-ranges: bytes
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self' 'sha256-E2x2FiyhJqd8dMIO/81yMM4sGJmEasz6OcWkx7eveA0='; style-src 'self' 'sha256-XsmASJ9hexhJ+W2ZzSM/KJufsOvekwkQMxkm8hKfQZs=' https://fonts.googleapis.com https://api.fontshare.com; font-src https://fonts.gstatic.com https://api.fontshare.com https://cdn.fontshare.com; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:57 GMT
etag: W/"7f13-1a1e9071570"
last-modified: Tue, 17 Nov 2026 10:21:58 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: HsTb-qO8SqWVszLpyCLmYg
x-robots-tag: noindex, nofollow
content-length: 32531
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Stash AI early access</title>
  <meta name="description" content="Stash reads your bank, then texts you what you can spend. Get earl
```

```text
### H16: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/waitlist -H X-Forwarded-Proto:\ http
HTTP/2 200 
accept-ranges: bytes
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self' 'sha256-E2x2FiyhJqd8dMIO/81yMM4sGJmEasz6OcWkx7eveA0='; style-src 'self' 'sha256-XsmASJ9hexhJ+W2ZzSM/KJufsOvekwkQMxkm8hKfQZs=' https://fonts.googleapis.com https://api.fontshare.com; font-src https://fonts.gstatic.com https://api.fontshare.com https://cdn.fontshare.com; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:44:58 GMT
etag: W/"7f13-1a1e9071570"
last-modified: Tue, 17 Nov 2026 10:21:58 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: xObgI3jmT4ujbs6mezItjw
x-robots-tag: noindex, nofollow
content-length: 32531
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Stash AI early access</title>
  <meta name="description" content="Stash reads your bank, then texts you what you can spend. Get earl
```

```text
### H16: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/x -H Host:\ evil.example
HTTP/2 404 
cache-control: public, max-age=5
content-type: application/json
server: railway-hikari
x-railway-fallback: true
x-railway-request-id: 39K9kMaWQIq0TDEqN8N_Fg
content-length: 101
date: Tue, 17 Nov 2026 10:44:59 GMT
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1

{"status":"error","code":404,"message":"Application not found","request_id":"39K9kMaWQIq0TDEqN8N_Fg"}
```

```text
### H16: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/x -H X-Forwarded-Host:\ evil.example
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:00 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: NrWof5YuRS6wFkq_FFmdQQ
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

```text
### H16: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/link/x -H X-Forwarded-Proto:\ http
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; style-src 'sha256-l4cXHnRS50cErDTNYjsgfQ0OSNmccqpJxnYla6Da9Xk='; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:00 GMT
referrer-policy: no-referrer
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: t-bbmYI5RpW5JhokGbGh5g
x-robots-tag: noindex, nofollow
content-length: 1363
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link expired</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--ink:#141414;--muted:#5f6368;--line:#e4e4e0;--brand:#1f6f5c;--brand-ink:#fff}
@media (prefers-color-sche
```

### H17

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:01 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: N6ibphq9R3Smq0h1H4GxDA
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:02 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: lUp5wgv3T9OKnOxVCx5-qw
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:03 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: uvt1znCkRcqpagbYjVra_w
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:03 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: VVqElBjISxSe8qT0Cx5-qw
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:04 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: niFR3X5LSg-AN_vWwoOzXw
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:05 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: Mbx--LX0RfK7YEOAGbGh5g
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:06 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: 4D8IF7hjSUKKFvqCaP71AA
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:07 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: tUQdJBX5Qpy3OBXYHn5Ytg
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:07 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: jLVWzbUaTRCBPTC6Aax-fw
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:08 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: i3wajg4NTgejv5_AU79b0g
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:09 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: jxx-FtaeQeepJ3gSH4GxDA
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:10 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: 0t_1vzswTmSuL8WpozsQ6Q
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:11 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: fgsHdWuORtWgpYu1ozsQ6Q
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:11 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: QG_b39TBSn6tYU7l8u2xcg
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:12 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: mcaVYR7-QGGVhcSTFFmdQQ
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:13 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: WjGlNtzDS4CkLWPeAax-fw
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:14 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: TTfOlLToSZSVFAVNGbGh5g
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:14 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: Yy7oLdzIQKGtnVV9H4GxDA
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:15 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: UTMh6iq8TSWIzACFozsQ6Q
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:16 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: wZ9I1UPmQW6oOo1ujVra_w
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:17 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: fKT4JV0tQ3ONpcDFBhdwDg
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:18 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: HPK1KTSxT-WdT01iBhdwDg
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:18 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: eUgmvQDJRlOrbHmuH4GxDA
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:19 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: wqVoKzzrSW-4Pc9oFFmdQQ
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 429 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:20 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: ajPobRyAQQymJ7ycHn5Ytg
x-robots-tag: noindex, nofollow
content-length: 1218
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 429 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:21 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: CvxTSA6ZQBWT8qq2O8poTA
x-robots-tag: noindex, nofollow
content-length: 1218
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 429 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:22 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: ZJiFCNpGRDSC5V5HO8poTA
x-robots-tag: noindex, nofollow
content-length: 1218
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 429 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:22 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: b4Dbi7wtSN6uPTTUBhdwDg
x-robots-tag: noindex, nofollow
content-length: 1218
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 429 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:23 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: 9j-I0ooqRl6FwaFnozsQ6Q
x-robots-tag: noindex, nofollow
content-length: 1218
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 429 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:24 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: 8sgJRNoqRZaxwxLIqmzx2A
x-robots-tag: noindex, nofollow
content-length: 1218
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:25 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: r4W1sgd3RnqIptUvCx5-qw
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 429 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:26 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: tF7qfoqVRyaNhJwqaP71AA
x-robots-tag: noindex, nofollow
content-length: 1218
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:26 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: guEiONorRMWTO0cwO8poTA
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa -H X-Forwarded-For:\ 203.0.113.1
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:27 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: dNgogyUwR2OtFwfbezItjw
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.4rsz
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa -H X-Forwarded-For:\ 203.0.113.2
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:28 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: MjoOlZiVSKCfy7oMqmzx2A
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa -H X-Forwarded-For:\ 203.0.113.3
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:29 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: b0KaieDARl2yo4jdBhdwDg
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

```text
### H17: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/s/aaaaaaaaaaaaaaaaaaaaaa
HTTP/2 404 
cache-control: no-store
content-security-policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
content-type: text/html; charset=utf-8
date: Tue, 17 Nov 2026 10:45:30 GMT
referrer-policy: same-origin
server: railway-hikari
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-railway-request-id: 27iwVHmsRZGc1YSZozsQ6Q
x-robots-tag: noindex, nofollow
content-length: 1303
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1
vary: accept-encoding

<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<meta name="color-scheme" content="light dark">
<title>Stash</title><link rel="s
```

### H18

```text
### H18: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/robots.txt
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:46:40 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: cABdWXnNSWmG9K9vBhdwDg
content-length: 37
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H18: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/.env
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:46:41 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: nZ6c-UIVST2zoIGP8u2xcg
content-length: 37
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H18: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/.git/config
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:46:42 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: R8-bV4u3SciRymfMezItjw
content-length: 37
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H18: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/package.json
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:46:43 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: xzqlIRN6Rq29vOXbGbGh5g
content-length: 37
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H18: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/data/waitlist.json
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:46:43 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: GVsr0sqUSJynLT5KwoOzXw
content-length: 37
x-hikari-trace: lhr1.1t7d
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H18: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/out/guard.log
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:46:44 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: 9Aj11rvXTDa0yhoqwoOzXw
content-length: 37
x-hikari-trace: lhr1.7mfs
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H18: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/backups
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:46:45 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: YHPDY_r5QfaZQ4OiCx5-qw
content-length: 37
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H18: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/metrics
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:46:46 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: U0_PluSzRQiIH6AMwoOzXw
content-length: 37
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H18: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/debug
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:46:47 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: gbsz96wTSjiUhUApGbGh5g
content-length: 37
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H18: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/swagger
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:46:47 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: o_3fFvU6Q1iTBo5LU79b0g
content-length: 37
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

```text
### H18: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/graphql
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:46:48 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: qSfkqniMTAG9ylYYaP71AA
content-length: 37
x-hikari-trace: lhr1.mryf
x-railway-edge: lhr1

{"error":"That page does not exist."}
```

### H19

```text
### H19: curl -sS --max-time 5 -i http://stashai-production.up.railway.app/
HTTP/1.1 301 Moved Permanently
location: https://stashai-production.up.railway.app/
content-length: 0
x-railway-67: 67
Date: Tue, 17 Nov 2026 10:46:49 GMT
Connection: keep-alive


```

### H20

```text
### H20: curl -sS --max-time 5 --path-as-is -i -X GET https://stashai-production.up.railway.app/api/scenarios
HTTP/2 404 
cache-control: no-store
content-type: application/json; charset=utf-8
date: Tue, 17 Nov 2026 10:46:50 GMT
server: railway-hikari
x-content-type-options: nosniff
x-railway-request-id: jFIgYV43SLGqonomezItjw
content-length: 37
x-hikari-trace: lhr1.ppx8
x-railway-edge: lhr1

{"error":"That page does not exist."}
```
