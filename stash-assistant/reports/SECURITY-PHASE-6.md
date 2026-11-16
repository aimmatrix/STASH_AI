# Security phase S6: what the person can see and ask (trust)

## Built
- **S6.1 "What data do you have?" and the export (`DATA_VIEW_ENABLED=1`).** Whole-message forms get one written answer: the kinds of
  data held and since when, counts and dates only (no amount, shop or bank name), ending with how to delete and how to disconnect the
  bank. "export my data" is a risky action: one line and a verify link; after the check the page hands over one JSON file built from an
  allow-list (`buildExport`) and scrubbed again of every token, credential, passkey value, id, hash and Stash link. Never stored, never
  in chat, never logged. `EXPORTS_PER_DAY` 2 in a rolling 24 h, counted at the ask and at delivery. Needs `PASSKEY_ENABLED=1` (without
  it no link can be made: no export).
- **S6.2 Straight answers (`SAFETY_ANSWERS_ENABLED=1`).** Rules on the whole question, fixed copy in `src/copy/security.ts`: move money,
  data safe, AI training (only while `PROVIDER_GUARD=1` and every keyed provider is confirmed), "is this really Stash". The secret line
  is S2.2's.
- **S6.3 Scam line (`SCAM_GUARD_ENABLED=1`).** `SCAM_PATTERNS` (safe account, bank told me to move, gift cards, asked for my code, release
  fee, police/HMRC and pay), whole phrases with the scam's shape. One line added to the normal reply, never its own message, at most
  `SCAM_LINE_PER_DAY` (1) a day.
- **S6.4 Change notices (`PASSKEY_ENABLED=1`).** One line, at once, as the reply to the person's own action: Face ID added or removed,
  payback details changed, private mode on or off, an export, confirmed after a quiet spell; a second bank added or a bank removed
  (`MULTI_BANK_ENABLED=1`) gains "Not you? Reply HELP." on the same message.

## Tests
`test/dataView.spec.ts` (12), `test/safetyAnswers.spec.ts` (6), `test/scamGuard.spec.ts` (8, with both accepted-limit lists); the
sweep: A's export holds none of B's canaries and none of A's tokens, credential, passkey data, ids or hashes.

## Commits
- 702d7831 wip: S6 data view and export, safety answers, scam line, change notices (before review)
- 957641f9 fix: S6.2 'take my money' is not a money-movement question (review)

## Verify-first findings
- "what do you know about me" stays memory's; only questions that say "data" or "information" are read here.
- The first bank link at sign-up and a re-link send their usual confirmations with no notice line (question 212).

## Accepted limits (scam line, both ways; question 213)
- No line: "I keep my savings in a safe account at Monzo", "I bought a gift card for my sister", "the shop asked for my discount code",
  "my bank called about my new card", "the police called about my stolen bike".
- The line anyway: "I moved my savings to a secure account at Monzo", "my nan asked me to buy gift cards for the grandkids", "the
  amazon driver asked for my code", "my bank told me to move my money into a fixed saver", "the police called about the burglary and I
  need to pay for a new lock".

## Pre-existing bug seen, not fixed
"show my transactions" throws in `spendListReply` (`src/brain/openChat.ts` near line 482, destructures a null), at the base too.
Question 216.

## Owner questions
196 (C1 wording), 212, 213, 214 (`EXPORTS_PER_DAY`), 215 (export fallback not built), 216.
