-- profiles.sts_reserve_basis — does the user want targets to hold money back
-- out of the daily safe-to-spend?
--
-- WHY: the priority-weighted target reservation (lib/goalReserve.ts) currently
-- applies to everyone, unconditionally, on both the client and in the
-- cashflow-summary edge function. That is the right default — a target with a
-- date is a commitment, and the daily number should tell the truth about it.
-- But it is a real amount of money disappearing from the headline, and some
-- users will want to see the undiminished number and pace targets themselves.
--
-- DEFAULT TRUE, deliberately: true reproduces exactly today's behaviour, so
-- this migration changes nothing for anyone until they opt out from the
-- expanded safe-to-spend card on the dashboard.
--
-- NOT NULL so neither half has to decide what a NULL means. Both readers
-- (deriveSafeToSpend's `reserveForTargets` input and the edge function's
-- `applyGoalReserve`) also default to reserving when the column is absent or
-- unreadable, so a pre-migration client degrades to today's behaviour rather
-- than silently handing the user a bigger number to spend.

alter table public.profiles
    add column if not exists sts_reserve_basis boolean not null default true;

-- Column grants are mandatory for client-writable profiles columns.
-- RLS alone is NOT enough — without this the client update silently fails.
grant update (sts_reserve_basis) on public.profiles to authenticated;
