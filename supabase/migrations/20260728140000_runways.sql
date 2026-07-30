-- Runways — "a stretch of money that has to last".
--
-- Lump-sum countdown budgeting: "I've got £120 and it needs to last until the
-- 15th." One active runway per user; the daily safe-to-spend number is derived
-- client-side by lib/runway.ts from this row plus the user's expense rows, so
-- nothing here stores a computed figure that could go stale.
--
-- STAGED — the user applies migrations. The client degrades cleanly if this
-- has not been applied yet: every read goes through lib/runwayStore.ts, which
-- treats a missing-table error as "no runway" and hides the feature.

create table if not exists public.runways (
    id              uuid primary key default gen_random_uuid(),
    user_id         uuid not null references auth.users(id) on delete cascade,
    starting_amount numeric not null check (starting_amount > 0),
    currency        text not null,
    start_date      date not null default current_date,
    end_date        date not null,
    -- Free text: 'until student loan drops', 'til payday', ''.
    reason          text,
    status          text not null default 'active'
                        check (status in ('active', 'completed', 'abandoned')),
    outcome         text check (outcome in ('made_it', 'ran_out')),
    -- Money that landed DURING the stretch and the user chose to add.
    -- starting_amount stays immutable so end-of-runway stats stay honest
    -- ("you made £120 last 11 days" must not silently become £160).
    -- Shape: [{ "amount": 40, "date": "2026-07-30", "transaction_id": "..." }]
    topups          jsonb not null default '[]'::jsonb,
    created_at      timestamptz not null default now(),
    check (end_date > start_date)
);

-- Re-runnable guards for a partially-applied earlier attempt.
do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conname = 'runways_topups_is_array'
          and conrelid = 'public.runways'::regclass
    ) then
        alter table public.runways
            add constraint runways_topups_is_array
            check (jsonb_typeof(topups) = 'array');
    end if;
end $$;

-- One active runway per user. A partial unique index (rather than a plain
-- unique) so a user can accumulate any number of completed/abandoned rows —
-- that history IS the Pro upsell.
create unique index if not exists runways_one_active_per_user
    on public.runways (user_id)
    where status = 'active';

-- History screen reads newest-first per user.
create index if not exists runways_user_created_idx
    on public.runways (user_id, created_at desc);

alter table public.runways enable row level security;

drop policy if exists runways_select on public.runways;
create policy runways_select on public.runways
    for select using ((select auth.uid()) = user_id);

drop policy if exists runways_insert on public.runways;
create policy runways_insert on public.runways
    for insert with check ((select auth.uid()) = user_id);

drop policy if exists runways_update on public.runways;
create policy runways_update on public.runways
    for update using ((select auth.uid()) = user_id)
                with check ((select auth.uid()) = user_id);

-- No delete policy: a runway is a record of a stretch the user lived through.
-- "Abandon" sets status='abandoned' rather than removing the row, so the leak
-- analysis behind the Pro history upsell keeps its data.

grant select, insert, update on public.runways to authenticated;

comment on table public.runways is
    'Lump-sum countdown budgeting: a fixed amount that has to last until a date. Math lives in lib/runway.ts.';
comment on column public.runways.starting_amount is
    'IMMUTABLE once created. Money added mid-stretch goes into topups so end-of-runway stats stay honest.';
comment on column public.runways.topups is
    'Array of {amount, date, transaction_id?} appended when the user confirms a mid-runway income prompt.';
comment on column public.runways.outcome is
    'Resolved lazily on next app open when end_date has passed: made_it (money left) | ran_out.';

-- The badge hooks/useAchievements.ts awards for surviving a stretch. Seeded
-- here (same ON CONFLICT shape as seed_v1_badges_and_policy.sql) because the
-- client resolves slug → uuid from this table: without the row, the badge
-- simply never appears rather than erroring.
insert into badges (slug, name, description, icon_url, criteria) values
(
    'made-it-last',
    'Made It Last',
    'Made a fixed amount stretch all the way to the finish line.',
    null,
    '{"type": "runway_completed"}'::jsonb
)
on conflict (slug) do nothing;
