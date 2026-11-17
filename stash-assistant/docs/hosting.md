# Hosting Stash Assistant on Railway

One always-on container built from `Dockerfile`, with a Railway volume at `/app/data` (the database and a few plain files). `railway.json` holds the build and deploy settings. The Railway facts below were read from docs.railway.com and Railway staff answers on 11 Nov 2026. The image was built and run with Docker on a laptop only: nothing here has been run on Railway yet. Lines marked **(not verified)** are the ones to watch on the first deploy.

Before deployment, run `docker build -t stash-assistant:readiness .` and `node scripts/check-hosting.mjs`. These checks use disposable synthetic data and call no providers.

## 1. Create the service and the volume

1. Railway: New project, Deploy from GitHub repo, pick this repo and branch.
2. Service Settings: set **Root Directory** to `/stash-assistant`, and the **config file path** to `/stash-assistant/railway.json` (Railway does not look inside the root directory for it by itself).
3. Add a **volume** (right-click the canvas, or Cmd+K, "Volume"), attach it to the service, mount path `/app/data`.
4. Set the variables in section 2, then deploy.

`railway.json` gives: the Dockerfile build, a health check on `/api/health` (Railway waits up to 5 minutes for it), one replica (a volume allows only one), restart whenever it stops (never giving up after a number of tries), 30 seconds between "stop" and "kill" so the shutdown save finishes, and a rebuild only when `stash-assistant/` changes.

On "stop" the server stops taking requests, waits up to 25 seconds in all for the replies still being worked on (and at most 15 of those for a scheduler tick), then closes the database. On start, anyone whose last text (under 10 minutes old) got no reply because of the restart gets "Something went wrong on my side. Try that again in a minute." once (never someone paused or stopped), and iMessages the old process was still spacing out are marked not sent (one log line with the count).

## 2. Variables

Names and meanings are in `.env.example`. Set them in the service's Variables tab, never in a file in git.

- **Always:** `STORE_KEY`, `BANK_TOKEN_KEY`, `ANALYTICS_KEY`, `PUBLIC_BASE_URL`, `TRUST_PROXY`, `RAILWAY_RUN_UID`, `HEALTH_SECRET`.
- **Sign-up and launch:** `SIGNUP_ALLOWED_ORIGINS`, `SIGNUP_PAGE_URL`, `WAITLIST_PAGE_URL`, `ALLOWED_WHATSAPP_NUMBERS`, `ALLOWED_IMESSAGE_NUMBERS`, `LAUNCH_DATE`, `WAITLIST_MODE`.
- **Providers you use:** `TWILIO_*`, `WA_TEMPLATE_*`, `LOOPMESSAGE_*`, `TRUELAYER_*`, `MONO_SECRET_KEY`, `STRIPE_*`, and a model key if wanted.
- **Do not set:** `SIMULATOR`, `ADMIN_SECRET`, `HOST`, `CLOCK_MODE`, `PORT`, `DATA_DB`, `GIT_SHA`. The image sets `HOST=0.0.0.0`, `CLOCK_MODE=real` and the commit; Railway provides `PORT`.

Values that are the same for everyone:

- `PUBLIC_BASE_URL=https://assistant.stashai.co.uk` (no trailing slash; Twilio signatures and every link use it).
- `SIGNUP_ALLOWED_ORIGINS=https://stashai.co.uk` (the marketing site, where the sign-up page `/start` lives; add `https://www.stashai.co.uk` too if the site also answers there).
- `HEALTH_SECRET`: 24 random bytes (`openssl rand -hex 24`), kept with your other keys. The public `GET /api/health` answers only `ok`, `status` and `version` (and 503 when the database or the scheduler is unhealthy); the detail (uptime, which providers are set up, the scheduler, the counters, and with `SECURITY_WATCH_ENABLED=1` the security counts) is served only when the request carries the header `X-Health-Secret: <value>`. Unset, or shorter than 16 characters, the detail is never served. Railway's deploy check needs only the status code.
- `RAILWAY_RUN_UID=0`. Railway mounts a volume owned by root, and the image runs as the non-root user `node`. With this set the container starts as root, hands `/app/data` to `node` and drops to `node` before the server starts. Without it the server stops with a line that says so.
- `TRUST_PROXY=2` **(not verified)**. Railway's edge throws away any `X-Forwarded-For` a caller sends and writes its own: the caller first, then sometimes one Railway address. `2` finds the caller in both shapes. Railway says the number of entries is not fixed and recommends its `X-Real-IP` header, which this server does not read yet. Section 4 has a two-minute check.

Keep a copy of `STORE_KEY` and `BANK_TOKEN_KEY` somewhere safe outside Railway. Without `STORE_KEY` the database and every backup of it cannot be read.

## 3. Domain

1. Service Settings, Networking, **Custom Domain**: `assistant.stashai.co.uk`. If asked for a port, pick the one in the start-up log line `Stash Assistant on http://localhost:<port>`.
2. Railway shows a **CNAME** and a **TXT** record. The DNS for `stashai.co.uk` is at Squarespace: Domains, `stashai.co.uk`, DNS settings, Custom records **(menu names not verified)**. Add both. For the CNAME the host is `assistant` and the value is the `...up.railway.app` name Railway shows; copy the TXT host and value as Railway shows them (if Squarespace adds `.stashai.co.uk` to the host itself, leave that ending off). With only the CNAME the address answers 404. Change no other record: the website and the email use them.
3. Wait for the green tick in Railway; the certificate is automatic, usually within the hour.
4. Point the provider webhooks (Twilio, LoopMessage, Stripe) and the TrueLayer redirect at this address.

## 4. Check it is healthy

