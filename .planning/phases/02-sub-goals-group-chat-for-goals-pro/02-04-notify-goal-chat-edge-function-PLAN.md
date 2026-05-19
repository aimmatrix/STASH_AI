---
phase: 02
plan: 04
type: execute
wave: 2
depends_on: ["02-03"]
files_modified:
  - supabase/migrations/20260516000003_chat_notification_dedup.sql
  - supabase/migrations/20260516000006_chat_notification_trailing_summary.sql
  - supabase/functions/notify-goal-chat-message/index.ts
autonomous: false
requirements: [D-19, D-20, D-22]
tags: [supabase, edge-function, push-notifications, chat]
must_haves:
  truths:
    - "Inserting a goal_chat_messages row results in a push notification to every OTHER member within ~10 seconds, PROVIDED app.settings.supabase_url and app.settings.service_role_key are set (Task 0 verifies this)"
    - "First message in a (sender, goal) window triggers an immediate push; subsequent messages within 30s are suppressed at the edge function and increment a counter"
    - "If a burst is followed by silence, a pg_cron trailing-summary job fires a follow-up push (e.g. '+4 more messages') within 60 seconds of the last suppressed message"
    - "The sender never receives a push for their own message"
  artifacts:
    - path: "supabase/functions/notify-goal-chat-message/index.ts"
      provides: "Edge function that fans out Expo pushes; performs in-function dedup with a 30-second window"
      contains: "notify-goal-chat-message"
    - path: "supabase/migrations/20260516000003_chat_notification_dedup.sql"
      provides: "goal_chat_notification_dedup table (with previously_pushed_count) + AFTER INSERT trigger that POSTs every insert to the edge function via pg_net"
      contains: "CREATE TABLE IF NOT EXISTS goal_chat_notification_dedup"
    - path: "supabase/migrations/20260516000006_chat_notification_trailing_summary.sql"
      provides: "pg_cron job that periodically sends trailing-summary pushes for windows where new messages accumulated after the last push"
      contains: "cron.schedule"
  key_links:
    - from: "INSERT on goal_chat_messages"
      to: "notify-goal-chat-message edge function"
      via: "Postgres trigger uses pg_net to POST every insert (dedup happens INSIDE the function, not in the trigger)"
      pattern: "AFTER INSERT ON goal_chat_messages"
    - from: "edge function dedup"
      to: "goal_chat_notification_dedup"
      via: "upsert per (goal_id, sender_id); decide push-or-suppress based on last_notified_at + window_started_at"
      pattern: "goal_chat_notification_dedup"
    - from: "pg_cron trailing summary"
      to: "Expo Push API"
      via: "cron job scans dedup rows with message_count > previously_pushed_count and last_notified_at older than 30s, sends '+N more' push"
      pattern: "previously_pushed_count"
---

<objective>
Stand up push notifications for new chat messages (D-19) with 30-second per-sender-per-goal batching (D-20) and self-exclusion (D-22).

**Architectural shape (revised after Blocker 3):**
- The trigger calls the edge function on EVERY insert (no dedup at trigger time).
- The edge function performs the dedup using the `goal_chat_notification_dedup` table:
  - If no active window OR the last push was sent more than 30s ago → send a push immediately, set `last_notified_at = now()`, reset `message_count = 1`, set `previously_pushed_count = 1`.
  - Otherwise (inside an active 30s window) → suppress the push but increment `message_count`. Do NOT update `last_notified_at`.
- A `pg_cron` job (every minute) scans for "trailing summary" cases — rows where `message_count > previously_pushed_count` AND `now() - last_notified_at > 30s` — and sends a `+N more messages` follow-up push, then sets `previously_pushed_count = message_count`.

This guarantees: the FIRST message in a burst is pushed, subsequent messages within 30s are silent, and trailing messages after the burst quiet down trigger a single "+N more" follow-up rather than appearing only when the app is reopened.

