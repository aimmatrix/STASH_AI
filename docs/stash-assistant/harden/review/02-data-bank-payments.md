# Review 02: stored data, secrets, identity, money-moving paths

Checkout reviewed: `/Users/ammad/Downloads/Projects/stash-wt-abroad/stash-assistant` (= demo commit bc4b7025). Read-only; nothing run except reading files.
All paths below are relative to that directory. "Switch" = feature flag in `src/features.ts` (on only when exactly `1`).

Totals: 0 critical, 3 high, 6 medium, 5 low (14 findings).

---

## Send money: the path as built

1. **Gate.** `SEND_MONEY_ENABLED=1` (`src/features.ts`, `sendMoneyOn`). Unset, `sendMoneyTurn` returns false before reading anything (`src/brain/sendMoneyTurn.ts:355`).
2. **Router position.** `src/brain/router.ts:252-289`: after secret guard (S2.2, switch), dormant (S4.5, switch), private mode / lock / data / safety turns (all `PASSKEY_ENABLED` or own switch), STOP/delete, billing, trial and bank gate. Before payeeTurn, parseRules and every model, so no LLM ever sees a send.
3. **Parse.** `readSendSentence` (`:146`): the WHOLE message must be "send/pay/transfer <amount> (to) <name> (for <reason>)", rules only, name list `NOT_A_PERSON` blocks "savings", banks, pronouns.
4. **Pre-checks** `blocked()` (`:325`): CA/US refused; needs a Plaid-linked UK bank with a stored credential + Plaid config + vault (`canSend`, `:308`); GBP only (`$`/`€` words = "other"); amount <= `SEND_MONEY_MAX` (default £250, env ceiling £10,000); payments today (local day, `profile.tz`) + in-flight (`settingUp` map, in-process) < `SEND_MONEY_PER_DAY` (default 3, env ceiling 20). Count is payments, not money.
5. **Payee.** Look up saved payees by case-folded name. None: ask "sort code, account number and the name on the account" (`parsePayee`; only `^\d{6}$` / `^\d{8}$`, no modulus check, no bank-side confirmation of payee). One: read-back. Several: "Which X?" picker. With `PASSKEY_ENABLED=1` only: a new name that folds to a saved one, or mixes alphabets, is refused (`lookalikeName`).
6. **Read-back.** "Send £20 to <holder name AS TYPED BY THE PERSON> (account ending 7729) for dinner? Reply YES…". Draft (amount, payee ref) is sealed with the bank vault into `state.flow`; 30-minute window (`SEND_FLOW_MS`).
7. **Approval of the read-back.** Only a bare `yes|y|yeah|yep|yup|yes please|yes send it|send it` (`YES`, `:345`). Anything else cancels. Details instead of YES = a different account under the same name.
8. **At the YES** (`flowTurn` `:427-433`): `state.flow` is cleared synchronously BEFORE any await (a second YES cannot re-run it); `execute` re-runs `blocked()` (cap, day limit, amount), reserves a slot in `settingUp`.
9. **Plaid calls** (`setUp` `:581`, `src/bank/plaidPayments.ts`): `/payment_initiation/recipient/create` (once per payee; recipient_id kept sealed) → payee SAVED NOW (`keepPayee`, `:590`) → `/user/create` + `/user/update` (name, phone) → `/payment_initiation/payment/create` (random `STASH…` reference, no idempotency key) → record `{paymentId, amountMinor, day, status:'pending'}` pushed to `state.sends` (last 20 kept) → `/link/token/create` (product `payment_initiation` only) → hosted link URL sent in the chat. The module refuses every path unless the switch is on and the path is on a 6-entry allow-list (`paymentRequestProblem`).
10. **Money moves only if** the person opens the Plaid link and approves in their own bank (SCA at the bank). Stash cannot approve, change or repeat a payment.
11. **After.** Background poll every 15 s x 40 (in-process only): `EXECUTED/SETTLED/COMPLETED` = "Sent"; `INITIATED` read 4 times (~1 min) or at window end = also "Sent" (`:674-678`); `FAILED/REJECTED/...` = "not sent"; else "haven't seen it go through". One message, routed through the dormant / private-mode hold (`tell`).
12. **What protects a NEW payee (all `PASSKEY_ENABLED=1` only, off by default):** NOT ME removes payees younger than 12 h (`src/lock/notMe.ts`), the reply carries "A new person to pay was saved. Not you? Reply NOT ME.", lookalike refusal. `send_money` is NOT in `RISKY_ACTIONS` (`src/lock/risky.ts:9-15`): no Face ID / verify link is ever asked for a payee or payment. (Owner question 235 "Face ID before an approval link to a new payee" is recorded in BUILD-SUMMARY but not built.)
13. **Retention/export:** payees sealed (bank vault, AAD = user id); `sends` keep amount/day/paymentId; export lists payees and sends (strong-passkey check, `DATA_VIEW_ENABLED`); only the 30-minute flow is auto-pruned (`recordRetention.ts:104-165`); saved payees never expire.

