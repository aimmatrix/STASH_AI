-- ============================================================================
-- Migration: Lock down system-only dedup tables with RLS (deny-all)
-- ============================================================================
--
-- Supabase advisor flags two public tables with RLS disabled:
--   - goal_chat_notification_dedup  (cerebrum: written ONLY by notify-goal-chat-message)
--   - notified_transactions         (cerebrum: written ONLY by notify-large-transaction)
--
-- Both are service-role-only — neither has a client-facing read path. Enabling
-- RLS without ANY policies denies every anon/authenticated request while the
-- service-role connection (used by the edge functions) bypasses RLS as usual,
-- so the existing cron writers continue to function unchanged.
--
-- Safe to re-run. ENABLE ROW LEVEL SECURITY is idempotent.
-- ============================================================================

ALTER TABLE public.goal_chat_notification_dedup ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notified_transactions        ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.goal_chat_notification_dedup IS
    'One row per (goal, sender) representing an in-flight 30-second batching '
    'window for chat notifications. message_count is the total inserts in the '
    'window so far; previously_pushed_count is the value at the time of the '
    'last push. Trailing-summary cron sends a "+N more" follow-up when they '
    'diverge AND the window has been quiet for >30s. Phase 02 D-20. '
    'Service-role only: RLS enabled with NO policies (deny-all to anon/auth).';

COMMENT ON TABLE public.notified_transactions IS
    'Dedupe ledger for notify-large-transaction. One row per claimed '
    'transaction_id so a re-run of the 5-min cron does not fire a duplicate '
    'push. Service-role only: RLS enabled with NO policies (deny-all to '
    'anon/auth).';