Purpose: Realtime feels good only if you also know about messages when the app is closed. Batching prevents push-storm UX when someone types five lines, AND the trailing summary prevents the "Sarah's #2..#6 silently disappeared" failure mode.
Output: Two migrations (dedup table + trigger; trailing-summary cron) + one new edge function + a non-autonomous Task 0 that verifies `app.settings.*` are provisioned.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-CONTEXT.md
@supabase/functions/notify-goal-contribution/index.ts
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-03-chat-schema-PLAN.md

<interfaces>
**Pattern from `notify-goal-contribution/index.ts`** (to mirror):
- Uses `requireAuthenticatedUser(req)` from `../_shared/auth.ts` to get `{ user, serviceClient }`.
- Reads goal row (`id, user_id, name, emoji`), reads `goal_contributors` to fan out (excluding sender), reads `push_tokens` for those user_ids.
- Posts to `https://exp.host/--/api/v2/push/send` with array of `{ to, sound, title, body, data }`.
- CORS via `getCorsHeaders(req)` against `ALLOWED_ORIGINS` list.
- Self-exclusion: filters contributors with `.neq('user_id', user.id)` and adds creator only if `creator !== sender`.

**Trigger-to-function plumbing:** Supabase Postgres has the `pg_net` extension (already enabled in this project per other migrations like `notify_card_payments_cron`). The trigger uses `net.http_post(url, headers, body)` to invoke the edge function asynchronously. The function URL is `${SUPABASE_URL}/functions/v1/notify-goal-chat-message`. **CRITICAL:** the trigger reads `current_setting('app.settings.supabase_url', true)` and `current_setting('app.settings.service_role_key', true)`. These settings MUST be provisioned at the database level via `ALTER DATABASE postgres SET ...` — Task 0 of this plan verifies that.

**pg_cron extension:** The supabase project ID is `inilmwnucqhxdnznlidt` (user memory). Verify pg_cron is enabled via the dashboard SQL editor before relying on it. If pg_cron is not available, document that trailing-summary pushes are a known gap and adjust the must_have truth to reflect that.

**Expo Push payload type discriminator:** Match existing convention — `data: { type: 'goal_chat_message', goal_id }`. Tap handler routing happens in plan 02-15.
</interfaces>
</context>

<tasks>

<task type="checkpoint:human-action" gate="blocking">
  <name>Task 0: Provision app.settings.supabase_url and app.settings.service_role_key in Postgres</name>
  <what-built>None yet — this is a precondition for the trigger added in Task 1.</what-built>
  <how-to-verify>
The trigger this plan installs reads two Postgres GUCs that must exist on the database:

1. Open the Supabase Dashboard SQL editor for project `inilmwnucqhxdnznlidt` (user memory: STASH_AI Supabase project).
2. Run these statements ONCE — replacing the values with the real project URL and service role key (do NOT commit either to git):
   ```sql
   ALTER DATABASE postgres SET app.settings.supabase_url = 'https://inilmwnucqhxdnznlidt.supabase.co';
   ALTER DATABASE postgres SET app.settings.service_role_key = '<service_role_key_from_dashboard>';
   ```
3. Reconnect (or open a fresh SQL editor tab) so the new GUCs take effect for the session, then verify:
   ```sql
   SELECT
       current_setting('app.settings.supabase_url',   true) IS NOT NULL AS url_set,
       current_setting('app.settings.service_role_key', true) IS NOT NULL AS key_set;
   ```
   Both columns MUST return `t`. If either is `f`, the trigger will silently bail and chat pushes will not fire.
4. After confirming, append a one-line entry to `.wolf/cerebrum.md` under `## Key Learnings`:
   `- **chat-push GUC settings (2026-05-16)** — every notify-* trigger that uses pg_net reads app.settings.supabase_url and app.settings.service_role_key. They are provisioned per-database via ALTER DATABASE postgres SET ... (Phase 02 plan 02-04 Task 0).`
  </how-to-verify>
  <resume-signal>Type "settings-provisioned" to continue, or "skip-pushes" if intentionally accepting no chat pushes in this environment.</resume-signal>
</task>

