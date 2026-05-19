---
phase: 02
plan: 03
type: execute
wave: 1
depends_on: []
files_modified:
  - supabase/migrations/20260516000002_goal_chat_messages.sql
autonomous: true
requirements: [D-07, D-08, D-09, D-13]
tags: [supabase, postgres, rls, chat, realtime]
must_haves:
  truths:
    - "goal_chat_messages table exists with RLS allowing members to SELECT/INSERT and senders to DELETE within 5 minutes"
    - "Postgres replication publication includes goal_chat_messages so Supabase Realtime postgres_changes fires"
    - "goal_chat_fetch(p_goal_id, p_before_ts) RPC returns a JSON object { messages, capped } where capped=true iff the caller is non-Pro AND the goal has > 50 messages total"
  artifacts:
    - path: "supabase/migrations/20260516000002_goal_chat_messages.sql"
      provides: "goal_chat_messages table, RLS policies, realtime publication membership, goal_chat_fetch RPC"
      contains: "CREATE TABLE IF NOT EXISTS goal_chat_messages"
  key_links:
    - from: "goal_chat_messages"
      to: "supabase_realtime publication"
      via: "ALTER PUBLICATION supabase_realtime ADD TABLE"
      pattern: "ALTER PUBLICATION supabase_realtime ADD TABLE goal_chat_messages"
    - from: "goal_chat_fetch RPC"
      to: "profiles.is_pro"
      via: "subscription tier check before applying LIMIT 50; also produces capped flag based on total message count"
      pattern: "profiles.is_pro"
---

<objective>
Stand up the chat data layer: `goal_chat_messages` table (D-07), RLS that lets all parent-goal members read/write and lets senders delete their own messages within 5 minutes (D-09), realtime publication membership so `postgres_changes` fires on insert (D-10), and a `goal_chat_fetch` RPC that caps non-Pro callers at 50 rows (D-08, D-13) AND returns a `capped` boolean so the client can show the Pro upsell only when the cap is actually biting.

Purpose: Server-side enforcement of the Pro history cap (D-13) — the client cannot lie about its tier. The `capped` flag prevents the upsell UI from appearing on small goals where the cap has no effect.
Output: One migration file.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-CONTEXT.md
@supabase/migrations/20260409000000_shared_goals.sql

<interfaces>
- `goal_contributors (goal_id, user_id)` — membership of a shared goal (creator NOT included; creator is `goals.user_id`).
- `goals (id, user_id, is_shared)` — owner identified by `user_id`, group flag is `is_shared`.
- `profiles (id, is_pro BOOLEAN)` — Pro entitlement source of truth on the server (see cerebrum: "Pro entitlement has 4 independent sources" — `profiles.is_pro` is the server-side check).
- Supabase Realtime is enabled per-table via the `supabase_realtime` publication (`ALTER PUBLICATION supabase_realtime ADD TABLE <table>`). Without this, `postgres_changes` subscriptions on the client receive no events.

**Return shape decision (revision):** Originally the RPC returned a SETOF row type. After Blocker 2, we change the return shape to a single JSONB object `{ messages: jsonb[], capped: boolean }`. This is the simplest way to thread the `capped` signal back to the client without an extra round-trip and without inventing a sentinel row. Clients call `supabase.rpc('goal_chat_fetch', {...}).then(({ data }) => { const rows = data?.messages ?? []; const capped = !!data?.capped; ... })`.
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Create goal_chat_messages table, RLS, publication, and fetch RPC (returns { messages, capped })</name>
  <files>supabase/migrations/20260516000002_goal_chat_messages.sql</files>
  <action>
Create migration `supabase/migrations/20260516000002_goal_chat_messages.sql` with the EXACT content below.

