begin;
create table public.weekly_plans (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 end_date date not null,
 date_mode text not null check(date_mode in ('date','target')),
 payments_mode text check(payments_mode in ('added','none','later')),
 saved_at timestamptz not null default now()
);
alter table public.weekly_plans enable row level security;
create policy weekly_plans_owner on public.weekly_plans for all to authenticated
 using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.weekly_plans from public, anon;
grant select,insert,update,delete on public.weekly_plans to authenticated,service_role;
commit;
notify pgrst,'reload schema';
