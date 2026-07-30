-- Goal priority — High / Medium / Low, set per goal.
--
-- Two storage locations, one resolved value:
--
--   * OWNED, NON-SHARED goals  → `goals.priority` (this column). One owner, one
--     answer, so the priority lives on the row itself.
--
--   * SHARED goals             → `goal_member_prefs.priority`. Priority is a
--     *per-viewer* preference ("what does this goal mean to ME"), not group
--     state. Writing it onto the shared row would let one member silently
--     re-rank the goal for everyone else — and non-owners can't UPDATE the row
--     anyway (`goals_owner_update` is `auth.uid() = user_id`).
--
-- Callers never branch on this themselves: `resolveGoalPriority()` in
-- lib/goalPriority.ts returns a single `priority` for any goal.
--
-- Backfill: every existing goal becomes 'medium'. Deliberately NOT inferred
-- from target amount — a big target is not the same thing as an important one,
-- and guessing wrong here silently mis-routes the user's spare money.
--
-- Grants: `goals` already carries a table-level UPDATE grant for `authenticated`
-- (verified against the live DB), so the new column needs no column-level grant.
-- The `goal_member_prefs` grants below are explicit because the table is new.

begin;

-- ── 1. goals.priority ────────────────────────────────────────────────────────

alter table public.goals
    add column if not exists priority text not null default 'medium'
        check (priority in ('high', 'medium', 'low'));

comment on column public.goals.priority is
    'High/medium/low importance for OWNED, non-shared goals. Shared goals store '
    'the viewer''s own priority in goal_member_prefs instead. Drives spare-money '
    'routing, goals-list ordering, AI context, and nudge cadence.';

-- Partial index: the only priority the ordering code ever needs to seek is
-- 'high' (spare-money routing + "top high goal" dashboard surfaces).
create index if not exists goals_user_high_priority_idx
    on public.goals (user_id)
    where priority = 'high' and parent_goal_id is null;

-- ── 2. goal_member_prefs (per-viewer priority for shared goals) ───────────────

create table if not exists public.goal_member_prefs (
    goal_id    uuid not null references public.goals (id) on delete cascade,
    user_id    uuid not null references auth.users (id) on delete cascade,
    priority   text not null default 'medium'
        check (priority in ('high', 'medium', 'low')),
    updated_at timestamptz not null default now(),
    primary key (goal_id, user_id)
);

comment on table public.goal_member_prefs is
    'Per-viewer preferences on a goal. Today: priority for SHARED goals, where '
    'importance is personal rather than group state. One row per (goal, viewer); '
    'absent row = medium.';

create index if not exists goal_member_prefs_user_idx
    on public.goal_member_prefs (user_id);

alter table public.goal_member_prefs enable row level security;

-- Own rows only, all four verbs. Intentionally does NOT re-check goal
-- visibility: a pref row for a goal the viewer can no longer see is inert
-- (nothing reads it without joining `goals`, which is itself RLS-filtered),
-- and subquerying `goals` here would re-introduce the policy cycle that
-- 20260417000000_fix_goals_rls_recursion.sql was written to break.
drop policy if exists "goal_member_prefs_own_select" on public.goal_member_prefs;
create policy "goal_member_prefs_own_select"
    on public.goal_member_prefs
    for select
    using ((select auth.uid()) = user_id);

drop policy if exists "goal_member_prefs_own_insert" on public.goal_member_prefs;
create policy "goal_member_prefs_own_insert"
    on public.goal_member_prefs
    for insert
    with check ((select auth.uid()) = user_id);

drop policy if exists "goal_member_prefs_own_update" on public.goal_member_prefs;
create policy "goal_member_prefs_own_update"
    on public.goal_member_prefs
    for update
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

drop policy if exists "goal_member_prefs_own_delete" on public.goal_member_prefs;
create policy "goal_member_prefs_own_delete"
    on public.goal_member_prefs
    for delete
    using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.goal_member_prefs to authenticated;

commit;