<task type="auto">
  <name>Task 1: Create dedup table and AFTER INSERT trigger (always posts, never dedups at trigger time)</name>
  <files>supabase/migrations/20260516000003_chat_notification_dedup.sql</files>
  <action>
Create `supabase/migrations/20260516000003_chat_notification_dedup.sql` with EXACTLY this content. Note the new `previously_pushed_count` column compared to the original draft — it is used by the trailing-summary cron in Task 3.

```sql
-- ============================================================================
-- Migration: Chat notification dedup + trigger (Phase 02 D-19, D-20 — revised)
-- ============================================================================
--
-- Backs the 30-second batching window for new-chat-message push notifications.
-- One row per (sender_id, goal_id) "burst". The edge function reads/writes
-- this row to decide whether to send a single push or suppress and increment.
--
-- previously_pushed_count tracks the message_count value AT THE TIME OF THE
-- LAST PUSH. A trailing-summary cron job (added in migration 20260516000006)
-- compares message_count vs previously_pushed_count and sends a "+N more"
-- follow-up when they diverge AND the window has gone quiet for >30s.
--
-- AFTER INSERT trigger on goal_chat_messages POSTs EVERY insert to the edge
-- function via pg_net (the edge function — not the trigger — handles dedup).
--
-- Safe to re-run.
-- ============================================================================

CREATE TABLE IF NOT EXISTS goal_chat_notification_dedup (
    id                     UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    goal_id                UUID        NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    sender_id              UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    window_started_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_notified_at       TIMESTAMPTZ,
    message_count          INT         NOT NULL DEFAULT 0,
    previously_pushed_count INT        NOT NULL DEFAULT 0,

    CONSTRAINT goal_chat_dedup_unique UNIQUE (goal_id, sender_id)
);

CREATE INDEX IF NOT EXISTS idx_goal_chat_dedup_window
    ON goal_chat_notification_dedup (window_started_at);

-- Trailing-summary cron uses this index to cheaply find rows that need a follow-up push.
CREATE INDEX IF NOT EXISTS idx_goal_chat_dedup_trailing
    ON goal_chat_notification_dedup (last_notified_at)
    WHERE message_count > previously_pushed_count;

COMMENT ON TABLE goal_chat_notification_dedup IS
    'One row per (goal, sender) representing an in-flight 30-second batching '
    'window for chat notifications. message_count is the total inserts in the '
    'window so far; previously_pushed_count is the value at the time of the '
    'last push. Trailing-summary cron sends a "+N more" follow-up when they '
    'diverge AND the window has been quiet for >30s. Phase 02 D-20.';

-- ----------------------------------------------------------------------------
-- AFTER INSERT trigger: async POST to the edge function for EVERY insert.
-- Dedup decisions happen INSIDE the edge function — the trigger is dumb.
--
-- Requires:
--   - pg_net extension enabled (already enabled — see prior migrations).
--   - app.settings.supabase_url AND app.settings.service_role_key set via
--     ALTER DATABASE postgres SET app.settings.* — verified by Plan 02-04
--     Task 0 (checkpoint:human-action). If unset, the trigger logs a WARNING
--     and returns NEW (does not abort the INSERT).
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION trigger_notify_goal_chat_message()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_url  TEXT := current_setting('app.settings.supabase_url', true) ||
                   '/functions/v1/notify-goal-chat-message';
    v_key  TEXT := current_setting('app.settings.service_role_key', true);
BEGIN
    IF v_url IS NULL OR v_key IS NULL THEN
        RAISE WARNING 'notify-goal-chat-message: app.settings.supabase_url or service_role_key is null; skipping push fanout for message %', NEW.id;
        RETURN NEW;
    END IF;

    PERFORM net.http_post(
        url := v_url,
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || v_key
        ),
        body := jsonb_build_object('message_id', NEW.id)
    );

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_goal_chat_message ON goal_chat_messages;
CREATE TRIGGER trg_notify_goal_chat_message
    AFTER INSERT ON goal_chat_messages
    FOR EACH ROW
    EXECUTE FUNCTION trigger_notify_goal_chat_message();

COMMENT ON FUNCTION trigger_notify_goal_chat_message IS
    'AFTER INSERT trigger that POSTs the new message id to the notify-goal-chat-'
    'message edge function via pg_net. Async; never blocks the insert. Edge '
    'function performs dedup. Phase 02 D-19.';
```
  </action>
  <verify>
    <automated>grep -q "CREATE TABLE IF NOT EXISTS goal_chat_notification_dedup" supabase/migrations/20260516000003_chat_notification_dedup.sql &amp;&amp; grep -q "previously_pushed_count" supabase/migrations/20260516000003_chat_notification_dedup.sql &amp;&amp; grep -q "AFTER INSERT ON goal_chat_messages" supabase/migrations/20260516000003_chat_notification_dedup.sql &amp;&amp; grep -q "net.http_post" supabase/migrations/20260516000003_chat_notification_dedup.sql</automated>
  </verify>
  <done>Dedup table (with previously_pushed_count) + trigger function + trigger created. Trigger is async (pg_net), never blocks INSERT, posts EVERY row to the edge function. Bails with a WARNING (not an error) when GUC settings are missing.</done>
