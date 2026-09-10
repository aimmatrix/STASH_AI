# Deploy: split-bill re-assign + Gemini vision timeout (2026-09-10)

NOT DEPLOYED — staged for the user's go. No migration: every table/column used already exists
(`split_item_claims` incl. `claimed_amount`, unique `(line_item_id, participant_id)`;
`split_bill_participants.amount_owed/_local`). Config: `supabase/config.toml` gained
`[functions.splitbill-assign]` (verify_jwt = true, like its siblings).

## Why

1. **Two-photo receipt scans failed every time.** Prod logs (2026-09-09 20:09Z, 2026-09-10 14:10Z +
   14:16Z): `gemini-proxy error: TimeoutError: scan_receipt_items timed out after 25000ms`.
   Every Gemini call shared the 25s chat budget (`_shared/geminiCall.ts` → `withTimeout`), and two
   full-res receipt pages take the model longer than that. The client then showed "Scan failed".
   Single photos usually finished inside 25s, which is why "one photo works, two doesn't".
2. **Organiser could not see who had what.** The bill screen only loaded items/claims for
   `claim_mode='self'` bills; a creator-assigned scanned bill (e.g. the user's own Costco bill
   G6BJXH, 27 items / 27 claims) showed totals only. And nobody could change assignments after
   creation — only `splitbill-finalize` recomputed `amount_owed`.

## Edge functions to deploy (3)

Drift audit done 2026-09-10 before these edits (`supabase functions download` into a scratch dir,
diffed against HEAD): `gemini-proxy/index.ts` live was one commit behind HEAD (e15e39b0 — the
receipt run-size cap + comments, prompt text identical); `analyze-bank-statement` and every
`_shared/*` file the two import were byte-identical. So deploying from HEAD ships exactly the
intended delta.

```bash
supabase functions deploy gemini-proxy --project-ref inilmwnucqhxdnznlidt --use-api
```
- `scan_receipt_items` and `scan_transactions` now run under `GEMINI_VISION_TIMEOUT_MS` (55s).
  Kept under 60s on purpose: iOS `NSURLSession` drops a request that receives no bytes for
  60s (inactivity timer), and the proxy sends nothing until the model returns.
- Also carries e15e39b0's `MAX_SCAN_RUN_B64_CHARS` (12M) run cap for receipts — the client
  already caps at the same figure (`lib/receiptScan.ts`), so no user-visible change.

```bash
supabase functions deploy analyze-bank-statement --project-ref inilmwnucqhxdnznlidt --use-api
```
- Same 55s budget for statement PDFs / screenshot batches (was 25s; no timeouts in the last
  24h of logs, but a 6-image batch has the same failure shape).

```bash
supabase functions deploy splitbill-assign --project-ref inilmwnucqhxdnznlidt --use-api
```
- NEW. Creator-only. Body `{ billId, claims: [{ lineItemId, participantId, claimedQty }], expected? }`.
  Replaces the bill's claims for every NON-paid participant (paid participants' claims are
  frozen and carried forward), rejects per-item over-claims with a verbatim 409
  (`Only 1 of "Salad" can be assigned`), then recomputes `amount_owed` / `amount_owed_local`
  for every non-paid participant with `_shared/splitMath.computeSplit` — the write block is a
  verbatim copy of `splitbill-finalize` step 4. Does NOT touch `finalized_at`.
- Validation lives in `_shared/splitAssign.ts` (dependency-free, jest-tested).
- Guards from the adversarial review: 409 on a finalized bill; anyone with money in flight
  (`status='paid'`, `amount_paid > 0`, or `proof_status='submitted'`) is frozen, not just
  `paid`; optional `expected` snapshot from the client → 409 `Someone changed their picks…`
  if someone self-claimed since the screen loaded; post-insert over-claim re-verify with
  rollback of the just-inserted rows; best-effort restore of the prior rows if the insert
  fails (delete+insert is still two statements — a plpgsql wrapper would need a migration).

## Probes after deploy

```bash
# 401 boot probe (no auth header) — expect 401 JSON, not 5xx
curl -s -o /dev/null -w '%{http_code}\n' -X POST \
  https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/splitbill-assign -d '{}'
```
Functional: on the demo account's self-claim bill Q9QJKT (50fd1e6f-…), open the bill →
"Edit who had what" → give Ammad 1× Arancini → Save. Expect: bill screen shows Arancini under
Ammad, his row moves from "Hasn't picked yet" to £6.50 + tax share, Unassigned drops by the
same, Σ participant totals + Unassigned = £181.39. Then a two-photo receipt scan from the
split-bill hub should land on the review step instead of "Scan failed".

## Client (ships with the next EAS build — no OTA reaches ≤2.2.3)

- `app/split-bill/[id].tsx`: items+claims for every bill; `components/SplitReceiptCard.tsx`
  (who claimed each item, "Nobody yet", "Edit who had what"); `components/SplitParticipantItems.tsx`
  (per-person item lines, "Tax & service share", "Hasn't picked yet" / "No items assigned").
- `app/split-bill/assign/[id].tsx`: organiser re-assign screen; live totals; paid rows locked.
- `lib/splitBill.ts` `assignSplitBillItems`; `lib/splitBreakdown.ts` helpers.
- Until `splitbill-assign` is deployed, Save on the assign screen gets a 404 from the function
  gateway and shows "Could not save". The rest of the breakdown is read-only and works today.

## Deferred

- Receipt photos are sent at full sensor resolution (camera q0.7, picker q0.6, no downscale —
  `expo-image-manipulator` is not a dependency). Downscaling to ~2000px long side would cut
  upload + model time several-fold and is the real fix for scan latency; needs a dependency
  decision and an EAS build.
- `scan.tsx` pre-creation "Unassigned" chip still shows the item-only figure; the bill screen and
  the assign screen now both show the organiser's real exposure (items + their tax/service slice).
