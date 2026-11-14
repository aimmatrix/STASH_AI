# Phase 18 — bank requirement, plan automation and Plaid

Builds are committed locally; final review outcomes are pending recovery.
A passing test suite is not a PASS verdict for these tasks.

- 18.1: bank required (`1e00bfeb`, rework `5542da6b`). A paused person no
  longer receives owe/split reminders they cannot answer. Rework also gates
  photo downloads, corrects the grace clock and narrows the “as of” wording.
  Details: `PHASE-18-notes-18.1.md`.
- 18.2: small automatic plan changes (`1e00bfeb`, rework `6e78de3b`). A
  change is applied only after a non-refused free-text review send, with an
  undo window measured in local time. Held/template reviews make no change.
- 18.3: Plaid (`b13f7e59`), selected only by `BANK_PROVIDER_GB=plaid`;
  TrueLayer remains the default. Built from documentation-shaped fixtures,
  with no Plaid keys or live validation. Details: `PHASE-18-notes-18.3.md`.

`BANK_REQUIRED` and `PLAN_AUTO_ENABLED` remain off unless exactly `1`.

Owner decisions remain: charging or crediting during a broken bank link,
whether to extend the free period, disposal of old Plaid Items on re-link,
and bank-link removal on STOP. Current STOP does not remove the link;
“delete my data” does. Expiry warnings need a provider expiry date.

No bank-provider calls, billing changes or deployment were made in this resume.
The 14 November whole-checkout gates are recorded in `PHASE-19.md`.
