# Stash Assistant: security runbook (for the owner)

Written 16 Nov 2026 (security run S7.1) from the code on branch `feat/assistant-security`. Step by step, for the bad days and for
turning the security switches on. Nothing here has been run against the live service. Commands run inside the container
(`railway ssh`, then `cd /app`; see `docs/hosting.md` section 5) unless it says otherwise. The database is `/app/data/stash.sqlite`.

Never paste a key, token or person's details into a chat, a ticket or a log. Every command below prints counts only.

---

## 1. Emergency stop (a suspected break-in)

Signs: an operator line starting `security:` (with `SECURITY_WATCH_ENABLED=1`), a provider telling you a key was used from somewhere
odd, a person reporting something only Stash could know, or any doubt about who has had access to Railway, GitHub or a provider.

**Write down the time you first suspected it.** The 72-hour clock in section 5 starts then.

1. **See what the stop would do (safe, changes nothing).** `npm run lockdown -- /app/data/stash.sqlite`
   It opens the database read-only, calls no provider and prints how many bank links and tokens it would end.
2. **Take a copy for later.** `npm run backup -- /app/data/backups/incident-YYYY-MM-DD.sqlite`, then copy it off the server
   (`scp`, `docs/hosting.md` section 5). It is encrypted with today's keys: keep a note of which keys open it, in your password manager.
3. **Stop the server and run the real stop.** The stop needs the server stopped (it takes the database lock and refuses otherwise).
   On Railway, set the variable
   `RUN_BEFORE_START=npm run lockdown -- /app/data/stash.sqlite --yes && exit 1`
   and let it redeploy. The container runs the stop, then `exit 1` keeps the server from starting (the deploy shows "Stash did not start":
   that is what you want). "Stash did not start" alone does not prove the stop ran: look for "Lockdown done for N people" and the
   counts in the deploy log. If the stop was refused because another process held the database lock, the server does not start either,
   and the log shows the lock message with no counts: stop that process and run it again. Railway may retry the start a few times; each run is harmless (links
   already ended stay ended). If many people are linked, raise `RUN_BEFORE_START_SECONDS` (default 240).
   What it does: ends every bank link at its provider and clears every stored bank credential (even when the provider does not answer),
   marks each bank as needing to link again, and ends every link, re-link, pay, billing, split and Face ID verify link. **It sends no
   message.** Add `--notify` only when you have decided what to tell people: it queues the usual "link your bank once more" text, which
   goes when the server next starts.
4. **Revoke by hand any link the stop counted as failed**, at that provider's own dashboard (section 3 says where).
5. **Change our own keys** (section 2). Do this before the server starts again.
6. **Change every provider key** (section 3), then `ADMIN_SECRET` if it is set anywhere.
7. **Find and close the cause** before starting again. Check Railway's and GitHub's access lists and sign-in history; remove anyone
   who should not be there; turn on two-factor sign-in everywhere (section 9, action 1).
8. **Start again.** Remove `RUN_BEFORE_START`, put the new keys in place, deploy, and check `/api/health` and the deploy log.
9. **Tell the people who must be told** (section 5).

If you need to go back to the data as it was, see section 4. Restoring brings back the old bank credentials only as sealed values that
the providers have already ended; people still link again.

## 2. Changing our own keys (rekey)

