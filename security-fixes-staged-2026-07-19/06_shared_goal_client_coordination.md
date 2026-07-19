# 06 — Shared-goal contribution: required client change

`06_shared_goal_contribution_wallet_debit.sql` moves the wallet debit INSIDE the
`add_shared_goal_contribution` RPC. The client currently debits the wallet in a
SEPARATE step after the RPC returns — that step must be REMOVED, or every
contribution will double-debit the wallet.

## Client change

**File:** `app/(tabs)/goals/[id].tsx` (the shared-goal contribution handler,
around the `add_shared_goal_contribution` call ~line 689 and the follow-up
`adjust_wallet_balance` call ~line 734).

- Keep the `rpc('add_shared_goal_contribution', {...})` call.
- **Delete** the subsequent `rpc('adjust_wallet_balance', { p_delta: -walletDebitAmount })`
  call (and its "non-fatal / never retry" comment) — the server now does this
  atomically, in the same transaction as the goal credit.
- Make sure the amount passed as `p_source_amount` is the amount in the user's
  own wallet currency (it already should be), because that is what the server now
  debits from `manual_wallet_balance`.
- Refresh the wallet balance from the server after the RPC returns (the balance
  changed server-side rather than via the old client write).

## Why they must ship together

- If the migration deploys but the client still runs its own debit → **double
  debit** (wallet drops by 2× the contribution).
- If the client change ships but the migration hasn't → contributions **don't
  debit the wallet at all** (server doesn't debit yet, client stopped).

Deploy the migration and the client build in the same release.

## Test plan (before release)

1. Same-currency contribution of £10 to a shared goal → goal `current_amount`
   +£10, caller wallet −£10, exactly once.
2. Direct `rpc('add_shared_goal_contribution',{p_goal_id, p_amount: 1000000})`
   from a member with a small wallet → goal credited only if wallet debited the
   matching amount; `amount_mismatch` error if source_amount doesn't back it.
3. Cross-currency contribution → goal credited in goal currency, wallet debited
   in source amount; confirm no double-debit.
