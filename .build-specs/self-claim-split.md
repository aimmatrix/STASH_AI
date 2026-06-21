# SPEC — Self-Claim Split Bill (organizer shares; friends pick their own items)

User decisions: **(1) both pre-add + self-add**; **(2) live shares + organizer Finalize**.

Reuse the EXISTING split-bill machinery; do NOT rebuild. Build BACKEND first (deploy), then CLIENT.

## CONFIRMED ANCHORS (Opus recon — verified)
- Tables: `split_bills(id,creator_id,title,total_amount,currency,status['open'|'completed'|'cancelled'],invite_code,payee_bank_account_id,direction,payee_contact_name,...)`; `split_bill_participants(id,split_bill_id,user_id NULL-until-accept,contact_name,amount_owed,amount_owed_local NOT NULL,amount_paid,currency_code,fx_rate_locked,is_self,status['pending'|'accepted'|'declined'|'paid'],payment_method,...)`; `split_line_items(id,split_bill_id,name,quantity,unit_price,line_total,currency,kind['item'|'tax'|'service'|'discount'])`; `split_item_claims(id,line_item_id,participant_id,claimed_qty,claimed_amount, UNIQUE(line_item_id,participant_id))`.
- RLS helpers (SECURITY DEFINER): `_split_bill_is_creator(bill_id)`, `_split_bill_has_participant(bill_id)`. Current `split_item_claims` RLS = creator-mutate-only (members SELECT). KEEP creator policies; ADD participant self-claim policies.
- Invite/join: `lib/inviteLinks.ts` (buildInviteUrl `https://stash.astraai.co.uk/join/{CODE}?k=split`, `stashai://join-split/{CODE}`, buildShareMessage, parseInviteUrl). Join screen `app/join-split/[code].tsx` → RPCs `get_split_bill_preview(p_code)` + `get_split_bill_open_slots(p_code)` (RLS-bypassing, gate on code) → `respondToSplitBill({inviteCode,response:'accept'|'decline',participantId})`.
- `supabase/functions/splitbill-respond/index.ts`: accept → sets participant `user_id=auth.uid()`, `status='accepted'`, FX snapshot (currency_code/amount_owed_local/fx_rate_locked via open.er-api.com, fallback 1). `requireAuthenticatedUser`; responder ≠ creator.
- `supabase/functions/splitbill-create/index.ts`: body `{title,totalAmount,currency,payeeBankAccountId,participants:[{contactName,amountOwed,userId?,isSelf?}],direction?,payeeContactName?,lineItems?:[{ref,name,quantity,unitPrice,lineTotal,kind}],claims?:[{lineItemRef,participantName,claimedQty,claimedAmount}]}` → `{billId,inviteCode}`. amount_owed_local NOT NULL (set = amountOwed at rate 1).
- `lib/splitBill.ts`: `createSplitBill`, `respondToSplitBill`, `markParticipantPaid`, `payParticipantViaBank`, `formatSplitAmount`, `EdgeFunctionError`. `hooks/useSplitBills.ts`: bills + participantsByBill + realtime.
- `lib/splitMath.ts` (client, PURE, tested): `computeSplit(items, claims, participants, organizerId, statedTotal?) → {participantTotals:[{participantId,itemsSubtotal,taxShare,serviceShare,discountShare,total}],unclaimedAmount,billTotal,itemsTotal,reconciled}`; `reconcileReceipt`; `remainingQtyForItem`.
- UI: `Pressable` from components/Pressable.tsx, `TextInput` from components/TextInput.tsx, `translateUiString`, i18n ×7 (ar/de/es/fr/it/nl/tr) in constants/i18n/supplementalStrings.ts. Money via lib/parseMoneyInput.ts.

---

# BACKEND

## B1. Migration `supabase/migrations/20260621000002_self_claim_split.sql` (WRITE; Opus applies)
```sql
-- 1) Claim mode on the bill
ALTER TABLE public.split_bills
  ADD COLUMN IF NOT EXISTS claim_mode text NOT NULL DEFAULT 'creator'
  CHECK (claim_mode IN ('creator','self'));

-- 2) Participant self-claim RLS on split_item_claims (KEEP existing creator policies).
--    An ACCEPTED participant may write claims ONLY for their own participant_id.
CREATE POLICY split_item_claims_participant_insert ON public.split_item_claims FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.split_bill_participants p
    WHERE p.id = participant_id AND p.user_id = auth.uid() AND p.status = 'accepted'));
CREATE POLICY split_item_claims_participant_update ON public.split_item_claims FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.split_bill_participants p
    WHERE p.id = participant_id AND p.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.split_bill_participants p
    WHERE p.id = participant_id AND p.user_id = auth.uid() AND p.status = 'accepted'));
CREATE POLICY split_item_claims_participant_delete ON public.split_item_claims FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.split_bill_participants p
    WHERE p.id = participant_id AND p.user_id = auth.uid()));

-- 3) RPC to fetch line items + claims by invite code (RLS-bypassing, gate on code) so a
--    joiner who is NOT yet a participant can see the receipt to claim. SECURITY DEFINER.
CREATE OR REPLACE FUNCTION public.get_split_bill_items(p_code text)
RETURNS TABLE (id uuid, name text, quantity numeric, unit_price numeric, line_total numeric, kind text, claimed_qty numeric)
LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT li.id, li.name, li.quantity, li.unit_price, li.line_total, li.kind,
         COALESCE((SELECT SUM(c.claimed_qty) FROM public.split_item_claims c WHERE c.line_item_id = li.id),0)
  FROM public.split_line_items li
  JOIN public.split_bills b ON b.id = li.split_bill_id
  WHERE b.invite_code = upper(p_code) AND b.status = 'open';
$$;
GRANT EXECUTE ON FUNCTION public.get_split_bill_items(text) TO authenticated;
```
NOTE: All NEW edge-fn writes go through the SERVICE ROLE (bypasses RLS); the participant RLS policies above are defence-in-depth for any direct client write. Confirm `_split_bill_is_creator/_has_participant` unchanged.