Keys: `STORE_KEY` (every person's record), `BANK_TOKEN_KEY` (bank credentials), `ANALYTICS_KEY` (coded usage events).

1. Make new keys on your own computer: `openssl rand -hex 32` (one for each key you change). Save them in your password manager first.
2. On Railway, keep the current keys where they are and add `STORE_KEY_NEXT`, `BANK_TOKEN_KEY_NEXT` (and `ANALYTICS_KEY_NEXT` only if
   you want to change that one too: old events of people who have left then no longer join to new ones, and an action counted once
   may be counted once more).
3. With the server stopped: `RUN_BEFORE_START=npm run rekey -- /app/data/stash.sqlite && exit 1` and let it redeploy. (After a
   break-in you can run it in the same step as the stop: `npm run lockdown -- /app/data/stash.sqlite --yes && npm run rekey -- /app/data/stash.sqlite && exit 1`.)
   It takes a backup first and refuses if it cannot, checks every record opens with the old keys, re-seals everything in one
   transaction, checks it opens with the new keys, and prints counts. A failure before the commit leaves the file as it was, still opening with the old keys.
   **If the rekey was cut off after the commit** (for example by the `RUN_BEFORE_START_SECONDS` limit, default 240: raise it for a big
   store), the database is already under the NEW keys and the sealed side files may still be under the old one. The sign: the server
   says the database cannot be opened with this `STORE_KEY`. Then use the new keys and rename each `*.rekey-tmp` file over its file.
   Until that is done, record retention removes nobody as lapsed (it cannot read the founders list, so it keeps everyone and says so).
   If the output says old-key pages may remain, something else was reading the file during the rebuild: they are cleared the next time
   the server opens and closes the file cleanly.
4. Move the new values into `STORE_KEY` / `BANK_TOKEN_KEY` / `ANALYTICS_KEY`, delete the `*_NEXT` variables, delete `RUN_BEFORE_START`,
   deploy. Check the start.
5. The backup the rekey made (`/app/data/backups/stash.sqlite.pre-rekey-<time>`) opens only with the OLD keys. Keep the old keys with it
   until the new start is confirmed, then delete both. If you forget, the daily prune deletes that file after 30 days like any backup.
   The erasure list (`erasures.log`) is tied to the key too: lines written before the rekey are skipped under the new key (one start-up
   line says how many) and read again only if the old key is ever used to open an old backup.

## 3. Changing each provider's key, and where

Change the key at the provider first, then put the new one in Railway's variables (the service, **Variables** tab) and redeploy.

| Provider | Railway variable(s) | Where to change it |
|---|---|---|
| Railway itself | (none) | Account settings: sign out other sessions, remove unknown members, delete and remake API tokens. |
| GitHub | (none) | Settings: sessions, SSH keys, personal access tokens, deploy keys; the repository's collaborators. |
| Plaid | `PLAID_SECRET` | dashboard.plaid.com, Developers, Keys: rotate the secret for the environment in use. Remove any Item the stop could not. |
| TrueLayer | `TRUELAYER_CLIENT_SECRET` | console.truelayer.com, your app's settings: make a new client secret, then delete the old one. |
| Mono | `MONO_SECRET_KEY` | app.mono.co, your app's settings: regenerate the secret key. |
| Twilio | `TWILIO_AUTH_TOKEN` | console.twilio.com, Account, API keys and tokens: make a secondary auth token, promote it, then delete the old one. |
| LoopMessage | `LOOPMESSAGE_API_KEY`, `LOOPMESSAGE_WEBHOOK_SECRET` | the LoopMessage dashboard: new API key and new webhook secret. |
| Stripe | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | dashboard.stripe.com, Developers, API keys: roll the secret key; Webhooks: roll the signing secret. |
| Google (Gemini API, the model) | `GEMINI_API_KEY` | aistudio.google.com, API keys (or the Google Cloud console, APIs and services, Credentials): make a new key, delete the old one. |
| Parallel | `PARALLEL_API_KEY` | the Parallel platform, API keys: make a new key, delete the old one. |
| Others, if set | `XAI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` | each provider's API keys page. With `PROVIDER_GUARD=1` an unconfirmed one is never called, but a leaked key is still yours to delete. |

`[OWNER: check each menu name the first time; these were written from the providers' usual layouts, not checked live.]`

## 4. Restoring from a backup

Backups come from three places: the server's own daily copy (`/app/data/backups/daily-YYYY-MM-DD.sqlite`, 7 days on the volume when an
off-box copy is kept, else 30), the off-box copy of each daily backup in the `BACKUP_S3_*` bucket (`docs/hosting.md` section 6), and
`npm run backup` by hand. Railway's own volume backups are a fourth. Every backup opens only with the `STORE_KEY` and `BANK_TOKEN_KEY`
it was made with.

Never copy a backup over `stash.sqlite` by hand. The database runs in WAL mode: after a crash its `stash.sqlite-wal` and
`stash.sqlite-shm` are not empty, and SQLite would replay that old log onto the backup (a damaged database, or quietly wrong data).
`npm run restore` does it safely.

1. Stop the server. On Railway the shell lives inside the server's container, so run the restore as a one-off before start: set
   `RUN_BEFORE_START` to `npm run restore -- /app/data/backups/daily-2026-11-20.sqlite` (the file you want) and let it redeploy.
