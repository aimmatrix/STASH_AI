-- Suppression list: addresses that hard-bounced or filed a complaint.
-- Checked before EVERY product email send. This is the mechanism that stops
-- the Supabase bounce warning from recurring — deleting bad rows from
-- auth.users does nothing to prevent the next send to the same address.

create table if not exists public.email_suppressions (
    email         text primary key,
    reason        text not null check (reason in ('hard_bounce', 'complaint', 'manual')),
    detail        text,
    suppressed_at timestamptz not null default now()
);

comment on table public.email_suppressions is
    'Addresses we must never email again. Written by resend-webhook, read by _shared/email.ts.';

-- Service-role only. No client ever reads or writes this.
alter table public.email_suppressions enable row level security;
revoke all on public.email_suppressions from anon, authenticated;

-- Seed with the known-bad addresses already in auth.users (see spec §2).
-- Lower-cased because suppression lookups normalise before comparing.
insert into public.email_suppressions (email, reason, detail)
select lower(u.email), 'manual', 'seeded 2026-08-13: undeliverable domain'
from auth.users u
where u.email is not null
  and (
      lower(split_part(u.email, '@', 2)) in (
          'example.com', 'testing.com', 'stashai.test', 'stashai-qa.test',
          'sdfg.vh', 'gmai.con', 'gmjy.com', 'gn.com', 'icoud.com'
      )
      or lower(split_part(u.email, '@', 2)) like '%.test'
      or lower(split_part(u.email, '@', 2)) like '%.local'
      or lower(split_part(u.email, '@', 2)) like '%.invalid'
  )
on conflict (email) do nothing;