## B2. `supabase/functions/_shared/splitMath.ts` (NEW — Deno port of lib/splitMath.ts)
Port `computeSplit` + `round2` VERBATIM (same algorithm: itemsSubtotal per participant from claims; pro-rata tax/service/discount by claimed item value; unclaimedAmount; rounding residue → organizer so Σtotals+unclaimed===billTotal). Pure, no IO. This is the authoritative finalize computation; it MUST match the client `lib/splitMath.ts` for the same inputs.

## B3. `supabase/functions/splitbill-self-claim/index.ts` (NEW)
Participant submits the items THEY ordered. `requireAuthenticatedUser`. Payload:
```ts
{ inviteCode: string;
  // identify the participant: either an existing accepted slot the user owns, OR self-add
  participantId?: string;
  addMeAsNew?: { contactName: string };
  claims: Array<{ lineItemId: string; claimedQty: number }>; }
```
Flow (service role):
1. Look up bill by `inviteCode` (must exist, status='open', claim_mode='self'). Else 400.
2. Resolve participant:
   - If `addMeAsNew`: INSERT a new `split_bill_participants` row `{split_bill_id, contact_name: addMeAsNew.contactName.trim(), user_id: auth.uid(), status:'accepted', amount_owed: 0, amount_owed_local: 0, currency_code: bill.currency, fx_rate_locked: 1, is_self:false}`. Reject if the user already has a participant row on this bill (return that one instead). Reject if user == creator (creator self-claims via their existing is_self row — they should pass participantId).
   - Else: load participant by `participantId`; REQUIRE `participant.user_id === auth.uid()` (ownership) AND `participant.split_bill_id === bill.id` AND `participant.status === 'accepted'`. Else 403.
3. Validate each claim: `lineItemId` belongs to this bill AND is `kind='item'`; `claimedQty >= 0`; `claimedQty <= line.quantity` (server clamps to remaining? — for v1 allow up to line.quantity; over-claim across participants is surfaced, not blocked). Compute `claimed_amount = round2(claimedQty * line.unit_price)`.
4. UPSERT claims for THIS participant: delete this participant's existing `split_item_claims` for this bill's items, then insert the new non-zero claims. (qty 0 → omit.)
5. Recompute is NOT done here (live display is client-side). Return `{ ok:true, participantId, billId, claimedCount }`.

## B4. `splitbill-create` — accept `claimMode` (EDIT)
Add optional `claimMode?: 'creator'|'self'` to the body (default 'creator'); set `claim_mode` on the inserted bill. When 'self', `claims` may be empty/omitted (participants will self-claim). Keep backward compatible.

## B5. `splitbill-respond` — self-add path (EDIT) OR keep separate
The self-claim fn (B3) already handles self-add. `splitbill-respond` stays for accepting a PRE-ADDED slot (unchanged). Confirm a friend accepting a pre-added slot still works, then they self-claim via B3 with that participantId.

