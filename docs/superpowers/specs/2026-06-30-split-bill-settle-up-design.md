# Split-bill settle-up — design spec

**Date:** 2026-06-30
**Status:** approved design — ready for implementation plan
**Branch context:** `feat/affordability-split-receipt`
**Author:** brainstormed with founder (Ammad)

---

## 1. Problem & goal

STASH already lets users **create** split bills and track who owes what (`app/split-bill/*`, `lib/splitBill.ts`), but the loop is incomplete: there is no frictionless way for the people who owe to **actually pay** and for the bill to be marked settled. We want to close that loop — "settle me" — while keeping the experience near-zero-friction for both app users and people who have never used STASH.

**Hard constraint discovered during design:** the "ideal" rail — one-tap bank pay inside the app via open-banking PIS — is **blocked by provider approval**. Both TrueLayer and Yapily declined STASH (normal for a pre-revenue app with no entity/track record). Every PISP gatekeeps approval behind KYB + compliance, so true in-app A2A is not available to us yet. A native card form is the same wall (Stripe restricts P2P, requires every creditor to onboard Connect, charges fees).

**Therefore the chosen model:** STASH stays a **ledger + launcher**. It records who owes what, fires up the payer's existing payment app pre-filled, and records settlement. Money always moves debtor → creditor *outside* STASH. This needs **zero approvals, zero custody, and is entirely out of PCI-DSS / money-transmission scope.** It is how Splitwise works in most markets.

## 2. Locked decisions

1. **Settle rail = handoff, not custody.** PayPal.Me / Monzo.me / Revolut / Wise / Cash App links **+ country-aware bank-transfer details**. No money flows through STASH.
2. **No native card / Stripe Connect** in v1 (regulated P2P, fee-bearing, heavy onboarding). The link apps deliver the same "pay by card → reaches your friend" outcome.
3. **Free basic split, Pro receipt-scan.** Ungate split-bill creation (equal + manual items) and settle-up; keep the AI "snap the receipt → auto-itemize" path as the Pro upsell. This is a deliberate activation/virality move, not just pricing.
4. **Optimistic settlement.** Debtor taps "I've paid" → row flips to *awaiting confirmation*; creditor one-tap confirms (creditor is source of truth for "received"). Screenshot proof is an **optional accelerator** (OCR auto-confirm), never a gate.
5. **Multiple saved payment methods** per user (one-to-many), country-aware, with an optional currency tag so the settle sheet surfaces the most relevant first.
6. **TrueLayer PIS code stays dormant** — not deleted. If a PISP ever approves STASH, "one-tap bank pay" slots back into the *same* settle sheet and the *same* `splitbill-mark-paid` plumbing (future "Approach C").

## 3. Non-goals (v1)

- Holding/pooling/escrow of funds (no custody, no EMI partner).
- Native in-app card processing / Stripe Connect.
- Automatic bank-statement reconciliation of incoming payments.
- Dispute adjudication — the creditor confirms; STASH does not arbitrate.

## 4. The three user flows

### 4a. Creditor sets up the bill (the person owed)
1. New split bill (or "Split this" from a transaction → title + total pre-filled).
2. Even split ON by default; add people via FriendPicker (app friends) or by typing names (off-app people).
3. **First bill only:** inline prompt *"How do friends pay you back?"* — add ≥1 method (link handle and/or bank details). Saved to `payment_handles`, reused on every future bill; editable later in Settings.
4. Create & share → native share sheet → link dropped into group chat.
5. Afterwards: watch rows flip to Paid; one-tap **Confirm** on the push when someone settles.

### 4b. STASH user joins and pays
1. Tap link → STASH deep-links straight to the bill.
2. **"Which one are you?"** — pick your name from the unclaimed rows (claims that share via `participantId`); or "I'm someone else" → add your name (`addMeAsNew`).
3. **Settle up £X** → sheet of the creditor's methods (most-relevant-currency first).
4. Tap a method → that app opens with **amount + reference pre-filled** (zero typing), or bank details shown with tap-to-copy → pay externally.
5. **I've paid** (optional screenshot) → row → *Paid · awaiting confirmation*.
6. Creditor confirms (or OCR auto-confirms) → settled; bill auto-completes when all rows are paid/declined.

