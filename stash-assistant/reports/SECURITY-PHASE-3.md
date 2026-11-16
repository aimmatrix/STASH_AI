# Security phase S3: keep less (P2)

Everything that deletes sits behind `RECORD_RETENTION=1` (`src/store/recordRetention.ts`); the report runs with it off.

## Built
- **S3.0 Report.** `npm run retention:report [-- <db>]` opens the store read-only and prints counts only: records with old message
  text, records with old bank rows, lapsed records by reason, and records kept because something was unsure.
- **S3.1 Old message text.** Words older than `MESSAGE_TEXT_KEEP_DAYS` (30) are blanked in place; the entry (id, time, kind, delivery)
  stays. Old rejected-reply log entries go. A message still waiting to go out keeps its words. An unreadable time is kept.
- **S3.2 Old bank rows.** Rows older than `BANK_ROW_KEEP_DAYS` (400) go only when every figure is identical without them; rows of a
  quarterly, termly or yearly bill or pay are always kept; if figures still differ, every bill and pay row is kept; if they still
  differ, nothing goes (counted). Remembered answers keyed by row stay.
- **S3.3 Lapsed people.** Free week ended unpaid, subscription ended, or STOP, and silent for `LAPSED_DELETE_DAYS` (90), no payment in
  progress: every bank revoked at the provider, then `removeUser`; a STOP opt-out is kept in the holding ledger (`keepOptOut`).
  Nothing is sent. One operator line with counts. Any doubt (unreadable date, unknown billing state, pending payment, founder): kept.
- **S3.4 Side files (`SEAL_SIDE_FILES=1`).** `data/waitlist.json`, `data/early-access-buyers.csv`, `data/waitlist-unreached.csv` are
  sealed with `STORE_KEY` (AES-256-GCM, file name bound in, atomic write, mode 600); a plain file is migrated once and kept as
  `*.migrated`. A sealed file is read even with the switch off.
- The ticker runs retention at most once a day (`RECORD_RETENTION_EVERY_MS`), at the earlier of the wall and scheduler clocks.

## Tests
`test/recordRetention.spec.ts` (20), `test/retentionReport.spec.ts` (3), `test/sealedSideFiles.spec.ts` (8); the sweep extended;
`test/secretTurn.spec.ts` "S3 hand-off: a blanked thread entry never reaches a model".

## Commits
- 57d5871b wip: S3 record retention (RECORD_RETENTION), retention report, sealed side files (SEAL_SIDE_FILES) (before review)
- 259d72e5 fix (part): skip blanked thread entries in the model's last turns

## Verify-first findings
- Shape chosen: blank the words, keep the entry. Undo, the budget change's undo and two "did Stash answer?" checks compare inbox and
  outbox LENGTHS; delivery reports find a message by id; the big-payment note and weekly review read an old message's kind and time.
  Dropping entries would break them; blanking breaks none. Every reader of old WORDS reads within a far shorter window.
- The engine reads the WHOLE bank history: a yearly bill needs its previous payment up to 380 days back (and up to ~760 to stay found),
  termly pay reads 400 days, freelance pay 6 months. No plain age limit keeps all of those, hence the figure-identity rule.
  The default stays above the 365 days a link fetches, so a pruned row is never fetched back (floor 366).
- Opt-out after a delete: kept only in the holding ledger, as PLAN 10.4 describes.
- Side files: the category library holds cleaned shop wordings and random user ids, no phone, email or name: left alone.

## Accepted limits
- Bank rows of yearly bills can outlive 400 days (needed for the figures).
- The `.migrated` copies are plain until the owner deletes them (runbook section 7).

## Owner questions
203 (E1 keeping times), 204 (E2 `STOP_BANK_ENABLED`), 195 (B2 off-server backups).
