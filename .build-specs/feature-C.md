# SPEC — Feature C: Itemized Receipt Scan → Split Bill with Quantities

> Builder = Sonnet. Build STRICTLY to spec. EXTEND the existing split-bill feature; do NOT rebuild it. If reality differs from a stated path/signature/field, STOP and report. Do NOT commit/push/switch branches. Do NOT apply the migration or deploy edge functions (Opus does that after review).
> Gotchas: Gemini JSON+vision uses `...({thinkingConfig:{thinkingBudget:0}} as any)` + `responseMimeType:'application/json'` + maxOutputTokens 8192. `split_bill_participants.amount_owed_local`/`currency_code`/`fx_rate_locked` are NOT NULL (no default for amount_owed_local) — set them. Import `Pressable` from `components/Pressable.tsx`, `TextInput` from `components/TextInput.tsx`. Money parsing via `lib/parseMoneyInput.ts`. New English strings → `constants/i18n/supplementalStrings.ts` ×7 langs (ar/de/es/fr/it/nl/tr) via `translateUiString`. Analytics via `Analytics.*`. After each unit append to `.wolf/memory.md`; log fixes to `.wolf/buglog.json`.

This spec has C-BACKEND and C-UI. You'll be told which to build.

## CONFIRMED ANCHORS (Opus recon — live DB verified)
- `supabase/functions/splitbill-create/index.ts` body today: `{ title, totalAmount, currency, payeeBankAccountId, participants:[{contactName, amountOwed, userId?}], direction? }` → returns `{ billId, inviteCode }`. Inserts `split_bills` then `split_bill_participants` (participant row sets `amount_owed`, `amount_owed_local`(=amountOwed), `currency_code`(=bill currency upper), `fx_rate_locked`(=1), `status:'pending'`, `user_id`). Auth = `requireProUser` (402 'pro_required').
- Tables (live): `split_bills(id,creator_id,title,total_amount,currency,status,invite_code,payee_bank_account_id,direction,...)`; `split_bill_participants(id,split_bill_id,user_id,contact_name,amount_owed,amount_owed_local NOT NULL,currency_code,fx_rate_locked,is_self,status,...)`. `split_line_items` and `split_item_claims` do NOT exist yet.
- RLS membership helpers (SECURITY DEFINER, recursion-safe — REUSE): `_split_bill_is_creator(p_bill_id uuid) → bool`, `_split_bill_has_participant(p_bill_id uuid) → bool`.
- gemini-proxy vision: the `scan_transactions` case (in `supabase/functions/gemini-proxy/index.ts`) reads `payload.images:[{data(base64),mimeType}]`, builds `imageParts=[{inlineData:{mimeType,data}}]`, validates `ALLOWED_SCAN_MIMES`/`MAX_SCAN_IMAGE_B64_CHARS`, calls `genAI.getGenerativeModel({model:DEFAULT_GEMINI_MODEL, generationConfig:{temperature:0.1,maxOutputTokens:8192,responseMimeType:'application/json',thinkingConfig:{thinkingBudget:0}}})` then `model.generateContent([...imageParts,{text:prompt}])`, slices first `{`..last `}`. `scan_transactions` is in `PRO_ACTIONS`.
- Image capture: `lib/scanTransactions.ts::pickTransactionScreenshots()` uses lazy `expo-image-picker` `launchImageLibraryAsync({mediaTypes:Images,quality:0.6,base64:true,...})` → `PickedScreenshot{uri,base64,mimeType}`. Camera variant: `launchCameraAsync` (used in `lib/chatAttachments.ts`). iOS NS keys configured via app.json `expo-image-picker` plugin (cameraPermission/photosPermission) — PRESENT.
- Split-bill UI: `app/split-bill/index.tsx` (list), `app/split-bill/create.tsx` (manual create + `FriendPicker`), `app/split-bill/[id].tsx` (detail). `FriendPicker` props `{label, selectedUserIds, onToggle, emptyHint}`. Client invokes via `invokeAuthedFunction('splitbill-create', {body:{...}})` — grep `splitbill-create` in app/ to find the exact client call + how friends resolve to `{contactName,userId}`.