</task>

<task type="auto">
  <name>Task 2: Create notify-goal-chat-message edge function (in-function dedup, 30s window)</name>
  <files>supabase/functions/notify-goal-chat-message/index.ts</files>
  <action>
Create `supabase/functions/notify-goal-chat-message/index.ts` with EXACTLY this content. This follows the EXACT pattern of `notify-goal-contribution/index.ts` (CORS headers, json helper, AuthError handling) but reads a `message_id` instead of a `contribution_id` and implements the in-function 30-second dedup.

```typescript
// supabase/functions/notify-goal-chat-message/index.ts
// Supabase Edge Function — Deno Runtime
// Fans out Expo push notifications when a goal_chat_messages row is inserted.
// In-function dedup: the FIRST message of a (sender, goal) window triggers a
// push; subsequent messages within 30 seconds increment message_count but do
// NOT trigger a push (trailing-summary cron handles the follow-up). Phase 02
// D-19/D-20/D-22.

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

const BATCH_WINDOW_SECONDS = 30;

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    };
}

const json = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

interface NotifyPayload {
    message_id: string;
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

    let serviceClient: SupabaseClient | null = null;

    try {
        const authCtx = await requireAuthenticatedUser(req);
        serviceClient = authCtx.serviceClient;

        const body: NotifyPayload = await req.json();
        const messageId = body?.message_id?.trim();
        if (!messageId) return json({ error: 'Missing message_id' }, 400, req);

        // ── 1. Load the message ──────────────────────────────────────────
        const { data: message, error: msgErr } = await serviceClient
            .from('goal_chat_messages')
            .select('id, goal_id, sender_id, body, created_at')
            .eq('id', messageId)
            .maybeSingle();

        if (msgErr) {
            console.error('Failed to fetch message:', msgErr);
            return json({ error: 'Failed to fetch message' }, 500, req);
        }
        if (!message) return json({ sent: 0, reason: 'message_not_found' }, 200, req);

        const { goal_id: goalId, sender_id: senderId } = message;
        const nowIso = new Date().toISOString();

        // ── 2. Read or create the dedup row ──────────────────────────────
        const { data: existing } = await serviceClient
            .from('goal_chat_notification_dedup')
            .select('id, window_started_at, last_notified_at, message_count, previously_pushed_count')
            .eq('goal_id', goalId)
            .eq('sender_id', senderId)
            .maybeSingle();

        // Determine: is there an active 30-second window with a recent push?
        let shouldNotify = true;
        let newMessageCount = 1;
        let dedupId: string | null = existing?.id ?? null;

        if (existing) {
            const lastNotifiedMs = existing.last_notified_at
                ? new Date(existing.last_notified_at).getTime()
                : 0;
            const ageSeconds = (Date.now() - lastNotifiedMs) / 1000;

            if (existing.last_notified_at && ageSeconds < BATCH_WINDOW_SECONDS) {
                // Active window with a recent push → suppress, just increment counter.
                shouldNotify = false;
                newMessageCount = (existing.message_count ?? 0) + 1;
                await serviceClient
                    .from('goal_chat_notification_dedup')
                    .update({ message_count: newMessageCount })
                    .eq('id', existing.id);
            } else {
                // No active window (either expired or never pushed) → push and reset counters.
                newMessageCount = 1;
                await serviceClient
                    .from('goal_chat_notification_dedup')
                    .update({
                        window_started_at: nowIso,
                        last_notified_at: nowIso,
                        message_count: 1,
                        previously_pushed_count: 1,
                    })
                    .eq('id', existing.id);
            }
        } else {
            // First-ever message for this (goal, sender) → push and create row.
            const { data: inserted } = await serviceClient
                .from('goal_chat_notification_dedup')
                .insert({
                    goal_id: goalId,
                    sender_id: senderId,
                    window_started_at: nowIso,
                    last_notified_at: nowIso,
                    message_count: 1,
                    previously_pushed_count: 1,
                })
                .select('id')
                .single();
            dedupId = inserted?.id ?? null;
        }

        if (!shouldNotify) {
            return json({ sent: 0, reason: 'batched', dedup_id: dedupId, message_count: newMessageCount }, 200, req);
        }

        // ── 3. Resolve recipients (every member except sender — D-22) ────
        const { data: goalRow, error: goalErr } = await serviceClient
            .from('goals')
            .select('id, user_id, name, emoji')
            .eq('id', goalId)
            .single();

        if (goalErr || !goalRow) {
            console.error('Failed to fetch goal:', goalErr);
            return json({ error: 'Failed to fetch goal' }, 500, req);
        }

        const { data: contributors, error: cErr } = await serviceClient
            .from('goal_contributors')
            .select('user_id')
            .eq('goal_id', goalId)
            .neq('user_id', senderId);
        if (cErr) {
            console.error('Failed to fetch contributors:', cErr);
            return json({ error: 'Failed to fetch contributors' }, 500, req);
        }

        const userIds = new Set<string>((contributors ?? []).map((c: { user_id: string }) => c.user_id));
        if (goalRow.user_id && goalRow.user_id !== senderId) userIds.add(goalRow.user_id);
        if (userIds.size === 0) return json({ sent: 0, reason: 'no_other_members' }, 200, req);

        // ── 4. Sender display name (first name) ──────────────────────────
        const { data: senderProfile } = await serviceClient
            .from('profiles')
            .select('full_name, name')
            .eq('id', senderId)
            .maybeSingle();
        const rawName: string =
            (senderProfile?.full_name && String(senderProfile.full_name).trim()) ||
            (senderProfile?.name && String(senderProfile.name).trim()) ||
            'Someone';
        const senderName = rawName.split(' ')[0];

        // ── 5. Push tokens ───────────────────────────────────────────────
        const { data: tokens, error: tokErr } = await serviceClient
            .from('push_tokens')
            .select('token')
            .in('user_id', Array.from(userIds));
        if (tokErr) {
            console.error('Failed to fetch push tokens:', tokErr);
            return json({ error: 'Failed to fetch push tokens' }, 500, req);
        }
        if (!tokens || tokens.length === 0) return json({ sent: 0, reason: 'no_tokens' }, 200, req);

        // ── 6. Body: first-message preview ───────────────────────────────
        // shouldNotify=true ⇒ this is the leading push of a (sender, goal) window.
        // Always use single-message phrasing here. Trailing summary handles "+N more".
        const goalTitle = `${goalRow.emoji ?? ''} ${goalRow.name}`.trim();
        const bodyText = `${senderName}: ${truncate(message.body, 120)}`;

        const messages = tokens.map((t: { token: string }) => ({
            to: t.token,
            sound: 'default',
            title: goalTitle,
            body: bodyText,
            data: { type: 'goal_chat_message', goal_id: goalId },
        }));

        const expoRes = await fetch('https://exp.host/--/api/v2/push/send', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'Accept-Encoding': 'gzip, deflate',
            },
            body: JSON.stringify(messages),
        });
        if (!expoRes.ok) {
            const errText = await expoRes.text();
            console.error('Expo push failed:', errText);
            return json({ error: 'Expo push API error', detail: errText }, 502, req);
        }

        return json({ sent: messages.length, reason: 'leading' }, 200, req);
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, getCorsHeaders(req));
        console.error('notify-goal-chat-message error:', err);
        return json({ error: 'Internal server error' }, 500, req);
    }
});

function truncate(s: string, n: number): string {
    if (!s) return '';
    return s.length <= n ? s : s.slice(0, n - 1) + '…';
}
```
  </action>
  <verify>
    <automated>test -f supabase/functions/notify-goal-chat-message/index.ts &amp;&amp; grep -q "notify-goal-chat-message" supabase/functions/notify-goal-chat-message/index.ts &amp;&amp; grep -q "BATCH_WINDOW_SECONDS = 30" supabase/functions/notify-goal-chat-message/index.ts &amp;&amp; grep -q "type: 'goal_chat_message'" supabase/functions/notify-goal-chat-message/index.ts &amp;&amp; grep -q "neq('user_id', senderId)" supabase/functions/notify-goal-chat-message/index.ts &amp;&amp; grep -q "previously_pushed_count" supabase/functions/notify-goal-chat-message/index.ts</automated>
  </verify>
  <done>Function exists, exports a Deno.serve handler, performs in-function dedup (active window with recent push ⇒ suppress + increment; otherwise push + reset counters), excludes sender, uses the canonical `_shared/auth.ts` helpers, `type: 'goal_chat_message'` push payload discriminator, and writes `previously_pushed_count` so the trailing-summary cron can find rows that need a follow-up.</done>