---

## Findings (most severe first)

### DAT-1 — high — A new payee and its first payment need only one bare "YES" from the number; no step-up exists for send money
- **Where:** `src/brain/sendMoneyTurn.ts:427-433, 554-620`; `src/lock/risky.ts:9-15` (send money absent from `RISKY_ACTIONS`); the only extra friction (NOT ME notice, lookalike block, 12-hour removal window) is behind `PASSKEY_ENABLED=1` (`:375, :563, :591`, `src/lock/notMe.ts`).
- **What is wrong:** whoever can send a text from the person's number (unlocked/borrowed phone, SIM swap, iMessage/WhatsApp session on a second device) can add a payee, get the approval link, and nothing asks for Face ID, a code, or a cool-off. The bank approval is the only real barrier. With `PASSKEY_ENABLED` unset (default; check the demo) not even the "new payee saved, not you?" notice goes out.
- **Scenario:** attacker texts `send £200 to Mum` → `40-47-84 31927729 Mum Smith` → `YES`. Stash creates the recipient, saves it, and texts a Plaid link to the same chat. If the attacker also holds the phone, they approve at the bank in the same minute; if not, the saved payee stays for DAT-2.
- **Fix:** add `send_money_new_payee` (and optionally every first payment to a payee < 24 h old) to `RISKY_ACTIONS` with a strong passkey check before the link is issued; until then, always send the "new person saved" notice and hold the first payment to a new payee for N hours or cap it low (e.g. £50).
- **Tester (sandbox, harmless):** with `SEND_MONEY_ENABLED=1` and a linked sandbox bank, text `send £5 to Test Jay`, reply `40-47-84 31927729 Jay Smith`, then `YES`. Observe: link arrives with no verify/Face ID step and, if `PASSKEY_ENABLED` is off, no "new person saved" line. Do not open the link.
- **Confidence:** confirmed in code.

### DAT-2 — high — A payee is saved before any approval, lives forever, and cannot be removed from the chat
- **Where:** `src/brain/sendMoneyTurn.ts:236-245, 588-592` (`keepPayee` right after `createRecipient`, before the payment/approval); no remove path in `sendMoneyTurn.ts` or `src/brain/knowledge.ts`; the only removals are NOT ME (young payees, `PASSKEY_ENABLED` only), `npm run lockdown`, and delete-everything. `src/store/recordRetention.ts` never expires `sendPayees`.
- **What is wrong:** one YES leaves a durable "Mum" pointing at an account the person never approved at the bank. Later, "pay Mum £50" shows a read-back with only the typed holder name and the last four digits, so a planted payee is hard to spot (see DAT-3). A mistaken payee (typo) also cannot be corrected except by adding another account under the same name (which then triggers the "Which Mum?" picker).
- **Scenario:** attacker (momentary phone access) saves `Landlord` with their own account and walks away without approving. Two weeks later the owner texts `pay Landlord £400`; read-back "Send £400 to <holder name the attacker typed> (account ending 7729)? Reply YES"; owner replies YES, opens the link, approves at the bank.
- **Fix:** (a) say plainly after saving, always (not only with PASSKEY on); (b) add "remove Jay" / "forget my payees" in chat (confirmation + notice); (c) save the payee only when Plaid reports the first payment `EXECUTED/INITIATED`, or mark it "unused" and require re-confirmation of the full account number on first use after N hours; (d) expire payees unused for e.g. 12 months.
- **Tester:** text `my payees` to list; try `remove Jay`, `forget Jay`, `delete payee Jay` and confirm nothing removes it (each falls through to normal chat).
- **Confidence:** confirmed in code.

