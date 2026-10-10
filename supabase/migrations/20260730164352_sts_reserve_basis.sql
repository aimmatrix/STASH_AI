-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260730164352; name sts_reserve_basis; statements array length 1, joined with newlines

-- profiles.sts_reserve_basis — does the user want targets to hold money back
-- out of the daily safe-to-spend?
--
-- DEFAULT TRUE, deliberately: true reproduces exactly today's behaviour, so
-- this changes nothing for anyone until they opt out from the expanded
-- safe-to-spend card on the dashboard.
--
-- NOT NULL so neither half has to decide what a NULL means. Both readers
-- (deriveSafeToSpend's `reserveForTargets` and the edge function's
-- `reserveForTargets`) also default to reserving when the column is absent or
-- unreadable, so a pre-migration client degrades to today's behaviour rather
-- than silently handing the user a bigger number to spend.

alter table public.profiles
    add column if not exists sts_reserve_basis boolean not null default true;

-- Column grants are mandatory for client-writable profiles columns.
-- RLS alone is NOT enough — without this the client update silently fails.
grant update (sts_reserve_basis) on public.profiles to authenticated;