---

# C-BACKEND

## C4. `lib/splitMath.ts` (NEW, PURE, tested) — build FIRST
```ts
export type LineItemKind = 'item' | 'tax' | 'service' | 'discount';
export interface SplitLineItem { id: string; name: string; quantity: number; unitPrice: number; lineTotal: number; kind: LineItemKind; }
export interface SplitClaim { lineItemId: string; participantId: string; claimedQty: number; }
export interface SplitParticipant { id: string; name: string; }
export interface ParticipantTotal { participantId: string; itemsSubtotal: number; taxShare: number; serviceShare: number; discountShare: number; total: number; }
export interface SplitResult { participantTotals: ParticipantTotal[]; unclaimedAmount: number; billTotal: number; itemsTotal: number; reconciled: boolean; }
export interface ReconcileResult { itemsSum: number; computedTotal: number; remainder: number; reconciled: boolean; }
export const RECONCILE_EPSILON = 0.01;
export function reconcileReceipt(items: SplitLineItem[], statedTotal: number): ReconcileResult;
export function computeSplit(items: SplitLineItem[], claims: SplitClaim[], participants: SplitParticipant[], organizerId: string, statedTotal?: number): SplitResult;
export function remainingQtyForItem(item: SplitLineItem, claims: SplitClaim[]): number;
```
- `round2(n)=Math.round(n*100)/100`.
- **reconcileReceipt**: `itemsSum = Σ lineTotal of kind 'item'`; `computedTotal = itemsSum + Σtax + Σservice − Σdiscount`; `remainder = round2(statedTotal − computedTotal)`; `reconciled = Math.abs(remainder) <= RECONCILE_EPSILON`. (Never silently drop money — caller surfaces `remainder` as an editable "Unreconciled" line.)
- **remainingQtyForItem**: `item.quantity − Σ claimedQty for that item`. Clamp ≥0.
- **computeSplit**:
  - `itemRows = items.filter(kind==='item')`. `taxTotal=Σtax`, `serviceTotal=Σservice`, `discountTotal=Σdiscount`.
  - For each participant: `itemsSubtotal = Σ over their claims of (claimedQty × item.unitPrice)` (look up item by claim.lineItemId; ignore claims on non-item kinds). round2.
  - `claimedItemsValue = Σ all participants' itemsSubtotal`.
  - Pro-rata shares per participant (guard divide-by-zero: if claimedItemsValue==0, shares=0): `frac = itemsSubtotal/claimedItemsValue`; `taxShare=round2(taxTotal*frac)`, `serviceShare=round2(serviceTotal*frac)`, `discountShare=round2(discountTotal*frac)`.
  - `total = round2(itemsSubtotal + taxShare + serviceShare − discountShare)`.
  - `billTotal = statedTotal ?? (itemsSum + taxTotal + serviceTotal − discountTotal)`; `itemsTotal = Σ itemRows.lineTotal`.
  - `unclaimedAmount = round2(itemsTotal − claimedItemsValue)` (value of unclaimed item quantities; ≥0).
  - **Rounding reconciliation:** after computing all participant totals, `assigned = Σ totals`. If `assigned !== billTotal − unclaimedAmount` (the part that IS claimed), assign the leftover pennies to the organizer's total so `Σ participantTotals.total + unclaimedAmount === billTotal` EXACTLY. (Compute `diff = round2((billTotal − unclaimedAmount) − assigned)`; add diff to organizer participant's total + itemsSubtotal-neutral; clamp.)
  - `reconciled = Math.abs((itemsTotal + taxTotal + serviceTotal − discountTotal) − billTotal) <= RECONCILE_EPSILON`.
- **Even-split note (no special mode):** the UI represents an evenly-shared line by issuing each participant a claim of `quantity/numParticipants` (fractional qty) → share = lineTotal/n falls out of the qty×unitPrice math. Document this.