### 4c. Someone who has never used STASH
1. Tap link → **public web pay page** on `marketing-site` (no app, no signup).
2. "Which one are you?" name picker (same claim model, code-gated).
3. Sees what they owe + the creditor's methods (**Pay with PayPal** link, **Bank transfer** details with copy).
4. Pay externally → **I've paid** (optional screenshot).
5. Creditor confirms → row settles in *their* app.
6. Soft CTA afterward: *"Split bills the easy way — Get STASH AI"* → App Store. Paying never requires installing; download is a post-value nudge (also the activation hook).

## 5. Architecture & components

Each unit is small, single-purpose, and independently testable.

- **`lib/settleRails.ts`** (pure, unit-tested): deep-link builders `paypalMeUrl(handle, amount, ref)`, `monzoMeUrl`, `revolutUrl`, `wiseUrl`, `cashAppUrl`; `paymentReference(billId, participantId)` generating a short unique ref (e.g. `STASH-7F3K`); per-country bank-field validators.
- **`lib/paymentHandles.ts`**: client wrapper to read/write the current user's saved methods (via RLS-protected table + reveal RPC).
- **Settings screen section "How people pay you"** + an **inline add prompt** reused at create time.
- **`SettleUpSheet`** component: opens from a debtor row / web page; lists the creditor's methods, deep-links or copies, then offers "I've paid → (optional) upload screenshot." Replaces the dead "Pay via bank" (PIS) button in `app/split-bill/[id].tsx`.
- **`splitbill-submit-proof`** edge fn: stores the screenshot in the `split-bill-proofs` bucket, calls existing **`gemini-proxy` OCR** to read amount + reference, sets `proof_status`. Auto-marks paid on clean match; otherwise leaves it for creditor confirm.
- **Public web pay page** under `marketing-site/`, keyed by invite code (+ claimed participant), reading via a code-gated public RPC (same pattern as `get_split_bill_items`).
- **Reused untouched:** `splitbill-create`, `splitbill-respond` (claim), `splitbill-self-claim`, `splitbill-finalize`, `splitbill-mark-paid` (final state transition + bill auto-complete).

## 6. Data model

### `payment_handles` (new, one-to-many per user)
| column | notes |
|---|---|
| `id` | uuid pk |
| `user_id` | fk → auth.users, RLS owner-only |
| `kind` | `paypal` \| `monzo` \| `revolut` \| `wise` \| `cashapp` \| `bank` |
| `label` | user label, e.g. "UK current account", "Spanish account" |
| `handle` | link-app username/URL (null for bank) |
| `bank_country` | ISO country (bank only) |
| `bank_fields` | **encrypted** JSONB of country-specific fields (bank only) |
| `currency_code` | optional tag for relevance sorting |
| `is_default` | optional |
| `created_at` | |

A user may save **many** rows (multiple links + multiple bank accounts across countries).

### `split_bill_participants` (additions)
- `settle_rail` (`paypal|monzo|revolut|wise|cashapp|bank|cash`)
- `payment_reference` (unique per participant; used for OCR + human matching)
- `proof_url` (storage path, nullable)
- `proof_status` (`none|submitted|verified|rejected`)
- Reuse existing `payment_method`, `amount_paid`, `amount_paid_local`, `paid_at`.

### Storage
- New bucket `split-bill-proofs` (private; signed-URL access; owner + bill creator read).

### Gotchas to honor
- `bank_accounts` only stores **masked** `account_number_last4` / `sort_code_last2` — it **cannot** supply payable details. Full payable details live only in `payment_handles`.
- If any client-writable column lands on `profiles`, it needs an explicit `GRANT UPDATE (col)` (column-level grant pattern). Prefer the dedicated `payment_handles` table with RLS to avoid this.
- Participant writes must keep `amount_owed_local` / currency columns populated (existing NOT NULL constraint).

## 7. Payment rails

**Link apps** (payer pays by card in-app/web; no account number needed): PayPal.Me, Monzo.me, Revolut, Wise, Cash App. Stored as a handle string.

