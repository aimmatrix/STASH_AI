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
- **Banks with Plaid (the UK today):** `BANK_PROVIDER_GB=plaid`, `PLAID_CLIENT_ID`, `PLAID_SECRET`, `PLAID_ENV` (`production` for real banks, `sandbox` for the demo; nothing else is accepted). `PLAID_SANDBOX_TOOLS=1` only on a sandbox server. `NORTH_AMERICA_BANKS_ENABLED=1` sends Canada and the US to Plaid too.
- **Bank data with Fena (UK, test):** `FENA_TERMINAL_ID` and `FENA_TERMINAL_SECRET` (app.fena.co → Settings → API keys → the key's Terminal ID and Terminal secret; the key's role needs the Data API policies, Owner has them). `FENA_PHONES` = the numbers (comma separated) whose new links go to Fena; everyone else is unchanged. `BANK_PROVIDER_GB=fena` sends every UK link to Fena instead. Set the key's webhook URL to `<PUBLIC_BASE_URL>/webhooks/fena` (it only logs; the link page and the sync read Fena themselves). `FENA_API_BASE` is for tests only. Fena reads balances and payments only; it never moves money here. Off-switch: delete `FENA_PHONES` (and `BANK_PROVIDER_GB=fena`) and restart; banks already linked through Fena keep syncing until removed.
- **The model:** `GEMINI_API_KEY` and `LLM_PROVIDERS=gemini`. With more than one model key set, `LLM_PROVIDERS` must be set or the server does not start. Also `PROVIDER_GUARD=1` and `CONFIRMED_PROVIDERS=gemini` (add `,parallel` when search is on). `GEMINI_MODEL`, `GEMINI_REPLY_MODEL` and `GEMINI_VISION_MODEL` are optional; a model with no price row in `src/brain/modelPrices.ts` gets a start-up warning, because the spend caps then count it at the dearest price.
- **Search:** `PARALLEL_API_KEY` with `SEARCH_ENABLED=1`.
- **Backups off the volume and alerts:** `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`, `BACKUP_S3_REGION` (default `auto`), `BACKUP_S3_PREFIX` (optional), and `ALERT_WEBHOOK_URL` (section 6 and section 4).
- **Waitlist and iMessage pacing:** `WAITLIST_CHECKOUT_ENABLED` (leave unset: founders come from the Stripe Payment Link), `LOOPMESSAGE_COLD_GAP_MS` (default 2 minutes between iMessages to people who have not texted recently; 0 for a paid sender without that rule).
- **Caps to review before launch** (the defaults were sized for a demo): `MODEL_SPEND_PER_PERSON_DAY_USD` (default $0.10, about 25 texts that reach the model; consider about $0.25), `MODEL_DAILY_SPEND_USD` (default $5, about 80 heavy users a day; set it from expected users times $0.06, times two), `PARALLEL_DAILY_CEILING` (default 500 search requests a day for everyone). Above a cap every reply comes from the rules and templates until midnight UTC.
- **Do not set:** `SIMULATOR`, `ADMIN_SECRET`, `HOST`, `CLOCK_MODE`, `PORT`, `DATA_DB`, `GIT_SHA`. The image sets `HOST=0.0.0.0`, `CLOCK_MODE=real` and the commit; Railway provides `PORT`.

Values that are the same for everyone:

- `PUBLIC_BASE_URL=https://assistant.stashai.co.uk` (no trailing slash; Twilio signatures and every link use it).
- WhatsApp delivery reports need no setting: every WhatsApp send gives Twilio `PUBLIC_BASE_URL` + `/webhooks/twilio/status` as its StatusCallback, and a message WhatsApp did not deliver is marked failed (as LoopMessage's `message_failed` is for iMessage), so the person's next text sends a lost reply again.
- `SIGNUP_ALLOWED_ORIGINS=https://stashai.co.uk` (the marketing site, where the sign-up page `/start` lives; add `https://www.stashai.co.uk` too if the site also answers there).
- `HEALTH_SECRET`: 24 random bytes (`openssl rand -hex 24`), kept with your other keys. The public `GET /api/health` answers only `ok`, `status` and `version` (and 503 when the database or the scheduler is unhealthy); the detail (uptime, which providers are set up, the scheduler, the counters, and with `SECURITY_WATCH_ENABLED=1` the security counts) is served only when the request carries the header `X-Health-Secret: <value>`. Unset, or shorter than 16 characters, the detail is never served. Railway's deploy check needs only the status code.
- `RAILWAY_RUN_UID=0`. Railway mounts a volume owned by root, and the image runs as the non-root user `node`. With this set the container starts as root, hands `/app/data` to `node` and drops to `node` before the server starts. Without it the server stops with a line that says so.
- `TRUST_PROXY=2` **(not verified)**. Railway's edge throws away any `X-Forwarded-For` a caller sends and writes its own: the caller first, then sometimes one Railway address. `2` finds the caller in both shapes. Railway says the number of entries is not fixed and recommends its `X-Real-IP` header, which this server does not read yet. Section 4 has a two-minute check.

Keep a copy of `STORE_KEY` and `BANK_TOKEN_KEY` somewhere safe outside Railway. Without `STORE_KEY` the database and every backup of it cannot be read.

**The server refuses to start** (one `Stash did not start` line naming the settings, never their values) when it is a live server (no `SIMULATOR=1`) and: `PUBLIC_BASE_URL` is not an https address; a country is sent to a bank provider whose keys are missing; Plaid is in use and `PLAID_ENV` is not exactly `production` or `sandbox`; any bank provider is set up and `BANK_TOKEN_KEY` is missing or not 32 bytes; more than one model key is set and `LLM_PROVIDERS` is not; `HEALTH_SECRET` or `ANALYTICS_KEY` is set but shorter than 16 characters. With `SIMULATOR=1`, a Twilio, LoopMessage or Gemini key needs `STORE_KEY`. It warns, and still starts, when `STOP_BANK_ENABLED`, `RECORD_RETENTION`, `PROVIDER_GUARD` or `SEAL_SIDE_FILES` is off, when a model has no price row, when `HEALTH_SECRET` is unset and when off-box backup is not set up.

## 3. Domain

1. Service Settings, Networking, **Custom Domain**: `assistant.stashai.co.uk`. If asked for a port, pick the one in the start-up log line `Stash Assistant on http://localhost:<port>`.
2. Railway shows a **CNAME** and a **TXT** record. The DNS for `stashai.co.uk` is at Squarespace: Domains, `stashai.co.uk`, DNS settings, Custom records **(menu names not verified)**. Add both. For the CNAME the host is `assistant` and the value is the `...up.railway.app` name Railway shows; copy the TXT host and value as Railway shows them (if Squarespace adds `.stashai.co.uk` to the host itself, leave that ending off). With only the CNAME the address answers 404. Change no other record: the website and the email use them.
3. Wait for the green tick in Railway; the certificate is automatic, usually within the hour.
4. Point the provider webhooks (Twilio, LoopMessage, Stripe) and the TrueLayer redirect at this address.

## 4. Check it is healthy

- `curl https://assistant.stashai.co.uk/api/health` shows `"status":"ok"` and the commit as `version`. The detail: `curl -H "X-Health-Secret: $HEALTH_SECRET" https://assistant.stashai.co.uk/api/health` also shows `"clock":"real"`, the scheduler's last tick and the counters.
- A missing Railway volume stops startup; the deploy log must have no `Stash did not start` line and says "Simulator and control panel: off".
- `TRUST_PROXY`: run this once. It sends 11 empty sign-ups, which create nothing: `for i in $(seq 11); do curl -s -o /dev/null -w '%{http_code} ' -X POST https://assistant.stashai.co.uk/api/signup -H 'content-type: application/json' -d '{}'; done`. It should print `400` ten times, then `429`. Then sign up on the page from a phone on mobile data (Wi-Fi off). If the phone is told "too many tries", every caller looks the same to the server: raise `TRUST_PROXY` by one and try again. (The limit clears after an hour, or at a redeploy.)
- Railway calls the health check only while deploying, not afterwards. Put an uptime monitor on the health address that alerts on anything but 200.
- After the first 10 minutes (so a deploy is never failed by it), the health check is also `degraded` (503) when: no verified backup was made in 36 hours; off-box backup is set up and no verified copy went off the volume in 36 hours; the data volume has under 15 percent free, or under twice the database size; 10 or more sends failed in the last hour and they were a fifth or more of all sends. The detailed view (`X-Health-Secret`) has `problems` (the reasons in plain words) and `ops` (backup ages, disk, sends in the last hour, Plaid and its environment, the model providers, and how many WhatsApp templates have an id).
- `ALERT_WEBHOOK_URL` (optional, https: a Slack incoming webhook, or a Discord webhook ending in `/slack`) gets one short message when the service turns degraded, one when it is healthy again (at most one every 10 minutes), and the daily summary line. It never carries a person, an id or a message.
- The start-up log has one line `whatsapp templates: N of M set; missing: <names>` when WhatsApp is set up. Outside the 24-hour window a message whose template has no id is not sent at all.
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

The server makes its own backup once a day, at the first scheduler tick after 03:00 UTC: `/app/data/backups/daily-YYYY-MM-DD.sqlite`, written under a temporary name, checked, then renamed (a crash mid-copy never blocks the day), and deletes Stash backups in that folder older than 30 days (the by-hand backups there included). It skips the copy, with one line, when the free space is under twice the database size. The time of the last verified backup is kept in `/app/data/backup-status.json`, so a restart does not forget it.

**Off the volume.** With `BACKUP_S3_*` set (section 2), each verified daily backup is then copied to an S3-compatible bucket at another provider (Cloudflare R2, Backblaze B2 or AWS S3), with `erasures.log` beside it, and its size is read back; the deploy log says `off-box backup copied and checked` or `off-box backup failed: ...`. The file is already encrypted with `STORE_KEY`. With it on, only 7 daily copies stay on the volume (the 30 days live in the bucket: give the bucket a lifecycle rule that deletes objects after 30 days). One upload carries at most 5 GiB. Restoring: `docs/security-runbook.md` section 4 (`npm run restore`). The deploy log has one line a day, `daily backup made in N ms`, or `daily backup failed: ...`. The copy holds the database for ~1.3 s at 285 MB (measured on a laptop) and a few milliseconds for a small one, so a text arriving then is answered a moment late. Before the server upgrades an older database file it saves `/app/data/backups/pre-upgrade-v<old version>-<time>.sqlite`; if that copy cannot be made it does not start, and the file is left as it was. These copies are on the same volume, so they do not replace the Railway backups below or a copy kept outside Railway.


Service, **Backups** tab: turn on Daily (kept 6 days) and Weekly (27 days). Leave Monthly off: it keeps 89 days, longer than the 30 days the delete confirmation promises. To restore: Backups tab, Restore, review the staged change, Deploy. Railway mounts a new volume made from the backup and keeps the old one, unmounted. Wiping a volume deletes its backups, so the off-box copy above is the one that survives a lost volume. After any restore, the server removes again anyone who asked to be deleted since that backup (`/app/data/erasures.log`), before it sends anything.

## 7. Roll back

Deployments tab, the last good deployment, the three dots, **Rollback**. That puts back the earlier image and the variables it ran with (check `RUN_BEFORE_START` did not come back with them). The volume is not rolled back: the data stays as it is now. Every deploy, redeploy and rollback has a short gap, because only one container may hold the volume at a time.

**A rollback after a schema change is an outage.** When a new build upgrades the database (the log says `The database is being upgraded from version N; a copy was saved first (.../backups/pre-upgrade-vN-<time>.sqlite)`), the older build refuses the upgraded file ("made by a newer Stash") and keeps restarting. To go back: roll back the image, then restore that pre-upgrade copy with `npm run restore` (`docs/security-runbook.md` section 4). Everything written since the upgrade is lost, so roll forward with a fix when you can.

## Demo to production checklist

Do these in order for the first production service. Each line is a setting or a dashboard step, not a judgement call.

1. **A new service and a new volume.** Never restore a demo backup into production: the demo holds made-up people, stress-test users and friends' records. Start with a new `STORE_KEY`.
2. **Always set:** `STORE_KEY` and `BANK_TOKEN_KEY` (32 random bytes each, new, kept in a password manager and one offline copy), `ANALYTICS_KEY` and `HEALTH_SECRET` (16 or more characters), `PUBLIC_BASE_URL=https://...` (the final domain, before any link is sent), `TRUST_PROXY` (check it with the 11-request test in section 4), `RAILWAY_RUN_UID=0`.
3. **Banks:** `BANK_PROVIDER_GB=plaid`, `PLAID_CLIENT_ID`, `PLAID_SECRET`, `PLAID_ENV=production` (only after Plaid's production approval). `NORTH_AMERICA_BANKS_ENABLED` only if Plaid covers those countries for us. Leave `PLAID_SANDBOX_TOOLS` unset.
4. **Messaging:** the real `TWILIO_*`, every `WA_TEMPLATE_*` id (the start-up line must say `missing:` nothing), `LOOPMESSAGE_*`. Set `ALLOWED_WHATSAPP_NUMBERS` and `ALLOWED_IMESSAGE_NUMBERS` to `*` when sign-up opens (today they are a closed-beta list). Decide `WAITLIST_MODE` and `LAUNCH_DATE`.
5. **Model and search:** a production `GEMINI_API_KEY`, `LLM_PROVIDERS=gemini`, no other model key. Review the caps in section 2. `PARALLEL_API_KEY` if search stays on.
6. **Never set in production:** `SIMULATOR`, `ADMIN_SECRET`, `ALLOW_TEST_PAY`, `PASSKEY_ALLOW_TEMP_DOMAIN`, `CLOCK_MODE` (the image sets `real`), and `RUN_BEFORE_START` except for the one start it is needed.
7. **Privacy switches,** one at a time, each after a backup, in the runbook's order: `PROVIDER_GUARD=1` with `CONFIRMED_PROVIDERS`, `SECRET_GUARD_ENABLED`, `SECURITY_WATCH_ENABLED`, `DORMANT_GUARD`, `SEAL_SIDE_FILES=1`, then `STOP_BANK_ENABLED=1` and `RECORD_RETENTION=1` (run `npm run retention:report` first and check the counts make sense), and `MULTI_BANK_ENABLED=1` so a replaced bank is ended at the provider.
8. **Feature switches the demo has on are launch decisions,** not defaults: `SEND_MONEY_ENABLED` (needs Plaid Payment Initiation approval), `SEND_LATER_ENABLED`, `SEND_QUICK_ENABLED`, `OPEN_CHAT_ENABLED`, `SEARCH_ENABLED`, `MEDIA_ENABLED`, `SPLIT_ENABLED`, `REQUESTS_ENABLED`, `GROUP_REQUEST_ENABLED` (needs `REQUESTS_ENABLED`), `BALANCE_ENABLED`, `CORE_THREE_ENABLED`, `SAFE_TO_SPEND_ENABLED`, `STYLE_MATCH_ENABLED`, `PEOPLE_MONEY_ENABLED`, `NOTIFY_PREFS_ENABLED`. The owner's launch set is in "Launch with the three core features" below.
9. **Railway:** one replica (already set); Backups tab with Daily and Weekly only (section 6); a volume at least 10 times the database; the custom domain with its certificate; an uptime monitor on `/api/health` that alerts on anything but 200; deploy-failure notifications on; "Wait for CI" on (`docs/deploy/assistant-release.md`).
10. **Off-box backup and a rehearsed restore:** set `BACKUP_S3_*` (a private bucket at another provider, a 30-day lifecycle rule, a key for that bucket only) and `ALERT_WEBHOOK_URL`. Then restore one real backup on a scratch Railway service with `npm run restore` before launch.
11. **Providers:** point every webhook and redirect (Twilio, LoopMessage, Stripe, Plaid) at the final domain; data processing agreements as in the runbook; ICO registration.
12. **Every deploy** after that follows `docs/deploy/assistant-release.md` at the repo root.

## Launch with the three core features

Owner decision, 23 Nov 2026: Stash launches with three things a new person is told about and asked about: **send money** ("send £20 to Jay", booked payments included), **get paid** (a pay link or request, split a bill, the group link) and **know where you stand** ("can I afford it?", balance, what you spent, the Sunday recap). Everything else is left out of what a new person is told and asked, to come back as people ask for it. Nothing is deleted: goals, budgets and the rest still answer when someone asks.

`CORE_THREE_ENABLED=1` does the telling: the welcome lists only those three (each only when this person can use it), sign-up sends one first look after the bank is read (the last month and the week together) and ends there with no goal question and no subscriptions list (the first clarifying question waits for a later message; a short week asks "Is there money I'm missing?" in that first look; otherwise, when the person has a subscription, the first look ends with "Want a reminder the day before each subscription comes out, yes or no?", and the reminder is named under "know where you stand" in the welcome and in HELP), and HELP leads with the same three. Unset, sign-up and HELP are exactly as before.

**On for launch:** `SEND_MONEY_ENABLED` (needs Plaid Payment Initiation approval), `SEND_LATER_ENABLED`, `SEND_QUICK_ENABLED` (owner, 2 Dec 2026: paying a saved person skips "Reply YES" and goes straight to the approval link, which names who it pays), `CONVO_MEMORY_ENABLED` (owner, 2 Dec 2026: a follow-up or a reply to an earlier message is read with the chat behind it, "it was 12", "cancel this one" on a Booked message; one extra short model call only when the rules could not place the text; a carried payment always keeps "Reply YES"), `SPLIT_ENABLED` (requests need it: the payment profile and pay-back details live there), `REQUESTS_ENABLED`, `GROUP_REQUEST_ENABLED`, `BALANCE_ENABLED`, `MULTI_BANK_ENABLED` (also in the privacy list above: a replaced bank is ended at the provider), `CORE_THREE_ENABLED`, `SAFE_TO_SPEND_ENABLED` (owner, 3 Dec 2026: the weekly amount and daily safe-to-spend figure up front. Sign-up's first look becomes the week so far, the next pay, what is coming out, the week's amount with roughly a day's, and one tip; a week-ahead message goes every Monday at 09:00 their time; going over today's amount gets one kind note with the new daily amount, not for pennies, with no 20:30 message on top unless more was spent; "I'm going out tonight" gets a figure from what their days out cost over the last 3 months, capped at what the week can give. "my week so far" gives the same recap at any time. Outside WhatsApp's 24-hour window the Monday message goes as the approved morning template), `STYLE_MATCH_ENABLED` (owner, 3 Dec 2026: a model-written reply follows how the person texts, relaxed or tidy, read by rules from their last texts; what they ask for wins and "normal tone" turns it off), `PEOPLE_MONEY_ENABLED` (owner, 3 Dec 2026: money from people, when it is more than the pay Stash counts, is asked about once and a yes plans the week on a quiet month of it), `NOTIFY_PREFS_ENABLED` (owner, 3 Dec 2026: the person picks which messages Stash sends by itself, in their own words. "Text me every time money comes in" turns on a note for each payment in, sent as its own message outside quiet hours; while it is on that person's bank is read at 08:00, 18:00 and 20:30 as well as 13:00, so check what each extra read costs at the bank provider before turning the switch on for many people. "I don't want weekly updates, I want daily ones" swaps the Monday message for the 08:30 figure; the Sunday recap, the over-the-day note, the bill heads-up, the subscription reminder and questions about new payments each go off and on, and "my notifications" lists them. The bank link ending, a payment problem and the free period are never switched off. Outside WhatsApp's 24-hour window the money-in note has no approved template yet, so it waits for the person's next text). The security and privacy switches stay as section 7 of the checklist sets them, and `TYPING_ENABLED` and `REACTIONS_ENABLED` as they are.

**Off for launch:** `SEARCH_ENABLED`, `BASKETS_ENABLED`, `MEDIA_ENABLED`, `PHOTO_SPLIT_ENABLED`, `SCREENSHOT_ENABLED`, `CATEGORY_PLAN_ENABLED`, `PLAN_AUTO_ENABLED`, `RUNWAY_ENABLED`, `OWE_ENABLED`, `HOME_COUNTRY_ENABLED`, `NORTH_AMERICA_BANKS_ENABLED`. None of the three features needs any of them: sending money, requests, splits, the group link, the balance and "can I afford it?" are read by rules that do not check them. With them off: a photo is not read, "I owe Jay £20" gets the one line it gets with `OWE_ENABLED` unset, Stash does not search shops, and `HOME_COUNTRY_ENABLED` only changes where search looks, so it is off with search. Leave `PARALLEL_API_KEY` unset and `CONFIRMED_PROVIDERS=gemini` without `parallel`.

Not on either list, decide as before: `OPEN_CHAT_ENABLED` (questions the rules were not written for go to the guarded model), `URGENT_NOTES_ENABLED` ("Max paid" and a large payment as their own message, at once; off, a split's paid note rides the day's message), `ACCOUNT_MASK_ENABLED`, `BANK_REQUIRED`, `CONVO_TOPIC_ENABLED`, `PHOTO_WAIT_ENABLED` (photos are off anyway).

## Not verified

- A real off-box upload: the signing is checked against AWS's published examples and the upload against a fake store, never against R2, B2 or S3 themselves. Check the first `off-box backup copied and checked` line and the object in the bucket.
- A restore onto a scratch service (`npm run restore` is tested on local files only).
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
