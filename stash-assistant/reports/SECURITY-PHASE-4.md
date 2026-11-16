# Security phase S4: Face ID at the risky moments, nothing the rest of the time (P4)

All behind `PASSKEY_ENABLED=1` (S4.5 behind `DORMANT_GUARD=1`). Off: replies and pages as at the base.

## Built
- **S4.1 Passkeys with `node:crypto` only** (`src/lock/passkey.ts`, `src/lock/secondFactor.ts`, owner decision D1). Adding and checking
  accept only when every WebAuthn check holds: type, single-use challenge (`PASSKEY_CHALLENGE_TTL_MS` 5 min, constant-time compare),
  exact origin of `PUBLIC_BASE_URL`, rpIdHash, user-present AND user-verified, ES256 or RS256 only (`PASSKEY_ALGS`), signature
  (`crypto.verify`), sign count not going backwards, the credential belonging to this person. Stored in the sealed record: credential id,
  SPKI public key, algorithm, sign count, when added; `PASSKEYS_MAX` 5. User handle: 16 random bytes; the phone shows "Stash".
  Attestation is not parsed (comment says why). Adding is refused on a temporary address unless `PASSKEY_ALLOW_TEMP_DOMAIN=1`.
- **`/verify/<token>`** (`src/server/verifyRoutes.ts`, `web/verify.js`): 128-bit, single use, `VERIFY_LINK_TTL_MS` 10 min,
  `VERIFY_MAX_FAILS` 5, the same 404 page for every dead token, nothing about the person before the check, same-origin JSON only.
- **S4.2** One "Protect your account with Face ID" button and "Not now" after the bank step (fingerprint or face on Android), then one
  tip line on locking the chat. "add face id" sends the link; "remove face id" needs a check. No proactive message.
- **S4.3 Risky moments** (`RISKY_ACTIONS`): replacing payback details, export, removing Face ID, private mode off, a quiet number coming
  back. With Face ID: one link, applied at once after the check. Without: the page offers to add Face ID (adding counts as the check);
  otherwise payback details wait `PAYEE_CHANGE_HOLD_MS` (12 h), split pages show the old ones, UNDO CHANGE discards (`lock/payeeChange.ts`,
  `split/payback.ts`). First-time details, everyday chat, linking a bank and "delete my data": no step.
- **S4.4 Private mode** (opt-in): `LOCKED_TOPICS` behind a verify link, decided by which turn produced the answer (never text scanning,
  never a model; unclassified goes behind the link); a model context without the locked figures; proactive messages in the hidden form,
  released by the next text within `HIDDEN_REPLY_WINDOW_MS` (12 h); four hidden-form WhatsApp templates (drafts, no SID).
- **S4.5 A quiet number** (`DORMANT_GUARD=1`): last proved = latest text, bank link or re-link, Face ID check (or joining day). After
  `DORMANT_DAYS` (90): only the verify line; Face ID or the same bank account ends it; neither: a fresh start after YES within 10 min.
  STOP, START, HELP and "delete my data" work as before. Unreadable time = dormant.

## Tests
`test/passkey.spec.ts` (23, with `test/helpers/softAuthenticator.ts` making real ES256/RS256 responses), `test/verifyRoutes.spec.ts`
(13), `test/securityS4.spec.ts` (38), `test/privateMode.spec.ts` (17); the sweep with B's verify tokens, B in private mode, and A as the
new holder of B's quiet number.

## Commits
- 19ba95e5 wip: S4.1 passkey (WebAuthn, node:crypto) checks and verify page (before review)
- 30ae7cc0 wip: S4.2/S4.3/S4.5 Face ID at risky moments, payee hold, dormant numbers (with S5 work) (before review)
- b73fd3dc wip: S4.4 private mode (with S5.3 link-page headers, dormant failure counter) (before review)
- 6f59b16f fix: S4 review: step-up before adding a second passkey, forget-then-replace payback is a change, dormant re-link must be a
  held account, fresh start never removes a billed record

## Verify-first findings
- A re-link with `MULTI_BANK_ENABLED` and `CONSENT_WARN_ENABLED` unset records no time of its own (`lastSyncAt` moves daily), so
  `linkRoutes.ts` records `lock.bankProvedAt` at every successful link, re-link and added bank.
- The link page loads no Plaid script (Plaid opens as its hosted page by redirect), so the Face ID offer adds no outside origin.
- Review fixes: someone holding the phone could add their own second passkey (now a USED passkey is needed first); "forget my bank
  details" then new ones skipped the check (now remembered as `lock.payeeSetAt`); a dormant bank sign-in could return any account (now it
  must be one the record holds); a fresh start could remove a record with billing (now refused, try-later line).

## Accepted limits
- Face ID does not stop someone who knows the phone's passcode. Delivered messages stay in the chat.
- A new account id from Plaid/TrueLayer after a new consent keeps a quiet number quiet (safe direction). Question 205.
- No export, private-mode-off or Face ID removal without a passkey. Questions 215, 218.

## Owner questions
197 (D2), 200 (D5), 201 (D6), 202 (D7 deferred), 205, 215, 218.
