-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260731010720; name promo_announce_log; statements array length 1, joined with newlines

-- Double-send guard for the promo-announce edge function: one row per
-- announcement id; the function refuses a second broadcast unless forced.
create table if not exists public.promo_announce_log (
    id text primary key,
    sent_at timestamptz not null default now(),
    recipients integer not null default 0
);
alter table public.promo_announce_log enable row level security;
revoke all on public.promo_announce_log from anon, authenticated;
