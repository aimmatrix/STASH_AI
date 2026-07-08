# Split-bill Settle-up — Plan A (Core, app users) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let people settle a split bill by handing off to their existing money app (PayPal.Me/Monzo/Revolut/Wise/Cash App) or a country-aware bank transfer, with optional screenshot-OCR verification, and make basic split free (receipt-scan stays Pro).

**Architecture:** STASH stays a **ledger + launcher** — no money moves through it, no custody, no PSP approval. A new `payment_handles` table (RLS owner-only, bank details AES-GCM encrypted via the existing `_shared/cryptoTokens.ts`) holds each user's payable methods. A `SettleUpSheet` opens from a debtor row, deep-links the right app pre-filled (or copies bank details), and flips the row to *awaiting confirmation* (creditor is source of truth). An optional screenshot is OCR'd via direct Gemini REST (mirroring `validate-avatar`, NOT the Pro-gated proxy); a clean amount+reference match auto-marks paid. The server Pro gate on `splitbill-create` is relaxed so basic split is free; the AI receipt-scan stays Pro via `gemini-proxy`'s `scan_receipt_items` action.

**Tech Stack:** React Native (Expo, RN 0.81 Fabric), Supabase (Postgres + RLS + Deno edge functions + Storage), `@gorhom/bottom-sheet`, `expo-linking`/`expo-web-browser`/`expo-clipboard`/`expo-image-picker`, Gemini 2.5 Flash vision, Jest.

**Plan B (separate doc):** the public `marketing-site/pay.html` web flow for non-app users + its `verify_jwt=false` edge functions. Not in this plan; Plan A ships the full loop for app users.

---

## Conventions & ground truth (read once before starting)

- **Repo root:** `/Users/ammad/Downloads/Projects/STASH_AI-main`. Run all commands from there (jest ignores `.claude/worktrees/`).
- **Pressable import rule:** always `import { Pressable } from '<rel>/components/Pressable'`, never from `react-native` (Fabric paint fix).
- **Fabric CTA fill:** a `Pressable`'s own `backgroundColor` does not paint on iOS Fabric — put the fill on an **inner `<View>`**.
- **gorhom sheet:** use plain `<BottomSheet>` (NOT `<BottomSheetModal>`); `[id].tsx` mounts no `BottomSheetModalProvider`. A `GestureHandlerRootView` is already at the app root.
- **NOT NULL participant columns:** any `split_bill_participants` write MUST keep `amount_owed_local`/`currency_code`/`fx_rate_locked` populated (existing NOT NULL, no default). The writes in this plan only touch `settle_rail`/`payment_reference`/`proof_*`/`status`/`amount_paid*`/`paid_at`, so they're safe.
- **`payment_method` CHECK is `('pis','cash')`** today — relaxed in Task 1. Until then, never write `'paypal'` to `payment_method`; the real rail lives in the new `settle_rail` column, and `payment_method` stays `'cash'`.
- **Gemini gotcha:** `gemini-2.5-flash` needs `thinkingConfig:{thinkingBudget:0}` or it returns `MAX_TOKENS` + empty text.
- **No PII in logs/analytics:** never `console.log` bank fields, ciphertext, OCR amount/reference, or forward them to PostHog.
- **Encryption secret:** edge functions use the existing `TRUELAYER_TOKEN_ENC_KEY` via `_shared/cryptoTokens.ts` (`encryptToken`/`decryptToken`). Already deployed.
- **Migrations:** new files in `supabase/migrations/`, applied via the Supabase MCP `apply_migration` (project `inilmwnucqhxdnznlidt`) OR `supabase db push`. Pull live `\d split_bill_participants` first if the DB looks drifted.
- **Edge deploy:** via Supabase MCP `deploy_edge_function` or `supabase functions deploy <name>`. There is **no Deno test harness** — verify edge fns on the simulator; lock their pure logic in `lib/settleRails.ts` jest tests.
- **Deploy order (entitlement rule):** deploy the relaxed `splitbill-create` and the new settle edge fns **before/with** the client binary, never after.

### Canonical settleRails contract (resolves R2↔R5 inconsistency — implementation and tests MUST match these exact strings)

`formatAmountForUrl`: whole numbers render with no decimals (`15`), non-whole to 2dp (`42.50`); `0`/`NaN`/negative → `''` (omit the amount segment).

| function | input | output |
|---|---|---|
| `paypalMeUrl('alexcarter', 42.5)` | | `https://www.paypal.me/alexcarter/42.50` |
| `paypalMeUrl('alexcarter', 0)` | | `https://www.paypal.me/alexcarter` |
| `monzoMeUrl('alexcarter', 12.34, 'STASH-7F3K')` | | `https://monzo.me/alexcarter?amount=12.34&description=STASH-7F3K` |
| `monzoMeUrl('alexcarter', 0, 'STASH-7F3K')` | | `https://monzo.me/alexcarter` |
| `revolutUrl('alexcarter')` | | `https://revolut.me/alexcarter` |
| `wiseUrl('alexcarter')` | | `https://wise.com/pay/me/alexcarter` |
| `cashAppUrl('alexcarter', 15)` | | `https://cash.app/$alexcarter/15` |

