-- Let a signed-in user drop an UNCONFIRMED creator code so they can enter a
-- different one. Before this, the first "Check creator code" wrote a pending
-- redemption row and every other code was refused as `already_claimed` for good,
-- so a typo or a second creator's code could never be entered.
--
-- A confirmed offer (any gift, or a store trial the webhook has confirmed) is
-- never touched: one creator offer per account still holds. The caller's own
-- unconfirmed risk-claim row goes with it, or the next code would be scored
-- against the caller's own email and refused as trial_not_eligible. The
-- per-user request counter in creator_promo_risk_requests is kept, so the ten
-- attempts per fifteen minutes still bound how fast codes can be cycled.
create or replace function public.release_pending_creator_promo()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null or not exists (select 1 from auth.users where id = v_user and not coalesce(is_anonymous, false)) then
    return jsonb_build_object('status','unauthenticated');
  end if;
  -- Same per-user serialization as redeem: a release racing a redeem or the
  -- store webhook sees a settled row.
  perform 1 from public.profiles where id = v_user for update;
  if exists (select 1 from public.creator_promo_redemptions where user_id = v_user and confirmed_at is not null) then
    return public.my_creator_promo();
  end if;
  delete from public.creator_promo_redemptions where user_id = v_user and confirmed_at is null;
  delete from public.creator_promo_risk_claims where user_id = v_user and not confirmed;
  return jsonb_build_object('status','none');
end $function$;

revoke all on function public.release_pending_creator_promo() from public, anon;
grant execute on function public.release_pending_creator_promo() to authenticated;
