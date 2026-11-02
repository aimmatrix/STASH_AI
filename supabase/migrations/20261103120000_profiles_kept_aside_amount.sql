-- profiles.kept_aside_amount: money the user keeps in their account, untouched,
-- until payday (docs/design/bills-reserve-buffer/BUILD-PLAN.md, step 2).
--
-- WHY: the daily/weekly safe-to-spend figure (lib/safeToSpend.ts) took bills off
-- the user's cash but had no way to leave a cushion. This is one amount, taken
-- off the CASH side of the engine once, alongside bills. It never shrinks bills;
-- when it doesn't fit, it is only partly covered and the figure reads £0.
-- Weekly-plan accounts already keep the same amount in
-- weekly_plans.protected_amount (20260912120000) and keep using it; this column
-- is for everyone else. Same type and rule as that column.
--
-- Written by the client through lib/keptAsideSave.ts saveKeptAside() with
-- `.update({ kept_aside_amount }).eq('id', userId)` — never an upsert (an upsert
-- sets `id = EXCLUDED.id` and fails 42501 against the column grants). Read by a
-- separate, error-tolerant query (lib/keptAside.ts fetchKeptAside), so the app
-- can ship before this is applied: a missing column reads as 0.
--
-- Strictly additive, default 0: nobody's figure moves until they set an amount.
--
-- Staged only. Apply BY NAME through MCP apply_migration — never
-- `supabase db push` in this repo.
--
-- Rollback:
--   revoke update (kept_aside_amount) on public.profiles from authenticated;
--   alter table public.profiles
--     drop constraint if exists profiles_kept_aside_amount_check,
--     drop column if exists kept_aside_amount;

alter table public.profiles
    add column if not exists kept_aside_amount numeric(14,2) not null default 0;

do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conname = 'profiles_kept_aside_amount_check'
          and conrelid = 'public.profiles'::regclass
    ) then
        alter table public.profiles
            add constraint profiles_kept_aside_amount_check
            check (kept_aside_amount >= 0);
    end if;
end $$;

-- Column grants are mandatory for client-writable profiles columns.
-- RLS alone is NOT enough — without this the client update fails 42501.
grant update (kept_aside_amount) on public.profiles to authenticated;
