-- Income mode: a first-class concept so the app can adapt to users without a salary.
--
-- `income_mode` is derived from `income_sources` by lib/incomeMode.ts#deriveIncomeMode.
-- 'unset' is the pre-existing-user state and is treated as salary-like by the client
-- until the user answers the catch-up card.

alter table public.profiles
    add column if not exists income_mode text not null default 'unset';

alter table public.profiles
    add column if not exists income_sources jsonb not null default '[]'::jsonb;

-- CHECK constraints are added separately so the migration is re-runnable and so an
-- existing column (from a partial apply) still gets validated.
do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conname = 'profiles_income_mode_check'
          and conrelid = 'public.profiles'::regclass
    ) then
        alter table public.profiles
            add constraint profiles_income_mode_check
            check (income_mode in ('salary', 'irregular', 'allowance', 'student', 'none', 'unset'));
    end if;

    if not exists (
        select 1 from pg_constraint
        where conname = 'profiles_income_sources_is_array'
          and conrelid = 'public.profiles'::regclass
    ) then
        alter table public.profiles
            add constraint profiles_income_sources_is_array
            check (jsonb_typeof(income_sources) = 'array');
    end if;
end $$;

-- Column grants are mandatory for client-writable profiles columns.
-- RLS alone is NOT enough — without these the client update silently fails.
grant update (income_mode, income_sources) on public.profiles to authenticated;

comment on column public.profiles.income_mode is
    'How money reaches this user: salary | irregular | allowance | student | none | unset. Derived from income_sources.';
comment on column public.profiles.income_sources is
    'Array of source tags the user multi-selected: job, pocket_money, student_loan, side_hustle, gifts, benefits, other, nothing_regular.';