### DAT-3 — high — The read-back repeats the holder name the person typed; there is no confirmation of payee, so a typo or fraud shows as "verified-looking"
- **Where:** `src/brain/sendMoneyTurn.ts:459-477, 534-541`; `src/bank/plaidPayments.ts:94-96`; sort code/account validated only as digits (`:207-209`).
- **What is wrong:** "Send £20 to Jay Smith (account ending 7729)" shows the name Stash was told, not a name any bank returned. Plaid payment initiation sends `name` + BACS details to the person's bank, which may or may not run CoP at approval; Stash never says so, and an account number with one wrong digit reads back identically. Sort codes are not checked against any list, account numbers have no length/modulus validation beyond 8 digits (6-7 digit accounts are refused).
- **Scenario:** user mistypes `31927792` for `31927729`; read-back looks right ("ending 7792" is just last four digits they typed); YES; the money goes to a stranger if the bank does not run CoP.
- **Fix:** word the read-back as "the name you gave me" and "check this against Jay's bank app; I cannot check the name with their bank"; show the sort code too (last four of account + the sort code); run sort-code existence + modulus check; ask the person to re-type the last 4 digits for a new payee.
- **Tester:** send `pay Test Jay £5` then details `99-99-99 12345678 Anyone At All`; the read-back is accepted and shows the typed name with no warning about verification.
- **Confidence:** confirmed in code (what the bank does with the name at approval is not testable here).

### DAT-4 — medium — Daily limit counts payments, not value; and the env ceilings allow £200,000 a day
- **Where:** `src/features.ts:70-100` (`sendMoneyMaxMinor` up to £10,000; `sendMoneyPerDay` up to 20); `src/brain/sendMoneyTurn.ts:315, 325-336`.
- **What is wrong:** default is 3 x £250 = £750/day per person, no cumulative amount cap, no weekly cap, no smaller limit for a payee under 24 h old. The env ceilings (20 x £10,000) are accepted without warning in logs.
- **Scenario:** a typo in Railway variables (`SEND_MONEY_MAX=10000`, `SEND_MONEY_PER_DAY=20`) is a valid configuration.
- **Fix:** one `SEND_MONEY_DAY_MAX` total in pence, a lower first-use cap, and a start-up log line naming any non-default limit.
- **Tester:** confirm on the demo: three `send £250 to X` + YES in one day succeed; the fourth is refused with the daily-cap line; there is no refusal for the total.
- **Confidence:** confirmed in code.

### DAT-5 — medium — Billing: a second paid subscription is neither recorded nor cancelled (double charge)
- **Where:** `src/billing/stripeEvents.ts:139-140, 207-208` ("another subscription is live" returns and logs only); `src/billing/provider.ts:71-82` (`cancelNow` cancels only the tracked `subscriptionId`); pay page creates a Checkout session on every load while the person has no access (`src/server/linkRoutes.ts:381-430`).
- **What is wrong:** if a person opens the pay link twice (two tabs, two devices, link re-sent) and pays in both, Stripe starts two subscriptions. The second is ignored by Stash (no entitlement change, no cancellation, no refund, no operator alert beyond a log line), so it keeps charging monthly, and "cancel"/"delete my data" cancels only the first.
- **Scenario:** a founder-expiry day: the person taps the pay link in an iMessage and again from a WhatsApp copy, completes both. Stash shows one active subscription; Stripe bills two.
- **Fix:** on "another subscription is live" call `provider.cancelSubscription` for the newcomer (and refund the first payment) and log an OPERATOR line; or create one Checkout session per user (reuse an open session) and use Stripe's `customer` for the user.
- **Tester (Stripe test mode, sandbox keys only):** open `/pay/<token>` twice, complete both with test card 4242…, then check Stripe test dashboard for two subscriptions on the same `stash_user` metadata while the chat shows one.
- **Confidence:** confirmed in code (outcome path traced; not exercised live).

