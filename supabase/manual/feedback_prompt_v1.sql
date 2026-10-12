-- supabase/manual/feedback_prompt_v1.sql
--
-- OWNER runs manually with the service role; app_config is SELECT-only for clients.
--
-- NOT a migration. Never move this file under supabase/migrations and never run
-- it through `supabase db push`: each stage is a deliberate production switch,
-- run by hand (SQL editor or MCP execute_sql), one stage at a time, after the
-- release-device QA in final_design.md §G (iOS/Android, VoiceOver/TalkBack,
-- Arabic, large text).
--
-- What it controls: the post-Quick-Expense feedback card (components/
-- FeedbackPromptCard.tsx). The app reads the `feedback_prompt_v1` row of
-- public.app_config (columns: key text PRIMARY KEY, value jsonb NOT NULL,
-- updated_at timestamptz, from 20260921120000_app_config_min_supported_build.sql)
-- with a 1 h cache and FAILS CLOSED: no row, a read error, a timeout or a bad
-- shape all mean "disabled". Every numeric field is clamped to the app's code
-- floors, so this row can only make asks rarer, never more frequent.
--
-- Stages:
--   0  no row                                   dark (the shipped default)
--   1  enabled: true,  audience: "internal"     only profiles.is_internal accounts
--   2  audience: "all"                          everyone eligible
--   kill switch: enabled: false                 off for everyone within the 1 h cache
--
-- Every statement below is commented out on purpose. Uncomment ONE block, run
-- it, then run the read-back. A stage-2 or kill-switch UPDATE on a missing row
-- changes 0 rows (stage 0 stays dark); run stage 1 first.


-- ── Stage 1: enable for internal accounts only ───────────────────────────────
-- Upsert, so re-running it after a kill switch re-enables internal-only.
--
-- INSERT INTO public.app_config (key, value, updated_at)
-- VALUES (
--     'feedback_prompt_v1',
--     '{
--         "enabled": true,
--         "audience": "internal",
--         "questions": {
--             "expense_log.intent": { "enabled": true },
--             "account.discovery": { "enabled": true }
--         },
--         "min_account_age_hours": 72,
--         "journey_cooldown_days": 14,
--         "global_cooldown_days": 7,
--         "max_asks_per_60d": 3
--     }'::jsonb,
--     now()
-- )
-- ON CONFLICT (key) DO UPDATE
--     SET value = EXCLUDED.value,
--         updated_at = now();


-- ── Stage 2: open to all eligible accounts ───────────────────────────────────
--
-- UPDATE public.app_config
--    SET value = jsonb_set(value, '{audience}', '"all"'::jsonb),
--        updated_at = now()
--  WHERE key = 'feedback_prompt_v1';


-- ── Kill switch: disable for everyone ────────────────────────────────────────
-- Keeps the rest of the row, so turning it back on is stage 1 or a jsonb_set
-- of "enabled" to true.
--
-- UPDATE public.app_config
--    SET value = jsonb_set(value, '{enabled}', 'false'::jsonb),
--        updated_at = now()
--  WHERE key = 'feedback_prompt_v1';


-- ── Read-back: confirm what the app will see ─────────────────────────────────
--
-- SELECT key, value, updated_at
--   FROM public.app_config
--  WHERE key = 'feedback_prompt_v1';
