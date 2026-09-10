# Deploy: split-bill pay flow + invite emails (2026-09-10)

DEPLOYED 2026-09-10 (all 5 edge functions, via CLI `--use-api`, boot-probed 401 + self-claim functional probe: organiser row amount_owed 0 → 7.15 on bill Q3V9TE). No migration — every column this uses already exists
(`split_bill_participants.amount_owed/_local`, `payment_handles.is_default`).

## Why

1. Split-bill invite push taps landed on the dashboard (`split_bill_invite` was never in the
   client's notification union). Client fix, ships with the next EAS build.
2. Friend-request emails were only attempted when push did NOT land, and on 2026-09-09 the
   two attempts that ran failed with Resend `429 daily_quota_exceeded` because the
   `tips` announce blast sent 243 emails that day. Server now emails always; the quota is an
   account setting (see "Resend" below).
3. Split-bill invitees could not pay until the organiser finalised. Server now writes a
   provisional `amount_owed` the moment someone submits their picks, and caps picks at what
   is left, so the "tap what you had → Pay" flow works immediately.

## Edge functions to deploy (5)

All five keep their current auth mode (`requireAuthenticatedUser` inside; deploy with the
same verify-jwt setting they have live — check `supabase functions list` first).

```bash
supabase functions deploy splitbill-self-claim --project-ref inilmwnucqhxdnznlidt
```
- Caps `claimedQty` at `quantity − Σ others' claims` → `409 Only {n} of "{item}" left to claim`
  / `"{item}" is already fully claimed`. Rejects duplicate line-item ids in one request (400).
  Re-verifies totals AFTER the insert and rolls the caller's rows back with a 409 if two
  people raced for the last unit (review finding; no lock, so this narrows the window
  rather than closing it — a DB trigger would close it, see "Deferred").
- After the upsert, runs `computeSplit` (same mapping as finalize) and writes
  `amount_owed` + `amount_owed_local` for the claiming participant only (skipped when that
  row is already `paid`), clamped at ≥ 0 (`amount_owed` has CHECK >= 0; an under-reconciled
  receipt can park a negative residue on the organizer). Response gains
  `amountOwed, amountOwedLocal, currencyCode`.
- `addMeAsNew` reusing an existing row now applies the same status gate as the
  participantId path: `pending` is promoted to `accepted` (self-add IS the accept),
  `paid`/`declined` → 403 (previously a paid participant could add items for free).

```bash
supabase functions deploy splitbill-create --project-ref inilmwnucqhxdnznlidt
```
- In `claimMode:'self'`, claims are only accepted for the single `isSelf` participant
  (organiser's own picks at creation); any other name → 400. Claims are now capped at the
  line quantity (aggregate per `lineItemRef`) → 400 on excess.

```bash
supabase functions deploy splitbill-finalize --project-ref inilmwnucqhxdnznlidt
```
- Picks up the `_shared/splitMath.ts` basis change (below), clamps `amount_owed` at ≥ 0, and
  returns `unclaimedTotal`.

```bash
supabase functions deploy notify-friend-request --project-ref inilmwnucqhxdnznlidt
```
- Email ALWAYS (was: only when push failed). Still honours `notify_lifecycle_email=false`,
  the suppression list, and `once` on `friend_request:<request_id>`. CTA →
  `https://stashai.co.uk/add-friend`.

```bash
supabase functions deploy notify-split-bill-invite --project-ref inilmwnucqhxdnznlidt
```
- New email arm: one transactional email per invited participant with a user account,
  `once` on `split_bill_invite:<bill_id>:<participant_id>`, CTA →
  `https://stashai.co.uk/join/<CODE>?k=split` (universal link → app, or the web join page).
  Response gains `emailed: { sent, skipped, failed }`.

## Shared math change (client + server, byte-identical)

`lib/splitMath.ts` and `supabase/functions/_shared/splitMath.ts`: a participant's share of
tax/service/discount is now `their items ÷ ALL items` (was `÷ claimed items`). A person's
total therefore never moves when someone else claims, which is what makes "pay right after
claiming" honest. Unclaimed items AND their share of extras stay with the organiser
(`SplitResult.unclaimedTotal`). Fully-claimed receipts are numerically unchanged.

Server-ahead-of-client window: old clients show the "live" share with the old basis on
partially-claimed receipts with tax; the server figure (what they pay) is the new one. Only
affects self-claim bills mid-flight during the window. Acceptable; ships with the EAS build.

## Client (needs EAS build)

- `app/_layout.tsx` — `split_bill_invite` tap → `/join-split/<code>` (fallback `/split-bill/<id>`).
- `app/join-split/[code].tsx` — recognises the viewer's own participant row (friend-picker
  invitees were invisible to the open-slots RPC), tap/qty claiming with remaining counts,
  running total, "Pay {amount}" → bill screen with `?settle=1`.
- `app/split-bill/[id].tsx` — own row can settle before finalize; `?settle=1` auto-opens the
  settle sheet; organiser sees a PayMeCard.
- `app/split-bill/scan.tsx` — "Tap what you had" step for the organiser in everyone-picks mode
  (now the default); organiser claims sent at creation; PayMeCard on the share step.
- `components/SettleUpSheet.tsx` — preferred rail first + "Preferred" pill; "Pay {name} {amount}".
- Payment methods surfaced: Profile → Money tools → "How people pay you"; split hub row;
  bill screen; share step. `app/payment-methods.tsx` gains "Make preferred".

## Receipt OCR deployment order

Do **not** deploy `gemini-proxy`'s VAT-inclusive receipt prompt before the EAS
app build carrying `resolveAddedTax` and `detectMissingTax` has shipped. The
function is live for every installed version and this app has no OTA update
channel. Deploying the prompt first can make old clients receive `tax: 0` for a
US receipt without the new missing-tax warning and correction action.

Safe order: ship the EAS build first, wait until it is available to users, then
deploy `gemini-proxy`.

## Resend (account action, not code)

Daily quota was exhausted on 2026-09-09 by the 243-recipient tips blast, which then blocked
transactional friend-request mail the same evening. Either raise the Resend plan's daily
limit, or keep announce blasts under the daily cap minus headroom for transactional mail.
`lifecycle_messages` (channel = email) is the ledger to check.

## Verify after deploy

```bash
# self-claim: 200 with amountOwed; a second over-claim → 409 with the "Only … left" message
# notify-friend-request logs: [notify-friend-request] delivery { sent, email: 'sent', emailAlways: true }
# notify-split-bill-invite logs: [notify-split-bill-invite] delivery { sent, emailed: {...} }
```

## Deferred (not built)

- Hard concurrency guard on claims: a `split_item_claims` trigger asserting
  `SUM(claimed_qty) <= split_line_items.quantity` (migration). The post-insert re-check above
  covers the realistic race; the trigger makes it impossible.
- 409 messages from `splitbill-self-claim` are English regardless of the viewer's locale.
- Invitee-side "Pay {amount}" → settle sheet was verified by code review + tsc only; the
  simulator run covered the organiser path (claim → total → done). Verify with a second
  account after deploy.

## Follow-up 2026-09-10: add friends to an existing bill

- `app/split-bill/edit/[id].tsx`: FriendPicker (already-linked people disabled as "Already added"),
  new rows insert `user_id`, linked rows tagged; everyone-picks bills hide amounts and only
  edit names (amount_owed stays server-owned). After save, `notify-split-bill-invite` is
  called with `participant_ids` = the rows just added.
- `notify-split-bill-invite` accepts optional `participant_ids: string[]` (max 50) and
  notifies only those rows — REDEPLOYED 2026-09-10, boot-probed 401. Omitting the field keeps
  the old behaviour (everyone with a user_id).

