# Phase 22: billing (run 9)

| Task | Commit | Switch | Tests |
|---|---|---|---|
| 22.1 no charge while locked out (pause with no end, resume when the lock lifts) | 16a9b648 | rides on `BANK_REQUIRED=1` | `test/run9LockPause.spec.ts` |

`src/billing/bankPause.ts syncBankPause`: pauses once on lock when the provider has `pauseCollection`, records `sub.bankPause.pausedAt`,
resumes on unlock only when no founder pause is due, retries a failed call on a later tick. The lock message says payments are paused only
when the provider accepted the pause. `LOCK_FREEZES_TRIAL = false`.