`paymentReference(billId, participantId)` → `STASH-XXXX`, deterministic, 4 chars from alphabet `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (no `0`/`O`/`1`/`I`/`L`), uppercase. `validateBankFields(iso, values)` returns a `Partial<Record<BankFieldKey,string>>` errors map (empty object = valid).

---

## Task 1: Database migrations (payment_handles, participant settle fields, proofs bucket, reveal RPC)

**Files:**
- Create: `supabase/migrations/20260630000001_payment_handles.sql`
- Create: `supabase/migrations/20260630000002_split_participant_settle_fields.sql`
- Create: `supabase/migrations/20260630000003_split_bill_proofs_bucket.sql`
- Create: `supabase/migrations/20260630000004_get_bill_payment_methods.sql`

> Mirrors: `20260510000000_bank_connections.sql` (RLS + column REVOKE + `set_updated_at_timestamp()` trigger), `20260621000002_self_claim_split.sql` (`get_split_bill_items` reveal RPC), `20260518000000_split_bills_rls_recursion_fix.sql` (`_split_bill_is_creator`/`_split_bill_has_participant` helpers), `20260604000000_goal_chat_attachments.sql` (private bucket policies). Verified live: `pgcrypto` + `supabase_vault` installed; `payment_method` CHECK = `('pis','cash')`; `payment_reference` already exists; `split-bill-proofs` bucket absent.

- [ ] **Step 1: Create `payment_handles` migration**

Create `supabase/migrations/20260630000001_payment_handles.sql`:

```sql
-- payment_handles: settle-up payable methods, one-to-many per user.
-- Link apps (paypal/monzo/revolut/wise/cashapp) store a shareable handle string.
-- Bank rows store country-specific payable details as AES-GCM ciphertext in
-- bank_fields (encrypted by edge fns via _shared/cryptoTokens.ts). bank_accounts
-- only holds masked last4/last2 and CANNOT supply payable details.
CREATE TABLE IF NOT EXISTS payment_handles (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    kind          TEXT NOT NULL
                  CHECK (kind IN ('paypal','monzo','revolut','wise','cashapp','bank')),
    label         TEXT,
    handle        TEXT,                       -- link apps; NULL for bank
    bank_country  TEXT,                       -- ISO alpha-2, bank only
    bank_fields   TEXT,                       -- AES-GCM ciphertext (base64), bank only
    currency_code TEXT,                       -- optional relevance tag
    is_default    BOOLEAN NOT NULL DEFAULT FALSE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT payment_handles_shape_check CHECK (
        (kind = 'bank'
            AND bank_country IS NOT NULL
            AND bank_fields  IS NOT NULL
            AND handle       IS NULL)
        OR
        (kind <> 'bank'
            AND handle       IS NOT NULL
            AND bank_country IS NULL
            AND bank_fields  IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_payment_handles_user ON payment_handles (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_handles_one_default
    ON payment_handles (user_id) WHERE is_default = TRUE;

COMMENT ON COLUMN payment_handles.bank_fields IS
    'AES-GCM ciphertext (base64) of the country-specific bank-field JSON. Decrypt ONLY in edge functions via _shared/cryptoTokens.ts; never selected by clients.';

ALTER TABLE payment_handles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "payment_handles_owner_select" ON payment_handles;
CREATE POLICY "payment_handles_owner_select" ON payment_handles
    FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "payment_handles_owner_insert" ON payment_handles;
CREATE POLICY "payment_handles_owner_insert" ON payment_handles
    FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "payment_handles_owner_update" ON payment_handles;
CREATE POLICY "payment_handles_owner_update" ON payment_handles
    FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "payment_handles_owner_delete" ON payment_handles;
CREATE POLICY "payment_handles_owner_delete" ON payment_handles
    FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Defence-in-depth: clients NEVER read the ciphertext directly. Owner edit
-- re-enters bank details (lowest exposure); debtor reveal goes through the
-- SECURITY DEFINER RPC + edge-fn decrypt.
REVOKE SELECT (bank_fields) ON payment_handles FROM authenticated, anon;

DROP TRIGGER IF EXISTS trg_payment_handles_updated_at ON payment_handles;
CREATE TRIGGER trg_payment_handles_updated_at
    BEFORE UPDATE ON payment_handles
    FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();
```

- [ ] **Step 2: Create participant settle-fields migration**

Create `supabase/migrations/20260630000002_split_participant_settle_fields.sql`:

```sql
-- Settle-up fields on each debtor row + widen payment_method for the new rails.
-- Additive: settle_rail/proof_url/proof_status default to NULL/'none'. The
-- amount_owed_local NOT NULL / currency columns are untouched (no 23502 risk).
-- payment_reference ALREADY EXISTS (was the dormant TrueLayer payment_id) — only
-- re-purposed here as the OCR/human match ref; no new column.
ALTER TABLE public.split_bill_participants
    ADD COLUMN IF NOT EXISTS settle_rail TEXT
        CHECK (settle_rail IS NULL OR settle_rail IN
            ('paypal','monzo','revolut','wise','cashapp','bank','cash')),
    ADD COLUMN IF NOT EXISTS proof_url TEXT,
    ADD COLUMN IF NOT EXISTS proof_status TEXT NOT NULL DEFAULT 'none'
        CHECK (proof_status IN ('none','submitted','verified','rejected'));

-- Widen the auto-named payment_method CHECK (was ('pis','cash') only).
ALTER TABLE public.split_bill_participants
    DROP CONSTRAINT IF EXISTS split_bill_participants_payment_method_check;
ALTER TABLE public.split_bill_participants
    ADD CONSTRAINT split_bill_participants_payment_method_check
    CHECK (payment_method IS NULL OR payment_method IN
        ('pis','cash','paypal','monzo','revolut','wise','cashapp','bank'));

COMMENT ON COLUMN public.split_bill_participants.settle_rail IS
    'Rail the debtor used to settle (payment_handles.kind | cash). NULL until chosen.';
COMMENT ON COLUMN public.split_bill_participants.payment_reference IS
    'Short unique settle reference (STASH-XXXX) shown to the payer and matched by OCR.';
```

- [ ] **Step 3: Create proofs bucket migration**

Create `supabase/migrations/20260630000003_split_bill_proofs_bucket.sql`:

```sql
-- Private bucket for optional payment-screenshot proofs. Object path:
-- <split_bill_id>/<participant_id>/<key>.<ext> → first segment is the bill id.
-- Read = bill creator OR a participant of the bill (via the anti-recursion
-- SECURITY DEFINER helpers). Writes mostly via the service-role edge fn.
INSERT INTO storage.buckets (id, name, public)
VALUES ('split-bill-proofs', 'split-bill-proofs', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "split_bill_proofs_select" ON storage.objects;
CREATE POLICY "split_bill_proofs_select" ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id = 'split-bill-proofs'
        AND (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
        AND (
            public._split_bill_is_creator(((storage.foldername(name))[1])::uuid)
            OR public._split_bill_has_participant(((storage.foldername(name))[1])::uuid)
        )
    );

DROP POLICY IF EXISTS "split_bill_proofs_insert" ON storage.objects;
CREATE POLICY "split_bill_proofs_insert" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'split-bill-proofs'
        AND owner = auth.uid()
        AND (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
        AND public._split_bill_has_participant(((storage.foldername(name))[1])::uuid)
    );

DROP POLICY IF EXISTS "split_bill_proofs_delete" ON storage.objects;
CREATE POLICY "split_bill_proofs_delete" ON storage.objects
    FOR DELETE TO authenticated
    USING (bucket_id = 'split-bill-proofs' AND owner = auth.uid());
```

- [ ] **Step 4: Create reveal RPC migration**

Create `supabase/migrations/20260630000004_get_bill_payment_methods.sql`:

```sql
-- Reveal the creditor's payable methods to a debtor on an OPEN bill, gated like
-- get_split_bill_items (invite code is the access token). Returns bank_fields AS
-- CIPHERTEXT; the edge fn decrypts. Two callers: an authenticated participant/
-- creator (app), or a code-holder who has claimed a slot (web, Plan B).
CREATE OR REPLACE FUNCTION public.get_bill_payment_methods(
    p_code           text,
    p_participant_id uuid DEFAULT NULL
)
RETURNS TABLE (
    id uuid, kind text, label text, handle text,
    bank_country text, bank_fields text, currency_code text, is_default boolean
)
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public
AS $$
DECLARE
    v_bill_id    uuid;
    v_creator_id uuid;
    v_authorised boolean := false;
BEGIN
    SELECT b.id, b.creator_id INTO v_bill_id, v_creator_id
      FROM public.split_bills b
     WHERE b.invite_code = upper(p_code) AND b.status = 'open'
     LIMIT 1;
    IF v_bill_id IS NULL THEN RETURN; END IF;

    IF auth.uid() IS NOT NULL THEN
        IF auth.uid() = v_creator_id THEN
            v_authorised := true;
        ELSIF EXISTS (SELECT 1 FROM public.split_bill_participants p
                       WHERE p.split_bill_id = v_bill_id AND p.user_id = auth.uid()) THEN
            v_authorised := true;
        END IF;
    END IF;

    IF NOT v_authorised AND p_participant_id IS NOT NULL THEN
        -- Reveal only for a CLAIMED (accepted) or paid slot — a merely invited/
        -- pending row (even one linked to a user_id) must not leak the creditor's
        -- details. Authenticated participants are covered by branch (A) regardless.
        IF EXISTS (SELECT 1 FROM public.split_bill_participants p
                    WHERE p.id = p_participant_id AND p.split_bill_id = v_bill_id
                      AND p.status IN ('accepted', 'paid')) THEN
            v_authorised := true;
        END IF;
    END IF;

    IF NOT v_authorised THEN RETURN; END IF;

    RETURN QUERY
    SELECT h.id, h.kind, h.label, h.handle, h.bank_country,
           h.bank_fields, h.currency_code, h.is_default
      FROM public.payment_handles h
      JOIN public.split_bills b ON b.id = v_bill_id
     WHERE h.user_id = v_creator_id
     ORDER BY h.is_default DESC,
              (h.currency_code IS NOT DISTINCT FROM b.currency) DESC,
              h.created_at ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_bill_payment_methods(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_bill_payment_methods(text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_bill_payment_methods(text, uuid) TO service_role;
```

- [ ] **Step 5: Apply the migrations**

Run (or use the Supabase MCP `apply_migration` per file, in order 1→4):

```bash
supabase db push
```
Expected: 4 migrations applied, no errors.

- [ ] **Step 6: Verify schema**

Run:
```bash
supabase db execute "select column_name from information_schema.columns where table_name='split_bill_participants' and column_name in ('settle_rail','proof_url','proof_status');"
```
Expected: 3 rows (`settle_rail`, `proof_url`, `proof_status`). Also confirm `payment_handles` exists and `get_bill_payment_methods` is present.

- [ ] **Step 7: Commit**

```bash
git add supabase/migrations/20260630000001_payment_handles.sql supabase/migrations/20260630000002_split_participant_settle_fields.sql supabase/migrations/20260630000003_split_bill_proofs_bucket.sql supabase/migrations/20260630000004_get_bill_payment_methods.sql
git commit -m "feat(splitbill): settle-up schema — payment_handles, participant fields, proofs bucket, reveal RPC"
```

---

## Task 2: `lib/settleRails.ts` (pure deep-link builders + reference + bank validators) — TDD

**Files:**
- Create: `lib/settleRails.ts`
- Test: `__tests__/settleRails.test.ts`

> Pure module, zero deps → no mocks (mirror `__tests__/splitMath.test.ts`). New tests MUST live in `__tests__/` ending `.test.ts`.

- [ ] **Step 1: Write the failing test**

Create `__tests__/settleRails.test.ts`:

```ts
import {
    paypalMeUrl, monzoMeUrl, revolutUrl, wiseUrl, cashAppUrl,
    paymentReference, validateBankFields,
} from '../lib/settleRails';

describe('link builders', () => {
    it('paypalMeUrl: amount as path segment, 2dp for non-whole', () => {
        expect(paypalMeUrl('alexcarter', 42.5)).toBe('https://www.paypal.me/alexcarter/42.50');
    });
    it('paypalMeUrl: whole amount has no decimals; strips leading @', () => {
        expect(paypalMeUrl('@alexcarter', 10)).toBe('https://www.paypal.me/alexcarter/10');
    });
    it('paypalMeUrl: zero/NaN omits the amount', () => {
        expect(paypalMeUrl('alexcarter', 0)).toBe('https://www.paypal.me/alexcarter');
        expect(paypalMeUrl('alexcarter', NaN)).toBe('https://www.paypal.me/alexcarter');
    });
    it('monzoMeUrl: carries amount + description(ref)', () => {
        expect(monzoMeUrl('alexcarter', 12.34, 'STASH-7F3K'))
            .toBe('https://monzo.me/alexcarter?amount=12.34&description=STASH-7F3K');
    });
    it('monzoMeUrl: zero amount → bare handle', () => {
        expect(monzoMeUrl('alexcarter', 0, 'STASH-7F3K')).toBe('https://monzo.me/alexcarter');
    });
    it('revolutUrl / wiseUrl: handle only', () => {
        expect(revolutUrl('alexcarter')).toBe('https://revolut.me/alexcarter');
        expect(wiseUrl('alexcarter')).toBe('https://wise.com/pay/me/alexcarter');
    });
    it('cashAppUrl: $cashtag + whole amount; strips leading $', () => {
        expect(cashAppUrl('$alexcarter', 15)).toBe('https://cash.app/$alexcarter/15');
    });
});

describe('paymentReference', () => {
    it('is STASH-prefixed, uppercase, short, no ambiguous chars', () => {
        const ref = paymentReference('bill-1234', 'participant-9876');
        expect(ref).toMatch(/^STASH-[A-Z0-9]{4}$/);
        expect(ref).toBe(ref.toUpperCase());
        expect(ref.replace('STASH-', '')).not.toMatch(/[01OIL]/);
    });
    it('is deterministic per (billId, participantId) and differs across participants', () => {
        expect(paymentReference('b1', 'pA')).toBe(paymentReference('b1', 'pA'));
        expect(paymentReference('b1', 'pA')).not.toBe(paymentReference('b1', 'pB'));
    });
});

describe('validateBankFields (errors-map shape)', () => {
    it('UK valid → empty errors', () => {
        expect(validateBankFields('GB', {
            account_name: 'Alex Carter', sort_code: '040004', account_number: '12345678',
        })).toEqual({});
    });
    it('UK missing fields → keyed errors', () => {
        const res = validateBankFields('GB', { account_name: 'Alex' });
        expect(res).toHaveProperty('sort_code');
        expect(res).toHaveProperty('account_number');
    });
    it('NG requires bank_name + 10-digit NUBAN', () => {
        expect(validateBankFields('NG', {
            account_name: 'Alex', bank_name: 'GTBank', account_number: '0123456789',
        })).toEqual({});
        expect(Object.keys(validateBankFields('NG', { account_name: 'Alex' })).length).toBeGreaterThan(0);
    });
    it('US requires 9-digit routing', () => {
        expect(validateBankFields('US', {
            account_name: 'Alex', routing_number: '021000021', account_number: '12345678',
        })).toEqual({});
        expect(validateBankFields('US', {
            account_name: 'Alex', routing_number: '123', account_number: '12345678',
        })).toHaveProperty('routing_number');
    });
    it('IBAN-zone requires a checksum-valid IBAN', () => {
        expect(validateBankFields('ES', { account_name: 'Alex', iban: 'ES9121000418450200051332' })).toEqual({});
        expect(validateBankFields('ES', { account_name: 'Alex', iban: 'NOPE' })).toHaveProperty('iban');
    });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx jest settleRails`
Expected: FAIL — `Cannot find module '../lib/settleRails'`.

- [ ] **Step 3: Implement `lib/settleRails.ts`**

Create `lib/settleRails.ts` (the canonical contract; the SettleUpSheet uses `railUrl`/`RAIL_CAPABILITIES`/`bankFieldsForCountry`):

```ts
// lib/settleRails.ts
// Pure, dependency-free deep-link builders + payment-reference generator +
// country-aware bank-field templates/validators for split-bill settle-up.
// STASH is a launcher, not a custodian — these build the URL that opens the
// payer's money app pre-filled as far as each scheme allows. No IO; fully unit-testable.

export type SettleRail = 'paypal' | 'monzo' | 'revolut' | 'wise' | 'cashapp' | 'bank';

export interface RailUrlCapability { carriesAmount: boolean; carriesReference: boolean; }

export const RAIL_CAPABILITIES: Record<Exclude<SettleRail, 'bank'>, RailUrlCapability> = {
    paypal:  { carriesAmount: true,  carriesReference: false },
    monzo:   { carriesAmount: true,  carriesReference: true },
    revolut: { carriesAmount: false, carriesReference: false },
    wise:    { carriesAmount: false, carriesReference: false },
    cashapp: { carriesAmount: true,  carriesReference: false },
};

function cleanHandle(raw: string): string {
    let h = (raw ?? '').trim();
    if (h.includes('/')) {
        const parts = h.split('/').filter(Boolean);
        h = parts[parts.length - 1] ?? h;
    }
    return h.replace(/^[@$]+/, '').trim();
}

function formatAmountForUrl(amount: number): string {
    if (!Number.isFinite(amount) || amount <= 0) return '';
    const fixed = Math.round(amount * 100) / 100;
    return Number.isInteger(fixed) ? String(fixed) : fixed.toFixed(2);
}

export function paypalMeUrl(handle: string, amount: number, _ref?: string): string {
    const h = cleanHandle(handle);
    if (!h) return '';
    const amt = formatAmountForUrl(amount);
    return amt ? `https://www.paypal.me/${h}/${amt}` : `https://www.paypal.me/${h}`;
}

export function monzoMeUrl(handle: string, amount: number, ref?: string): string {
    const h = cleanHandle(handle);
    if (!h) return '';
    const amt = formatAmountForUrl(amount);
    if (!amt) return `https://monzo.me/${h}`;
    const params = new URLSearchParams();
    params.set('amount', amt);
    if (ref) params.set('description', ref);
    return `https://monzo.me/${h}?${params.toString()}`;
}

export function revolutUrl(handle: string, _amount?: number, _ref?: string): string {
    const h = cleanHandle(handle);
    return h ? `https://revolut.me/${h}` : '';
}

export function wiseUrl(handle: string, _amount?: number, _ref?: string): string {
    const h = cleanHandle(handle);
    return h ? `https://wise.com/pay/me/${h}` : '';
}

export function cashAppUrl(handle: string, amount: number, _ref?: string): string {
    const h = cleanHandle(handle);
    if (!h) return '';
    const amt = formatAmountForUrl(amount);
    return amt ? `https://cash.app/$${h}/${amt}` : `https://cash.app/$${h}`;
}

export function railUrl(rail: Exclude<SettleRail, 'bank'>, handle: string, amount: number, ref?: string): string {
    switch (rail) {
        case 'paypal':  return paypalMeUrl(handle, amount, ref);
        case 'monzo':   return monzoMeUrl(handle, amount, ref);
        case 'revolut': return revolutUrl(handle, amount, ref);
        case 'wise':    return wiseUrl(handle, amount, ref);
        case 'cashapp': return cashAppUrl(handle, amount, ref);
    }
}

const REF_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I/L/O/0/1

export function paymentReference(billId: string, participantId: string): string {
    const seed = `${billId}:${participantId}`;
    let hash = 0x811c9dc5;
    for (let i = 0; i < seed.length; i++) {
        hash ^= seed.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    let code = '';
    let n = hash >>> 0;
    for (let i = 0; i < 4; i++) {
        code += REF_ALPHABET[n % REF_ALPHABET.length];
        n = Math.floor(n / REF_ALPHABET.length);
        if (n === 0) n = (hash >>> ((i + 1) * 3)) >>> 0;
    }
    return `STASH-${code}`;
}

// ── Country-aware bank-transfer field templates + validators ──────────────────
export type BankFieldKey =
    | 'account_name' | 'sort_code' | 'account_number'
    | 'bank_name' | 'routing_number' | 'iban' | 'bic';

export interface BankFieldSpec {
    key: BankFieldKey;
    label: string;
    placeholder: string;
    keyboardType: 'default' | 'number-pad';
    validate: (value: string) => string | null;
}

const required = (label: string) => (v: string): string | null =>
    v.trim().length === 0 ? `${label} is required` : null;
const digitsExactly = (label: string, len: number) => (v: string): string | null => {
    const d = v.replace(/\s/g, '');
    if (d.length === 0) return `${label} is required`;
    return /^\d+$/.test(d) && d.length === len ? null : `${label} must be ${len} digits`;
};
const digitsRange = (label: string, min: number, max: number) => (v: string): string | null => {
    const d = v.replace(/\s/g, '');
    if (d.length === 0) return `${label} is required`;
    return /^\d+$/.test(d) && d.length >= min && d.length <= max ? null : `${label} must be ${min}-${max} digits`;
};
const validateIban = (v: string): string | null => {
    const s = v.replace(/\s/g, '').toUpperCase();
    if (s.length === 0) return 'IBAN is required';
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return 'Enter a valid IBAN';
    const rearranged = s.slice(4) + s.slice(0, 4);
    const expanded = rearranged.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
    let rem = 0;
    for (const ch of expanded) rem = (rem * 10 + Number(ch)) % 97;
    return rem === 1 ? null : 'IBAN checksum failed';
};

const f = {
    accountName: (): BankFieldSpec => ({ key: 'account_name', label: 'Account name', placeholder: 'e.g. Alex Carter', keyboardType: 'default', validate: required('Account name') }),
    sortCode: (): BankFieldSpec => ({ key: 'sort_code', label: 'Sort code', placeholder: '12-34-56', keyboardType: 'number-pad', validate: digitsExactly('Sort code', 6) }),
    accountNumberUK: (): BankFieldSpec => ({ key: 'account_number', label: 'Account number', placeholder: '12345678', keyboardType: 'number-pad', validate: digitsExactly('Account number', 8) }),
    bankName: (): BankFieldSpec => ({ key: 'bank_name', label: 'Bank name', placeholder: 'e.g. GTBank', keyboardType: 'default', validate: required('Bank name') }),
    nuban: (): BankFieldSpec => ({ key: 'account_number', label: 'Account number (NUBAN)', placeholder: '0123456789', keyboardType: 'number-pad', validate: digitsExactly('Account number', 10) }),
    routing: (): BankFieldSpec => ({ key: 'routing_number', label: 'Routing number (ABA)', placeholder: '021000021', keyboardType: 'number-pad', validate: digitsExactly('Routing number', 9) }),
    accountNumberUS: (): BankFieldSpec => ({ key: 'account_number', label: 'Account number', placeholder: '000123456789', keyboardType: 'number-pad', validate: digitsRange('Account number', 4, 17) }),
    iban: (): BankFieldSpec => ({ key: 'iban', label: 'IBAN', placeholder: 'GB29 NWBK 6016 1331 9268 19', keyboardType: 'default', validate: validateIban }),
    bic: (): BankFieldSpec => ({ key: 'bic', label: 'BIC (optional)', placeholder: 'NWBKGB2L', keyboardType: 'default',
        validate: (v: string) => v.trim().length === 0 ? null
            : /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(v.replace(/\s/g, '').toUpperCase()) ? null : 'Enter a valid BIC' }),
};

export function bankFieldsForCountry(isoCode: string | null | undefined): BankFieldSpec[] {
    switch ((isoCode ?? '').toUpperCase()) {
        case 'GB': return [f.accountName(), f.sortCode(), f.accountNumberUK()];
        case 'NG': return [f.accountName(), f.bankName(), f.nuban()];
        case 'US': return [f.accountName(), f.routing(), f.accountNumberUS()];
        default:   return [f.accountName(), f.iban(), f.bic()];
    }
}

export function validateBankFields(
    isoCode: string | null | undefined,
    values: Partial<Record<BankFieldKey, string>>,
): Partial<Record<BankFieldKey, string>> {
    const errors: Partial<Record<BankFieldKey, string>> = {};
    for (const spec of bankFieldsForCountry(isoCode)) {
        const err = spec.validate(values[spec.key] ?? '');
        if (err) errors[spec.key] = err;
    }
    return errors;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx jest settleRails`
Expected: PASS (all describe blocks green).

- [ ] **Step 5: Commit**

```bash
git add lib/settleRails.ts __tests__/settleRails.test.ts
git commit -m "feat(splitbill): settleRails pure deep-link builders + bank validators (TDD)"
```

---

## Task 3: Settle-up edge functions (save handle, reveal methods)

**Files:**
- Create: `supabase/functions/splitbill-save-handle/index.ts`
- Create: `supabase/functions/splitbill-reveal-methods/index.ts`

> Mirror `splitbill-mark-paid` CORS/auth boilerplate. Reuse `_shared/cryptoTokens.ts` (`encryptToken`/`decryptToken`) and `_shared/auth.ts` (`requireAuthenticatedUser`/`AuthError`/`authErrorResponse`). Bank `bank_fields` is encrypted on save and decrypted on reveal — Postgres never sees plaintext; clients never see ciphertext.

- [ ] **Step 1: Create `splitbill-save-handle`**

Create `supabase/functions/splitbill-save-handle/index.ts`:

```ts
// Saves/updates one of the caller's payment_handles. Bank rows are AES-GCM
// encrypted (bank_fields) before insert. Clears any prior default when isDefault.
// Body: { id?, kind, label?, handle?, bankCountry?, bankFields?, currencyCode?, isDefault? }
import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';
import { encryptToken } from '../_shared/cryptoTokens.ts';

const ALLOWED_ORIGINS = ['https://stashai.app', 'https://www.stashai.app', 'http://localhost:8081', 'http://localhost:19006'];
function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return { 'Access-Control-Allow-Origin': allowedOrigin, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
}
const LINK_KINDS = new Set(['paypal', 'monzo', 'revolut', 'wise', 'cashapp']);

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    try {
        const ctx = await requireAuthenticatedUser(req);
        const body = await req.json();
        const kind = String(body.kind ?? '');
        const isDefault = !!body.isDefault;
        if (kind !== 'bank' && !LINK_KINDS.has(kind)) throw new AuthError(400, 'invalid kind');

        let row: Record<string, unknown>;
        if (kind === 'bank') {
            const bankCountry = String(body.bankCountry ?? '').toUpperCase();
            if (!bankCountry) throw new AuthError(400, 'bankCountry required');
            if (!body.bankFields || typeof body.bankFields !== 'object') throw new AuthError(400, 'bankFields required');
            const cipher = await encryptToken(JSON.stringify(body.bankFields));
            row = { user_id: ctx.user.id, kind: 'bank', label: body.label ?? null, handle: null,
                    bank_country: bankCountry, bank_fields: cipher, currency_code: body.currencyCode ?? null, is_default: isDefault };
        } else {
            const handle = String(body.handle ?? '').trim();
            if (!handle) throw new AuthError(400, 'handle required');
            row = { user_id: ctx.user.id, kind, label: body.label ?? null, handle,
                    bank_country: null, bank_fields: null, currency_code: body.currencyCode ?? null, is_default: isDefault };
        }

        if (isDefault) {
            await ctx.serviceClient.from('payment_handles')
                .update({ is_default: false }).eq('user_id', ctx.user.id).eq('is_default', true);
        }

        let savedId = body.id ?? null;
        if (body.id) {
            // Only the owner's own row (defence-in-depth: scope by user_id).
            const { error } = await ctx.serviceClient.from('payment_handles')
                .update(row).eq('id', body.id).eq('user_id', ctx.user.id);
            if (error) throw new AuthError(500, `update failed: ${error.message}`);
        } else {
            const { data, error } = await ctx.serviceClient.from('payment_handles').insert(row).select('id').single();
            if (error) throw new AuthError(500, `insert failed: ${error.message}`);
            savedId = data.id;
        }
        // NOTE: never log bank_fields / cipher.
        return new Response(JSON.stringify({ ok: true, id: savedId }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        console.error('[splitbill-save-handle] error:', err instanceof Error ? err.message : 'unknown');
        return new Response(JSON.stringify({ error: 'Internal error' }), { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } });
    }
});
```

- [ ] **Step 2: Create `splitbill-reveal-methods`**

Create `supabase/functions/splitbill-reveal-methods/index.ts`:

```ts
// Returns the bill creditor's payable methods to a debtor (decrypted), via the
// gated get_bill_payment_methods RPC. Body: { code: string, participantId?: string }
// Returns: { methods: Array<{ id, kind, label, handle, bankCountry, bankFields, currencyCode, isDefault }> }
import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';
import { decryptToken } from '../_shared/cryptoTokens.ts';

const ALLOWED_ORIGINS = ['https://stashai.app', 'https://www.stashai.app', 'http://localhost:8081', 'http://localhost:19006'];
function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return { 'Access-Control-Allow-Origin': allowedOrigin, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    try {
        const ctx = await requireAuthenticatedUser(req);
        const { code, participantId } = await req.json();
        if (!code || typeof code !== 'string') throw new AuthError(400, 'code required');

        // RPC runs SECURITY DEFINER and gates on the caller being a participant/
        // creator of the OPEN bill behind `code` (auth.uid() is forwarded by the
        // user client). Use the USER client so auth.uid() is set inside the RPC.
        const { data: rows, error } = await ctx.userClient.rpc('get_bill_payment_methods', {
            p_code: code, p_participant_id: participantId ?? null,
        });
        if (error) throw new AuthError(500, `reveal failed: ${error.message}`);

        const methods = await Promise.all((rows ?? []).map(async (m: any) => {
            let bankFields: unknown = null;
            if (m.kind === 'bank' && m.bank_fields) {
                try { bankFields = JSON.parse(await decryptToken(m.bank_fields)); } catch { bankFields = null; }
            }
            return { id: m.id, kind: m.kind, label: m.label, handle: m.handle,
                     bankCountry: m.bank_country, bankFields, currencyCode: m.currency_code, isDefault: m.is_default };
        }));
        // NOTE: never log decrypted bankFields.
        return new Response(JSON.stringify({ methods }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        console.error('[splitbill-reveal-methods] error:', err instanceof Error ? err.message : 'unknown');
        return new Response(JSON.stringify({ error: 'Internal error' }), { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } });
    }
});
```

> **Verify `_shared/cryptoTokens.ts` exports** `encryptToken(plaintext): Promise<string>` and `decryptToken(b64): Promise<string>`. If the names differ, read the file and adjust the imports (the consumer pattern lives in `supabase/functions/truelayer-callback/index.ts`). Confirm `ctx.userClient` exists on the `requireAuthenticatedUser` return (read `_shared/auth.ts:29-52`); if it's named differently, use that handle so `auth.uid()` is populated inside the RPC.

- [ ] **Step 3: Deploy both functions**

```bash
supabase functions deploy splitbill-save-handle
supabase functions deploy splitbill-reveal-methods
```
Expected: both deploy successfully.

- [ ] **Step 4: Commit**

```bash
git add supabase/functions/splitbill-save-handle/index.ts supabase/functions/splitbill-reveal-methods/index.ts
git commit -m "feat(splitbill): save-handle (encrypt) + reveal-methods (decrypt) edge fns"
```

---

## Task 4: `lib/paymentHandles.ts` client wrapper

**Files:**
- Create: `lib/paymentHandles.ts`

> Reuses `invoke()` from `lib/splitBill.ts` for the edge fns; direct RLS-protected reads/deletes for list/delete. Owner list does NOT read `bank_fields` (column REVOKE'd + lowest-exposure: re-enter bank details on edit).

- [ ] **Step 1: Implement `lib/paymentHandles.ts`**

Create `lib/paymentHandles.ts`:

```ts
// lib/paymentHandles.ts
// Client CRUD for the caller's saved payment_handles + the debtor-side reveal of
// a creditor's methods. Bank details are encrypted server-side; the owner list
// never returns ciphertext (re-enter on edit). Reveal returns decrypted methods.
import { supabase } from './supabase';
import { invoke } from './splitBill';
import type { SettleRail, BankFieldKey } from './settleRails';

export interface PaymentHandle {
    id: string;
    kind: SettleRail;
    label: string | null;
    handle: string | null;
    bank_country: string | null;
    currency_code: string | null;
    is_default: boolean;
    created_at: string;
}

export interface RevealedMethod {
    id: string;
    kind: SettleRail;
    label: string;
    handle: string | null;
    bankCountry: string | null;
    bankFields: Partial<Record<BankFieldKey, string>> | null;
    currencyCode: string | null;
    isDefault: boolean;
}

/** Owner's saved methods (no bank_fields — column REVOKE'd; re-enter on edit). */
export async function listPaymentHandles(): Promise<PaymentHandle[]> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];
    const { data, error } = await supabase
        .from('payment_handles')
        .select('id, kind, label, handle, bank_country, currency_code, is_default, created_at')
        .eq('user_id', user.id)
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: true });
    if (error) throw error;
    return (data ?? []) as PaymentHandle[];
}

export async function upsertPaymentHandle(input: {
    id?: string;
    kind: SettleRail;
    label: string | null;
    handle: string | null;
    bankCountry: string | null;
    bankFields: Partial<Record<BankFieldKey, string>> | null;
    currencyCode: string | null;
    isDefault?: boolean;
}): Promise<{ id: string }> {
    return invoke('splitbill-save-handle', input);
}

export async function deletePaymentHandle(id: string): Promise<void> {
    const { error } = await supabase.from('payment_handles').delete().eq('id', id);
    if (error) throw error;
}

/** Debtor-side: reveal the bill creditor's decrypted payable methods. */
export async function fetchCreditorMethods(
    _creditorUserId: string,
    inviteCode: string,
    participantId?: string,
): Promise<RevealedMethod[]> {
    const res = await invoke<{ methods: RevealedMethod[] }>('splitbill-reveal-methods', {
        code: inviteCode, participantId: participantId ?? null,
    });
    return res.methods ?? [];
}
```

> `invoke` is exported from `lib/splitBill.ts:147`. If TS complains it's not exported, add `export` to its declaration (it already is per research). `fetchCreditorMethods` keeps `creditorUserId` in the signature for call-site clarity though the RPC derives the creditor from the code.

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no new errors from `lib/paymentHandles.ts`.

- [ ] **Step 3: Commit**

```bash
git add lib/paymentHandles.ts
git commit -m "feat(splitbill): paymentHandles client CRUD + creditor-method reveal"
```

---

## Task 5: "How people pay you" Settings screen + profile row

**Files:**
- Create: `app/payment-methods.tsx`
- Modify: `app/(tabs)/profile.tsx` (insert a row in the MONEYTOOLS `CollapsibleCard`, after the Split Bills row ~line 1734)

> Pushed route → needs its OWN back button (recurring gotcha). Uses `constants/Currencies.ts` `COUNTRIES`/`countryByValue` and the `settleRails` validators. Form mirrors `EditDebtModal` patterns; Pressable from the wrapper.

- [ ] **Step 1: Create `app/payment-methods.tsx`**

Create `app/payment-methods.tsx` with the full editor (link kinds + country-aware bank form, add/edit/delete, default country from `profiles.region`). Use this content:

```tsx
// app/payment-methods.tsx — "How people pay you" manager (pushed route).
import { Stack, useRouter } from 'expo-router';
import { ArrowLeft, Banknote, Link2, Plus, Trash2 } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { TextInput } from '../components/TextInput';
import { supabase } from '../lib/supabase';
import { countryByValue, COUNTRIES } from '../constants/Currencies';
import { bankFieldsForCountry, validateBankFields, type SettleRail, type BankFieldKey } from '../lib/settleRails';
import { listPaymentHandles, upsertPaymentHandle, deletePaymentHandle, type PaymentHandle } from '../lib/paymentHandles';

const C = { bg: '#111827', surface: '#1F2937', border: '#374151', text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', rose: '#EF4444' };
const LINK_KINDS: { kind: Exclude<SettleRail, 'bank'>; label: string; hint: string }[] = [
    { kind: 'paypal', label: 'PayPal.Me', hint: 'paypal.me/yourname → just "yourname"' },
    { kind: 'monzo', label: 'Monzo.me', hint: 'monzo.me/yourname → just "yourname"' },
    { kind: 'revolut', label: 'Revolut', hint: 'revolut.me/yourname → just "yourname"' },
    { kind: 'wise', label: 'Wise', hint: 'wise.com/pay/me/yourtag → "yourtag"' },
    { kind: 'cashapp', label: 'Cash App', hint: 'your $cashtag, e.g. "alexc"' },
];
type Draft =
    | { kind: Exclude<SettleRail, 'bank'>; label: string; handle: string; currencyCode: string }
    | { kind: 'bank'; label: string; bankCountry: string; bankFields: Partial<Record<BankFieldKey, string>>; currencyCode: string };

export default function PaymentMethodsScreen() {
    const router = useRouter();
    const [handles, setHandles] = useState<PaymentHandle[]>([]);
    const [loading, setLoading] = useState(true);
    const [defaultCountry, setDefaultCountry] = useState('GB');
    const [draft, setDraft] = useState<Draft | null>(null);
    const [saving, setSaving] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try { setHandles(await listPaymentHandles()); } finally { setLoading(false); }
    }, []);

    useEffect(() => {
        void load();
        supabase.auth.getUser().then(async ({ data: { user } }) => {
            if (!user) return;
            const { data } = await supabase.from('profiles').select('region').eq('id', user.id).maybeSingle();
            const iso = countryByValue(data?.region ?? '')?.code;
            if (iso) setDefaultCountry(iso);
        });
    }, [load]);

    const startLink = (kind: Exclude<SettleRail, 'bank'>) => setDraft({ kind, label: '', handle: '', currencyCode: '' });
    const startBank = () => setDraft({ kind: 'bank', label: '', bankCountry: defaultCountry, bankFields: {}, currencyCode: '' });

    const save = useCallback(async () => {
        if (!draft) return;
        if (draft.kind === 'bank') {
            const errs = validateBankFields(draft.bankCountry, draft.bankFields);
            const firstErr = Object.values(errs)[0];
            if (firstErr) { Alert.alert('Check the details', firstErr); return; }
        } else if (!draft.handle.trim()) { Alert.alert('Missing handle', 'Enter your username for this app.'); return; }
        setSaving(true);
        try {
            await upsertPaymentHandle(draft.kind === 'bank'
                ? { kind: 'bank', label: draft.label.trim() || (countryByValue(draft.bankCountry)?.value ?? 'Bank account'),
                    handle: null, bankCountry: draft.bankCountry, bankFields: draft.bankFields, currencyCode: draft.currencyCode || null }
                : { kind: draft.kind, label: draft.label.trim() || LINK_KINDS.find((k) => k.kind === draft.kind)!.label,
                    handle: draft.handle.trim(), bankCountry: null, bankFields: null, currencyCode: draft.currencyCode || null });
            setDraft(null); await load();
        } catch (err) { Alert.alert('Could not save', err instanceof Error ? err.message : 'Try again.'); }
        finally { setSaving(false); }
    }, [draft, load]);

    const remove = (h: PaymentHandle) => {
        Alert.alert('Remove this method?', `Friends will no longer see "${h.label ?? h.kind}".`, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Remove', style: 'destructive', onPress: async () => {
                try { await deletePaymentHandle(h.id); await load(); }
                catch (err) { Alert.alert('Could not remove', err instanceof Error ? err.message : 'Try again.'); } } },
        ]);
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable onPress={() => { if (router.canGoBack()) router.back(); else router.replace('/(tabs)/profile'); }}
                    hitSlop={12} accessibilityRole="button" accessibilityLabel="Back">
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.headerTitle}>How people pay you</Text>
                <View style={{ width: 24 }} />
            </View>
            <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
                <Text style={styles.intro}>Save the ways your friends can pay you back. We never move money — these just pre-fill the right app when someone settles a split bill.</Text>
                {loading ? <ActivityIndicator color={C.emerald} style={{ marginTop: 24 }} /> : handles.map((h) => (
                    <View key={h.id} style={styles.savedRow}>
                        {h.kind === 'bank' ? <Banknote size={18} color={C.emerald} /> : <Link2 size={18} color={C.emerald} />}
                        <View style={{ flex: 1 }}>
                            <Text style={styles.savedLabel} translate={false}>{h.label ?? h.kind}</Text>
                            <Text style={styles.savedSub} translate={false}>
                                {h.kind === 'bank' ? `${countryByValue(h.bank_country ?? '')?.value ?? h.bank_country} bank transfer` : `${h.kind} · ${h.handle}`}
                                {h.currency_code ? ` · ${h.currency_code}` : ''}
                            </Text>
                        </View>
                        <Pressable onPress={() => remove(h)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove ${h.label ?? h.kind}`}>
                            <Trash2 size={18} color={C.rose} />
                        </Pressable>
                    </View>
                ))}
                {!draft && (
                    <View style={styles.addBlock}>
                        <Text style={styles.addTitle}>Add a method</Text>
                        <View style={styles.kindGrid}>
                            {LINK_KINDS.map((k) => (
                                <Pressable key={k.kind} onPress={() => startLink(k.kind)} style={styles.kindChip} accessibilityRole="button" accessibilityLabel={`Add ${k.label}`}>
                                    <Link2 size={14} color={C.emerald} /><Text style={styles.kindChipText}>{k.label}</Text>
                                </Pressable>
                            ))}
                            <Pressable onPress={startBank} style={styles.kindChip} accessibilityRole="button" accessibilityLabel="Add bank transfer">
                                <Banknote size={14} color={C.emerald} /><Text style={styles.kindChipText}>Bank transfer</Text>
                            </Pressable>
                        </View>
                    </View>
                )}
                {draft && (
                    <View style={styles.form}>
                        <Text style={styles.formTitle}>{draft.kind === 'bank' ? 'Bank transfer' : LINK_KINDS.find((k) => k.kind === draft.kind)!.label}</Text>
                        <Text style={styles.label}>Label (optional)</Text>
                        <TextInput value={draft.label} onChangeText={(t) => setDraft({ ...draft, label: t })} placeholder="e.g. UK current account" placeholderTextColor="#6B7280" style={styles.input} translate={false} />
                        {draft.kind !== 'bank' ? (
                            <>
                                <Text style={styles.label}>Your {LINK_KINDS.find((k) => k.kind === draft.kind)!.label} username</Text>
                                <TextInput value={draft.handle} onChangeText={(t) => setDraft({ ...draft, handle: t })} placeholder={LINK_KINDS.find((k) => k.kind === draft.kind)!.hint} placeholderTextColor="#6B7280" autoCapitalize="none" autoCorrect={false} style={styles.input} translate={false} />
                            </>
                        ) : (
                            <>
                                <Text style={styles.label}>Country</Text>
                                <View style={styles.countryRow}>
                                    {COUNTRIES.map((c) => (
                                        <Pressable key={c.code} onPress={() => setDraft({ ...draft, bankCountry: c.code, bankFields: {} })}
                                            style={[styles.countryChip, draft.bankCountry === c.code && styles.countryChipActive]}
                                            accessibilityRole="button" accessibilityState={{ selected: draft.bankCountry === c.code }}>
                                            <Text style={[styles.countryChipText, draft.bankCountry === c.code && styles.countryChipTextActive]}>{c.label}</Text>
                                        </Pressable>
                                    ))}
                                </View>
                                {bankFieldsForCountry(draft.bankCountry).map((spec) => (
                                    <View key={spec.key}>
                                        <Text style={styles.label}>{spec.label}</Text>
                                        <TextInput value={draft.bankFields[spec.key] ?? ''} onChangeText={(t) => setDraft({ ...draft, bankFields: { ...draft.bankFields, [spec.key]: t } })}
                                            placeholder={spec.placeholder} placeholderTextColor="#6B7280" keyboardType={spec.keyboardType}
                                            autoCapitalize={spec.key === 'iban' || spec.key === 'bic' ? 'characters' : 'words'} autoCorrect={false} style={styles.input} translate={false} />
                                    </View>
                                ))}
                            </>
                        )}
                        <View style={styles.formActions}>
                            <Pressable onPress={() => setDraft(null)} style={styles.cancelBtn} accessibilityRole="button" accessibilityLabel="Cancel"><Text style={styles.cancelText}>Cancel</Text></Pressable>
                            <Pressable onPress={save} disabled={saving} style={[styles.saveBtn, saving && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel="Save method">
                                {saving ? <ActivityIndicator color="#051310" /> : <><Plus size={16} color="#051310" /><Text style={styles.saveText}>Save method</Text></>}
                            </Pressable>
                        </View>
                    </View>
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border },
    headerTitle: { color: C.text, fontSize: 17, fontWeight: '600', flex: 1 },
    body: { padding: 16, gap: 12, paddingBottom: 48 },
    intro: { color: C.muted, fontSize: 13, lineHeight: 19 },
    savedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.surface, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: C.border },
    savedLabel: { color: C.text, fontSize: 15, fontWeight: '600' },
    savedSub: { color: C.muted, fontSize: 12, marginTop: 2 },
    addBlock: { marginTop: 8, gap: 10 },
    addTitle: { color: C.muted, fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
    kindGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    kindChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: C.border, backgroundColor: C.surface },
    kindChipText: { color: C.text, fontSize: 13, fontWeight: '500' },
    form: { backgroundColor: C.surface, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: C.border, gap: 8, marginTop: 8 },
    formTitle: { color: C.text, fontSize: 16, fontWeight: '700', marginBottom: 4 },
    label: { color: C.text, fontSize: 13, fontWeight: '700', marginTop: 6 },
    input: { backgroundColor: C.bg, borderRadius: 12, borderWidth: 1, borderColor: C.border, paddingHorizontal: 14, paddingVertical: 13, fontSize: 15, color: C.text },
    countryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    countryChip: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: C.border, backgroundColor: C.bg },
    countryChipActive: { borderColor: C.emerald, backgroundColor: 'rgba(16,185,129,0.12)' },
    countryChipText: { color: C.muted, fontSize: 12 },
    countryChipTextActive: { color: C.emerald, fontWeight: '700' },
    formActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
    cancelBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 13, borderRadius: 12, borderWidth: 1, borderColor: C.border },
    cancelText: { color: C.text, fontSize: 14, fontWeight: '600' },
    saveBtn: { flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 13, borderRadius: 12, backgroundColor: C.emerald },
    saveText: { color: '#051310', fontSize: 14, fontWeight: '800' },
});
```

- [ ] **Step 2: Add the Settings row in `profile.tsx`**

In `app/(tabs)/profile.tsx`, inside the MONEYTOOLS `CollapsibleCard` (opens ~line 1696), insert this row immediately after the existing "Split Bills" row (~line 1734), mirroring `siriShortcutCard`:

```tsx
<Pressable
    style={styles.siriShortcutCard}
    onPress={() => router.push('/payment-methods' as any)}
    accessible={true}
    accessibilityRole="button"
    accessibilityLabel="How people pay you back"
>
    <Text style={styles.siriShortcutEmoji}>💳</Text>
    <View style={{ flex: 1 }}>
        <Text style={styles.siriShortcutTitle}>How people pay you</Text>
        <Text style={styles.siriShortcutHint}>
            Save your PayPal, Monzo, Revolut, Wise, Cash App or bank details so split-bill friends can settle up in one tap.
        </Text>
    </View>
</Pressable>
```

- [ ] **Step 3: Type-check + manual sim verify**

Run: `npx tsc --noEmit` (expect clean). Then open the app on the simulator, go to Profile → Money tools → "How people pay you", add a PayPal handle and a UK bank account, confirm they list and persist after reload.

- [ ] **Step 4: Commit**

```bash
git add app/payment-methods.tsx "app/(tabs)/profile.tsx"
git commit -m "feat(splitbill): How people pay you settings screen + profile row"
```

---

## Task 6: `SettleUpSheet` + integrate into the bill detail screen

**Files:**
- Create: `components/SettleUpSheet.tsx`
- Modify: `app/split-bill/[id].tsx` (imports; ref+state; `handleOpenSettle`/`handleSettlePaid`; replace dead PIS "Pay via bank" button at lines 628–643; mount the sheet before `</SafeAreaView>`)

> Plain `<BottomSheet>` (NOT modal), Fabric inner-View CTA, Pressable wrapper. Settle amount uses `amount_owed_local`/`currency_code` (FX-correct). Optimistic write touches only `settle_rail`/`payment_reference`/`proof_status` (NOT NULL columns untouched).

- [ ] **Step 1: Create `components/SettleUpSheet.tsx`**

Create `components/SettleUpSheet.tsx`:

```tsx
// components/SettleUpSheet.tsx — slide-up settle sheet (plain BottomSheet).
import BottomSheet, { BottomSheetBackdrop, BottomSheetBackdropProps, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { Banknote, Check, Copy, ExternalLink } from 'lucide-react-native';
import React, { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { RAIL_CAPABILITIES, railUrl, bankFieldsForCountry, type SettleRail, type BankFieldKey } from '../lib/settleRails';
import { formatSplitAmount } from '../lib/splitBill';

const C = { bg: '#111827', surface: '#1F2937', border: '#374151', text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981' };

export interface SettleMethod {
    id: string; kind: SettleRail; label: string; handle: string | null;
    bankCountry: string | null; bankFields: Partial<Record<BankFieldKey, string>> | null; currencyCode: string | null;
}
const RAIL_META: Record<Exclude<SettleRail, 'bank'>, { cta: string }> = {
    paypal: { cta: 'Pay with PayPal' }, monzo: { cta: 'Pay with Monzo' }, revolut: { cta: 'Pay with Revolut' },
    wise: { cta: 'Pay with Wise' }, cashapp: { cta: 'Pay with Cash App' },
};
export interface SettleUpSheetRef { open: () => void; close: () => void; }
interface Props {
    methods: SettleMethod[]; amount: number; currency: string; reference: string;
    onPaid: (rail: SettleRail) => void | Promise<void>; submitting?: boolean;
}

export const SettleUpSheet = forwardRef<SettleUpSheetRef, Props>(function SettleUpSheet(
    { methods, amount, currency, reference, onPaid, submitting }, ref) {
    const sheetRef = useRef<BottomSheet>(null);
    const [chosenRail, setChosenRail] = useState<SettleRail | null>(null);
    useImperativeHandle(ref, () => ({ open: () => { setChosenRail(null); sheetRef.current?.expand(); }, close: () => sheetRef.current?.close() }));
    const snapPoints = useMemo(() => ['65%'], []);
    const renderBackdrop = useCallback((props: BottomSheetBackdropProps) => (
        <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.6} pressBehavior="close" />), []);
    const copy = useCallback(async (value: string, label: string) => {
        try { await Clipboard.setStringAsync(value); Alert.alert('Copied', `${label} copied to clipboard.`); }
        catch { Alert.alert('Could not copy', 'Long-press to copy manually.'); }
    }, []);
    const openRail = useCallback(async (m: SettleMethod) => {
        if (m.kind === 'bank' || !m.handle) return;
        const url = railUrl(m.kind, m.handle, amount, reference);
        if (!url) { Alert.alert('Unavailable', 'That payment link looks incomplete.'); return; }
        setChosenRail(m.kind);
        if (!RAIL_CAPABILITIES[m.kind].carriesReference) { try { await Clipboard.setStringAsync(reference); } catch { /* best effort */ } }
        try { await Linking.openURL(url); }
        catch { try { await WebBrowser.openBrowserAsync(url); } catch { Alert.alert('Could not open', 'Try copying the link instead.'); } }
    }, [amount, reference]);

    const linkMethods = methods.filter((m) => m.kind !== 'bank') as (SettleMethod & { kind: Exclude<SettleRail, 'bank'> })[];
    const bankMethods = methods.filter((m) => m.kind === 'bank');

    return (
        <BottomSheet ref={sheetRef} index={-1} snapPoints={snapPoints} enablePanDownToClose
            backdropComponent={renderBackdrop} handleIndicatorStyle={{ backgroundColor: '#4B5563' }} backgroundStyle={{ backgroundColor: C.bg }}>
            <BottomSheetScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
                <Text style={styles.title}>Settle up</Text>
                <Text style={styles.amount} translate={false}>{formatSplitAmount(amount, currency)}</Text>
                <Pressable onPress={() => copy(reference, 'Reference')} style={styles.refRow} accessibilityRole="button" accessibilityLabel={`Copy reference ${reference}`}>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.refLabel}>Payment reference</Text>
                        <Text style={styles.refValue} translate={false}>{reference}</Text>
                    </View>
                    <Copy size={16} color={C.muted} />
                </Pressable>
                {methods.length === 0 && <Text style={styles.empty}>The bill owner hasn't added a way to pay them yet. Ask them to add a payment method, then refresh.</Text>}
                {linkMethods.map((m) => (
                    <Pressable key={m.id} onPress={() => openRail(m)} style={({ pressed }) => [styles.methodWrap, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={RAIL_META[m.kind].cta}>
                        <View style={styles.method}>
                            <ExternalLink size={18} color={C.emerald} />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.methodName}>{RAIL_META[m.kind].cta}</Text>
                                <Text style={styles.methodSub} translate={false}>{m.label}{m.currencyCode ? ` · ${m.currencyCode}` : ''}</Text>
                            </View>
                        </View>
                    </Pressable>
                ))}
                {bankMethods.map((m) => (
                    <View key={m.id} style={styles.bankCard}>
                        <View style={styles.bankHeader}>
                            <Banknote size={18} color={C.emerald} />
                            <Text style={styles.methodName} translate={false}>Bank transfer{m.label ? ` · ${m.label}` : ''}</Text>
                        </View>
                        {bankFieldsForCountry(m.bankCountry).map((spec) => {
                            const val = m.bankFields?.[spec.key] ?? '';
                            if (!val) return null;
                            return (
                                <Pressable key={spec.key} onPress={() => copy(val, spec.label)} style={styles.bankRow} accessibilityRole="button" accessibilityLabel={`Copy ${spec.label}`}>
                                    <Text style={styles.bankFieldLabel}>{spec.label}</Text>
                                    <View style={styles.bankValueWrap}>
                                        <Text style={styles.bankFieldValue} translate={false}>{val}</Text>
                                        <Copy size={14} color={C.muted} />
                                    </View>
                                </Pressable>
                            );
                        })}
                        <Text style={styles.bankHint} translate={false}>Use reference {reference} so they know it's you.</Text>
                    </View>
                ))}
                <Pressable onPress={() => onPaid(chosenRail ?? 'bank')} disabled={!!submitting || methods.length === 0}
                    style={({ pressed }) => [styles.ctaWrap, pressed && !submitting && styles.pressed]} accessibilityRole="button" accessibilityLabel="I've paid — mark awaiting confirmation">
                    <View style={[styles.cta, (submitting || methods.length === 0) && styles.ctaDisabled]}>
                        {submitting ? <ActivityIndicator color="#051310" /> : <><Check size={16} color="#051310" strokeWidth={2.5} /><Text style={styles.ctaText}>I've paid</Text></>}
                    </View>
                </Pressable>
                <Text style={styles.ctaSub}>We'll mark this awaiting confirmation. The bill owner confirms when it lands.</Text>
            </BottomSheetScrollView>
        </BottomSheet>
    );
});

const styles = StyleSheet.create({
    body: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 28 },
    title: { fontSize: 13, color: C.muted, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: '600' },
    amount: { fontSize: 32, color: C.text, fontWeight: '800', marginTop: 2, marginBottom: 14 },
    refRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.surface, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: C.border, marginBottom: 14 },
    refLabel: { fontSize: 11, color: C.muted },
    refValue: { fontSize: 16, color: C.text, fontWeight: '700', letterSpacing: 1, marginTop: 2 },
    empty: { fontSize: 13, color: C.muted, lineHeight: 18, marginBottom: 12 },
    methodWrap: { marginBottom: 10 },
    method: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.surface, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: C.border },
    methodName: { fontSize: 15, color: C.text, fontWeight: '600' },
    methodSub: { fontSize: 12, color: C.muted, marginTop: 2 },
    bankCard: { backgroundColor: C.surface, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: C.border, marginBottom: 10, gap: 2 },
    bankHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
    bankRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
    bankFieldLabel: { fontSize: 12, color: C.muted },
    bankValueWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    bankFieldValue: { fontSize: 14, color: C.text, fontWeight: '600' },
    bankHint: { fontSize: 11, color: C.muted, marginTop: 8, fontStyle: 'italic' },
    ctaWrap: { marginTop: 8 },
    cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: C.emerald, paddingVertical: 14, borderRadius: 14 },
    ctaDisabled: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
    ctaText: { color: '#051310', fontSize: 15, fontWeight: '700' },
    ctaSub: { fontSize: 11, color: C.muted, textAlign: 'center', marginTop: 8, lineHeight: 15 },
    pressed: { opacity: 0.85 },
});
```

- [ ] **Step 2: Wire it into `app/split-bill/[id].tsx`**

(a) Add `useRef` to the React import on line 18, and add imports after the line-33 block:
```tsx
import { SettleUpSheet, type SettleUpSheetRef, type SettleMethod } from '../../components/SettleUpSheet';
import { paymentReference } from '../../lib/settleRails';
import { fetchCreditorMethods } from '../../lib/paymentHandles';
```
(b) Add state after line 50 (`const [actingId, setActingId] = useState<string | null>(null);`):
```tsx
const settleSheetRef = useRef<SettleUpSheetRef>(null);
const [settleTarget, setSettleTarget] = useState<SplitBillParticipant | null>(null);
const [creditorMethods, setCreditorMethods] = useState<SettleMethod[]>([]);
const [settleSubmitting, setSettleSubmitting] = useState(false);
```
(c) Add handlers alongside `handlePayViaBank` (~line 359):
```tsx
const handleOpenSettle = useCallback(async (p: SplitBillParticipant) => {
    if (!bill) return;
    setSettleTarget(p);
    try {
        const methods = await fetchCreditorMethods(bill.creator_id, bill.invite_code, p.id);
        setCreditorMethods(methods as unknown as SettleMethod[]);
    } catch { setCreditorMethods([]); }
    settleSheetRef.current?.open();
}, [bill]);

const handleSettlePaid = useCallback(async (rail: SettleMethod['kind']) => {
    const p = settleTarget;
    if (!p || !bill) return;
    setSettleSubmitting(true);
    try {
        const ref = p.payment_reference ?? paymentReference(bill.id, p.id);
        await supabase.from('split_bill_participants')
            .update({ settle_rail: rail, payment_reference: ref, proof_status: 'submitted' })
            .eq('id', p.id);
        settleSheetRef.current?.close();
        await refresh();
    } catch (err) { Alert.alert('Could not update', err instanceof Error ? err.message : 'Try again.'); }
    finally { setSettleSubmitting(false); }
}, [settleTarget, bill, refresh]);
```
> `refresh` is the screen's existing reload fn (confirm its name when editing — it's the function the other handlers call after a mutation). If it's named differently (e.g. `load`/`reload`), use that.

(d) Replace the dead PIS "Pay via bank" button (lines 628–643) with:
```tsx
{isMine && (
    <Pressable
        style={[styles.actionBtn, styles.actionBtnPrimary, isLoading && { opacity: 0.6 }]}
        onPress={() => handleOpenSettle(p)}
        disabled={isLoading}
        accessibilityRole="button"
        accessibilityLabel={`Settle up ${formatSplitAmount(p.amount_owed_local, p.currency_code)}`}
    >
        <Building2 size={14} color={C.bg} />
        <Text style={styles.actionBtnPrimaryText}>Settle up {formatSplitAmount(p.amount_owed_local, p.currency_code)}</Text>
    </Pressable>
)}
```
> Keep "Mark paid in cash" (644–652) unchanged. Leave `payParticipantViaBank`/`handlePayViaBank` in place but comment `// dormant: PIS Approach C`. Confirm `isMine`/`isLoading`/`styles.actionBtnPrimary`/`Building2`/`C.bg` exist in scope (they're used by the buttons you're replacing).

(e) Mount the sheet just before the closing `</SafeAreaView>` (~line 675), outside the `ScrollView`:
```tsx
{settleTarget && bill && (
    <SettleUpSheet
        ref={settleSheetRef}
        methods={creditorMethods}
        amount={settleTarget.amount_owed_local}
        currency={settleTarget.currency_code}
        reference={settleTarget.payment_reference ?? paymentReference(bill.id, settleTarget.id)}
        onPaid={handleSettlePaid}
        submitting={settleSubmitting}
    />
)}
```

- [ ] **Step 3: Extend the participant interface in `lib/splitBill.ts`**

> **Type-consistency note:** `SettleRail` is owned by `lib/settleRails.ts` (the 6 payable rails, **no** `'cash'`). Do NOT redefine a second `SettleRail` here — import it, and express the column type (which also allows `'cash'`) inline. This avoids a name collision between the two modules.

In `lib/splitBill.ts`, add this import near the other imports (top of file):
```ts
import type { SettleRail } from './settleRails';
```
Add the `ProofStatus` type near the top type exports (after `PaymentMethod`, line 17) — `SettleRail` is NOT redefined here:
```ts
export type ProofStatus = 'none' | 'submitted' | 'verified' | 'rejected';
```
Add the new column types to `SplitBillParticipant` (after `fx_rate_locked`, line ~76). The column allows the 6 rails plus `'cash'`:
```ts
    settle_rail: SettleRail | 'cash' | null;
    proof_url: string | null;
    proof_status: ProofStatus;
```
The proof helpers in Task 7 use `settleRail?: SettleRail` (the 6 rails) — the sheet only ever emits one of those; `'cash'` settlement flows through the existing `markParticipantPaid` path, not the proof path.

- [ ] **Step 4: Type-check + sim verify**

Run: `npx tsc --noEmit` (expect clean). On the simulator, open a bill where you owe, tap **Settle up**, confirm the sheet lists the creditor's methods, tapping PayPal opens it, "I've paid" closes the sheet and the row shows awaiting-confirmation state.

- [ ] **Step 5: Commit**

```bash
git add components/SettleUpSheet.tsx "app/split-bill/[id].tsx" lib/splitBill.ts
git commit -m "feat(splitbill): SettleUpSheet + bill-detail integration (replaces dead PIS button)"
```

---

## Task 7: Screenshot proof + OCR verification

**Files:**
- Create: `supabase/functions/splitbill-submit-proof/index.ts`
- Modify: `lib/splitBill.ts` (proof wrappers + `pickProofScreenshot`)
- Modify: `components/SettleUpSheet.tsx` (optional "Add screenshot" → pass proof through `onPaid`)
- Modify: `app/split-bill/[id].tsx` (`handleSettlePaid` uses the proof path when a screenshot is attached; `handleMarkUnpaid` resets proof fields; creditor proof view)

> OCR uses **direct Gemini REST** (mirror `validate-avatar`), NOT the Pro-gated `gemini-proxy`. The verified branch writes `payment_method:'cash'` (constraint-safe) + the rail in `settle_rail`, and replicates the `splitbill-mark-paid` transition (incl. bill auto-complete). Best-effort: any OCR failure → `proof_status:'submitted'`, never blocks.

- [ ] **Step 1: Create `supabase/functions/splitbill-submit-proof/index.ts`**

Create the file with the full implementation (CORS/auth mirror `splitbill-mark-paid`; OCR mirrors `validate-avatar`):

```ts
// supabase/functions/splitbill-submit-proof/index.ts
// Debtor uploads a payment-confirmation screenshot (already in split-bill-proofs).
// Records proof_url + settle_rail (proof_status='submitted'), OCRs the image for
// amount+reference via direct Gemini REST, and on a clean match auto-marks paid
// (same transition as splitbill-mark-paid). Money never moves through STASH.
// Body: { participantId, proofPath, imageBase64, mimeType, settleRail? }
import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';

const ALLOWED_ORIGINS = ['https://stashai.app', 'https://www.stashai.app', 'http://localhost:8081', 'http://localhost:19006'];
function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return { 'Access-Control-Allow-Origin': allowedOrigin, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
}
const GEMINI_MODEL = 'gemini-2.5-flash';
const ALLOWED_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
const MAX_IMAGE_B64_CHARS = 7_000_000;
const VALID_RAILS = new Set(['paypal', 'monzo', 'revolut', 'wise', 'cashapp', 'bank', 'cash']);
const AMOUNT_TOLERANCE_RATIO = 0.01;
const AMOUNT_TOLERANCE_ABS = 1.0;
const normRef = (s: string | null | undefined) => (s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

async function ocrPaymentScreenshot(base64: string, mimeType: string): Promise<{ amount: number | null; reference: string | null }> {
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) { console.warn('[splitbill-submit-proof] no GEMINI_API_KEY — skip OCR'); return { amount: null, reference: null }; }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
    const prompt = `You are a precise OCR engine reading a screenshot of a completed bank transfer or payment-app (PayPal, Monzo, Revolut, Wise, Cash App) confirmation.
Return ONLY a JSON object, no markdown fences, exactly: {"amount": number|null, "currency": string|null, "reference": string|null}
- "amount": the transfer amount as a positive number, no symbols/separators (e.g. 42.50). null if not clearly visible.
- "currency": ISO 4217 if a symbol/code is visible (£→GBP,$→USD,€→EUR), else null.
- "reference": the reference/note the sender typed (often labelled Reference/Note/For), usually like STASH-XXXX. Verbatim, else null.
- Do NOT return account numbers, names, dates, or balances. If not a payment confirmation, return all nulls.`;
    const body = {
        contents: [{ role: 'user', parts: [{ text: prompt }, { inlineData: { mimeType, data: base64 } }] }],
        generationConfig: { temperature: 0, thinkingConfig: { thinkingBudget: 0 }, maxOutputTokens: 256, responseMimeType: 'application/json' },
        safetySettings: [
            { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
            { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
            { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
            { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
        ],
    };
    try {
        const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (!res.ok) { console.error('[splitbill-submit-proof] gemini http', res.status); return { amount: null, reference: null }; }
        const data = await res.json();
        const cand = data?.candidates?.[0];
        if (!cand || cand.finishReason === 'MAX_TOKENS' || cand.finishReason === 'SAFETY') return { amount: null, reference: null };
        let text = cand?.content?.parts?.[0]?.text ?? '';
        text = text.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
        const i = text.indexOf('{'), j = text.lastIndexOf('}');
        if (i !== -1 && j > i) text = text.slice(i, j + 1);
        const parsed = JSON.parse(text);
        const amount = typeof parsed.amount === 'number' && isFinite(parsed.amount) ? Math.abs(parsed.amount) : null;
        const reference = typeof parsed.reference === 'string' && parsed.reference.trim() ? parsed.reference.trim() : null;
        return { amount, reference };
    } catch (e) {
        console.error('[splitbill-submit-proof] OCR failed (non-blocking):', e instanceof Error ? e.message : 'unknown');
        return { amount: null, reference: null };
    }
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    try {
        const ctx = await requireAuthenticatedUser(req);
        const { participantId, proofPath, imageBase64, mimeType, settleRail } = await req.json();
        if (!participantId || typeof participantId !== 'string') throw new AuthError(400, 'participantId required');
        if (!proofPath || typeof proofPath !== 'string') throw new AuthError(400, 'proofPath required');
        const rail = settleRail && VALID_RAILS.has(settleRail) ? settleRail : 'bank';
        const mime = (mimeType ?? '').toLowerCase().trim();
        const b64 = typeof imageBase64 === 'string' ? imageBase64.replace(/^data:[^;]+;base64,/, '').trim() : '';
        const haveImage = ALLOWED_MIME.has(mime) && !!b64 && b64.length <= MAX_IMAGE_B64_CHARS;

        const { data: row, error: fetchErr } = await ctx.serviceClient
            .from('split_bill_participants')
            .select('id, split_bill_id, user_id, amount_owed, amount_owed_local, status, payment_reference, split_bills!inner(creator_id, status)')
            .eq('id', participantId).maybeSingle();
        if (fetchErr || !row) throw new AuthError(404, 'Participant not found');
        const billCreatorId = (row as any).split_bills.creator_id as string;
        const billStatus = (row as any).split_bills.status as string;
        if (billStatus !== 'open') throw new AuthError(409, `Bill is ${billStatus}`);
        const isCreator = billCreatorId === ctx.user.id;
        const isParticipant = row.user_id === ctx.user.id;
        if (!isCreator && !isParticipant) throw new AuthError(403, 'Not authorised');

        if (row.status === 'paid') {
            await ctx.serviceClient.from('split_bill_participants')
                .update({ proof_url: proofPath, settle_rail: rail }).eq('id', participantId).is('proof_url', null);
            return new Response(JSON.stringify({ ok: true, proofStatus: 'verified', paid: true, alreadyPaid: true }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
        }

        const { error: proofErr } = await ctx.serviceClient.from('split_bill_participants')
            .update({ proof_url: proofPath, proof_status: 'submitted', settle_rail: rail }).eq('id', participantId);
        if (proofErr) throw new AuthError(500, `Could not record proof: ${proofErr.message}`);

        let verified = false;
        if (haveImage) {
            const ocr = await ocrPaymentScreenshot(b64, mime);
            const owedLocal = Number((row as any).amount_owed_local ?? row.amount_owed);
            const tol = Math.max(AMOUNT_TOLERANCE_ABS, owedLocal * AMOUNT_TOLERANCE_RATIO);
            const amountOk = ocr.amount !== null && Math.abs(ocr.amount - owedLocal) <= tol;
            const expectedRef = normRef((row as any).payment_reference);
            const refOk = expectedRef ? normRef(ocr.reference) === expectedRef : true;
            verified = amountOk && refOk;
        }

        if (verified) {
            const localOwed = Number((row as any).amount_owed_local ?? row.amount_owed);
            const { error: paidErr } = await ctx.serviceClient.from('split_bill_participants')
                .update({ status: 'paid', amount_paid: row.amount_owed, amount_paid_local: localOwed, payment_method: 'cash', paid_at: new Date().toISOString(), proof_status: 'verified' })
                .eq('id', participantId).neq('status', 'paid');
            if (paidErr) {
                console.error('[splitbill-submit-proof] auto-mark-paid failed:', paidErr.message);
                return new Response(JSON.stringify({ ok: true, proofStatus: 'submitted', paid: false }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
            }
            const { count: pendingCount } = await ctx.serviceClient.from('split_bill_participants')
                .select('id', { count: 'exact', head: true }).eq('split_bill_id', row.split_bill_id).not('status', 'in', '("paid","declined")');
            if (pendingCount === 0) {
                await ctx.serviceClient.from('split_bills').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', row.split_bill_id);
            }
            return new Response(JSON.stringify({ ok: true, proofStatus: 'verified', paid: true }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
        }
        return new Response(JSON.stringify({ ok: true, proofStatus: 'submitted', paid: false }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        console.error('[splitbill-submit-proof] error:', err instanceof Error ? err.message : err);
        return new Response(JSON.stringify({ error: 'Internal error' }), { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } });
    }
});
```

- [ ] **Step 2: Add proof client glue to `lib/splitBill.ts`**

Append to `lib/splitBill.ts` (top-of-file add the two imports; the `SettleRail`/`ProofStatus` types were added in Task 6 Step 3):
```ts
import * as FileSystem from 'expo-file-system/legacy';
import { pickChatImage } from './chatAttachments';

const PROOF_BUCKET = 'split-bill-proofs';
const MAX_PROOF_B64_CHARS = 7_000_000;
const PROOF_MIME_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif' };
function proofBase64ToBytes(b64: string): Uint8Array {
    const binary = globalThis.atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
}
export async function pickProofScreenshot(): Promise<{ uri: string; mime: string } | null> {
    const picked = await pickChatImage();
    if (!picked) return null;
    return { uri: picked.uri, mime: picked.mime ?? 'image/jpeg' };
}
export async function submitSplitProof(input: {
    billId: string; participantId: string; image: { uri: string; mime: string }; settleRail?: SettleRail;
}): Promise<{ proofStatus: ProofStatus; paid: boolean }> {
    const { billId, participantId, image, settleRail } = input;
    const b64 = await FileSystem.readAsStringAsync(image.uri, { encoding: FileSystem.EncodingType.Base64 });
    if (!b64) throw new EdgeFunctionError({ fn: 'submitSplitProof', message: 'Could not read the screenshot.' });
    if (b64.length > MAX_PROOF_B64_CHARS) throw new EdgeFunctionError({ fn: 'submitSplitProof', message: 'Screenshot too large (max ~5MB).' });
    const mime = (image.mime || 'image/jpeg').toLowerCase();
    const ext = PROOF_MIME_EXT[mime] ?? 'jpg';
    const key = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const proofPath = `${billId}/${participantId}/${key}.${ext}`;
    const { error: upErr } = await supabase.storage.from(PROOF_BUCKET).upload(proofPath, proofBase64ToBytes(b64), { contentType: mime, upsert: false });
    if (upErr) throw new EdgeFunctionError({ fn: 'submitSplitProof', message: upErr.message || 'Upload failed' });
    const res = await invoke<{ ok: boolean; proofStatus: ProofStatus; paid: boolean }>('splitbill-submit-proof',
        { participantId, proofPath, imageBase64: b64, mimeType: mime, settleRail: settleRail ?? 'bank' });
    return { proofStatus: res.proofStatus, paid: res.paid };
}
export async function getProofSignedUrl(proofPath: string): Promise<string | null> {
    if (!proofPath) return null;
    const { data, error } = await supabase.storage.from(PROOF_BUCKET).createSignedUrl(proofPath, 3600);
    return error || !data?.signedUrl ? null : data.signedUrl;
}
```

- [ ] **Step 3: Offer the optional screenshot in `SettleUpSheet` + wire the proof path**

Change the sheet's `onPaid` to also pass whether to attach a screenshot. Minimal approach: add a secondary "Add screenshot" `Pressable` above the "I've paid" CTA that calls a new `onAddProof` prop; when a proof is attached, `handleSettlePaid` in `[id].tsx` routes through `submitSplitProof` instead of the direct update. In `[id].tsx`, update `handleSettlePaid`:
```tsx
const handleSettlePaid = useCallback(async (rail: SettleMethod['kind'], proof?: { uri: string; mime: string }) => {
    const p = settleTarget;
    if (!p || !bill) return;
    setSettleSubmitting(true);
    try {
        if (proof) {
            await submitSplitProof({ billId: bill.id, participantId: p.id, image: proof, settleRail: rail });
        } else {
            const ref = p.payment_reference ?? paymentReference(bill.id, p.id);
            await supabase.from('split_bill_participants')
                .update({ settle_rail: rail, payment_reference: ref, proof_status: 'submitted' }).eq('id', p.id);
        }
        settleSheetRef.current?.close();
        await refresh();
    } catch (err) { Alert.alert('Could not update', err instanceof Error ? err.message : 'Try again.'); }
    finally { setSettleSubmitting(false); }
}, [settleTarget, bill, refresh]);
```
Import `submitSplitProof`, `pickProofScreenshot` from `lib/splitBill` and let the sheet call `pickProofScreenshot()` then pass the result through `onPaid(rail, proof)`. Update `SettleUpSheet` Props `onPaid` to `(rail: SettleRail, proof?: { uri: string; mime: string }) => void | Promise<void>`.

- [ ] **Step 4: Reset proof fields on Mark-unpaid**

In `app/split-bill/[id].tsx` `handleMarkUnpaid` (the direct table-update reset, lines ~289–295), add the proof fields to the update object so a re-opened row doesn't show a stale verified badge:
```tsx
proof_status: 'none', proof_url: null, settle_rail: null,
```

- [ ] **Step 5: Creditor proof view (optional, lightweight)**

Where the participant row renders for the creditor, if `p.proof_url` is set, add a small "View proof" `Pressable` that calls `getProofSignedUrl(p.proof_url)` then `WebBrowser.openBrowserAsync(url)`. The bucket SELECT policy (Task 1 Step 3) grants the creditor read, so the signed URL resolves.

- [ ] **Step 6: Deploy + sim verify**

```bash
supabase functions deploy splitbill-submit-proof
```
Then on the simulator: settle with a screenshot whose amount+reference match → row auto-verifies to paid; with a non-matching/blank image → row sits at submitted and the creditor can confirm. Run `npx tsc --noEmit` (clean).

- [ ] **Step 7: Commit**

```bash
git add supabase/functions/splitbill-submit-proof/index.ts lib/splitBill.ts components/SettleUpSheet.tsx "app/split-bill/[id].tsx"
git commit -m "feat(splitbill): screenshot proof + Gemini OCR auto-verify (best-effort, creditor backstop)"
```

---

## Task 8: Ungate basic split (free), keep receipt-scan Pro

**Files:**
- Modify: `supabase/functions/splitbill-create/index.ts` (relax `requireProUser` → `requireAuthenticatedUser`)
- Modify: `app/split-bill/create.tsx` (remove the Pro gate block + bank-fetch skip + dead imports)
- Modify: `app/split-bill/index.tsx` (ungate `handleCreatePress`; keep scan gated; drop create-side Crown badges)
- Modify: `app/split-bill/scan.tsx` (repoint Pro gate to `scanReceipt`)
- Modify: `lib/proFeatures.ts` (new `scanReceipt` key + copy/row updates)
- Modify: `lib/analytics.ts` + `app/split-bill/create.tsx` (add `splitBillCreated` event)

> The **real blocker is the server gate** at `splitbill-create:286`. The other four split edge fns already use `requireAuthenticatedUser` (free). AI itemisation stays Pro via `gemini-proxy` `scan_receipt_items` — do NOT touch `PRO_ACTIONS`.

- [ ] **Step 1: Relax the server gate**

In `supabase/functions/splitbill-create/index.ts`: change the import (lines 31–35) `requireProUser` → `requireAuthenticatedUser`, and replace the gate block (lines 284–300) with:
```ts
        let ctx;
        try {
            // Basic split-bill creation (equal + manual + itemised) is FREE.
            // The Pro wall lives only at the AI receipt-scan step
            // (gemini-proxy `scan_receipt_items`). Settle-up is free too.
            ctx = await requireAuthenticatedUser(req);
        } catch (err) {
            if (err instanceof AuthError) {
                return jsonError(err.status, err.message, 'auth_error', cors);
            }
            throw err;
        }
```

- [ ] **Step 2: Deploy the relaxed function FIRST (entitlement rule)**

```bash
supabase functions deploy splitbill-create
```
Expected: deploys; Pro users unaffected, free users still blocked client-side until the binary ships.

- [ ] **Step 3: Remove the client gate in `create.tsx`**

Delete the early-return gate block (lines 354–379, the `if (!viewerIsPro) return (...ProGate...)`). The main return already renders the same header. Then un-skip the bank fetch: change the `useEffect` (lines 112–115) to drop `if (!viewerIsPro) return;`, and change its dependency array (line 131) from `[viewerIsPro]` to `[]`. Remove now-unused `ProGate` import (line 14), `useProStatus` import (line 15), and the `const { viewerIsPro } = useProStatus();` (line 71).

- [ ] **Step 4: Ungate nav + remove create-side Crown in `index.tsx`**

Replace `handleCreatePress` (lines 41–47) with:
```tsx
    const handleCreatePress = () => { router.push('/split-bill/create'); };
```
Update `handleScanPress` paywall key to `'scanReceipt'`. Remove the `{!viewerIsPro && <Crown .../>}` and `Pro` badge on the header create button (line ~149) and the empty-state create button (lines ~205/207); keep the scan-button Crown (line 139/217). Keep the `Crown` import (still used by scan).

- [ ] **Step 5: Repoint the scan Pro gate**

In `app/split-bill/scan.tsx` line 600: `<ProGate featureKey="splitBills" />` → `<ProGate featureKey="scanReceipt" />`.

- [ ] **Step 6: Update `lib/proFeatures.ts`**

Add to `GATE_COPY` (after line 84):
```ts
  scanReceipt: { title: 'Scan the receipt', description: 'Snap a receipt and let the AI split it line-by-line — who had what, tax and service shared fairly — with Stash Pro. Creating and settling a split bill is free.' },
```
Add to `PRO_FEATURES` (after line 45):
```ts
  { key: 'scanReceipt', title: 'Receipt scan for splits', blurb: 'Snap the receipt — AI itemises it and splits who-had-what for you.', icon: 'ReceiptText', category: 'ai' },
```
Update the `splitBills` `GATE_COPY` (line 77):
```ts
  splitBills: { title: 'Pro splits the receipt for you', description: 'Splitting and settling bills is free. Go Pro to snap a receipt and let the AI itemise it — who had what, with tax and service shared fairly.' },
```
Update `FREE_VS_PRO` (line 65) — replace the single row with:
```ts
  { label: 'Split bills (create + settle)', free: '✓', pro: '✓' },
  { label: 'Scan receipt → AI splits it', free: '—', pro: '✓' },
```

- [ ] **Step 7: Add the `splitBillCreated` analytics event**

In `lib/analytics.ts` add:
```ts
  splitBillCreated: (p: { participant_count: number; even_split: boolean; direction: string }) =>
    track('split_bill_created', p),
```
In `app/split-bill/create.tsx` after the `create:success` log (~line 303):
```tsx
            Analytics.splitBillCreated({ participant_count: cleanParts.length, even_split: evenSplit, direction });
```

- [ ] **Step 8: Type-check + sim verify the ungate**

Run: `npx tsc --noEmit` (clean). On the simulator with a **free** account: create an even-split bill (succeeds, no paywall, no 402), tapping "Scan a receipt" still shows the Pro lock with the correct receipt copy.

- [ ] **Step 9: Commit**

```bash
git add supabase/functions/splitbill-create/index.ts "app/split-bill/create.tsx" "app/split-bill/index.tsx" "app/split-bill/scan.tsx" lib/proFeatures.ts lib/analytics.ts
git commit -m "feat(splitbill): free basic split, receipt-scan stays Pro (ungate create server+client)"
```

---

## Task 9: Full verification

**Files:** none (verification only)

- [ ] **Step 1: Run the full type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 2: Run lint**

Run: `npm run lint` (or the project's lint script)
Expected: clean (no new warnings in touched files).

- [ ] **Step 3: Run the test suite**

Run: `npx jest`
Expected: all green, including `settleRails`.

- [ ] **Step 4: End-to-end sim walkthrough**

On the simulator (per spec §4): (1) creditor adds a payment method + creates a free even-split bill, shares it; (2) a second account joins via the link, claims their name, taps Settle up, opens PayPal pre-filled, taps "I've paid" (with and without a screenshot); (3) creditor confirms or sees auto-verify; bill completes when all rows are paid. Confirm no PII appears in `supabase functions logs splitbill-submit-proof` / `splitbill-reveal-methods`.

- [ ] **Step 5: Final commit (if any fixups)**

```bash
git add -A && git commit -m "chore(splitbill): settle-up verification fixups"
```

---

## Spec coverage map

| Spec section | Task |
|---|---|
| §2.1 handoff rails | Task 2 (`settleRails`), Task 6 (sheet) |
| §2.3 free split / Pro scan | Task 8 |
| §2.4 optimistic settle + creditor confirm | Task 6 (optimistic), Task 7 (auto-verify), existing `splitbill-mark-paid` (confirm) |
| §2.5 multiple methods + currency sort | Task 1 (table + RPC order), Task 5 (editor) |
| §2.6 PIS dormant | Task 6 (button replaced, fn kept) |
| §6 data model | Task 1 |
| §7 country-aware bank | Task 2 (`bankFieldsForCountry`), Task 5 (form) |
| §8 free/Pro boundary | Task 8 |
| §9 "which one are you?" | existing `app/join-split/[code].tsx` + `splitbill-respond` (already built; no Plan A work) |
| §10 OCR verify | Task 7 |
| §11 security (RLS, encryption, least-exposure, no-logging) | Task 1 + Task 3 |
| §13 build order | Tasks 1→8 follow it |
| §4c web page for non-users | **Plan B** (separate doc) |

## Open follow-ups (Plan B / later)
- Public `marketing-site/pay.html` + `split-pay-public`/`split-pay-claim`/`split-pay-mark` edge fns + `get_creditor_payment_handles_for_bill` RPC + `/pay/*` routing (NOT under AASA). Grounded in research report R6.
- Owner edit pre-fill of bank details (currently re-enter on edit — lowest exposure). Add a `splitbill-list-my-handles` decrypt fn only if users complain.
- Per-IP rate-limit on `splitbill-reveal-methods` if abuse appears.