2. Read the deploy log. The restore:
   - refuses, changing nothing, if the server still holds the database, if the backup is not a Stash database this version can open,
     if it fails its integrity check, or if it does not open with the `STORE_KEY` in the variables (a backup made before a rekey needs
     the old key);
   - moves `stash.sqlite` and its `-wal`, `-shm` and `-journal` aside as `stash.sqlite.before-restore-<time>` (never deletes them);
   - copies the backup in, checks it again, and prints `Restored N user(s)`. If the copy fails its check it puts the old files back.
3. Delete `RUN_BEFORE_START` straight away, or the restore runs again at every start.
4. The server starts on the restored data. Before the scheduler runs, it removes again anyone who asked to be deleted after the backup
   was made (the erasure list, `/app/data/erasures.log`; the log line says `N record(s) deleted earlier were in the database again`).
5. Everything else after the backup is gone for everyone: new messages, new spends, sign-ups.
6. Once the restored service is confirmed healthy, delete the `*.before-restore-*` files (they are a full copy of the old database).

A backup from the off-box bucket, or a restore onto a NEW volume (the old one lost): download the backup file and `erasures.log` from
the bucket (the bucket's own web console, or any S3 tool with the backup key), put both in `/app/data` of the new volume (`railway ssh`,
or `scp` as in `docs/hosting.md` section 5), then run step 1 with that file. Without `erasures.log` beside it, people deleted since the
backup come back and must be deleted again by hand.

Rehearse it once before launch on a scratch Railway service with a copy of a real backup (`docs/hosting.md`, demo-to-production checklist).

## 5. Who must be told, and by when

`[OWNER: confirm with a lawyer before you need it. This is a summary, not legal advice.]`

- **The ICO** (UK): a personal data breach must be reported **within 72 hours of becoming aware of it**, unless it is unlikely to put
  people at risk. Report even if you do not have every answer yet; add the rest later. ico.org.uk, "Report a breach", or the helpline
  0303 123 1113. For people in Nigeria, the Nigeria Data Protection Commission has the same 72-hour rule.
- **The people affected**: tell them **without undue delay** when the breach is likely to put them at high risk (bank data, payback
  details and messages usually are). Say what happened, what it means for them, what we have done, and what they should do (for example:
  "your bank link was ended; link it again with the link we send"; "watch for messages pretending to be Stash"). Use `--notify` (section 1)
  for the re-link text, and a short plain message for the rest.
- **Record every breach**, even one you decide not to report: what happened, what it affected, what you did, and why you did or did not
  report it.
- **Providers**: Plaid and the other data processors may require notice under their contracts (check each signed agreement); tell any
  provider whose key was exposed.
- **The police** (Action Fraud in the UK) if a crime is suspected.

## 6. First switch-on of record retention (`RECORD_RETENTION=1`)

It deletes things that cannot be brought back except from a backup. Do it once, carefully.

1. `npm run retention:report -- /app/data/stash.sqlite` (read-only, safe while the server runs). It prints counts only: records with old
   message words, records with old bank rows, lapsed records by reason, and records kept because something was unsure.
2. Read the counts. If the number of lapsed records surprises you, stop and look into it before going on. If the report prints the
   line about the founders list being unreadable, fix the buyers file first (section 7, or the cut-off rekey in section 2): while it
   cannot be read nobody is removed as lapsed.
3. `npm run backup -- /app/data/backups/before-retention-YYYY-MM-DD.sqlite`, then copy it off the server. The backup folder deletes its own
   files after 30 days, so the off-server copy is the one that lasts.
4. Set `RECORD_RETENTION=1` on Railway and deploy. It runs at most once a day; the log has one line with the counts.
5. Check the counts in the log against the report.
6. To stop it: remove the variable and deploy. Nothing deleted comes back except from the backup in step 3 (section 4: restoring rolls
   back everyone).

The keeping times are `MESSAGE_TEXT_KEEP_DAYS` (30), `BANK_ROW_KEEP_DAYS` (400) and `LAPSED_DELETE_DAYS` (90). An override smaller
than its floor (2, 366, 30) is ignored. Change one only after running the report again with the new value set.

## 7. Sealing the side files (`SEAL_SIDE_FILES=1`), and rolling it back