### DAT-6 — medium — "Delete my data" leaves data at Plaid, Stripe and in backups; a failed bank revoke is not retried
- **Where:** `src/brain/stop.ts:274-290, 308-330`; `src/bank/plaidPayments.ts` has no recipient/user removal call; `src/billing/provider.ts` cancels but never deletes a Stripe customer; backups `src/store/backup.ts` (30 days) and Railway volume backups.
- **What is wrong:** (a) Plaid `/user/create` stored the person's name and phone, and each payee's name + sort code + account number sit in Plaid recipients; nothing deletes or asks Plaid to. (b) The Stripe customer (email, card) remains after cancel. (c) If `revoke` fails (provider down), the record is deleted anyway and nothing queues a retry, so TrueLayer/Plaid/Mono access may live on (TrueLayer up to 90 days, Plaid until Item removed). The person is told it "failed", but the credential is gone from Stash, so nobody can revoke later. (d) Deleted people remain in backups up to 30 days (documented in the runbook) and `events` rows keep a keyed pseudonym.
- **Scenario:** `delete my data` → `DELETE` while the provider returns 500: reply says the link could not be ended; record erased; the refresh token is still valid at the bank.
- **Fix:** keep a minimal sealed "pending revoke" list (credential only, no person) retried daily until done; call Plaid `/user/remove` if available and document recipient retention in `docs/privacy-additions.md`; call Stripe `DELETE /customers/{id}` after cancel; state backup retention in the delete reply.
- **Tester:** with a sandbox account and `SEND_MONEY_ENABLED=1` make a payee, text `delete my data`, `DELETE`; check Plaid sandbox dashboard still lists the user/recipient. (Dashboard read only.)
- **Confidence:** confirmed in code for Stripe and the missing revoke retry; Plaid retention is "suspected" (Plaid may offer no deletion API for recipients; not verified).

### DAT-7 — medium — Protections that the standing promise leans on are off by default and may be off on the demo
- **Where:** `src/features.ts` (all of `PASSKEY_ENABLED`, `DORMANT_GUARD`, `DATA_VIEW_ENABLED`, `SECRET_GUARD_ENABLED`, `SEAL_SIDE_FILES`, `RECORD_RETENTION` are default off); `reports/SECURITY-STATE.md` ("No switch turned on").
- **What is wrong:** with `SEND_MONEY_ENABLED=1` on the demo and the security switches off, send money runs without lookalike refusal, NOT ME, new-payee notice, Face ID on payee change, dormant guard, private mode. The security page claims (`docs/security-page.md` `never-without-approval`, `payment-set-up`) are true only because of the bank approval.
- **Fix:** make `SEND_MONEY_ENABLED=1` refuse to start (or refuse sends) unless `PASSKEY_ENABLED=1` and `DORMANT_GUARD=1` (a startup check like `liveGuard.ts`).
- **Tester:** on the demo, send `NOT ME` right after saving a payee; if the reply is an ordinary chat reply (not "removed"), `PASSKEY_ENABLED` is off.
- **Confidence:** confirmed in code (what the demo has set is not visible from here).

### DAT-8 — medium — Plaintext-at-rest fallback keyed to `SIMULATOR=1`; the live-guard only looks at four provider variables
- **Where:** `src/bank/vault.ts:46-63, 71-75`; `src/store/sqlite.ts:144-160`; `src/server/liveGuard.ts:20-40`; README step 3 ("`STORE_KEY` is then optional (values are kept unencrypted and marked)").
- **What is wrong:** with `SIMULATOR=1` and no keys, bank credentials AND the sealed payee details (sort codes, account numbers) are stored as `plain.`+base64, and the database itself stores plain JSON. `liveGuard` refuses to start only if `PLAID_ENV`, `STRIPE_SECRET_KEY`, `TRUELAYER_ENV` or `MONO_SECRET_KEY` are live; real LoopMessage/Twilio keys with real people's numbers and SIMULATOR=1 start fine and keep everything unencrypted. Also, if a key IS set, a `plain.` value is still accepted on read (no integrity), so anyone with write access to the DB file can inject one.
- **Scenario:** the Railway demo is cloned for a pilot with real phones but keeps `SIMULATOR=1` and no `STORE_KEY`.
- **Fix:** also refuse `SIMULATOR=1` when a transport (LoopMessage/Twilio) is configured with a non-allow-list, and never accept `plain.` once a key is set (re-seal migration then drop the read path).
- **Tester:** `GET /api/health` and `/api/stream` need admin; ask the owner whether `STORE_KEY`/`BANK_TOKEN_KEY` are set on the Railway demo (Railway variables list, names only).
- **Confidence:** confirmed in code; the demo's actual env is "suspected" (not visible).

