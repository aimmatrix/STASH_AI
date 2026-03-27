-- ============================================================================
-- Migration: RLS Audit — March 2026
--
-- Full audit of Row Level Security across all public tables.
-- This migration fixes the two gaps found:
--
--   1. chat_history UPDATE policy — missing WITH CHECK, allowing a user to
--      change user_id on their own row to hijack it to another account.
--   2. conversations UPDATE policy — same WITH CHECK gap.
--
-- All other tables passed the audit. See the audit summary at the bottom
-- of this file for the full checklist.
--
-- Safe to re-run: all operations are idempotent.
-- ============================================================================


-- ============================================================================
-- 1. chat_history — Fix UPDATE policy (add WITH CHECK)
--
-- Original policy (add_profiles_chat_history_rls.sql):
--   CREATE POLICY "Users can update own chat history"
--       ON chat_history FOR UPDATE
--       USING (auth.uid() = user_id);
--
-- Missing WITH CHECK means a user could UPDATE user_id to another user's ID,
-- effectively transferring chat rows to a different account.
-- ============================================================================

DROP POLICY IF EXISTS "Users can update own chat history" ON chat_history;
DROP POLICY IF EXISTS "chat_history_owner_update" ON chat_history;

CREATE POLICY "chat_history_owner_update"
    ON chat_history
    FOR UPDATE
    TO authenticated
    USING     (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);


-- ============================================================================
-- 2. conversations — Fix UPDATE policy (add WITH CHECK)
--
-- Original policy (add_conversations.sql):
--   CREATE POLICY "Users can update their own conversations"
--       ON conversations FOR UPDATE
--       USING (auth.uid() = user_id);
--
-- Same WITH CHECK gap as chat_history.
-- ============================================================================

DROP POLICY IF EXISTS "Users can update their own conversations" ON conversations;
DROP POLICY IF EXISTS "conversations_owner_update" ON conversations;

CREATE POLICY "conversations_owner_update"
    ON conversations
    FOR UPDATE
    TO authenticated
    USING     (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);


