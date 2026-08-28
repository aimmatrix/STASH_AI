-- Retention Pro extension — one-shot 30-day server grant offered on the
-- subscription-cancel save step (lib/retentionOffers.ts / lib/retentionGrant.ts).
--
-- Mirrors the audited referral window mechanism exactly (see
-- referral_pro_window_protection.sql): a server-only `retention_pro_until`
-- marker on profiles, pinned by guard_profile_entitlement_columns() so a
-- client can never self-grant, and defended by a NULL-inert BEFORE UPDATE
-- trigger so a later RevenueCat webhook (CANCELLATION / EXPIRATION — the
-- events that WILL fire while a retention window runs) cannot erase it.
--
-- One grant per user EVER: the atomic claim is the `retention_granted_at IS
-- NULL` predicate on the granting UPDATE (row_count tells the truth under
-- concurrency — same idiom as redeem_referral). There is deliberately no
-- separate grants table.
--
-- No promo-date gate: eligibility is "does the user's effective Pro end
-- already cover the 30-day target?". During the all-Pro promo every profile
-- carries referral_pro_until = 2026-10-01, so the offer returns
-- already_covered automatically and self-disarms — and self-arms again the
-- day the promo ends, with no migration.
--
-- NOTE guard function: the body below was taken from the LIVE definition
-- (pulled 2026-08-28 — it had drifted from the repo copy: complaint_* and
-- points/family markers were added live). If the live guard gains more
-- columns before this is applied, pull it again and merge — never apply an
-- older body over a newer live one.

-- 1. Server-only marker columns.
alter table public.profiles
  add column if not exists retention_pro_until  timestamptz,
  add column if not exists retention_granted_at timestamptz,
  add column if not exists retention_reason     text;

-- Deliberately NO column-level GRANT UPDATE for authenticated: profiles uses
-- column-level update grants, so a new column is unwritable by clients by
-- default — which is exactly right for a server-only entitlement marker.

-- 2. Pin the new columns in the entitlement guard (defence in depth: even if
--    a future migration accidentally grants UPDATE, a client write reverts).
create or replace function public.guard_profile_entitlement_columns()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
begin
  if current_user in ('authenticated', 'anon') then
    new.is_pro                          := old.is_pro;
    new.subscription_status             := old.subscription_status;
    new.subscription_current_period_end := old.subscription_current_period_end;
    new.subscription_tier               := old.subscription_tier;
    new.subscription_expires_at         := old.subscription_expires_at;
    new.solon_free_call_used            := old.solon_free_call_used;
    new.solon_free_call_used_at         := old.solon_free_call_used_at;
    new.referral_pro_until              := old.referral_pro_until;
    new.referred_by                     := old.referred_by;
    new.referral_reward_granted_at      := old.referral_reward_granted_at;
    new.complaint_free_used             := old.complaint_free_used;
    new.complaint_free_used_at          := old.complaint_free_used_at;
    new.points_pro_until                := old.points_pro_until;
    new.family_pro_until                := old.family_pro_until;
    new.retention_pro_until             := old.retention_pro_until;
    new.retention_granted_at            := old.retention_granted_at;
    new.retention_reason                := old.retention_reason;
  end if;
  return new;
end;
$function$;

-- 3. Preserve an active retention window against any later entitlement write.
--    Exact clone of protect_referral/points/family_pro_window. BEFORE UPDATE
--    row triggers fire in ALPHABETICAL name order, so
--    trg_protect_retention_pro_window runs after trg_guard_profile_entitlement
--    ('g' < 'p') and after the family/points/referral protectors
--    ('family' < 'points' < 'referral' < 'retention') — its greatest()
--    composes on top of theirs. This ordering is load-bearing.
create or replace function public.protect_retention_pro_window()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.retention_pro_until is not null and new.retention_pro_until > now() then
    new.is_pro := true;
    new.subscription_current_period_end :=
      greatest(coalesce(new.subscription_current_period_end, new.retention_pro_until), new.retention_pro_until);
    if coalesce(new.subscription_status, '') not in ('active', 'trialing', 'past_due') then
      new.subscription_status := 'active';
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists trg_protect_retention_pro_window on public.profiles;
create trigger trg_protect_retention_pro_window
  before update on public.profiles
  for each row execute function public.protect_retention_pro_window();

-- 4. The grant RPC. SECURITY DEFINER (owner postgres), so current_user inside
--    is NOT 'authenticated' and the guard trigger stays inert for its own
--    write — the same property redeem_referral relies on.
--    Returns jsonb, never raises: a failed grant must never block the
--    cancellation flow. Statuses:
--      granted | already_granted | already_covered | unauthenticated | profile_pending
create or replace function public.grant_retention_extension(p_reason text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_caller uuid := auth.uid();
  -- Keep in sync with RETENTION_EXTENSION_DAYS in lib/retentionOffers.ts.
  -- Server-constant on purpose: a caller-supplied day count would be a
  -- self-grant hole.
  v_days constant int := 30;
  v_until timestamptz := now() + (v_days || ' days')::interval;
  v_is_pro boolean;
  v_period_end timestamptz;
  v_effective_end timestamptz;
  v_claimed int;
begin
  if v_caller is null then
    return jsonb_build_object('ok', false, 'status', 'unauthenticated');
  end if;

  select is_pro, subscription_current_period_end
    into v_is_pro, v_period_end
    from public.profiles where id = v_caller;
  if not found then
    return jsonb_build_object('ok', false, 'status', 'profile_pending');
  end if;

  -- Open-ended comped rows (is_pro with no period end) have infinite
  -- coverage; stamping them with a finite date would make the stale-pro
  -- reconciler read them as lapsed later. Leave them untouched.
  if coalesce(v_is_pro, false) and v_period_end is null then
    return jsonb_build_object('ok', false, 'status', 'already_covered', 'until', null);
  end if;

  -- Already covered past the target (real subscription, promo window,
  -- referral/points/family marker — subscription_current_period_end is the
  -- composed max of all of them, the protect triggers keep it that way)?
  -- Then the offer adds nothing; refuse WITHOUT burning the one-shot.
  v_effective_end := greatest(coalesce(v_period_end, '-infinity'::timestamptz), now());
  if v_effective_end >= v_until then
    return jsonb_build_object('ok', false, 'status', 'already_covered', 'until', v_effective_end);
  end if;

  -- Atomic one-per-user-ever claim. Under concurrency the second caller
  -- blocks on the row lock, re-evaluates the predicate against the committed
  -- row, matches zero rows, and reports already_granted — never two grants.
  update public.profiles
     set retention_pro_until = v_until,
         retention_granted_at = now(),
         retention_reason = left(coalesce(p_reason, 'skipped'), 64),
         is_pro = true,
         subscription_status = 'active',
         subscription_tier = 'pro',
         subscription_current_period_end =
           greatest(coalesce(subscription_current_period_end, now()), v_until)
   where id = v_caller
     and retention_granted_at is null;
  get diagnostics v_claimed = row_count;

  if v_claimed = 0 then
    return jsonb_build_object('ok', false, 'status', 'already_granted');
  end if;

  return jsonb_build_object('ok', true, 'status', 'granted', 'days', v_days, 'until', v_until);
end;
$function$;

-- Supabase default privileges give PUBLIC execute on new functions, and anon
-- inherits PUBLIC — revoke both, then grant the one real caller.
revoke all on function public.grant_retention_extension(text) from public, anon;
grant execute on function public.grant_retention_extension(text) to authenticated;

-- PostgREST must reload before the RPC is callable by clients.
notify pgrst, 'reload schema';