</task>

<task type="auto">
  <name>Task 3: Add pg_cron trailing-summary job</name>
  <files>supabase/migrations/20260516000006_chat_notification_trailing_summary.sql</files>
  <action>
Create `supabase/migrations/20260516000006_chat_notification_trailing_summary.sql` with EXACTLY this content. This migration registers a pg_cron job (every minute) that scans for dedup rows where `message_count > previously_pushed_count` AND the window has gone quiet for >30s, then fires "+N more messages" follow-up pushes by invoking the same edge function with a special marker.

```sql
-- ============================================================================
-- Migration: Trailing-summary cron for chat notifications (Phase 02 D-20)
-- ============================================================================
--
-- Handles the "burst then silence" case:
--   - At t=0  Sarah sends msg #1 → push fires, message_count=1, previously_pushed_count=1.
--   - At t=2  Sarah sends msg #2 → suppressed in-function, message_count=2.
--   - At t=8  Sarah sends msg #3 → suppressed in-function, message_count=3.
--   - (silence)
--   - At t=40 cron sees message_count(3) > previously_pushed_count(1)
--             AND now() - last_notified_at = 40s > 30s window
--             → fires a "+2 more messages" follow-up push and sets
--               previously_pushed_count = 3.
--
-- Requires:
--   - pg_cron extension enabled. If pg_cron is NOT available on this
--     project, this migration FAILS LOUDLY rather than silently — the
--     planner explicitly flagged trailing summaries as a non-negotiable
--     correctness requirement.
--   - app.settings.supabase_url AND app.settings.service_role_key set
--     (see Plan 02-04 Task 0).
--   - notify-goal-chat-message edge function accepts an optional
--     `trailing_dedup_id` field in the POST body to trigger the
--     follow-up push branch (added below).
--
-- Safe to re-run.
-- ============================================================================

-- Ensure pg_cron is available. We do NOT attempt to create the extension
-- here — that requires superuser. If it is missing, the migration aborts.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        RAISE EXCEPTION 'pg_cron extension required for trailing-summary chat pushes (Phase 02 D-20). Enable it via the Supabase dashboard before running this migration.'
            USING ERRCODE = 'P0001';
    END IF;
END$$;

-- ----------------------------------------------------------------------------
-- chat_notification_trailing_summary() — fires "+N more" follow-ups.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION chat_notification_trailing_summary()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    r            RECORD;
    v_url        TEXT := current_setting('app.settings.supabase_url', true) ||
                         '/functions/v1/notify-goal-chat-message';
    v_key        TEXT := current_setting('app.settings.service_role_key', true);
BEGIN
    IF v_url IS NULL OR v_key IS NULL THEN
        RAISE WARNING 'chat_notification_trailing_summary: app.settings.* not set; skipping run';
        RETURN;
    END IF;

    FOR r IN
        SELECT id, message_count, previously_pushed_count
        FROM goal_chat_notification_dedup
        WHERE message_count > previously_pushed_count
          AND last_notified_at IS NOT NULL
          AND NOW() - last_notified_at > INTERVAL '30 seconds'
    LOOP
        -- Mark as pushed BEFORE firing so a concurrent INSERT doesn't get
        -- double-counted between fire-and-update.
        UPDATE goal_chat_notification_dedup
        SET previously_pushed_count = message_count,
            last_notified_at        = NOW()
        WHERE id = r.id;

        PERFORM net.http_post(
            url := v_url,
            headers := jsonb_build_object(
                'Content-Type', 'application/json',
                'Authorization', 'Bearer ' || v_key
            ),
            body := jsonb_build_object(
                'trailing_dedup_id', r.id,
                'extra_count',       r.message_count - r.previously_pushed_count
            )
        );
    END LOOP;
END;
$$;

COMMENT ON FUNCTION chat_notification_trailing_summary IS
    'Sends trailing-summary push notifications for chat bursts that ended in '
    'silence. Run every minute by pg_cron. Phase 02 D-20.';

-- ----------------------------------------------------------------------------
-- pg_cron schedule: every minute.
-- ----------------------------------------------------------------------------
-- cron.schedule is idempotent only by job name; remove any prior schedule first.
SELECT cron.unschedule('chat_notification_trailing_summary')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'chat_notification_trailing_summary');

SELECT cron.schedule(
    'chat_notification_trailing_summary',
    '* * * * *',
    $cron$ SELECT public.chat_notification_trailing_summary(); $cron$
);
```

