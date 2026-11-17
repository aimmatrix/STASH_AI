# Review 05: reliability and operability (Stash Assistant, commit bc4b7025)

Checkout: /Users/ammad/Downloads/Projects/stash-wt-abroad/stash-assistant. Read-only. Nothing started, deployed or called.

## (a) Baseline

| Check | Result |
|---|---|
| `npm run typecheck` | clean, real exit code 0 (redirected to a file, exit captured, not a pipe's) |
| `npm test` | **212 files passed (212); 9155 tests passed, 2 skipped (9157)**; exit code 0 |
| Duration | 49.04 s wall (transform 18.7 s, import 135.9 s, tests 378 s summed across workers) |
| Node here | v22.23.1; `engines` says `>=22.5`; Dockerfile `node:22-slim` (floating tag, not pinned) |
| CI | **none**: no `.github/` at /Users/ammad/Downloads/Projects/stash-wt-abroad/.github or one level up. Nothing runs these 9155 tests before a deploy. |
| Test size | 217 files in test/, ~82K lines |

## (b) A message's journey (WhatsApp and iMessage)

1. **Webhook in** (`server/routes.ts:887` Twilio, `:943` LoopMessage). Signature or shared-secret check; failure = 403, nothing else.
2. **Door** (`inbound.ts admitInbound`): not allowed = empty 200, nothing sent. Fine by design.
3. **Replay guard** (`replayGuard.ts`): id written to `meta.seenWebhookIds` (persisted) BEFORE any work. A repeat = 200, dropped. So a crash or a throw after this point burns the message for good.
4. **Rate limit** (`inboundBySender`, in-memory): over limit = dropped silently, no reply.
5. **Presence** (typing bubble, reaction): fire-and-forget, cannot block (capped).
6. **Work** `handlers.inbound` -> `receiveInbound` -> per-person promise lane (`inLane`, in-memory Map) -> `handleOne` -> `handleInbound` (`brain/router.ts:185`).
7. **Webhook wait cap**: `Promise.race([work, 10 s cap])`, then 200 to the provider regardless. The `.catch` only does `log("webhook inbound failed (Name)")`. **No reply is ever sent from a catch.**
8. **Brain**: `recordInbound` -> `store.put` (fsync) -> opt-out / rules / model. Model clients return `null` on timeout/error (timeouts exist: OpenAI/Gemini/Claude); null falls back to rules and templates. That is the only "answer anyway" path.
9. **`try {…} finally {put}`** in `handleInbound`: there is NO `catch`. Any other throw (a bank call, SQLite error, a bug in a `*Turn`) skips the reply, saves half-mutated state, rethrows to step 7's log line.
10. **Send** `createSender` -> `recordOutbound` (put + SSE emit) -> allow-list / trust / WhatsApp 24 h window -> `sendWhatsApp` / `sendIMessage` (10 s `withSendTimeout`, never throws, returns `{ok:false}`).
11. **Failure of the send**: recorded in the outbox as `delivery.ok=false`, one log line. **No retry**, no re-queue, no alert, and the person is not told.
12. **Cold iMessage** (person has not texted in 24 h): `pacer.run` in memory, one job per 2 minutes, global to the process; status `queued`.
13. **Proactive**: `ticker` once a minute -> `tickAll` serial over every user -> slot keys committed before send (at most once).
14. **LoopMessage `message_failed` webhook**: marks the outbox row failed. Nothing acts on it.
15. **Shutdown**: SIGTERM -> `app.close()` (ticker stop, flushHeldPhotos) -> `store.close()` -> exit.

## (c) Switches and env vars

- **Feature switches: ~38** that read `=== '1'`. 18 are listed in `src/features.ts`; about 20 more are read directly elsewhere: AFFILIATE, CONSENT_WARN, CONVO_TOPIC, DATA_VIEW, DORMANT_GUARD, LARGE_PAYMENT, MULTI_BANK, PASSKEY, PASSKEY_ALLOW_TEMP_DOMAIN, PHOTO_SPLIT, PHOTO_WAIT, PROVIDER_GUARD, RECORD_RETENTION, SAFETY_ANSWERS, SCAM_GUARD, SEAL_SIDE_FILES, SECRET_GUARD, SECURITY_WATCH, STOP_BANK, WAITLIST_MODE, PLAID_SANDBOX_TOOLS, SIMULATOR. That is 2^38 combinations; tests exercise each switch against "off", almost none in pairs.
- **Env vars read in src/ and scripts/: ~90** distinct `env.X` / `process.env.X` names (src alone: 83); `.env.example` lists ~200 lines. Many are numeric tunables (SEND_MONEY_MAX, SEARCH_*, PHOTO_*_MS, RELINK_GRACE_DAYS, …).
- Feature-switch names are scattered: `features.ts` is not the registry it says it is (a flag can be added in any file). A mistyped `=== '1'` gives "off" silently (by design) and `/api/health` shows no flag state.
- **Recommend deleting (decide, then remove the dead branch + tests):**
  - `PLAID_SANDBOX_TOOLS`, `PASSKEY_ALLOW_TEMP_DOMAIN`, `SIMULATOR` + the control-panel, admin and `/chat` code: demo-only, and `liveGuard.ts` already refuses to run them next to live keys. Move behind one `DEMO_MODE`, or delete once the demo is retired.
  - `PHOTO_WAIT_ENABLED` + `PHOTO_TEXT_WAIT` (inbound.ts lines 123-397, ~270 lines): a hold-and-merge state machine that loses the held photo on a crash (self-documented) and has parallel timers per person. Worth keeping only if live testing showed it matters; otherwise delete.
  - The "ON for everyone, flag is dead weight" group, once they have been on in prod for a release: ACCOUNT_MASK, BALANCE, HOME_COUNTRY, NORTH_AMERICA_BANKS, MULTI_BANK, LARGE_PAYMENT, TYPING, REACTIONS, OWE, URGENT_NOTES, RUNWAY. (Confirm which are on in the Railway variables; the memory file says several are.) Each deleted flag removes a "off" branch that nobody exercises.
  - `src/transport/loopmessage.ts createSeenIds` ("kept for its tests"): dead in production.
  - `src/store/store.ts` JSON store + `store/migrate.ts` (`migrateJsonToSqlite`) + `scripts/migrate-json.ts`: the one-off migration has already run; `RUN_BEFORE_START` docs still tell people about it. Keep the JSON store only if tests need it.
  - `/private` path leftovers: `reports/PHASE-*.md`, `RUN*-STATE.md` (50+ files at the repo root of the service) belong in git history, not the working tree.

## (d) Findings (most severe first)

### OPS-1 (critical): a thrown error anywhere in a turn means the person gets no reply, and the message cannot be retried
- **Where**: `src/brain/router.ts:208-227` (`try/finally`, no `catch`); `src/server/routes.ts:928` and `:977` (`.catch` only logs); `src/server/replayGuard.ts` (id recorded before work, comment says so on purpose).
- **What**: nothing between webhook and send answers the person when a turn throws. The replay guard has already burned the id, so the provider's retry (LoopMessage retries up to 30 times) is dropped. The 200 goes out regardless after the 10 s cap.
- **Scenario**: a person texts "how much did I spend on food?". The bank sync inside the turn throws a TrueLayer 500 (or SQLite `database is locked`, or a bug in one of ~60 `*Turn` modules). They get silence. Their text is in the inbox, no outbox row exists, and no log line says who. The 2 min "failed" counter is just the word `webhook inbound failed (Error)`.
- **Fix**: in `handleInbound` add a `catch` that logs `error name + masked user id`, then sends one fixed line ("Something went wrong on my side, try again in a minute") via `deps.send(..., 'reply', ...)`, once per message (guard so the apology cannot loop), and does NOT save a half-mutated `state` (re-read from the store instead of `put(state)` in the failing path). Also count these in a metric (OPS-9).
- **Prove**: unit test in `test/router.spec.ts`: a `FakeLlm` / bank double that throws in `routeAll`; assert `send` called exactly once with the fallback line and that `store.get(id).outbox` has it. Second test: handler throws, replay-guard id still present, outbox still gets the apology.
- **Confidence**: confirmed in code.

### OPS-2 (high): a restart (or deploy) mid-turn loses the person's message with no reply, and a SIGTERM closes the store under in-flight work
- **Where**: `src/server/index.ts:176-183` (`shutDown`), `src/store/sqlite.ts:801-807` (`close` sets `closed`, closes the db; `put()` at :765 never checks `closed`), `routes.ts:930-933` (work continues after the cap).
- **What**: (a) `app.close()` waits only for open HTTP requests; work started by a webhook that already hit its 10 s cap is detached and untracked. When `store.close()` runs, those turns' next `put`/`recordOutbound` throws "database is not open" and the person gets nothing. (b) A crash or kill after step 3 of the journey leaves the inbound recorded (or not) with no reply, and nothing at boot looks for "inbound with no outbound after it". (c) Railway deploys on this single-replica service take the old container down before the new one is ready (the volume attaches to one), so WhatsApp messages in the gap are lost (Twilio does not retry a plain 5xx/timeout on a messaging webhook unless a fallback URL is set; LoopMessage retries).
- **Scenario**: owner deploys during a busy evening; ~30-60 s of webhooks 502; in-flight turns throw on a closed DB.
- **Fix**: track in-flight turns in a `Set<Promise>`; on SIGTERM stop accepting (`app.close()` first), `await Promise.allSettled(inflight)` up to ~25 s (railway `drainingSeconds` is 30), then `store.close()`. Add a boot-time recovery: for each person whose last inbox item is newer than their last outbox item and < 10 min old, send the fallback line once. Set a Twilio fallback URL and keep `drainingSeconds`.
- **Prove**: test `shutdown waits for a slow turn`: fake LLM that resolves after 200 ms, call the shutdown function, assert the reply is in the outbox before `store.close`. Local step: start the server with `CLOCK_MODE=real`, post a webhook, `kill -TERM` during the model call, restart, inspect `out`/DB.
- **Confidence**: confirmed in code for (a); (b) and (c) confirmed no recovery code (`grep` found none); (c)'s Railway behaviour is suspected.

### OPS-3 (high): replies that fail to send are never retried, never alerted, never shown to the person
- **Where**: `src/transport/index.ts:101-127` (`deliverIMessage`/`deliverWhatsApp`), `src/transport/timeout.ts` header ("never retried by the code that sent it"), `transport/outbox.ts:recordFailureByProviderId`.
- **What**: a Twilio/LoopMessage 5xx or timeout records `ok:false` once and moves on. A 10 s send timeout is treated the same as "refused". There is no retry queue, no backoff, no dead-letter listing, and `message_failed` from LoopMessage only edits the outbox row.
- **Scenario**: LoopMessage has a 2-minute blip; every reply in that window is lost permanently. The owner only learns when a person complains.
- **Fix**: a small durable retry: for a `reply` that failed with no `refused` flag (so it provably was not accepted: 5xx / network error before any response), retry 2 times (2 s, 10 s) inside the same turn; for timeouts, do not retry (duplicate risk, the existing design decision) but DO count it. Store a `failedSends` counter and log it at error level with the code. Expose in `/api/health` (OPS-9).
- **Prove**: test with a fetch double that returns 503 then 200: expect one outbox row, `delivery.ok === true`, two fetch calls. With a 503 x3, expect `ok:false` and a counter increment.
- **Confidence**: confirmed in code.

### OPS-4 (high): no automated database backup and no backup before a schema change
- **Where**: `docs/hosting.md:52, 59-61`; `src/store/backup.ts`; `src/store/sqlite.ts:507-575` (in-place upgrade transactions); `scripts/backup.ts` (manual).
- **What**: backups are `npm run backup` by hand via `railway ssh`, plus Railway's volume backups (daily, kept 6 days). `backupDatabase` is sound (VACUUM INTO + integrity_check). But nothing runs it on a schedule, nothing runs it before a boot that changes the schema, and the restore path ("Backups tab, Restore, Deploy") has never been exercised (the doc says "Nothing here has been run"). Losing `STORE_KEY` makes every backup useless (doc says keep a copy; nothing verifies it is).
- **Scenario**: a bad row-level bug overwrites many users (put writes whole records); the last good Railway snapshot is up to 24 h old, or the owner forgot to take a manual one before a deploy.
- **Fix**: a daily in-process backup (`backupDatabase` to `/app/data/backups/` + `pruneOldBackups`, both exist) off the ticker, plus an off-volume copy (S3-compatible object store, encrypted copy is already safe), plus a one-time restore drill documented with the date it was done.
- **Prove**: run `npm run backup` locally against a dev DB, open the copy with a second process, run `PRAGMA integrity_check`; then boot a server on the copy and count users.
- **Confidence**: confirmed in code.

### OPS-5 (high): every save rewrites the person's entire history with an fsync, on the event loop, and the history is never trimmed
- **Where**: `src/store/sqlite.ts:765-775` (`put`: `JSON.stringify(state)` + AES-GCM seal + `BEGIN IMMEDIATE`/`COMMIT`, `synchronous=FULL`, synchronous `node:sqlite`); `:718-728` (`flush` stringifies EVERY user every 60 s); `transport/outbox.ts` (`inbox.push`, `outbox.push`; I found no cap or trim on `inbox`/`outbox`/`transactions` in store or brain paths; `RECORD_RETENTION=1` is flag-gated and I did not trace it).
- **What**: a normal turn does ~4-8 puts (recordInbound, recordOutbound, recordDelivery x1-3, final `put`, plus `setMeta` for the replay id which re-seals up to 5000 ids). Each put serialises the user's whole record including all messages and all bank transactions. Cost grows linearly with age of the account and blocks the single Node thread (Fastify handlers, the ticker and SSE all share it). The 60 s `flush` runs `JSON.stringify` over all users on the loop.
- **Scenario**: 500 paying users with 6 months of history (each record 1-3 MB with transactions): one inbound = tens of MB of JSON+fsync; `flush` alone can stall the loop for seconds every minute; health and webhooks time out; Railway restarts the service.
- **Fix**: keep `inbox`/`outbox` to the last N (e.g. 200) messages with older ones dropped, or move messages to their own table; cache `JSON.stringify` per-user with a dirty flag so `flush` does not stringify unchanged users; set `synchronous=NORMAL` under WAL for message writes (WAL + NORMAL survives a process crash, loses at most the last commit on power loss) or batch puts per turn.
- **Prove**: a vitest micro-benchmark: build a state with 10k inbox, 10k outbox, 5k transactions; time 100 `put`s and one `flush` of 500 such users; assert under a budget. Locally: `clinic doctor` or `--cpu-prof` on a replay script.
- **Confidence**: confirmed in code for write path and no trim; the numbers in the scenario are estimates (suspected).

### OPS-6 (high): a second instance, or a rolling deploy overlap, breaks per-person ordering and every in-memory guard
- **Where**: `inbound.ts:63` (`lanes` WeakMap), `:175` (`heldPhotos`), `:329` (`heldTexts`), `routes.ts:358-364` (rate limiters), `transport/loopmessage.ts createPacer`, `outbox.ts threadMasks`; `railway.json` `numReplicas: 1`.
- **What**: the design is explicitly single-process (the `.lock` file even refuses a second opener, which is good: a second replica crash-loops instead of corrupting data). But: scaling to 2 replicas is impossible without re-architecting; the pacer queue, held photos/texts, `threadMasks` and rate-limit counters all vanish on restart; a `queued` iMessage whose process restarted stays `queued` forever (no sweeper) and is never sent.
- **Scenario**: owner sets `numReplicas: 2` for availability; the second container exits with "Another Stash process is using this database", Railway restarts it up to 10 times then gives up (`restartPolicyMaxRetries: 10`) while the deploy shows red. Or: restart with 20 queued cold iMessages = 20 nudges silently lost, marked `queued`.
- **Fix**: document single-instance as a hard rule in `hosting.md` (it only implies it); on boot, convert any `delivery.status === 'queued'` older than the gap to `failed` (or re-queue); on the way to real users, plan a move to Postgres or LiteFS only when one instance is not enough.
- **Prove**: unit test: create a store with a `queued` delivery, "restart" (new sender), assert it is re-queued or marked failed.
- **Confidence**: confirmed in code.

### OPS-7 (high): scheduler tick is serial across all users with no per-user time limit, and the pacer can hold a person's nudge for hours
- **Where**: `scheduler/scheduler.ts:297-308` (`tickAll` `for … await tickUser`), `scheduler/ticker.ts` (overlap = skip), `bank/types.ts:172` (20 s per bank call), `transport/index.ts:~175` pacer (2 min between starts, process-wide, serial), `server/health.ts` (`STALE_TICKS = 5`).
- **What**: one user whose bank is slow costs up to 20 s per call (several calls per sync) while everybody behind them waits. A tick that runs longer than a minute makes later ticks skip; slot times are minute-granular so a nudge scheduled in a skipped minute fires late or, depending on slot catch-up, never. The cold-iMessage pacer is a single global queue: 30 people due a message in the same minute = the last one waits an hour. Health goes 503 after 5 minutes without a finished tick.
- **Scenario**: 08:30 "daily reminder" for 300 users where 3 banks are timing out: tick takes >10 min, health reports degraded, nudges arrive 10+ minutes late.
- **Fix**: process users with a small concurrency (4-8) and a per-user budget (e.g. 30 s total via `AbortSignal`); do bank sync in a separate queue from sending; make the pacer per-recipient rather than global (LoopMessage's rule is per contact); log tick duration.
- **Prove**: ticker test with 50 users where user 3's `tickUser` never resolves; assert the others still run within one interval. Add `tickAll` duration to the log line and read it.
- **Confidence**: confirmed in code (serial, no per-user cap); LoopMessage's per-contact vs global rule is suspected (doc comment says "people who haven't texted recently must be at least 2 minutes apart").

### OPS-8 (medium): no uncaughtException / unhandledRejection handler, and the restart policy gives up after 10 failures
- **Where**: `src/server/index.ts` (none; `grep -rn unhandledRejection src` finds nothing); `railway.json` (`ON_FAILURE`, max 10).
- **What**: Node 22 exits the process on any unhandled rejection. Code is careful (`void …catch`), but 60+ turn modules, detached timers (`holdSplitText`, `pacer`, `startFoundersRefresh`) and third-party SDK promises make one stray rejection a full outage with an in-flight lost turn (see OPS-2). After 10 quick failures Railway leaves it down.
- **Scenario**: a malformed provider payload makes an un-awaited promise reject; process dies, restarts, dies on the next message from the same person (the replay id is burned, so it will not loop on the same message, good) but a poison state loop can still burn the 10 retries.
- **Fix**: `process.on('unhandledRejection')` that logs name + masked id and continues; `uncaughtException` logs then runs the same graceful shutdown; set restart policy to `ALWAYS` or raise retries, and pair it with an uptime monitor.
- **Prove**: a test that spawns a child with an un-awaited rejected promise and asserts the process stays up and logs one line.
- **Confidence**: confirmed in code.

### OPS-9 (medium): the owner cannot tell from logs or metrics that replies are failing, slow or expensive; there is no alerting
- **Where**: `src/metrics.ts` / `metricsReport.ts` (only activation and week-2 reply, from analytics events); `src/log.ts`; `docs/hosting.md:46` ("Put an uptime monitor on the health address"); `server/health.ts`.
- **What**: there is no counter for turns, turn latency, model calls, model failures/fallbacks, send failures, rate-limit drops, replay drops, bank sync failures or dead letters. Health shows booleans only. Model and search cost is limited per person by caps (`SEARCH_PER_PERSON_DAY`, `PARALLEL_DAILY_CEILING`) but nothing records tokens or spend per person or per day, so the owner cannot see a cost spike until the invoice. Logs are redacted (good) and structured JSON (good) but not aggregated anywhere; no Sentry/Datadog/pager. Uptime monitor is advice, not configured.
- **Scenario**: OpenAI key expires: every model call returns `null`, the bot silently degrades to rules/templates, health stays `ok`, `llm: true` (it only checks a key exists). Nobody notices for days.
- **Fix**: in-process counters (turns_total, turn_ms histogram buckets, llm_null_total by kind, send_fail_total by code, tick_ms, bank_sync_fail_total, replay_dropped_total, rate_limited_total) exposed on `/api/health` (no PII) or a protected `/metrics`; LLM usage logged as `{kind, model, in_tokens, out_tokens, ms}` with the masked user id; one daily summary line at 08:00 UTC; wire an external uptime monitor and an alert on `llm_null_total / llm_calls_total > 20%`.
- **Prove**: unit test that one failed send increments `send_fail_total`; a smoke run that kills the OpenAI key and checks health reports `llmFailing: true`.
- **Confidence**: confirmed in code (counters absent; `securityCounters.ts` only counts security events behind `SECURITY_WATCH_ENABLED`).

### OPS-10 (medium): no circuit breaker; a model provider outage costs 8-25 s per message and the default has no fallback provider
- **Where**: `src/brain/llm.ts` (`createLlm`: unset `LLM_PROVIDERS` = exactly ONE provider, no fallback; `chainLlm` tries each in turn with no memory of failure), `brain/openai.ts:59-110` (timeout via race + abort), `brain/gemini.ts`, `brain/claude.ts`.
- **What**: timeouts exist (good), a null answer degrades to rules (good), but each message during an outage waits the full timeout before degrading, every time; with a chain the second provider is only tried after the first times out. Repeated timeouts cost the webhook's 10 s cap and the person a long wait (and the typing bubble keeps showing). The memory file notes this has already happened (Gemini down 2 Nov to 9 Nov).
- **Fix**: a tiny breaker per provider (open after 5 consecutive failures for 60 s; half-open probe) wrapped in `chainLlm`; make the demo/prod default `LLM_PROVIDERS` explicit with two providers.
- **Prove**: unit test with a fake provider that always times out: after 5 calls the 6th returns in <10 ms and the second provider is used.
- **Confidence**: confirmed in code.

### OPS-11 (medium): Stripe, Plaid and the founders refresh run unbounded work behind helpers that are timed, but several outside calls are not
- **Where**: `bank/types.ts fetchJson` (20 s, good), `server/stripe.ts:63-76` (8 s, good); `server/foundersRefresh.ts:74` (`o.fetch ?? fetch` through `listBuyers`, not seen to be timed), `search/service.ts`, `media/fetch.ts`: timed. Plaid `payment/create` has no idempotency key (`bank/plaidPayments.ts:122`); a 20 s abort on a request Plaid had already processed leaves the code unsure and a retry (user says "try again") can create a second payment object.
- **What**: reliability is mostly good here; the gaps are `foundersRefresh` (verify a timeout inside `listBuyers`) and the missing idempotency key on payment creation.
- **Fix**: pass `AbortSignal.timeout(15_000)` in `listBuyers`; send `idempotency_key`-equivalent (a stable `reference` per request + check before create).
- **Prove**: fetch double that never resolves for `listBuyers`; assert the refresh ends in <20 s. Payment test: abort after send, retry, assert one payment per request id.
- **Confidence**: suspected (did not open `listBuyers`; payment idempotency confirmed absent in `plaidPayments.ts`).

### OPS-12 (medium): replay ids are written before work, and every message rewrites a 5000-entry map through the sealed meta row
- **Where**: `server/replayGuard.ts:20-42`.
- **What**: `firstTime` rebuilds the whole `seenWebhookIds` object (O(5000)) and calls `store.setMeta`, which seals and writes the entire meta blob with fsync. iMessage does it twice per text (webhook id and message id). At 5000 entries within a 7-day TTL this caps dedupe memory at 5000 ids: a busy day of 5000+ webhooks evicts the oldest, so a late provider retry of an old message is processed twice.
- **Fix**: dedupe table with `PRIMARY KEY` and `INSERT OR IGNORE` (one tiny write, no rebuild), pruned by age on the daily prune.
- **Prove**: unit test with `max: 3`: send ids 1-4 then replay 1, expect it to be treated as new (documents the bug); then fix and expect dropped.
- **Confidence**: confirmed in code.

### OPS-13 (medium): the health check passes when the service is useless
- **Where**: `server/routes.ts:531-542`, `server/health.ts:buildHealth`, `Dockerfile` HEALTHCHECK (ignored by Railway), `railway.json` (`healthcheckPath`, deploy-time only).
- **What**: `ok` = store ping + ticker fresh. It does not check: model reachability or recent model failure rate, last successful send, outbox failure rate, SQLite WAL size, disk free on the volume, event-loop lag. The `llm` field is just "a key is set".
- **Fix**: add `lastInboundHandledAgeSeconds`, `sendFailLast15m`, `llmFailRateLast15m`, `eventLoopLagMs`, `diskFreeMb`; return 503 only for the first two hard failures (store, ticker) and expose the rest for the monitor.
- **Prove**: health spec: inject counters, assert the fields; run with a dead fake LLM and assert `llmFailRate` is 1.
- **Confidence**: confirmed in code.

### OPS-14 (medium): data and WAL growth are only partly bounded
- **Where**: `store/retention.ts`, `store/sqlite.ts:700-716` (`pruneIfDue` runs only after a `put`, daily), `events` table (13 months), `searched_prices`/`searched_finds` (pruned), `price_book` (not pruned by that code), `out/guard.log` (`index.ts:94-103`, `appendFileSync` with no rotation, only when `SIMULATOR=1`, so the demo only).
- **What**: person records are not capped (OPS-5). `out/guard.log` on the demo grows forever on the volume. The WAL is checkpointed only at close; SQLite auto-checkpoints at 1000 pages by default, so this is fine unless a long reader blocks it (the backup does not). `appendFileSync` on every log line is synchronous on the event loop.
- **Fix**: size-cap or rotate `guard.log`; make `appendFile` async/batched; add `PRAGMA wal_autocheckpoint` check to health (WAL file size).
- **Prove**: loop writing 100k log lines in a test and check file size and loop lag.
- **Confidence**: confirmed in code (guard.log); WAL behaviour suspected.

### OPS-15 (medium): no CI and tests that use real time or machine time zone
- **Where**: no `.github/`; `test/` has 29 files using `new Date()`/`Date.now()`; `src/fixtures/personas/sam.ts:15-25` uses local `getDay/getDate/getFullYear`; `vitest.config.ts` has no `TZ`.
- **What**: nobody runs `typecheck` + `npm test` before merge or deploy. Only `test/homeTimeZone.spec.ts` mentions TZ. Fixtures using local-time getters pass in UTC (CI, Railway) but a developer in London in summer (BST) or another zone can see different weekdays/days; also a global network stub (`test/setup.ts`) is good but means real provider behaviour is never exercised.
- **Fix**: GitHub Actions workflow: `npm ci && npm run typecheck && npm test` on push/PR, plus a second job with `TZ=Pacific/Auckland` and `TZ=America/Los_Angeles`; `vitest` `env: { TZ: 'UTC' }` explicit.
- **Prove**: run `TZ=Pacific/Auckland npx vitest run test/` once and list the failures (I did not run a second full pass, per the one-run rule).
- **Confidence**: confirmed (no CI); TZ failures suspected.

### OPS-16 (medium): the Docker image and build
- **Where**: `Dockerfile`.
- **What**: good: non-root `node` user (the entrypoint drops from root with `setpriv`), no `.env` copied, `GIT_SHA` as an arg, exec-form PID 1. Gaps: `FROM node:22-slim` is a floating tag (not a digest or a minor pin; `engines` allows `>=22.5`); `tsx` (a devDependency) transpiles TypeScript at every boot (slower start, more memory, and the Railway start window is 300 s); `npm ci --include=dev` then `npm rm --no-save` leaves `tsx`/`esbuild` in production; `chown -R node:node /app/data` on every root start walks the whole volume including backups; `@anthropic-ai/sdk` pulls a large dependency tree for one provider. `HEALTHCHECK` is declared but Railway ignores it.
- **Fix**: pin `node:22.x-slim@sha256:…`; precompile with `tsc` (or `esbuild`) into `dist/` and run `node dist/server/index.js`; drop `chown -R` on already-correct ownership (`chown` only if the top dir is root-owned).
- **Prove**: `docker build` then `docker image ls` for size and `time docker run` to first `/api/health`.
- **Confidence**: confirmed in code.

### OPS-17 (low): SIGTERM handling and timers
- **Where**: `src/server/index.ts:176-183`, `:79` (`flushTimer` interval, unref'd: good), `server/sse.ts` (keep-alive timer cleared on close: good), `transport/loopmessage.ts createPacer` (an in-flight `sleep` is not cancelled on shutdown).
- **What**: `process.exit(0)` follows `store.close()` straight away; a 2-minute pacer `setTimeout` is just abandoned. `ticker.stop()` waits for a tick in flight, which per OPS-7 can be minutes, longer than the 30 s drain, so Railway kills the process with SIGKILL and `store.close()` never runs (the WAL recovers on next open; acceptable, but the `queued` messages vanish).
- **Fix**: bound `ticker.stop()` to ~20 s with `Promise.race`; abort the pacer on close.
- **Prove**: ticker test with a never-resolving tick; assert `stop()` returns within the bound.
- **Confidence**: confirmed in code.

### OPS-18 (low): provider webhook edge cases (ordering, photo/caption, long replies)
- **Where**: `inbound.ts:83-121`, `routes.ts:960-966`, `transport/index.ts`.
- **What**: per-person ordering is correct inside one process (`inLane`). The photo/caption merge exists only behind `PHOTO_WAIT_ENABLED`; with it off a LoopMessage photo that arrives after its caption is handled as two turns (the documented 16 Nov live bug). I found no splitting of long replies for iMessage or WhatsApp (grep for max length/chunk in transport and copy found none): a reply above the provider's limit is rejected (WhatsApp: 1600 chars via Twilio) and falls into OPS-3's silent failure. The webhook "failed" event and a late retry race the replay guard (see OPS-12).
- **Fix**: chunk replies at ~1500 chars on sentence boundaries in `createSender` and send in order; keep the photo wait but delete it if unused (section c).
- **Prove**: send a 3000-char reply through a fake Twilio and assert two messages in order, each under the limit.
- **Confidence**: suspected for the long-reply limit (provider limits not re-checked here); confirmed no chunking code.

### OPS-19 (low): configuration failures are mixed, some crash, some silently degrade
- **Where**: `src/server/index.ts:49-75`, `bank/vault.ts` (no `BANK_TOKEN_KEY` = warn and the bank is read once), `transport/*` (no key = channel "off", the sender then returns a `simulator` delivery as success), `loopConfig` without `LOOPMESSAGE_WEBHOOK_SECRET` (all webhooks 403).
- **What**: good: missing `STORE_KEY` or an unreadable DB stops start with a clear line; missing `ADMIN_SECRET` with `SIMULATOR=1` stops start. Gaps: a mis-typed `LOOPMESSAGE_API_KEY` makes `createSender` report every message as `{channel:'simulator', ok:true}` (`transport/index.ts:100,113`), so a person is never texted and the system believes it was delivered; a missing `PUBLIC_BASE_URL` refuses every Twilio webhook with a 403 that looks like an attack (counted as `webhookSignatureFailed`).
- **Fix**: at boot, if `CLOCK_MODE=real` and `SIMULATOR` is off, refuse to start unless at least one channel and `PUBLIC_BASE_URL` are set; log the effective flag/provider table once (names only).
- **Prove**: boot test with `LOOPMESSAGE_API_KEY` unset and the iMessage allow-list set; assert a refusal or a loud warning.
- **Confidence**: confirmed in code.

### OPS-20 (low): the test suite's blind spots
- **Where**: `test/` (217 files).
- **What**: strong on pure logic and security guards. Thin or absent: a real HTTP-level webhook-to-send run with a throwing brain (OPS-1 would have been caught); SIGTERM/shutdown during a turn; boot recovery of `queued`/`sending` sends; concurrent two-message interleave with a slow model; a SQLite `busy`/disk-full failure on `put`; multi-flag combinations (e.g. `PHOTO_WAIT_ENABLED` + `SPLIT_ENABLED` + `MEDIA_ENABLED`); a migration from each older schema version against a real file (only v1-v3 paths in code, tested by `sqliteStore.spec.ts`; confirm it covers the v2->v3 failure branch); load/latency. Network is globally blocked, so third-party failure modes are only fake-tested.
- **Fix**: add 6 integration specs (list above), run them in CI.
- **Prove**: run `npx vitest run --coverage` (needs `@vitest/coverage-v8`, not installed) and review untested branches in `router.ts`, `transport/index.ts`, `server/routes.ts`.
- **Confidence**: suspected (judged from file names and the code paths above).

## Checked and fine

- Single-writer lock via an OS-held SQLite lock file (`store/sqlite.ts:216-256`): a second process refuses to open, survives `kill -9`.
- SQLite settings: WAL, `busy_timeout=5000`, `synchronous=FULL`, `secure_delete=ON`, `quick_check` on open; refuse-to-start (not "start empty") on a bad DB or wrong key; every record encrypted with AAD bound to the row.
- Backup command: `VACUUM INTO` while live, integrity-checked, old backups pruned only when they open as a Stash DB.
- Webhook security: constant-time secret compare, Twilio HMAC over the signed URL, replay guard persisted across restarts, body limit 256 KB, per-sender rate limit, security headers on every response.
- Outbound sends: every send has a 10 s timeout that wins a race even when a client ignores the abort signal; `STOP` gate is the last check before any send; a timed-out send is not retried (no duplicate texts).
- Bank calls have a 20 s limit; Stripe calls 8 s with idempotency keys; model calls have timeouts and degrade to rules.
- Per-person lane serialises a person's messages in arrival order; held sign-up messages are claimed before the first await so they cannot send twice.
- Slot keys are committed before sending (at-most-once nudges across a crash, by design).
- Logs are structured JSON and redacted (masked user ids, no message text unless `SIMULATOR=1`).
- Image: non-root runtime user, no secrets copied, `PID 1` is node, `drainingSeconds: 30`, a volume check that refuses to start without the data disk.
- Startup refuses `SIMULATOR=1` with live bank/Stripe keys (`liveGuard.ts`).
