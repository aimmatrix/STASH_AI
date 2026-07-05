-- 2026-07-05 — C8 (cost audit): daily server-side caps for otherwise-unmetered
-- free actions ('chat' / AIWhisper, 'product_discovery', validate-avatar).
-- Mirrors the consume_atlas_message pattern (rolling 24h window from first use,
-- SECURITY DEFINER, row lock, Pro bypass, fail-open on missing profile) but in a
-- dedicated ledger table instead of new profiles columns, so no column-grant or
-- entitlement-guard surface is touched.

create table if not exists public.free_action_usage (
    user_id  uuid not null references auth.users (id) on delete cascade,
    action   text not null,
    used     integer not null default 0,
    reset_at timestamptz,
    primary key (user_id, action)
);

-- Server-only: no RLS policies on purpose — only service_role (which bypasses
-- RLS) may read or write. Client never sees this table.
alter table public.free_action_usage enable row level security;
revoke all on table public.free_action_usage from anon, authenticated;

create or replace function public.consume_free_action(
    p_user_id uuid,
    p_action  text,
    p_cap     integer
)
returns table (allowed boolean, used integer, cap integer, reset_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
    v_is_pro boolean;
    v_used   integer;
    v_reset  timestamptz;
    v_now    timestamptz := now();
begin
    -- Fail OPEN on bad input: quota must never block a legitimate user because
    -- of an infra/plumbing problem (same stance as consume_atlas_message).
    if p_user_id is null or p_action is null or p_cap is null or p_cap <= 0 then
        return query select true, 0, coalesce(p_cap, 0), null::timestamptz;
        return;
    end if;

    select coalesce(profiles.is_pro, false)
      into v_is_pro
      from profiles
     where profiles.id = p_user_id;

    if not found then
        return query select true, 0, p_cap, null::timestamptz;
        return;
    end if;

    -- Pro bypass (referral-granted Pro also sets is_pro server-side).
    if v_is_pro then
        return query select true, 0, 2147483647, null::timestamptz;
        return;
    end if;

    insert into free_action_usage (user_id, action, used, reset_at)
    values (p_user_id, p_action, 0, v_now + interval '24 hours')
    on conflict (user_id, action) do nothing;

    select fau.used, fau.reset_at
      into v_used, v_reset
      from free_action_usage fau
     where fau.user_id = p_user_id and fau.action = p_action
       for update;

    -- Rolling window: expired → fresh window starting now.
    if v_reset is null or v_now >= v_reset then
        v_used  := 0;
        v_reset := v_now + interval '24 hours';
    end if;

    if v_used >= p_cap then
        return query select false, v_used, p_cap, v_reset;
        return;
    end if;

    v_used := v_used + 1;

    update free_action_usage fau
       set used = v_used, reset_at = v_reset
     where fau.user_id = p_user_id and fau.action = p_action;

    return query select true, v_used, p_cap, v_reset;
end;
$$;

revoke all on function public.consume_free_action(uuid, text, integer) from public;
revoke all on function public.consume_free_action(uuid, text, integer) from anon, authenticated;
grant execute on function public.consume_free_action(uuid, text, integer) to service_role;