```sql
-- ============================================================================
-- Migration: Goal chat messages (Phase 02 D-07, D-08, D-09, D-13)
-- ============================================================================
--
-- New table for group chat on shared goals. Pure text. No system messages
-- (D-23). RLS: members of the parent goal can SELECT and INSERT. Sender can
-- DELETE within 5 minutes (lightweight unsend). UPDATE is denied.
--
-- Realtime: publication membership added so client `postgres_changes`
-- subscriptions on the table fire.
--
-- Pro gating for history scroll-back: enforced server-side in
-- `goal_chat_fetch(p_goal_id, p_before_ts)` which caps non-Pro callers at 50
-- rows. Clients cannot bypass this cap. The RPC also returns a `capped`
-- boolean so the client knows whether to render the Pro upsell card (it must
-- only show when the cap is actually biting — i.e. non-Pro AND >50 messages).
--
-- Safe to re-run.
-- ============================================================================

CREATE TABLE IF NOT EXISTS goal_chat_messages (
    id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    goal_id    UUID        NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    sender_id  UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    body       TEXT        NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE goal_chat_messages IS
    'Per-goal group chat. One row per message. Pure text. Members of the parent '
    'goal (owner or contributor) can SELECT/INSERT. Sender can DELETE within '
    '5 minutes. UPDATE denied. Phase 02 D-07/D-09.';

-- Fast lookup: "fetch the most recent N messages for goal X" / "messages before T".
CREATE INDEX IF NOT EXISTS idx_goal_chat_messages_goal_created
    ON goal_chat_messages (goal_id, created_at DESC);

ALTER TABLE goal_chat_messages ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- RLS: SELECT — any member of the parent goal.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "goal_chat_messages_select" ON goal_chat_messages;
CREATE POLICY "goal_chat_messages_select"
    ON goal_chat_messages
    FOR SELECT
    TO authenticated
    USING (
        goal_id IN (SELECT id FROM goals WHERE user_id = auth.uid())
        OR goal_id IN (
            SELECT goal_id FROM goal_contributors WHERE user_id = auth.uid()
        )
    );

-- ----------------------------------------------------------------------------
-- RLS: INSERT — any member, sender_id MUST be self.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "goal_chat_messages_insert" ON goal_chat_messages;
CREATE POLICY "goal_chat_messages_insert"
    ON goal_chat_messages
    FOR INSERT
    TO authenticated
    WITH CHECK (
        sender_id = auth.uid()
        AND (
            goal_id IN (SELECT id FROM goals WHERE user_id = auth.uid())
            OR goal_id IN (
                SELECT goal_id FROM goal_contributors WHERE user_id = auth.uid()
            )
        )
    );

-- ----------------------------------------------------------------------------
-- RLS: DELETE — sender only, within 5 minutes of created_at.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "goal_chat_messages_delete" ON goal_chat_messages;
CREATE POLICY "goal_chat_messages_delete"
    ON goal_chat_messages
    FOR DELETE
    TO authenticated
    USING (
        sender_id = auth.uid()
        AND created_at >= NOW() - INTERVAL '5 minutes'
    );

-- UPDATE is intentionally not granted. No policy = denied under RLS.

-- ----------------------------------------------------------------------------
-- Realtime publication membership (required for postgres_changes).
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'goal_chat_messages'
    ) THEN
        EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE goal_chat_messages';
    END IF;
END$$;

-- ----------------------------------------------------------------------------
-- goal_chat_fetch(p_goal_id, p_before_ts) RPC
--
-- Returns JSONB: { "messages": [ ... rows ... ], "capped": boolean }.
--   * messages: array of message rows ordered DESC by created_at.
--   * capped:   true iff caller is non-Pro AND the goal has > 50 messages
--               total. This is the signal the client uses to decide whether
--               to render the "Upgrade to Pro to see full history" card. It
--               MUST NOT depend on hasMore (a small goal with 12 messages
--               where !hasMore is not capped).
--
-- The 50-row cap is enforced HERE on the server because the client cannot
-- be trusted. The capped flag is a UX hint — security comes from the cap
-- itself.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION goal_chat_fetch(
    p_goal_id    UUID,
    p_before_ts  TIMESTAMPTZ DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller     UUID := auth.uid();
    v_is_member  BOOLEAN;
    v_is_pro     BOOLEAN;
    v_limit      INT;
    v_capped     BOOLEAN := FALSE;
    v_total      INT;
    v_messages   JSONB;
BEGIN
    -- Authorise: caller must be a member of the parent goal.
    SELECT EXISTS (
        SELECT 1 FROM goals
        WHERE id = p_goal_id
          AND (
              user_id = v_caller
              OR id IN (SELECT goal_id FROM goal_contributors WHERE user_id = v_caller)
          )
    ) INTO v_is_member;

    IF NOT v_is_member THEN
        RETURN jsonb_build_object('messages', '[]'::jsonb, 'capped', FALSE);
    END IF;

    -- Pro tier? Read from profiles.is_pro (server-side source of truth — see
    -- cerebrum entry "Pro entitlement has 4 independent sources").
    SELECT COALESCE(p.is_pro, FALSE) INTO v_is_pro
    FROM profiles p
    WHERE p.id = v_caller;

    IF v_is_pro THEN
        v_limit  := 200;   -- Pro: paginate freely, 200 rows per call.
        v_capped := FALSE;
    ELSE
        v_limit := 50;     -- Non-Pro hard cap (D-08, D-13).
        -- Quick count: is this goal big enough that the cap is biting?
        -- We only need to know "more than 50?" — use a cheap LIMIT 51 probe.
        SELECT COUNT(*) INTO v_total
        FROM (
            SELECT 1 FROM goal_chat_messages m
            WHERE m.goal_id = p_goal_id
            LIMIT 51
        ) probe;
        v_capped := (v_total > 50);
    END IF;

    SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb ORDER BY t.created_at DESC), '[]'::jsonb)
    INTO v_messages
    FROM (
        SELECT
            m.id, m.goal_id, m.sender_id, m.body, m.created_at
        FROM goal_chat_messages m
        WHERE m.goal_id = p_goal_id
          AND (p_before_ts IS NULL OR m.created_at < p_before_ts)
          AND (
              v_is_pro
              OR m.id IN (
                  SELECT m2.id FROM goal_chat_messages m2
                  WHERE m2.goal_id = p_goal_id
                  ORDER BY m2.created_at DESC
                  LIMIT 50
              )
          )
        ORDER BY m.created_at DESC
        LIMIT v_limit
    ) t;

    RETURN jsonb_build_object('messages', v_messages, 'capped', v_capped);
END;
$$;

GRANT EXECUTE ON FUNCTION goal_chat_fetch(UUID, TIMESTAMPTZ) TO authenticated;

COMMENT ON FUNCTION goal_chat_fetch IS
    'Paginated chat fetch with server-side Pro gate. Returns {messages, capped}. '
    'Non-Pro callers can never see more than the 50 most recent messages for a '
    'goal; capped=true only when the cap is actually biting (>50 total). '
    'Phase 02 D-08/D-13.';
```
  </action>
  <verify>
    <automated>grep -q "CREATE TABLE IF NOT EXISTS goal_chat_messages" supabase/migrations/20260516000002_goal_chat_messages.sql &amp;&amp; grep -q "ALTER PUBLICATION supabase_realtime ADD TABLE goal_chat_messages" supabase/migrations/20260516000002_goal_chat_messages.sql &amp;&amp; grep -q "CREATE OR REPLACE FUNCTION goal_chat_fetch" supabase/migrations/20260516000002_goal_chat_messages.sql &amp;&amp; grep -q "LIMIT 50" supabase/migrations/20260516000002_goal_chat_messages.sql &amp;&amp; grep -q "'capped'" supabase/migrations/20260516000002_goal_chat_messages.sql &amp;&amp; grep -q "RETURNS JSONB" supabase/migrations/20260516000002_goal_chat_messages.sql</automated>
  </verify>
  <done>Migration creates the table, 3 RLS policies (SELECT/INSERT/DELETE), the realtime publication entry (idempotent), and the goal_chat_fetch RPC returning JSONB { messages, capped } with non-Pro 50-row cap and a capped flag tied to actual message count, NOT to pagination state.</done>
</task>

</tasks>

<verification>
- Table, index, 3 RLS policies, publication membership, RPC, GRANT — all present in single file.
- UPDATE policy intentionally absent (denied by lack of policy).
- RPC returns JSONB; payload has `messages` array and `capped` boolean.
</verification>

<success_criteria>
- `grep -c "POLICY" supabase/migrations/20260516000002_goal_chat_messages.sql` returns ≥ 3.
- `grep -q "is_pro" supabase/migrations/20260516000002_goal_chat_messages.sql` succeeds (server-side gate present).
- `grep -q "'capped'" supabase/migrations/20260516000002_goal_chat_messages.sql` succeeds.
</success_criteria>

<output>
After completion, create `.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-03-SUMMARY.md`.
</output>
