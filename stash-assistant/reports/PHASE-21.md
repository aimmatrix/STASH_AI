# Phase 21: bank (run 9)

| Task | Commit | Switch | Tests |
|---|---|---|---|
| 21.1 more than one bank; re-link replaces and revokes | 9ea2071b | `MULTI_BANK_ENABLED` | `test/run9MultiBank.spec.ts` |
| 21.2 warn before a TrueLayer consent ends (provider date, else linkedAt + 90 days "around") | d60e1ab1 | `CONSENT_WARN_ENABLED` (also on with `BANK_REQUIRED=1`) | `test/run9Consent.spec.ts` |
| 21.3 STOP keeps the bank but stops reading it; 30-day silent disconnect | d60e1ab1 | `STOP_BANK_ENABLED` | `test/run9StopBank.spec.ts` |
| 21.4 Plaid | on hold, nothing built | | |

Notes
- 21.1: `state.moreBanks`, `banksOf`, `MAX_BANKS = 4` in `src/bank/banks.ts`; chat in `src/brain/banksTurn.ts`; copy in `src/copy/banks.ts`.
  Switch off: `state.moreBanks` never written.
- 21.2: TrueLayer `consent_expires_at` read from `/data/v1/me` (`src/bank/truelayer.ts`) is **UNVERIFIED** until Terra's sandbox check (T-B4).
- 21.2 and 21.3 got their own switches (rule 2 of the brief: every new behaviour behind a switch). The brief's deploy list (25.3) does not
  turn them on, so on the demo STOP still behaves as at the base. Owner decision: switch them on in the demo or not.