## B6. `supabase/functions/splitbill-finalize/index.ts` (NEW) — organizer closes the bill
`requireAuthenticatedUser`. Payload `{ billId }`. Flow (service role):
1. Load bill; REQUIRE `bill.creator_id === auth.uid()` (creator only). Else 403.
2. Load all participants + line_items + claims for the bill.
3. Compute authoritative shares via `_shared/splitMath::computeSplit(items, claims, participants, organizerId=the is_self participant id, statedTotal=bill.total_amount)`.
4. For each participant: UPDATE `amount_owed = total`, `amount_owed_local = round2(total * fx_rate_locked)` (preserve their locked currency_code/fx). Participants with 0 claimed → amount_owed 0 (they owe nothing).
5. Optionally keep status 'open' (so people can still pay) — do NOT set 'completed' (that's for fully-paid). Return `{ ok:true, billId, totals:[{participantId, amountOwed}], unclaimedAmount }`.

## B7. `lib/splitBill.ts` (EDIT — client wrappers)
Add:
```ts
export async function submitSelfClaim(input: { inviteCode: string; participantId?: string; addMeAsNew?: { contactName: string }; claims: Array<{ lineItemId: string; claimedQty: number }> }): Promise<{ participantId: string; billId: string }>;
export async function finalizeSplitBill(billId: string): Promise<{ ok: boolean; unclaimedAmount: number }>;
export async function fetchSplitBillItemsByCode(code: string): Promise<Array<{ id:string; name:string; quantity:number; unit_price:number; line_total:number; kind:string; claimed_qty:number }>>; // calls get_split_bill_items RPC
```
Add `claimMode?` to `createSplitBill` input → forwarded to the edge fn.

## B-TESTS `__tests__/splitMathServerParity.test.ts` (NEW)
Since the Deno port can't run in jest, add a CLIENT-side test asserting the documented finalize behavior using the existing `lib/splitMath.ts` (the port mirrors it): self-claim scenario — 3 participants each claim distinct items + shared tax → computeSplit totals sum + unclaimed === billTotal; an unclaimed item shows in unclaimedAmount; organizer absorbs rounding. (Reuses lib/splitMath; this locks the contract the Deno port must match.)

## BACKEND GATE
`npx tsc --noEmit` (grep changed client files — 0 new). `npx jest __tests__/splitMath.test.ts __tests__/splitMathServerParity.test.ts`. Report the migration, the 2 new edge fns, the lib/splitBill.ts additions, and CONFIRM the Deno `_shared/splitMath.ts::computeSplit` is byte-for-byte logically identical to `lib/splitMath.ts::computeSplit`.

### ADVERSARIAL SECURITY (verify before deploy)
- A participant can claim ONLY their own items (cannot pass another participantId — fn checks user_id===auth.uid()).
- A participant cannot write amount_owed (only the finalize fn, creator-gated, sets it).
- Self-add cannot create duplicate participant rows for the same user; cannot impersonate the creator.
- The get_split_bill_items RPC only exposes items for OPEN bills by code (no amounts leak beyond the receipt).
- finalize is creator-only.

---

# CLIENT (after backend deployed)

## C1. Scan flow `app/split-bill/scan.tsx` — self-claim option
At the participants step (or a new step before claim), add a choice: **"Assign items myself"** (existing flow) vs **"Let everyone pick their own"** (self-claim). When self-claim:
- Still collect participant names (optional — organizer may add known friends OR leave it for self-add) + the organizer as an is_self participant.
- Skip the per-item assignment ("claim") step entirely.
- Create the bill via `createSplitBill({..., claimMode:'self', lineItems, participants, claims: [] })`.
- After create → go straight to a **Share** screen: prominent invite link + `buildShareMessage` ("I scanned our receipt — tap your items: <link>") + Copy/Share buttons + a hint "Friends tap what they ordered; you'll see it update live."

## C2. Join screen `app/join-split/[code].tsx` — self-claim picker + self-add
When the previewed bill is `claim_mode='self'`:
- After the friend picks a pre-added slot and accepts (existing `respondToSplitBill`), OR taps **"I'm not listed — add me"** (collect their name → handled by `submitSelfClaim({addMeAsNew})`),
- Show **"Tap what you ordered"**: fetch items via `fetchSplitBillItemsByCode(code)`; render item rows (name, unit price, a qty stepper capped at `quantity - claimed_qty_by_others` shown as remaining); live "Your total so far: {symbol}{X}" (items subtotal; note tax/service is added at finalize).
- Submit → `submitSelfClaim({ inviteCode, participantId | addMeAsNew, claims })` → success state ("You're in for {symbol}{X} — you can change your picks until {organizer} finalizes.").

## C3. Detail screen `app/split-bill/[id].tsx` — items, live shares, Finalize
When `claim_mode='self'`:
- Fetch line_items + claims (extend `useSplitBills` or a local fetch) and compute live shares via `lib/splitMath::computeSplit`.
- Render: the receipt items (with who claimed each / remaining), each participant's **live share** (itemsSubtotal + pro-rata tax/service), and an **"Unassigned {symbol}{unclaimedAmount}"** chip when items are unclaimed.
- The viewing participant can edit their own picks (re-open the C2 picker for their slot).
- **Organizer** sees a **"Finalize split"** button → `finalizeSplitBill(billId)` (writes authoritative amount_owed) → afterwards the normal pay/settle UI applies; show a confirm if `unclaimedAmount > 0` ("£X of items are unclaimed — they'll be split evenly / left to you" — for v1: unclaimed stays unassigned and the organizer covers it; state this).
- Realtime: the screen already lives on `useSplitBills` realtime for participants; also subscribe to `split_item_claims` for this bill so shares update live as friends claim.

## C4. i18n ×7 + analytics
New strings ×7 langs (the share hint, "Tap what you ordered", "Your total so far", "I'm not listed — add me", "Finalize split", "Unassigned {amount}", success copy, etc.). Analytics: `selfclaim_bill_created`, `selfclaim_item_claimed`, `selfclaim_finalized`, `selfclaim_self_added`.

## CLIENT GATE
`npx tsc --noEmit` (changed files 0 new). `npx eslint` the changed files. Report the scan-option wiring, the join self-claim picker, the detail Finalize + live-share computation, and how realtime updates shares.
