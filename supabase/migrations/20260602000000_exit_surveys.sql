-- exit_surveys — durable churn-reason capture for the two "why are you leaving?"
-- exit surveys: trial/subscription cancellation and account deletion.
--
-- Additive only (CREATE TABLE IF NOT EXISTS + RLS). Safe to apply independently
-- of the client; the client insert is best-effort and degrades silently if this
-- table is absent.
--
-- Privacy / deletion-hardening:
--   * account_delete rows are written WITHOUT a user_id (anonymous). We keep the
--     aggregate churn reason, never a pointer back to a deleted account, so the
--     delete_user_account RPC's "purge everything" guarantee is preserved.
--   * trial_cancel rows keep user_id (the user still exists) for cohort analysis.
--   * There is intentionally NO foreign key to auth.users — a row must NEVER be
--     cascade-deleted when an account is removed. Do not add ON DELETE CASCADE.

create extension if not exists "pgcrypto";

create table if not exists public.exit_surveys (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid,                                              -- nullable; NULL = anonymous (account_delete)
  kind        text not null check (kind in ('trial_cancel', 'account_delete')),
  reason      text,                                              -- stable reason id, or NULL when skipped
  detail      jsonb,                                             -- { "text": "..." } free-text / "Other"
  metadata    jsonb,                                             -- { "was_pro": bool, "platform": "ios" | "android" }
  created_at  timestamptz not null default now()
);

create index if not exists exit_surveys_kind_created_idx on public.exit_surveys (kind, created_at desc);
create index if not exists exit_surveys_user_id_idx       on public.exit_surveys (user_id);

alter table public.exit_surveys enable row level security;

-- Authenticated users may INSERT their own row, or an anonymous row (user_id NULL,
-- used by the account-deletion survey). No SELECT/UPDATE/DELETE policies: the
-- table is write-only from the client. Service role bypasses RLS for analysis.
drop policy if exists exit_surveys_insert_self_or_anon on public.exit_surveys;
create policy exit_surveys_insert_self_or_anon
  on public.exit_surveys
  for insert
  to authenticated
  with check (user_id is null or auth.uid() = user_id);
