-- STAGED — apply via supabase CLI after review (repo rule: deploy via CLI, not MCP).
--
-- FIX 1 — redeem_referral() clobbers lifetime Pro.
-- Live prod definition (= referral_pro_window_protection.sql, applied as
-- `referral_pro_window_protect_search_path`) sets, in BOTH the caller update
-- and the referrer update:
--   subscription_current_period_end =
--     greatest(coalesce(subscription_current_period_end, now()), v_pro_until)
-- For a lifetime-Pro user (is_pro = true AND subscription_current_period_end
-- IS NULL — no expiry), coalesce(NULL, now()) substitutes `now()` as the left
-- operand, so greatest() always returns the finite v_pro_until (14 days out)
-- and OVERWRITES the NULL lifetime marker with an expiring date. The nightly
-- reconcile-stale-pro cron would then downgrade a lifetime user once that
-- date passes. This migration recreates redeem_referral with the SAME
-- SECURITY DEFINER, search_path, eligibility checks, referrer cap, and
-- referral_pro_until bookkeeping — the ONLY change is the period_end
-- assignment in both UPDATEs, which now short-circuits to leave NULL alone
-- when the row is already lifetime Pro:
--
--   subscription_current_period_end = case
--     when subscription_current_period_end is null and is_pro then null
--     else greatest(coalesce(subscription_current_period_end, now()), v_pro_until)
--   end
--
-- referral_pro_until is left as-is (still recorded via greatest/coalesce) so
-- the trg_protect_referral_pro_window trigger keeps protecting the window for
-- non-lifetime accounts; it does not by itself force is_pro/period_end back
-- on for a lifetime row since that row's is_pro is already true and its
-- period_end now correctly stays NULL.
--
-- FIX 2 — avatars bucket storage.objects SELECT policy allows listing.
-- `avatars_public_read` (created directly against prod, not via a tracked
-- migration) is a broad `FOR SELECT ... USING (bucket_id = 'avatars')` policy.
-- Supabase Storage's public-bucket object URLs (getPublicUrl) are served by
-- the CDN/storage API directly and do NOT require a SELECT RLS policy on
-- storage.objects — that policy only gates the Storage *API* (list/download/
-- getMetadata calls made through the authenticated or anon client), which
-- means any signed-in (or anonymous) client can currently call
-- `supabase.storage.from('avatars').list(...)` and enumerate every uploaded
-- avatar's path across all users. Dropping the policy has NO effect on
-- fetching known avatar URLs (img src / getPublicUrl) since those never
-- consult storage.objects RLS for public buckets.
--
-- Grepped components/AvatarPicker.tsx (the only app code touching the
-- avatars bucket) for storage API usage:
--   supabase.storage.from('avatars').upload(...)        (AvatarPicker.tsx:233)
--   supabase.storage.from('avatars').getPublicUrl(...)  (AvatarPicker.tsx:244)
--   supabase.storage.from('avatars').remove([...])      (AvatarPicker.tsx:269, 305)
-- No `.list()` / `.download()` calls anywhere in components/ or lib/ against
-- the avatars bucket. upload/remove need INSERT/DELETE policies (untouched
-- here), and getPublicUrl is pure client-side URL construction — neither
-- needs SELECT. Since the app never lists/downloads via the avatars bucket,
-- the safe default shipped below is the plain DROP. The scoped alternative
-- (SELECT limited to the caller's own folder) is included commented-out in
-- case a future feature needs authenticated list/download access.

-- ---------------------------------------------------------------------------
-- FIX 1: redeem_referral — preserve lifetime Pro (NULL period_end)
-- ---------------------------------------------------------------------------
create or replace function public.redeem_referral(p_code text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_caller uuid := auth.uid();
  v_code text := upper(trim(coalesce(p_code, '')));
  v_referrer uuid;
  v_caller_created timestamptz;
  v_claimed int;
  v_referrer_count int;
  v_reward_days constant int := 14;
  v_eligibility_days constant int := 30;
  v_referrer_cap constant int := 50;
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
  if v_caller_created is null then
    return jsonb_build_object('ok', false, 'status', 'profile_pending');
  end if;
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

  -- Atomic, idempotent claim: only the first redemption for this user wins,
  -- and it simultaneously grants the referred user's 14-day window. The
  -- period_end CASE preserves an existing lifetime grant (NULL) untouched;
  -- everything else about this UPDATE is unchanged from prod.
  update public.profiles
     set referred_by = v_referrer,
         referral_reward_granted_at = now(),
         is_pro = true,
         subscription_status = 'active',
         subscription_tier = 'pro',
         referral_pro_until =
           greatest(coalesce(referral_pro_until, now()), v_pro_until),
         subscription_current_period_end = case
           when subscription_current_period_end is null and is_pro then null
           else greatest(coalesce(subscription_current_period_end, now()), v_pro_until)
         end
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
           referral_pro_until =
             greatest(coalesce(referral_pro_until, now()), v_pro_until),
           subscription_current_period_end = case
             when subscription_current_period_end is null and is_pro then null
             else greatest(coalesce(subscription_current_period_end, now()), v_pro_until)
           end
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
$function$;

-- Execute grants unchanged from prod (redeem is auth-only; resolver stays as-is).
revoke all on function public.redeem_referral(text) from public, anon;
grant execute on function public.redeem_referral(text) to authenticated;

-- ---------------------------------------------------------------------------
-- FIX 2: avatars bucket — remove broad SELECT (list/download) policy.
-- App only uses upload/getPublicUrl/remove (see grep evidence above); no
-- .list()/.download() calls exist against the avatars bucket, so the plain
-- drop is the safe default. getPublicUrl / public-URL <img> fetches are
-- served straight off the CDN/storage API and need no storage.objects
-- SELECT policy — this drop does not break avatar display anywhere.
-- ---------------------------------------------------------------------------
drop policy if exists "avatars_public_read" on storage.objects;

-- Alternative (NOT applied): if a future feature needs authenticated
-- list/download access to the avatars bucket, use this scoped policy instead
-- of restoring the broad one — it limits SELECT to the caller's own folder
-- (avatars are uploaded to `<uid>/avatar-<ts>.<ext>`, so folder == owner).
--
-- create policy "avatars_owner_read"
--     on storage.objects
--     for select
--     to authenticated
--     using (
--         bucket_id = 'avatars'
--         and name like (auth.uid()::text || '/%')
--     );
