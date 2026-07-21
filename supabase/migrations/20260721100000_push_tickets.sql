-- Push delivery reconciliation: record Expo push ticket ids so a later cron
-- sweep (lifecycle-push hourly run → _shared/expoPush.ts sweepPushReceipts)
-- can fetch receipts and prune push_tokens rows that came back
-- DeviceNotRegistered. Without this, dead tokens (uninstall/reinstall,
-- device restore) live forever and every send against them is counted as a
-- success while the user receives nothing.
--
-- Service-role only: RLS enabled with NO policies by design (same pattern as
-- lifecycle_messages). Clients never read or write this table.

create table if not exists public.push_tickets (
    id uuid primary key default gen_random_uuid(),
    ticket_id text not null,
    token text not null,
    source_fn text,
    created_at timestamptz not null default now()
);

create index if not exists push_tickets_created_at_idx
    on public.push_tickets (created_at);

alter table public.push_tickets enable row level security;

revoke all on table public.push_tickets from anon, authenticated;
