# Split-bill proof pushes + per-person screen — deploy runbook (2026-09-11)

## What changed
- **Client (needs an EAS build; ≤2.2.3 has no OTA, 2.2.4+ can take `eas update` if app.json `version` == live store version)**
  - New screen `app/split-bill/person/[participantId].tsx` (`/split-bill/person/<participantId>?bill=<billId>`) — tap a name on the bill screen.
  - `app/_layout.tsx` routes three new push types: `split_bill_proof` → person screen, `split_bill_settled` / `split_bill_proof_rejected` → bill screen.
  - `app/split-bill/iou.tsx` now fires `notify-split-bill-invite` when the IOU counterparty was picked from the friend list (owed_to_me only).
  - Creator-code placeholder is `CREATOR01` (reserved, never issue — `scripts/creator-promos.mjs` refuses it).
- **Server (deploy after user go)**
  - `splitbill-submit-proof` — pushes the bill creator when a participant submits proof / OCR auto-verifies. Best-effort, response unchanged.
  - `splitbill-mark-paid` — pushes the participant on reject (`split_bill_proof_rejected`) and on a creator confirm (`split_bill_settled`).
  - `splitbill-create` — **mirror IOU**: `iouCreditorUserId` creates the bill in the FRIEND's account (creator = friend, caller = sole accepted participant) so "I owe Dan £20" shows up as "owed to you" for Dan; gated on an accepted `friend_requests` row; pushes Dan (`split_bill_invite` w/o code → bill screen). Also persists `payee_contact_name` for off-app "I owe them" bills (was silently dropped).
  - `_shared/expoPush.ts` `deferPush` — pushes run via `EdgeRuntime.waitUntil` instead of delaying the response.
  - Migration `20260911120000_creator_promo_reserve_placeholder.sql` — CHECK that `CREATOR01` can never be issued. No RLS/grant change. Push bodies are English (same as `notify-split-bill-invite`).

## Deploy
```bash
supabase functions deploy splitbill-submit-proof --use-api
supabase functions deploy splitbill-mark-paid --use-api
supabase functions deploy splitbill-create --use-api
supabase db push   # or apply 20260911120000_creator_promo_reserve_placeholder.sql via MCP
```
Deploy all three together — `splitbill-create` and the two proof fns share `_shared/expoPush.ts` (`deferPush`); a partial deploy leaves one bundle importing a helper its live `_shared` copy lacks (each fn bundles its own `_shared`, so it would still boot, but keep them in one wave).
Mirror-IOU probe: from a second account that is a friend of the demo account, log "I owe <demo> £1"; the demo device gets "… says they owe you £1.00" and the bill appears under "Owed to you".
Probe: each should 401 on an unauthenticated POST (boot check). Then submit a proof from a second account and confirm the creator's device gets "… says they paid … — tap to confirm" and the tap lands on the person screen (only on a build that ships `_layout.tsx` — older builds land on the dashboard).

## Order
Server can go first: old clients ignore unknown push types (tap → dashboard). Client build follows.
