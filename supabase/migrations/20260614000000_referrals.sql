-- Referral loop (growth plan #6).
--
-- Adds referral_code / referred_by / referral_reward_granted_at to profiles
-- (all SERVER-SET — no client UPDATE/INSERT grant), a code generator + backfill,
-- a code→user_id resolver, and redeem_referral() which grants BOTH the referrer
-- and the newly-activated referred user a 14-day server-granted Pro window.
--
-- The window reuses is_pro + subscription_current_period_end so the existing
-- nightly reconcile-stale-pro cron expires it automatically (it keys on
-- subscription_current_period_end). These functions run SECURITY DEFINER
-- (owner = postgres) and so bypass guard_profile_entitlement_columns, which only
-- reverts entitlement writes made by the authenticated/anon roles.

-- 1. Unambiguous code generator (excludes I/O/0/1/L). SECURITY DEFINER so the
--    uniqueness probe sees ALL rows even when the column DEFAULT is evaluated for
--    a client-role INSERT (profiles uses column-level grants + own-row RLS).
create or replace function public.gen_referral_code()
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text;
  i int;
begin
  loop
    code := '';
    for i in 1..8 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.profiles where referral_code = code);
  end loop;
  return code;
end;
$$;

-- 2. Columns (additive, nullable). referred_by → auth.users with ON DELETE SET
--    NULL so deleting a referrer never orphans a non-null FK.
alter table public.profiles
  add column if not exists referral_code text,
  add column if not exists referred_by uuid references auth.users(id) on delete set null,
  add column if not exists referral_reward_granted_at timestamptz;

-- 3. Backfill existing rows one at a time so each generated code sees the prior
--    iterations' writes (same-txn visibility) and can't collide.
do $$
declare r record;
begin
  for r in select id from public.profiles where referral_code is null loop
    update public.profiles set referral_code = public.gen_referral_code() where id = r.id;
  end loop;
end;
$$;

-- 4. Uniqueness + default for future signups. handle_new_user inserts profiles
--    (id only), so the DEFAULT fills referral_code; the unique index is the
--    backstop against the (astronomically rare) concurrent-signup collision.
create unique index if not exists profiles_referral_code_key on public.profiles (referral_code);
alter table public.profiles alter column referral_code set default public.gen_referral_code();

-- 5. Grants. Clients may READ their own referral fields (profiles SELECT RLS is
--    own-row only, and existing select('*') reads need the column grant). They
--    may NOT write them — withhold UPDATE/INSERT so the columns stay server-only
--    (profiles uses column-level grants, so new columns get no privilege unless
--    explicitly granted here).
grant select (referral_code, referred_by, referral_reward_granted_at)
  on public.profiles to authenticated;

-- 6. Resolve a code to its owner's id without exposing profile rows. The code is
--    the secret; returning only the uuid leaks nothing more. Callable pre-auth so
--    a brand-new user can validate an invite before creating an account.
create or replace function public.get_user_id_by_referral_code(p_code text)
returns uuid
language sql
stable
security definer
set search_path to 'public'
as $$
  select id from public.profiles
   where referral_code = upper(trim(coalesce(p_code, '')))
   limit 1;
$$;

-- 7. redeem_referral — credited on the referred user's ACTIVATION (the client
--    calls this once markActivatedOnce has fired). Idempotent: one reward per
--    referred user, enforced by an atomic claim on referred_by. Grants a 14-day
--    Pro window to BOTH parties without ever shortening an existing (paid) one.
create or replace function public.redeem_referral(p_code text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_caller uuid := auth.uid();
  v_code text := upper(trim(coalesce(p_code, '')));
  v_referrer uuid;
  v_caller_created timestamptz;
  v_claimed int;
  v_referrer_count int;
  v_reward_days constant int := 14;
  v_eligibility_days constant int := 30;   -- "new user" window (best-effort, server-side)
  v_referrer_cap constant int := 50;       -- anti-abuse: max rewarded referrals per referrer
  v_pro_until timestamptz := now() + (v_reward_days || ' days')::interval;
  v_referrer_rewarded boolean := false;
begin
  if v_caller is null then
    return jsonb_build_object('ok', false, 'status', 'unauthenticated');
  end if;
  if v_code = '' then
    return jsonb_build_object('ok', false, 'status', 'invalid_code');
  end if;

  select created_at into v_caller_created from public.profiles where id = v_caller;

  -- Missing profile row (redeem raced ahead of profile creation) is TRANSIENT,
  -- not terminal — the client keeps the pending code and retries on a later
  -- activation rather than burning it.
  if v_caller_created is null then
    return jsonb_build_object('ok', false, 'status', 'profile_pending');
  end if;

  -- Only genuinely new accounts can be "the referred friend" — an established
  -- user tapping an invite link earns nothing (prevents existing-user farming).
  if v_caller_created < now() - (v_eligibility_days || ' days')::interval then
    return jsonb_build_object('ok', false, 'status', 'not_eligible');
  end if;

  select id into v_referrer from public.profiles where referral_code = v_code limit 1;
  if v_referrer is null then
    return jsonb_build_object('ok', false, 'status', 'invalid_code');
  end if;
  if v_referrer = v_caller then
    return jsonb_build_object('ok', false, 'status', 'self');
  end if;

  -- Atomic, idempotent claim: only the first redemption for this user wins, and
  -- it simultaneously grants the referred user's 14-day window.
  update public.profiles
     set referred_by = v_referrer,
         referral_reward_granted_at = now(),
         is_pro = true,
         subscription_status = 'active',
         subscription_tier = 'pro',
         subscription_current_period_end =
           greatest(coalesce(subscription_current_period_end, now()), v_pro_until)
   where id = v_caller
     and referred_by is null
     and referral_reward_granted_at is null;
  get diagnostics v_claimed = row_count;

  if v_claimed = 0 then
    return jsonb_build_object('ok', true, 'status', 'already_redeemed');
  end if;

  -- Reward the referrer too, unless they've hit the anti-abuse cap. The count
  -- now includes this just-claimed referral, so `<=` allows exactly the cap.
  select count(*) into v_referrer_count from public.profiles where referred_by = v_referrer;
  if v_referrer_count <= v_referrer_cap then
    update public.profiles
       set is_pro = true,
           subscription_status = 'active',
           subscription_tier = 'pro',
           subscription_current_period_end =
             greatest(coalesce(subscription_current_period_end, now()), v_pro_until)
     where id = v_referrer;
    v_referrer_rewarded := true;
  end if;

  return jsonb_build_object(
    'ok', true,
    'status', 'granted',
    'reward_days', v_reward_days,
    'pro_until', v_pro_until,
    'referrer_rewarded', v_referrer_rewarded
  );
end;
$$;

-- 8. Execute grants. redeem requires auth; the resolver may be called pre-auth.
--    gen_referral_code() intentionally KEEPS its default (PUBLIC) EXECUTE: it
--    backs the referral_code column DEFAULT, which is evaluated as the inserting
--    role when the client upserts its own profile row (onboarding / profile), so
--    `authenticated` must be able to execute it. It returns only a random,
--    unused code (no PII, no writes), so public execute is harmless.
-- Note: Supabase's default privileges auto-grant EXECUTE to anon+authenticated
-- on function creation, so revoking from PUBLIC alone leaves anon able to call.
-- Revoke from anon explicitly so redeem is genuinely auth-only (it already
-- returns 'unauthenticated' for a null caller, so this is defense-in-depth).
revoke all on function public.redeem_referral(text) from public, anon;
grant execute on function public.redeem_referral(text) to authenticated;
grant execute on function public.get_user_id_by_referral_code(text) to authenticated, anon;
