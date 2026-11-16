# Security phase S2: models and outside providers (P1)

## Built
- **S2.1 Only confirmed providers (`PROVIDER_GUARD=1`).** `CONFIRMED_PROVIDERS` is a comma list from `claude`, `openai`, `gemini`,
  `xai`, `parallel` (`src/features.ts`). A model provider with a key but not on the list is left out of the client list for text and
  vision (`src/brain/llm.ts`), named once at start-up (name only). No model left: rules and templates, as with no key. `parallel` not
  listed: search answers as with no Parallel key. Empty or unreadable list with the guard on: nothing confirmed. Guard off: as before.
- **S2.2 One model choke point (always on).** `src/brain/modelSafe.ts` `assertModelSafe`, called by `openai.ts` (also xAI), `gemini.ts`
  and `claude.ts` on the system text and user turn just before each request: masks every Stash token link, a secret's value, account-
  like numbers and dotted sort codes, and replaces a chat message holding bank details. Strict mode in tests throws on any change.
- **S2.2 Secrets typed in chat (`SECRET_GUARD_ENABLED=1`).** A card number with expiry or CVV, a CVV, a PIN, a password or a one-time
  code statement becomes `[private details removed]` in the inbox once read (the payee-details mechanism), never reaches a model or a
  log, and gets one fixed line. The masking in model payloads is always on.
- **Leak fixes found by the S1.2 sweep:** Stash token links ("add a bank" `/link/...`, `/pay/`, `/billing/`, split links, any address on
  `PUBLIC_BASE_URL`'s host) are masked before a model sees them (`TOKEN_LINK_PRIVACY`); a receipt line naming one of the giver's names or
  contacts is refused whole from the shared price book.

## Tests
`test/providerGuard.spec.ts` (9), `test/modelSafe.spec.ts` (17), `test/secretTurn.spec.ts` (9 blocks, many cases each),
`test/priceBookNames.spec.ts` (5); `test/readOnlyBank.spec.ts` and the sweep extended.

## Commits
- 49bfe828 wip: S2.1-S2.2 provider guard, model payload choke point, secret guard; fix receipt price-book and token-link leaks (before review)
- 259d72e5 fix: S2.2 rework: secret detection gaps, never drop a spend, skip blanked thread entries

## Verify-first findings
- There was no single choke point: three adapters built their bodies separately. Each now calls `assertModelSafe`.
- A dotted sort code (`12.34.56`, PLAN 14.4) was not masked; it is now, in model payloads only. A date written the same way
  (`16.11.26`) is masked too in a model payload (privacy direction); the engine's own reading is unchanged.
- Review round 1: a loose "code"/"pin" match could swallow a spend ("pin money 200", "access code for the gym cost 3000"). Now a message
  that reads as a spend is only caught by an unambiguous secret, and then the spend is still logged.

## Accepted limits
- Secret plus spend in one message gets two lines (the fixed line and the spend reply). Question 217.
- "code" followed by digits is a secret (a voucher code gets the fixed line). Question 218.
- A receipt line with an unknown capitalised word is not shared (fewer shared prices). Question 219.

## Owner questions
203 (A1 Parallel training), 204 (A2 and `CONFIRMED_PROVIDERS` empty by default), 217, 218, 219.