Then **extend `supabase/functions/notify-goal-chat-message/index.ts` (the file from Task 2) by adding a branch at the top of the request handler that handles trailing-summary calls.** Replace the section from `const body: NotifyPayload = await req.json();` through the end of the `if (!message)` early-return with this extended logic (keep everything else identical):

```typescript
interface NotifyPayload {
    message_id?: string;
    trailing_dedup_id?: string;
    extra_count?: number;
}

// ...

const payload: NotifyPayload = await req.json();

// ── Branch A: trailing-summary call from pg_cron ─────────────────────
if (payload.trailing_dedup_id) {
    const dedupId = payload.trailing_dedup_id;
    const extra = Math.max(1, Number(payload.extra_count ?? 1));

    const { data: dedupRow } = await serviceClient
        .from('goal_chat_notification_dedup')
        .select('goal_id, sender_id')
        .eq('id', dedupId)
        .maybeSingle();
    if (!dedupRow) return json({ sent: 0, reason: 'dedup_not_found' }, 200, req);

    const { data: goalRow } = await serviceClient
        .from('goals')
        .select('id, name, emoji, user_id')
        .eq('id', dedupRow.goal_id)
        .maybeSingle();
    if (!goalRow) return json({ sent: 0, reason: 'goal_not_found' }, 200, req);

    const { data: contributors } = await serviceClient
        .from('goal_contributors')
        .select('user_id')
        .eq('goal_id', goalRow.id)
        .neq('user_id', dedupRow.sender_id);

    const userIds = new Set<string>((contributors ?? []).map((c: { user_id: string }) => c.user_id));
    if (goalRow.user_id && goalRow.user_id !== dedupRow.sender_id) userIds.add(goalRow.user_id);
    if (userIds.size === 0) return json({ sent: 0, reason: 'no_other_members' }, 200, req);

    const { data: senderProfile } = await serviceClient
        .from('profiles')
        .select('full_name, name')
        .eq('id', dedupRow.sender_id)
        .maybeSingle();
    const rawName: string =
        (senderProfile?.full_name && String(senderProfile.full_name).trim()) ||
        (senderProfile?.name && String(senderProfile.name).trim()) ||
        'Someone';
    const senderName = rawName.split(' ')[0];

    const { data: tokens } = await serviceClient
        .from('push_tokens')
        .select('token')
        .in('user_id', Array.from(userIds));
    if (!tokens || tokens.length === 0) return json({ sent: 0, reason: 'no_tokens' }, 200, req);

    const goalTitle = `${goalRow.emoji ?? ''} ${goalRow.name}`.trim();
    const bodyText  = `${senderName} sent ${extra} more message${extra === 1 ? '' : 's'} to ${goalRow.name}`;

    const messages = tokens.map((t: { token: string }) => ({
        to: t.token,
        sound: 'default',
        title: goalTitle,
        body: bodyText,
        data: { type: 'goal_chat_message', goal_id: goalRow.id },
    }));

    const expoRes = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'Accept-Encoding': 'gzip, deflate' },
        body: JSON.stringify(messages),
    });
    if (!expoRes.ok) {
        const errText = await expoRes.text();
        return json({ error: 'Expo push API error', detail: errText }, 502, req);
    }
    return json({ sent: messages.length, reason: 'trailing_summary', extra }, 200, req);
}

// ── Branch B: normal per-message call ────────────────────────────────
const messageId = payload.message_id?.trim();
if (!messageId) return json({ error: 'Missing message_id or trailing_dedup_id' }, 400, req);

// ... existing per-message logic continues unchanged from here ...
```