The waitlist (`data/waitlist.json`), the early-access buyer list (`data/early-access-buyers.csv`) and the unreached list
(`data/waitlist-unreached.csv`) hold phone numbers and emails. With the switch on they are encrypted with `STORE_KEY`.

**Turning it on**
1. Take a backup (section 4) and copy `/app/data/*.json` and `/app/data/*.csv` off the server.
2. Check `STORE_KEY` is set (without it nothing is sealed, and one log line says so).
3. Set `SEAL_SIDE_FILES=1` and deploy. The log says how many files were sealed. Each plain file is kept beside it as `<file>.migrated`.
4. Check the waitlist page and the founders' list still work. Then delete the `.migrated` files (`rm /app/data/*.migrated*`): they
   are plain copies.

**Rolling back**
- Just turning the switch off is safe: a sealed file is still read, and the next write makes it plain again.
- Going back to code from before the security run (which cannot read a sealed file): **restore the `.migrated` files first**, with the
  server stopped: for each, `mv /app/data/waitlist.json.migrated /app/data/waitlist.json` (and the same for the other two). Anything
  added to the waitlist after sealing is only in the sealed file and is lost; the buyer list is pulled from Stripe again every ten
  minutes, so it rebuilds itself. If the `.migrated` files were already deleted, turn the switch off and wait for a write (a new sign-up)
  before rolling the code back, or restore the copies from step 1.
- After a rekey (section 2), sealed side files are re-sealed with the new key. Old `.migrated` copies are not touched (they are plain).

## 8. Losing a key

Keep every key in a password manager, with a second copy somewhere safe offline. There is no way to recover a lost key.

- **`STORE_KEY` lost:** the database, every backup made with it and every sealed side file cannot be opened. The server refuses to
  start rather than starting empty. The only way on is a fresh database: everyone signs up again. Old backups are useless without the key.
- **`BANK_TOKEN_KEY` lost:** records open, but no bank credential can be used, so no bank syncs. Set a new `BANK_TOKEN_KEY` and run the
  emergency stop with `--yes --notify` (section 1): it clears every credential and queues the "link your bank once more" text. The
  provider-side links cannot be ended by us without the old credential: remove them at Plaid (Items), TrueLayer and Mono by hand.
  `[OWNER: not tested with a lost key; try it on a copy of the database first.]`
- **`ANALYTICS_KEY` lost:** set a new one. Old usage events no longer join to new ones. Nothing else changes.
- **A provider key lost:** make a new one at the provider (section 3).

## 9. A person who is locked out

There is no support tool on the live server (the control panel exists only with `SIMULATOR=1`, which never runs beside real data).
What the person can do:

- **Face ID was added, or something changed, and it was not them.** Every change notice says "Not you? Reply NOT ME." That reply
  (with `PASSKEY_ENABLED=1`) cancels what is not yet in force: a waiting payback change, every open verify link, and any Face ID added
  in the last 12 hours that did not come from the bank-link page. It never removes an established Face ID, never changes confirmed
  payback details and never shows anything. A Face ID that someone else added more than 12 hours ago cannot be removed this way
  `[OWNER: decide whether the bank's own sign-in should be able to remove it; it would need code.]`
- **No Face ID any more (a new or lost phone).** Passkeys move with the person's Apple or Google account (iCloud Keychain, Google
  Password Manager): signing in to the same account on the new phone usually brings it back. Otherwise:
  - payback details can still be changed: the change waits 12 hours, then switches over;
  - "export my data" cannot be had (the fallback for phones without passkeys was not built: owner question);
  - with private mode on, locked answers and "private mode off" need Face ID: today the only way out is "delete my data" and starting
    again. `[OWNER: decide whether a support reset is wanted; it would need code.]`
- **A number that went quiet (`DORMANT_GUARD=1`).** Every text gets "Confirm it's you to carry on" and a link. With Face ID: one
  glance. With a bank: signing in to the same bank account again. Neither: they are offered a fresh start (reply YES within 10 minutes;
  the old record is removed), except when they have anything billed with us, when they are told to try later and the record is kept.
  STOP, START, HELP and "delete my data" always work.
