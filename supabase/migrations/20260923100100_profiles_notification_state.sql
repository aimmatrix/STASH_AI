-- profiles.notification_state / notification_state_at / logging_reminder_minutes
--
-- WHY: the server cannot tell HOW a user receives a push or a local reminder.
-- push_tokens exists for any deliverable permission (full or quiet: the client
-- registers a token whenever lib/notificationPermission.ts canDeliver() is
-- true), so it cannot tell a lock-screen user from a Notification-Centre-only
-- user; notification_state can. iOS provisional ("quiet") permission, which
-- the sign-up reminder step now requests with no pop-up, delivers silently to
-- Notification Centre only. The client mirrors its permission state and the
-- daily logging reminder time here so activation metrics and lifecycle
-- targeting can read them.
--
-- Written by the client, best-effort, through
-- lib/notificationPermission.ts syncNotificationStateToProfile() with
-- `.update({...}).eq('id', userId)` — never an upsert (an upsert sets
-- `id = EXCLUDED.id` and fails 42501 against the column grants).
--   notification_state        'none' | 'quiet' | 'full' | 'denied'
--                             (lib/notificationPermission.ts
--                             NOTIFICATION_PERMISSION_STATES — the CHECK list
--                             below must stay equal to it;
--                             __tests__/notificationStateMigration.test.ts pins it)
--   notification_state_at     when the client last wrote the state
--   logging_reminder_minutes  daily reminder time, minutes after local midnight
--                             (20:30 = 1230); NULL = no daily reminder / unknown
--
-- Strictly additive and nullable: NULL means "this client has not reported
-- yet", which is every user until the OTA lands. The client swallows the
-- "column does not exist" error before this migration is applied, so the
-- apply order relative to the OTA does not matter.
--
-- Staged only. Apply BY NAME through MCP apply_migration — never
-- `supabase db push` in this repo.
--
-- Rollback reference (pulled read-only from live 2026-09-23, project
-- inilmwnucqhxdnznlidt): none of the three columns exist on public.profiles;
-- information_schema.column_privileges has no row for them; no profiles
-- constraint name contains 'notification' or 'reminder'; `authenticated`
-- holds column-level UPDATE on 67 profiles columns (this adds 3).
-- Rollback:
--   revoke update (notification_state, notification_state_at, logging_reminder_minutes)
--     on public.profiles from authenticated;
--   alter table public.profiles
--     drop constraint if exists profiles_notification_state_check,
--     drop constraint if exists profiles_logging_reminder_minutes_check,
--     drop column if exists notification_state,
--     drop column if exists notification_state_at,
--     drop column if exists logging_reminder_minutes;

alter table public.profiles
    add column if not exists notification_state text,
    add column if not exists notification_state_at timestamptz,
    add column if not exists logging_reminder_minutes smallint;

do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conname = 'profiles_notification_state_check'
          and conrelid = 'public.profiles'::regclass
    ) then
        alter table public.profiles
            add constraint profiles_notification_state_check
            check (notification_state is null or notification_state in ('none','quiet','full','denied'));
    end if;

    if not exists (
        select 1 from pg_constraint
        where conname = 'profiles_logging_reminder_minutes_check'
          and conrelid = 'public.profiles'::regclass
    ) then
        alter table public.profiles
            add constraint profiles_logging_reminder_minutes_check
            check (logging_reminder_minutes is null or logging_reminder_minutes between 0 and 1439);
    end if;
end $$;

-- Column grants are mandatory for client-writable profiles columns.
-- RLS alone is NOT enough — without this the client update fails 42501.
grant update (notification_state, notification_state_at, logging_reminder_minutes) on public.profiles to authenticated;