**Bank transfer — country-aware** (high-street banks have no pay-link; details pasted into the payer's own banking app):

| Country | Fields |
|---|---|
| 🇬🇧 UK | Account name · Sort code · Account number |
| 🇳🇬 Nigeria | Account name · Bank name · Account number (NUBAN) |
| 🇺🇸 US | Account name · Routing (ABA) · Account number |
| 🇪🇺 / IBAN | Account name · IBAN (· BIC) |

Rendered from a per-country field template; default to the user's onboarding country; validate per country.

## 8. Free vs Pro boundary

Move the paywall from the whole feature to just the AI receipt-scan. Joining a bill is already free.

| Capability | Free | Pro |
|---|---|---|
| Create bill · equal split · manual amounts / type items | ✓ | ✓ |
| Settle up (links + bank transfer + proof) | ✓ | ✓ |
| Join & pay a bill | ✓ | ✓ |
| **Snap receipt → AI itemizes** | — | ✓ |

Implementation: `create.tsx` no longer gates on `viewerIsPro`; `scan.tsx` keeps a Pro gate (hang it on the existing `scanReceipts` key). Update `proFeatures.ts` copy so Pro still tells a split-bill story ("Pro splits the receipt for you").

## 9. "Which one are you?" claim model

The single invite link is disambiguated by a **name picker**, not per-person links. The creator's bill already has named rows (typed names or FriendPicker-linked friends). On open:
- Show unclaimed names → tap yours → claims that slot (`splitbill-respond` already accepts `participantId`; its own comment documents this exact UX).
- Not listed → "I'm someone else" → add your name (`addMeAsNew`).
- App user's claim links to their account; web non-user just claims the name (no signup).

## 10. Verification (optional, OCR-assisted)

- Debtor may upload a screenshot of their payment confirmation.
- `splitbill-submit-proof` → store in `split-bill-proofs` → `gemini-proxy` OCR reads **amount + reference**.
- Clean match within tolerance → auto-mark verified/paid. Otherwise → `proof_status = submitted`; creditor confirms manually.
- Creditor confirmation is always the backstop; OCR only removes a tap when it can.

## 11. Security & data protection

- **Architecture-level:** no card data, no custody → out of PCI-DSS and money-transmission scope. Only sensitive data is *payable details the user chooses to share*. (UK sort code + account number is push-only/Direct-Debit-mandated — cannot pull funds — so the threat model is "moderate PII," not card-secret. Still protected as PII under UK GDPR / DPA 2018.)
- **Owner-only writes (RLS):** `payment_handles` row-level security; a user reads/writes only their own rows. No blanket SELECT.
- **Encrypted at rest:** `bank_fields` encrypted (Supabase Vault / pgsodium, or app-layer AES before insert) so a raw DB dump never exposes account numbers in plaintext. Link handles (inherently shareable URLs) get RLS but need not be encrypted.
- **Least-exposure reveal:** a `SECURITY DEFINER` RPC returns a creditor's payable details **only** to an authenticated participant of an open bill (app) or a valid invite-code holder (web), ideally only **after they claim a row** — never a global read.
- **No leakage to logs/analytics:** bank details scrubbed from edge-function logs; never sent to PostHog.
- **TLS in transit** (Supabase default); **GDPR deletion** — details removed on user request or account deletion; consent as lawful basis; covered in privacy policy.

## 12. Error handling / integrity

- App not installed → PayPal.Me/Monzo links open in browser; bank rail always works via copy.
- OCR unreadable/mismatch → never blocks; row sits at `submitted`, creditor confirms.
- False "paid" claims → mitigated by creditor confirmation + optional screenshot evidence; no money at risk since STASH holds nothing.
- "Mark as unpaid" (existing) reopens a row; copy already notes it doesn't reverse a real transfer.

## 13. Build order

1. `payment_handles` table + RLS + encryption + reveal RPC.
2. Settings "How people pay you" + country-aware bank form + inline add at create.
3. `lib/settleRails.ts` + `lib/paymentHandles.ts` + unit tests.
4. `SettleUpSheet` replacing the dead PIS button in `[id].tsx`; wire optimistic "I've paid" + creditor confirm.
5. Ungate create (free) / keep scan Pro; update `proFeatures.ts`.
6. `splitbill-submit-proof` + `split-bill-proofs` bucket + OCR wiring.
7. "Which one are you?" claim screen (app) + public web pay page on `marketing-site` (claim → rails → proof → download CTA).

## 14. Open questions / future

- **Relevance sorting** of methods by bill currency vs debtor country — start with currency tag, refine later.
- **PIS (Approach C):** revisit once STASH has an entity/revenue or an agent-of-a-PISP route; drops into the same sheet + `mark-paid`.
- **Multi-currency settle:** debtor in a different currency pays the local-currency `amount_owed_local` already tracked; confirm FX display copy.