- **A changed bank (dormant, and the bank sign-in returns a different account).** It is refused ("That isn't the bank account on this
  Stash"), the new consent is ended, and they stay dormant. Plaid or TrueLayer may give the same account a new id after a new consent,
  so even the same account can be refused (owner question). With Face ID they can use that instead; otherwise "delete my data" and start
  again.

## 10. The final web address, before sign-up opens

A passkey belongs to the web address it was made on. Change the address later and every passkey stops working: everyone has to add
Face ID again.

Before `WAITLIST_MODE` is turned off and before `PASSKEY_ENABLED=1` goes on in production:
1. Choose the address for Stash's pages (for example a subdomain of `stashai.co.uk`) and point it at the service (`docs/hosting.md` section 3).
2. Set `PUBLIC_BASE_URL` to it, with `https://`.
3. Decide `PASSKEY_RP_ID`: unset uses that exact host. Setting it to the parent domain (`stashai.co.uk`) lets the pages move between
   subdomains later without breaking passkeys.
4. Never set `PASSKEY_ALLOW_TEMP_DOMAIN=1` in production. Without it, the server refuses to add a passkey on a temporary address
   (`*.up.railway.app`, `localhost`, plain `http`), so nobody's Face ID gets tied to an address that will change.

## 11. Turning the switches on

One at a time, in this order, each after a backup and a day of watching the log. Every one is off unless exactly `1`: `true`, `yes` or `1 ` with a space leave it OFF. After setting one, check its start-up log line (for `PROVIDER_GUARD`, the "not confirmed, not used" line names every keyed provider that is skipped).

1. `PROVIDER_GUARD` (with `CONFIRMED_PROVIDERS` set first, for example `gemini`)
2. `SECRET_GUARD_ENABLED`
3. `SECURITY_WATCH_ENABLED`
4. `PASSKEY_ENABLED` (after section 10)
5. `DORMANT_GUARD`
6. `DATA_VIEW_ENABLED`
7. `SAFETY_ANSWERS_ENABLED` (the AI-training answer is sent only while `PROVIDER_GUARD=1` and every keyed provider is confirmed)
8. `SCAM_GUARD_ENABLED`
9. `SECOND_APP_NOTICE_ENABLED` (a notice only; tell testers first: each is told once when they first text on their second app)
10. `SEAL_SIDE_FILES` (section 7)
11. `RECORD_RETENTION`, last, after its report and a backup (section 6)

To turn one off, remove the variable and deploy. Only `RECORD_RETENTION` deletes anything.

`SEND_MONEY_ENABLED` ("send £20 to Jay" from the chat) is the product's switch (run 10, owner answer 192 of 16 Nov 2026), not one of
these, and it is not in this order: it needs none of them. Promise P3 is now "Stash never moves money without your approval at your
bank". With it unset, the one payments file (`src/bank/plaidPayments.ts`) refuses every call before the network, so there is no payment
request at all; with it `1`, Stash sets a payment up only after the person asks in chat and replies YES, and they approve it in their
own bank's app. Before it goes on for real people: Plaid's production approval for Payment Initiation, an FCA position, privacy and
terms lines for saved payees, and the security page's `payment-set-up` line published with it. With `SAFETY_ANSWERS_ENABLED=1` the
answer to "can you move my money" follows it. Owner question 235: should a payment to a new payee need Face ID first?

## 12. Owner actions that are not code (brief section 6)

1. Two-factor sign-in, ideally a hardware key, on Railway, GitHub, Plaid, Twilio, LoopMessage, Stripe and every model provider. One
   person's access only.
2. Paid hosting in a UK or EU region before real people, with the data disk backed up off the server.
3. Plaid: the licence cover in the signed contract, production access, and the consent screen naming Plaid.
4. ICO registration for STASH AI LTD (the data protection fee).
5. Data processing agreements: Google for the Gemini API (to confirm: the model provider from 19 Nov 2026), xAI (signed, while its key is set), Parallel (not signed), Twilio, LoopMessage, Stripe, Plaid.
6. An independent penetration test before launch (it covers the Face ID check, written in this codebase), and Cyber Essentials.
7. A verified WhatsApp business profile.
8. Publish the security page (`docs/security-page.md`) and the privacy policy changes (`docs/privacy-additions.md`) once approved,
   leaving out every line whose switch is not on.
9. Settle the final web address for Stash's pages before sign-up opens (section 10).
