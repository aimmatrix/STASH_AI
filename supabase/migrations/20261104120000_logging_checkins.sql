-- NOT APPLIED — apply by name only after owner go; never db push.
--
-- public.logging_checkins: durable, user-owned "check-in facts" for the logging
-- habit (docs/strategy/logging-habit-plan-2026-11-03.md sections 2, 4, 12C).
--
-- A check-in fact records deliberate logging activity (a saved expense, a
-- reviewed scan/import, an "already up to date" confirmation, a balance check,
-- or an explicit no-spend declaration for one exact date). It is NEVER a
-- transaction and NEVER moves money: no balance trigger, no wallet RPC, no
-- budget effect. Transactions remain the money ledger.
--
--   credit_day  local calendar day the action was PERFORMED (activity credit;
--               at most one day of credit however many rows share it).
--   target_day  only for kind = 'no_spend': the exact date declared as no
--               spending. Required for no_spend, null otherwise.
--   op_id       client-minted idempotency key; unique per user, so an offline
--               replay or a lost response can never double-record.
--   time_zone / captured_at  preserved through offline replay so a late sync
--               never rewrites the local day the person acted on.
--   undone_at   set when the person undoes the action (soft undo, so the undo
--               itself is replayable and auditable).
--
-- Clients: SELECT and INSERT own rows; UPDATE own rows but ONLY undone_at
-- (column grant); no DELETE. Rows go when the auth user is deleted (cascade).
-- Strictly additive: a new table nothing existing reads, so old clients are
-- unaffected, and a new client treats a missing table as "local only".
--
-- Rollback:
--   drop table if exists public.logging_checkins;

create table if not exists public.logging_checkins (
    id          uuid primary key default gen_random_uuid(),
    user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
    op_id       text not null,
    kind        text not null
                check (kind in ('no_spend', 'expense_saved', 'scan_reviewed',
                                'import_reviewed', 'up_to_date', 'balance_checked')),
    credit_day  date not null,
    target_day  date null,
    time_zone   text not null,
    captured_at timestamptz not null,
    undone_at   timestamptz null,
    created_at  timestamptz not null default now(),
    constraint logging_checkins_user_op_key unique (user_id, op_id),
    constraint logging_checkins_no_spend_target_check
        check (kind <> 'no_spend' or target_day is not null)
);

create index if not exists logging_checkins_user_credit_day_idx
    on public.logging_checkins (user_id, credit_day);

create index if not exists logging_checkins_user_no_spend_target_idx
    on public.logging_checkins (user_id, target_day)
    where kind = 'no_spend';

alter table public.logging_checkins enable row level security;

drop policy if exists "logging_checkins_select_own" on public.logging_checkins;
create policy "logging_checkins_select_own" on public.logging_checkins
    for select to authenticated
    using (user_id = auth.uid());

drop policy if exists "logging_checkins_insert_own" on public.logging_checkins;
create policy "logging_checkins_insert_own" on public.logging_checkins
    for insert to authenticated
    with check (user_id = auth.uid());

drop policy if exists "logging_checkins_update_own" on public.logging_checkins;
create policy "logging_checkins_update_own" on public.logging_checkins
    for update to authenticated
    using (user_id = auth.uid())
    with check (user_id = auth.uid());

-- Column grants are mandatory: RLS alone does not limit WHICH columns an update
-- may touch. Clients may only set undone_at; every other column is immutable
-- once written. No delete policy and no delete grant.
revoke all on public.logging_checkins from anon, authenticated;
grant select, insert on public.logging_checkins to authenticated;
grant update (undone_at) on public.logging_checkins to authenticated;
