-- profiles.timezone — the user's IANA timezone name (e.g. 'Europe/London').
--
-- WHY: every server-side "day" (notify-runway-daily, challenge-daily-eval) was
-- computed in UTC while the app computes days in the user's local calendar. A
-- user far from UTC could see a runway push, or a challenge day verdict, roll
-- over up to a day early or late relative to what the app showed them. That gap
-- is why both cron functions ship UNSCHEDULED.
--
-- Nullable on purpose: NULL means "we have not heard from this client yet" and
-- every consumer falls back to UTC, which is exactly today's behaviour. So this
-- is strictly additive — nothing changes for a user until their app writes a
-- value on next launch.
--
-- Written silently by the client on app start (lib/timezoneSync.ts). There is no
-- setting for it: the device already knows, and asking would be a worse answer
-- than reading it.

alter table public.profiles
    add column if not exists timezone text;

-- Length-only validation. We deliberately do NOT constrain to a name list:
-- the IANA database gains zones over time, and rejecting a legitimate new zone
-- would silently break day computation for the user who lives there. The
-- consumers all fall back to UTC on an unrecognised name, so a junk value
-- degrades to today's behaviour rather than to an error.
do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conname = 'profiles_timezone_length_check'
          and conrelid = 'public.profiles'::regclass
    ) then
        alter table public.profiles
            add constraint profiles_timezone_length_check
            check (timezone is null or char_length(timezone) < 64);
    end if;
end $$;

-- Column grants are mandatory for client-writable profiles columns.
-- RLS alone is NOT enough — without this the client update silently fails.
grant update (timezone) on public.profiles to authenticated;
