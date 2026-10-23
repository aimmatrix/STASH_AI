-- vNext onboarding (docs/verification/onboarding-vnext): two optional facts about
-- a saved plan, so Home can say "before bills without an amount" on any device.
--
-- PREPARED, NOT APPLIED. The client works without these columns: it writes them
-- only for vNext plans and retries without them on PGRST204, and it reads the
-- table with select('*') (lib/plan/planRecovery.ts). Until this runs, the
-- partial-bills qualifier is kept on the device that saved the plan.
--
-- Deployment order: apply this migration (additive, nullable/defaulted, no
-- backfill), then nothing else is required; existing rows read as
-- onboarding_flow null / bills_unknown false, which is today's behaviour.
-- Rollback: drop the two columns; the client falls back automatically.
begin;
alter table public.weekly_plans
    add column if not exists onboarding_flow text
        check (onboarding_flow is null or onboarding_flow in ('vnext')),
    add column if not exists bills_unknown boolean not null default false;
commit;
notify pgrst, 'reload schema';