When Task 2's file is edited to add Branch A, the existing per-message logic becomes Branch B with no other behavioural changes — only the `body` payload type is widened and an early branch added.
  </action>
  <verify>
    <automated>test -f supabase/migrations/20260516000006_chat_notification_trailing_summary.sql &amp;&amp; grep -q "cron.schedule" supabase/migrations/20260516000006_chat_notification_trailing_summary.sql &amp;&amp; grep -q "chat_notification_trailing_summary" supabase/migrations/20260516000006_chat_notification_trailing_summary.sql &amp;&amp; grep -q "previously_pushed_count = message_count" supabase/migrations/20260516000006_chat_notification_trailing_summary.sql &amp;&amp; grep -q "trailing_dedup_id" supabase/functions/notify-goal-chat-message/index.ts</automated>
  </verify>
  <done>pg_cron job registered (every minute); SQL function scans for `message_count > previously_pushed_count` AND quiet >30s; edge function accepts trailing_dedup_id branch and sends "+N more messages" push. Migration fails loudly if pg_cron extension is missing.</done>
</task>

</tasks>

<verification>
- Migration creates dedup table (with previously_pushed_count), dedup indexes, trigger function, AFTER INSERT trigger.
- Edge function created at `supabase/functions/notify-goal-chat-message/index.ts` with TWO branches (leading per-message + trailing-summary).
- Self-exclusion present (`.neq('user_id', senderId)` + creator check) in BOTH branches.
- 30-second batching constant present.
- pg_net is used for async trigger → no INSERT blocking.
- pg_cron job registered to call the trailing-summary SQL function every minute.
- Task 0 (checkpoint) ensures app.settings.* GUCs are provisioned before any of the above is exercised.
</verification>

<success_criteria>
- New file `supabase/functions/notify-goal-chat-message/index.ts` exists.
- New migration `supabase/migrations/20260516000003_chat_notification_dedup.sql` exists.
- New migration `supabase/migrations/20260516000006_chat_notification_trailing_summary.sql` exists.
- `grep -c "goal_chat" supabase/functions/notify-goal-chat-message/index.ts` returns ≥ 5.
- `grep -q "trailing_dedup_id" supabase/functions/notify-goal-chat-message/index.ts` succeeds.
</success_criteria>

<output>
After completion, create `.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-04-SUMMARY.md`.
</output>