- `curl https://assistant.stashai.co.uk/api/health` shows `"status":"ok"` and the commit as `version`. The detail: `curl -H "X-Health-Secret: $HEALTH_SECRET" https://assistant.stashai.co.uk/api/health` also shows `"clock":"real"`, the scheduler's last tick and the counters.
- A missing Railway volume stops startup; the deploy log must have no `Stash did not start` line and says "Simulator and control panel: off".
- `TRUST_PROXY`: run this once. It sends 11 empty sign-ups, which create nothing: `for i in $(seq 11); do curl -s -o /dev/null -w '%{http_code} ' -X POST https://assistant.stashai.co.uk/api/signup -H 'content-type: application/json' -d '{}'; done`. It should print `400` ten times, then `429`. Then sign up on the page from a phone on mobile data (Wi-Fi off). If the phone is told "too many tries", every caller looks the same to the server: raise `TRUST_PROXY` by one and try again. (The limit clears after an hour, or at a redeploy.)
- Railway calls the health check only while deploying, not afterwards. Put an uptime monitor on the health address.
- The counters on the detailed health view (since the last start): turns and failed turns with their time, model calls and how many gave no answer (or were skipped by the breaker), sends, failed sends and retries, rate-limited texts, scheduler ticks with their time, and backups. The same numbers go to the log once a day at 08:00 UTC as one `daily summary` line, and every model call in a turn writes one `model call:` line (kind, milliseconds, answered or not, masked user id). Worth an alert: `model calls` rising with `no answer` near it (the model key or provider is down), or `sendFailures` rising.

## 5. One-off commands

`railway ssh` (Railway CLI, after `railway link`) opens a shell inside the running container. Run `cd /app` first.

- **Backup, safe while the server runs:** `npm run backup -- /app/data/backups/2026-11-11.sqlite`, then copy it off with `scp <service domain>@ssh.railway.com:/app/data/backups/2026-11-11.sqlite .` (the name before the `@` is the service's Railway domain, or its Service Instance ID from Cmd+K).
- **`npm run waitlist:welcome` and `npm run migrate:json` need the server stopped** (only one process may open the database), and the shell lives inside the server's container. So set the variable `RUN_BEFORE_START` to the command and let Railway redeploy: the container runs it first, then starts the server. Read the result in the deploy log, then **delete the variable**, or it runs again at every start.
  - Dry run: `RUN_BEFORE_START=npm run waitlist:welcome`. Real send: `npm run waitlist:welcome -- --send`.
  - `RUN_BEFORE_START=npm run migrate:json -- /app/data/state.json /app/data/stash.sqlite`. Usually not needed: a `state.json` copied into `/app/data` (with `scp`) is moved in by itself on the first start with an empty database.
  - A failed or timed-out command stops startup: inspect its logs and correct it before restarting. The command is stopped after 4 minutes, within the health-check window. iMessage welcomes go 2 minutes apart, so large batches can exceed that window. For them, run the command in a dedicated maintenance session with the server stopped. Never increase the startup deadline beyond the host health-check window. Claimed welcomes are not sent twice.
- Files made from the shell may belong to root **(not verified)**; the next start hands them back to `node`.

## 6. Volume backups

The server makes its own backup once a day, at the first scheduler tick after 03:00 UTC: `/app/data/backups/daily-YYYY-MM-DD.sqlite`, checked after it is made, and deletes Stash backups in that folder older than 30 days (the by-hand backups there included). The deploy log has one line a day, `daily backup made in N ms`, or `daily backup failed: ...`. The copy holds the database for ~1.3 s at 285 MB (measured on a laptop) and a few milliseconds for a small one, so a text arriving then is answered a moment late. Before the server upgrades an older database file it saves `/app/data/backups/pre-upgrade-v<old version>-<time>.sqlite`; if that copy cannot be made it does not start, and the file is left as it was. These copies are on the same volume, so they do not replace the Railway backups below or a copy kept outside Railway.


Service, **Backups** tab: turn on Daily (kept 6 days), Weekly (27 days) and Monthly (89 days). To restore: Backups tab, Restore, review the staged change, Deploy. Railway mounts a new volume made from the backup and keeps the old one, unmounted. Wiping a volume deletes its backups, so also keep a copy outside Railway now and then (section 5).

## 7. Roll back

Deployments tab, the last good deployment, the three dots, **Rollback**. That puts back the earlier image and the variables it ran with (check `RUN_BEFORE_START` did not come back with them). The volume is not rolled back: the data stays as it is now. Every deploy, redeploy and rollback has a short gap, because only one container may hold the volume at a time.

## Not verified

- The first deploy itself. Checked with Docker on a laptop only: health, the server running as `node`, a clean stop in under a second, the same database after a restart, a root-owned disk (refused as `node`, fine when started as root), and `RUN_BEFORE_START` with its time limit.
- `TRUST_PROXY=2`, the Squarespace menu names, and which user `railway ssh` runs as (all above).
- Whether `railway ssh` gives the shell the service's variables. `npm run backup` does not need them.
- What Railway does when a new deployment misses its health check on a service with a volume (the old one is already stopped, so assume nothing is running until the next good deploy).
- `version` shows the commit only for deploys started from GitHub; `railway up` from a laptop shows the package version.
- The server prints no line when it shuts down. A clean stop shows as exit code 0, and `stash.sqlite-wal` is gone from `/app/data`.

## Verified references

- [Railway volumes and run UID](https://docs.railway.com/volumes)
- [Railway proxy headers](https://docs.railway.com/networking/public-networking/specs-and-limits)
- [Railway SSH and file transfer](https://docs.railway.com/cli/ssh)

Client-IP behavior still needs verification on the deployed service; do not open sign-up broadly until independent clients have separate limits.