-- ============================================================================
-- AUDIT SUMMARY — All public tables checked 2026-03-09
-- ============================================================================
--
-- Legend:
--   ✅ = correct    ⚠️ = fixed above    ── = intentionally absent
--
-- ┌───────────────────────┬─────┬────────┬────────┬────────┬────────┐
-- │ Table                 │ RLS │ SELECT │ INSERT │ UPDATE │ DELETE │
-- ├───────────────────────┼─────┼────────┼────────┼────────┼────────┤
-- │ transactions          │ ✅  │ ✅     │ ✅     │ ✅     │ ✅     │
-- │ category_budgets      │ ✅  │ ✅     │ ✅     │ ✅ (1) │ ✅     │
-- │ pots                  │ ✅  │ ✅     │ ✅     │ ✅     │ ✅     │
-- │ goals                 │ ✅  │ ✅     │ ✅     │ ✅     │ ✅     │
-- │ recurring_payments    │ ✅  │ ✅     │ ✅     │ ✅ (1) │ ✅     │
-- │ profiles              │ ✅  │ ✅     │ ✅     │ ✅     │ ── (2)│
-- │ chat_history          │ ✅  │ ✅     │ ✅     │ ⚠️ FIX │ ✅     │
-- │ conversations         │ ✅  │ ✅     │ ✅     │ ⚠️ FIX │ ✅     │
-- │ obligations           │ ✅  │ ✅     │ ✅     │ ✅     │ ✅     │
-- │ pending_surplus       │ ✅  │ ✅     │ ✅     │ ✅     │ ✅     │
-- │ security_logs         │ ✅  │ ── (3)│ ✅     │ ── (3)│ ── (3)│
-- │ user_badges           │ ✅  │ ✅     │ ✅     │ ── (4)│ ── (4)│
-- │ badges                │ ✅  │ ✅ (5) │ ── (6)│ ── (6)│ ── (6)│
-- │ roadmap_features      │ ✅  │ ✅ (5) │ ── (6)│ ── (6)│ ── (6)│
-- │ feature_votes         │ ✅  │ ✅     │ ── (7)│ ── (7)│ ── (7)│
-- │ stripe_customers      │ ✅  │ ✅     │ ── (8)│ ── (8)│ ── (8)│
-- │ waitlist              │ ✅  │ ✅ (9) │ ✅     │ ── (10)│── (10)│
-- └───────────────────────┴─────┴────────┴────────┴────────┴────────┘
--
-- Notes:
--   (1)  UPDATE WITH CHECK was added in fix_rls_gaps.sql (prior migration)
--   (2)  profiles DELETE: intentionally absent — account deletion goes through
--        the delete-user Edge Function using service_role (admin API)
--   (3)  security_logs: append-only by design; no SELECT/UPDATE/DELETE for users
--   (4)  user_badges: mutations happen via SECURITY DEFINER triggers only
--   (5)  Public read (USING true) — badges and roadmap are not user-scoped
--   (6)  Admin-only writes via service_role
--   (7)  feature_votes: all mutations go through toggle_feature_vote() RPC
--        (SECURITY DEFINER), which enforces auth.uid() internally
--   (8)  stripe_customers: writes happen in Edge Functions via service_role
--   (9)  waitlist SELECT uses USING (true) — intentional for social proof counts
--   (10) waitlist: positions are permanent once assigned, no UPDATE/DELETE
--
-- ============================================================================
-- EDGE FUNCTION SERVICE ROLE AUDIT
-- ============================================================================
--
-- ┌──────────────────────────┬────────────────┬─────────────────────────────────┐
-- │ Function                 │ Service Role?  │ Justification                   │
-- ├──────────────────────────┼────────────────┼─────────────────────────────────┤
-- │ stripe-webhook           │ Yes ✅         │ No user JWT — Stripe callback.  │
-- │                          │                │ Verifies Stripe signature.      │
-- │                          │                │ Writes to profiles/transactions │
-- │                          │                │ scoped to verified user_id.     │
-- ├──────────────────────────┼────────────────┼─────────────────────────────────┤
-- │ gemini-proxy             │ No ✅          │ Pure AI proxy — no DB access.   │
-- │                          │                │ JWT verified by Supabase infra. │
-- ├──────────────────────────┼────────────────┼─────────────────────────────────┤
-- │ analyze-bank-statement   │ Yes ✅         │ Reads profile for Pro gate.     │
-- │                          │                │ JWT validated via userClient.    │
-- │                          │                │ user_id derived from JWT only.  │
-- ├──────────────────────────┼────────────────┼─────────────────────────────────┤
-- │ delete-user              │ Yes ✅         │ Calls Auth Admin API (requires  │
-- │                          │                │ service role). JWT validated     │
-- │                          │                │ first — only deletes self.      │
-- ├──────────────────────────┼────────────────┼─────────────────────────────────┤
-- │ process-csv              │ No ✅          │ Uses userClient only — RLS      │
-- │                          │                │ enforced on transaction insert.  │
-- ├──────────────────────────┼────────────────┼─────────────────────────────────┤
-- │ stripe-create-checkout   │ Yes ✅         │ Reads/writes stripe_customers   │
-- │                          │                │ (no user-facing write policies).│
-- │                          │                │ JWT validated first.            │
-- ├──────────────────────────┼────────────────┼─────────────────────────────────┤
-- │ stripe-customer-portal   │ Yes ✅         │ Same — reads stripe_customers.  │
-- ├──────────────────────────┼────────────────┼─────────────────────────────────┤
-- │ stripe-bank-connect      │ Yes ✅         │ Pro gate + stripe_customers.    │
-- ├──────────────────────────┼────────────────┼─────────────────────────────────┤
-- │ stripe-sync-transactions │ Yes ✅         │ Upserts transactions with       │
-- │                          │                │ ignoreDuplicates (needs bypass).│
-- │                          │                │ Updates profile FC account ID.  │
-- │                          │                │ JWT validated first.            │
-- ├──────────────────────────┼────────────────┼─────────────────────────────────┤
-- │ calculate-debt-payoff    │ Yes ⚠️         │ Reads pots via service role.    │
-- │                          │                │ Could use userClient instead    │
-- │                          │                │ (pots has SELECT policy). Not a │
-- │                          │                │ security issue — user_id is     │
-- │                          │                │ derived from validated JWT.     │
-- └──────────────────────────┴────────────────┴─────────────────────────────────┘
--