## C4-TESTS `__tests__/splitMath.test.ts` (NEW)
Cover (≥12 assertions): worked example (wings qty=10 @ £4 → claimant owes £40); per-item partial claims + remainingQty; tax/service pro-rata by claimed subtotal; discount pro-rata; rounding so `Σtotals + unclaimed === billTotal` exactly with leftover penny → organizer (construct a case with a £0.01 rounding residue, e.g. 3-way split of an odd amount); unclaimed remainder when items left unclaimed; reconcileReceipt remainder (the brief's £50+£25+£10+£14=£99 vs £100 → remainder £1); even-split via fractional qty = lineTotal/n; divide-by-zero guard (no claims → all zero, unclaimed = itemsTotal).

## C1. gemini-proxy `scan_receipt_items` action (EDIT `supabase/functions/gemini-proxy/index.ts`)
- Add `'scan_receipt_items'` to `PRO_ACTIONS`.
- Add `case 'scan_receipt_items':` before `default:`. Reuse the EXACT `scan_transactions` image-handling (same `ALLOWED_SCAN_MIMES`, `MAX_SCAN_IMAGE_B64_CHARS`, `imageParts` build, same model/generationConfig). Payload `{ images:[{data,mimeType}], currencyCode='GBP' }`. Prompt (a precise OCR engine):
  > "You are a precise receipt OCR engine. Extract the itemized receipt from the image(s). USER CURRENCY: {currencyCode}. Return ONLY JSON: {\"merchant\":string,\"total\":number,\"currency\":string(ISO),\"date\":\"YYYY-MM-DD\"|null,\"line_items\":[{\"name\":string,\"qty\":number,\"unit_price\":number,\"line_total\":number}],\"tax\":number,\"service\":number,\"discount\":number}. Rules: qty defaults to 1 if not shown; line_total = qty×unit_price (use the printed line total if present); tax=sum of taxes/VAT shown (0 if none); service=service charge/gratuity (0 if none); discount=sum of discounts as a POSITIVE number (0 if none); total = the FINAL amount charged printed on the receipt (source of truth); amounts are numbers, no currency symbols; omit non-item lines (subtotal, change, card info) from line_items. If unreadable, return line_items:[] with total:0."
- Slice first `{`..last `}`; fallback `'{"merchant":"","total":0,"currency":"'+currencyCode+'","date":null,"line_items":[],"tax":0,"service":0,"discount":0}'`. `return json({ result }, 200, req)`.

## C3. Migration FILE (WRITE only — do NOT apply): `supabase/migrations/20260621000000_split_line_items.sql`
Write exactly (mirror existing constraints/RLS; reuse helpers):
```sql
CREATE TABLE IF NOT EXISTS public.split_line_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  split_bill_id uuid NOT NULL REFERENCES public.split_bills(id) ON DELETE CASCADE,
  name text NOT NULL,
  quantity numeric NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price numeric NOT NULL CHECK (unit_price >= 0),
  line_total numeric NOT NULL CHECK (line_total >= 0),
  currency text NOT NULL DEFAULT 'GBP',
  kind text NOT NULL DEFAULT 'item' CHECK (kind IN ('item','tax','service','discount')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_split_line_items_bill ON public.split_line_items(split_bill_id);

CREATE TABLE IF NOT EXISTS public.split_item_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  line_item_id uuid NOT NULL REFERENCES public.split_line_items(id) ON DELETE CASCADE,
  participant_id uuid NOT NULL REFERENCES public.split_bill_participants(id) ON DELETE CASCADE,
  claimed_qty numeric NOT NULL DEFAULT 0 CHECK (claimed_qty >= 0),
  claimed_amount numeric NOT NULL DEFAULT 0 CHECK (claimed_amount >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (line_item_id, participant_id)
);
CREATE INDEX IF NOT EXISTS idx_split_item_claims_item ON public.split_item_claims(line_item_id);
CREATE INDEX IF NOT EXISTS idx_split_item_claims_participant ON public.split_item_claims(participant_id);

ALTER TABLE public.split_line_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.split_item_claims ENABLE ROW LEVEL SECURITY;

-- split_line_items: members (creator OR participant) can SELECT; creator mutates
CREATE POLICY split_line_items_member_select ON public.split_line_items FOR SELECT
  USING (public._split_bill_is_creator(split_bill_id) OR public._split_bill_has_participant(split_bill_id));
CREATE POLICY split_line_items_creator_insert ON public.split_line_items FOR INSERT
  WITH CHECK (public._split_bill_is_creator(split_bill_id));
CREATE POLICY split_line_items_creator_update ON public.split_line_items FOR UPDATE
  USING (public._split_bill_is_creator(split_bill_id)) WITH CHECK (public._split_bill_is_creator(split_bill_id));
CREATE POLICY split_line_items_creator_delete ON public.split_line_items FOR DELETE
  USING (public._split_bill_is_creator(split_bill_id));

-- split_item_claims: gate via the parent line item's bill
CREATE POLICY split_item_claims_member_select ON public.split_item_claims FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.split_line_items li WHERE li.id = line_item_id
    AND (public._split_bill_is_creator(li.split_bill_id) OR public._split_bill_has_participant(li.split_bill_id))));
CREATE POLICY split_item_claims_creator_insert ON public.split_item_claims FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.split_line_items li WHERE li.id = line_item_id AND public._split_bill_is_creator(li.split_bill_id)));
CREATE POLICY split_item_claims_creator_update ON public.split_item_claims FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.split_line_items li WHERE li.id = line_item_id AND public._split_bill_is_creator(li.split_bill_id)));
CREATE POLICY split_item_claims_creator_delete ON public.split_item_claims FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.split_line_items li WHERE li.id = line_item_id AND public._split_bill_is_creator(li.split_bill_id)));
```

## Extend `supabase/functions/splitbill-create/index.ts`
- Add OPTIONAL body fields: `lineItems?: Array<{ ref:number; name:string; quantity:number; unitPrice:number; lineTotal:number; kind:'item'|'tax'|'service'|'discount' }>` and `claims?: Array<{ lineItemRef:number; participantName:string; claimedQty:number; claimedAmount:number }>`. Backward compatible — when absent, behave exactly as today.
- Validation when `lineItems` present: each has finite numbers; `kind` in the 4 values; `ref` unique. When `claims` present: each `lineItemRef` exists in lineItems, `participantName` matches a participant `contactName`, `claimedQty>=0`, `claimedAmount>=0`.
- Change the participants insert to `.select('id, contact_name')` so you can map `contact_name → id`.
- After participants succeed AND `lineItems?.length`: insert into `split_line_items` (rows: `{split_bill_id:bill.id, name, quantity, unit_price:unitPrice, line_total:lineTotal, currency:billCurrency, kind}`) with `.select('id')` returning in the SAME ORDER (or insert one-by-one keyed by ref) so you can map `ref → lineItemId`. Then if `claims?.length`: insert into `split_item_claims` (`{line_item_id: map[ref], participant_id: nameMap[participantName], claimed_qty, claimed_amount}`). On any failure: rollback (delete the bill — cascade removes children) and return `jsonError(500, 'Could not save receipt items.', 'line_items_failed', cors)`.
- Keep the existing `sumOwed === totalAmount` validation (the client passes per-participant `amountOwed` already computed by splitMath, so it still sums to total minus unclaimed... NOTE: if there is an unclaimed remainder, the participant amounts will NOT sum to totalAmount. Handle this: when `lineItems` present, RELAX the sum check to `sumOwed <= totalAmount + 0.01` (unclaimed remainder is allowed) and instead require `sumOwed > 0`. Document this in a comment.)

## C-BACKEND GATE
`npx tsc --noEmit` (grep changed files only — expect 0 new). `npx jest __tests__/splitMath.test.ts`. `npx eslint lib/splitMath.ts`. Report RAW output + paste `lib/splitMath.ts` (computeSplit + reconcileReceipt) + the splitbill-create diff + the scan_receipt_items case + the migration file. Do NOT deploy/apply.

---

# C-UI (build after C-BACKEND review)

## C5. New screen `app/split-bill/scan.tsx` (multi-step) + entry point
A self-contained stepper (local state `step: 'capture'|'review'|'participants'|'claim'|'confirm'`). Use `Pressable` (components/Pressable.tsx), `TextInput` (components/TextInput.tsx), `parseMoneyInput`, `translateUiString`.
1. **capture**: hero + "Take a photo" (camera) and "Choose from library" buttons. Reuse the image-pick pattern from `lib/scanTransactions.ts` (add a `captureReceiptImage()` helper in a small lib or inline: request camera/library permission, `launchCameraAsync`/`launchImageLibraryAsync({quality:0.6,base64:true})`). Single image is fine. On pick → call a new `lib/receiptScan.ts::scanReceipt(images, currencyCode)` that `invokeGeminiProxy('scan_receipt_items', {images:[{data,mimeType}], currencyCode})` and parses to a typed `ScannedReceipt {merchant,total,currency,date,lineItems:[{id,name,quantity,unitPrice,lineTotal,kind:'item'}],tax,service,discount}` (assign stable local ids; push tax/service/discount as `kind` rows if >0). Show a scanning loader. `Analytics.receiptScanned({items: n})`.
2. **review**: editable list of line items (name, qty, unit price via parseMoneyInput; recompute lineTotal=qty×unitPrice). Show tax/service/discount editable. Run `reconcileReceipt(items, statedTotal)`; if `!reconciled`, show an editable "Unreconciled {symbol}{remainder}" row and let the user add it as an item or adjust total — NEVER drop it silently. "Next" → participants.
3. **participants**: reuse `FriendPicker` + a "You" row (organizer). Build participant list `[{id(localUuid), name, userId?, isSelf}]`.
4. **claim**: for each item, let each participant claim a quantity (stepper/short input, max = remainingQtyForItem) OR an "Split evenly" toggle per line (issues fractional claims qty/n). Live per-participant running total via `computeSplit(items, claims, participants, organizerId, statedTotal)`; show each person's total and a visible **Unassigned {symbol}{unclaimedAmount}** chip. `Analytics.splitClaimMade(...)` on changes (throttle/once per confirm).
5. **confirm**: show who owes what (from computeSplit). On "Create & share": call the extended `splitbill-create` via the existing client invoke (grep how create.tsx calls it) with `{ title: merchant||'Receipt', totalAmount: statedTotal, currency, payeeBankAccountId:null, direction:'owed_to_me', participants: participantTotals.map(pt => ({contactName, amountOwed: pt.total, userId})), lineItems: items.map((it,i)=>({ref:i, name, quantity, unitPrice, lineTotal, kind})), claims: claims.map(c=>({lineItemRef, participantName, claimedQty, claimedAmount})) }`. (amountOwed must be >0 — skip participants with total 0, or assign them £0.01 min? Per splitbill-create, amountOwed>0 required — FILTER OUT participants whose total is 0 before sending.) On success → `Analytics.splitFinalized(...)`, navigate to `/split-bill/[id]`.
- **Entry point**: add a "Scan a receipt" button on `app/split-bill/index.tsx` (and/or `create.tsx`) that routes to `/split-bill/scan`. Grep the index screen's "create" button and mirror it.
- Analytics events: `receipt_scanned`, `split_items_created`, `split_claim_made`, `split_finalized` (add to `lib/analytics.ts` Analytics object).

## C6. i18n ×7 for all new scan-flow strings (capture/review/claim/confirm labels, "Unreconciled", "Unassigned", "Split evenly", "Scan a receipt", "Who had what?", etc.).

## C-UI GATE
`npx tsc --noEmit` (grep changed files — 0 new). `npx eslint app/split-bill/scan.tsx lib/receiptScan.ts`. Report RAW + the scan.tsx step structure + how it calls splitbill-create + any STOP.