### DAT-9 — low — "Sent" is told after only the bank's INITIATED status
- **Where:** `src/brain/sendMoneyTurn.ts:674-678`; copy `src/copy/sendMoney.ts:61-63` ("Sent: £20 to Jay.").
- **What is wrong:** the file header and `paymentOutcome` say only EXECUTED/SETTLED is "sent", but INITIATED read four times (about one minute) or at the end of the 10-minute window is reported as "Sent". INITIATED can still become REJECTED/FAILED (the code's own comment says so).
- **Fix:** say "Your bank has accepted the £20 to Jay and is sending it" for INITIATED, and keep "Sent" for EXECUTED; also keep polling beyond 10 minutes (see DAT-14).
- **Tester:** in Plaid sandbox, a payment approved but left INITIATED yields "Sent: …" after ~1 minute; confirm via Plaid dashboard status.
- **Confidence:** confirmed in code.

### DAT-10 — low — Phone numbers written `+44 (0)7700 900123` are not normalised
- **Where:** `src/store/store.ts:145-150` (`normalisePhone`), `src/server/routes.ts:264-271` (`signupPhone`), `src/billing/founders.ts:87-91`.
- **What is wrong:** brackets/spaces are stripped, giving `+4407700900123`, which passes `^\+\d{8,15}$` but never equals the real sender `+447700900123`. The account is created with the wrong number (welcome text goes to a bad number, inbound from the real number matches no record), a founder buyer who typed it that way is not recognised (`founderPhone` accepts it as valid E.164), and a second account can later be made for the true number (two records, one person).
- **Fix:** strip a `(0)` / `0` after a country code (`+44 0…` → `+44…`) in both `normalisePhone` and `signupPhone`, per country dial code.
- **Tester:** `signupPhone('+44 (0)7700 900123','GB')` returns `+4407700900123` (unit check; do not submit the sign-up form with real numbers).
- **Confidence:** confirmed in code.

### DAT-11 — low — Per-user single-slot thread mask can leak the typed holder name into the stored thread under concurrent messages
- **Where:** `src/transport/outbox.ts:32-46` (`threadMasks` Map keyed by user id, one slot); set/cleared around `c.say` in `sendMoneyTurn.ts:513-515, 524-526, 537-539, 610-611`.
- **What is wrong:** two outbound messages for the same person in flight (a read-back plus the status-check `tell`, or two inbound texts handled together) overwrite/clear each other's mask, so the unmasked read-back (holder name, bank) is recorded in the outbox thread that model context is built from.
- **Fix:** key the mask by message instance (pass `kept` into `recordOutbound`) instead of a per-user global.
- **Tester:** hard; send two sends' read-backs inside one second on the demo and read the thread view (admin) for the holder name.
- **Confidence:** suspected (I did not trace the exact ordering of `say` → `recordOutbound` vs the mask being set).

### DAT-12 — low — Day boundary follows a time zone the person can change
- **Where:** `src/brain/sendMoneyTurn.ts:314-315`; `src/bank/countries.ts:61-76`, `src/bank/markets.ts:172-177` (`HOME_COUNTRY_ENABLED=1` makes the person's stated country decide the zone).
- **What is wrong:** `sendsToday` compares `s.day` (labelled in the zone at send time) to today in the zone now; saying "I live in Australia/New Zealand" moves "today" ahead by up to 13 hours so a fresh set of 3 payments opens while the last ones are still "yesterday".
- **Fix:** count a rolling 24 hours from `s.at`, not a calendar-day label.
- **Tester:** on the demo (HOME_COUNTRY_ENABLED on) hit the 3-per-day cap, then text `I live in New Zealand`, then try another send. If the limit line disappears, confirmed.
- **Confidence:** suspected (I did not trace whether `homeTurn` accepts a second country change after the first answer).

### DAT-13 — low — Backups share the volume with the database; the pre-rekey backup is never pruned
- **Where:** `src/store/backup.ts:9-40, 72-93`; `src/store/rekey.ts:154-160` (`<db>.pre-rekey-<stamp>` beside the live file); `docs/security-runbook.md:20, 55-65, 89` (manual "copy it off the server").
- **What is wrong:** backups are encrypted (STORE_KEY/BANK_TOKEN_KEY) but sit on the same Railway volume; the rekey backup is sealed with the OLD (possibly compromised) keys and `pruneOldBackups` only runs from `npm run backup` on its destination folder, so after a key-compromise rekey the old-key copy remains until someone deletes it. No HTTP route serves any of these files (checked: no static route over `data/`).
- **Fix:** have rekey print and (with `--delete-old`) remove the pre-rekey file after the confirm step; schedule an off-box copy.
- **Tester:** n/a on the demo (no access); owner checks `/app/data` listing.
- **Confidence:** confirmed in code.

### DAT-14 — low — Payment status check lives in one process; a restart loses the outcome message
- **Where:** `src/brain/sendMoneyTurn.ts:646-680` ("It lives in this process only: a restart ends it").
- **What is wrong:** after a Railway deploy/restart a pending payment is never read again: `state.sends[].status` stays `pending` forever (it still counts toward the day limit) and the person never hears the result.
- **Fix:** resume pending records (< 24 h) at start-up, or poll from the scheduler.
- **Tester:** set up a sandbox payment, trigger a redeploy within the 10 minutes, approve; no "Sent/not sent" message arrives.
- **Confidence:** confirmed in code.

---

## Checked and fine

- **Re-pointing / amount change / repeat of a payment:** the amount and payee reference are sealed in the flow draft; only a bare YES proceeds; any other text (including "yes but £10") cancels; `state.flow` is cleared synchronously before the first await, so a second YES, a replayed webhook (also `replayGuard`) or two messages cannot create a second payment; `blocked()` is re-run at the YES; in-flight sends are counted in `settingUp`. Plaid calls cannot approve anything and are refused with the switch off (`plaidPayments.ts:70-83`), only 6 paths and only product `payment_initiation`; separate test pins the lists (`test/readOnlyBank.spec.ts`).
- **No LLM on the money path:** the sentence, payee details and YES are parsed by rules before any model; sealed payee details are never in a model payload; the person's inbox message with sort code/account is scrubbed (`scrubInbox`).
- **Bank credentials at rest:** AES-256-GCM, 12-byte random IV, user id as AAD (`src/bank/vault.ts`); a missing/short `BANK_TOKEN_KEY` fails closed outside simulator/tests; whole user record is a second AES-GCM layer with `STORE_KEY`; phone and id are stored as HMACs; server refuses to start without `STORE_KEY` outside SIMULATOR. TrueLayer refresh-token rotation is saved via `onCredential` (`sync.ts:478`).
- **Isolation:** one in-memory object per user; vault AAD binds values to the user id; export is an allow-list plus a scrub of tokens, Plaid links and Stash links; verify links are 128-bit, single use, 10 minutes, 5 failed tries, removed before the hook runs; NOT ME is rate-limited and cannot apply anything.
- **SQL:** every statement is prepared with bound parameters; the only interpolation is the constant `PRAGMA user_version = ${SCHEMA_VERSION}`; every write is `BEGIN IMMEDIATE`/`COMMIT`; one writer enforced by an exclusive lock file; the process is single-threaded so concurrent messages mutate the same object rather than racing on stale copies.
- **Logs and analytics:** one redaction choke point (`src/log.ts`): errors carry name/code/status only, Plaid payment errors only `error_code` + field name; user ids masked; token URLs, keys, phones, emails masked. Analytics props are allow-listed per event name (`cleanProps`) and user keys are HMAC pseudonyms.
- **Rekey:** walks every string in every record and re-seals anything that looks vault-sealed (so send payees and flow drafts are covered), takes a backup first, one transaction.
- **Stripe events:** signature + replay guard in the route; access only for our price/currency/person; stale events ignored; a refund ends access only when it is positively the current payment; founders matched by phone only (email matching switched off).
- **Sign-up to a stranger's number:** an account is created, but nothing proactive is sent until that number texts first (`src/transport/trust.ts`).
- **Dormant/private mode ordering:** `dormantTurn`/`privateTurn` run before `sendMoneyTurn`, so a quiet number or locked topic is not bypassed once those switches are on.
