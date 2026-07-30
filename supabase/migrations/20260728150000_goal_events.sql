-- Events — a goal with a date and event framing.
--
-- An event IS a goal. Festival, holiday, birthday, Christmas, uni move-in: the
-- money mechanics are identical to a dated savings goal (contribute, withdraw,
-- share, priority), so this migration deliberately adds no new table, no new
-- money rails, and no second deadline column.
--
-- NO `event_date` COLUMN.
--   `goals.target_date` is already a first-class DATE column: the calendar's
--   deadline dots, lib/goalDeadlines.ts and the goal card all read it. A second
--   date field would immediately create the question "which one is the real
--   deadline?" and two answers to it. Events store their date in `target_date`
--   like every other dated goal; `kind` is the only thing that is new.
--
-- Grants: `goals` already carries a table-level UPDATE grant for `authenticated`
-- (verified against the live DB when 20260728123000_goal_priority.sql added
-- `priority`), so neither new column needs a column-level grant.

begin;

-- ── 1. goals.kind ────────────────────────────────────────────────────────────

alter table public.goals
    add column if not exists kind text not null default 'goal'
        check (kind in ('goal', 'event'));

comment on column public.goals.kind is
    '''goal'' (default) or ''event''. An event is a dated goal with event framing: '
    'countdown, per-week gap, a calendar marker on its target_date, and a '
    'post-date recap/archive flow. Same money rails as any other goal.';

-- The only event query the client makes is "my upcoming events, soonest first".
create index if not exists goals_user_event_date_idx
    on public.goals (user_id, target_date)
    where kind = 'event' and parent_goal_id is null;

-- ── 2. goals.archived_at ─────────────────────────────────────────────────────
--
-- Needed by the post-event recap ("How was it? 🎉" → archive). Deliberately NOT
-- reusing `completed_at`: that column is maintained by
-- trg_goals_maintain_completed_at from current_amount vs target_amount, so an
-- event archived while underfunded would be silently un-archived by the next
-- contribution. Archiving is a user decision, completion is an arithmetic fact —
-- separate columns.
--
-- Archiving is also independent of retention: `retention_after_completion_days`
-- hard-deletes completed goals, whereas an archived event stays on the row (and
-- keeps its contribution history) — it just stops appearing in the goals list.

alter table public.goals
    add column if not exists archived_at timestamptz;

comment on column public.goals.archived_at is
    'Set when the user archives a goal/event by hand (the post-event recap card). '
    'Archived rows are filtered out of the goals list but are NOT deleted and keep '
    'their contribution history. Distinct from completed_at, which is derived from '
    'the amounts by trigger.';

commit;
