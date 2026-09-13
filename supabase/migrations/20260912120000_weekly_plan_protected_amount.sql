-- Keep the real wallet intact while reserving money outside the spending plan.
alter table public.weekly_plans
    add column if not exists protected_amount numeric(14,2) not null default 0
    check (protected_amount >= 0);
