-- All new claims pass an authenticated edge handler. Weak shared-IP evidence
-- can never deny a trial by itself. No raw IP, email, or device attributes.
begin;
create table public.creator_promo_risk_claims (
  user_id uuid primary key, -- deliberately survives account deletion
  email_hash text not null check (email_hash ~ '^[0-9a-f]{64}$'),
  installation_hash text not null check (installation_hash ~ '^[0-9a-f]{64}$'),
  ip_hash text check (ip_hash ~ '^[0-9a-f]{64}$'),
  score integer not null check (score between 0 and 100),
  claimed_at timestamptz not null default now(),
  confirmed boolean not null default false,
  expires_at timestamptz not null default now() + interval '2 years'
);
create index on public.creator_promo_risk_claims(email_hash);
create index on public.creator_promo_risk_claims(installation_hash);
create index on public.creator_promo_risk_claims(ip_hash, claimed_at);
create table public.creator_promo_risk_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_start timestamptz not null default now(),
  attempts integer not null default 1,
  last_score integer,
  last_decision text
);
-- Receipt evidence has no cascading user FK: deleting an account must not
-- make a previously redeemed store subscription redeemable again.
create table public.creator_promo_used_receipts (
  delivery text not null,
  original_transaction_id text not null,
  user_id uuid not null,
  primary key (delivery, original_transaction_id)
);
insert into public.creator_promo_used_receipts
select delivery, coalesce(original_transaction_id, store_transaction_id), user_id
from public.creator_promo_redemptions where confirmed_at is not null and store_transaction_id is not null
on conflict do nothing;

alter table public.creator_promo_risk_claims enable row level security;
alter table public.creator_promo_risk_requests enable row level security;
alter table public.creator_promo_used_receipts enable row level security;
revoke all on public.creator_promo_risk_claims, public.creator_promo_risk_requests, public.creator_promo_used_receipts from public, anon, authenticated;
grant all on public.creator_promo_risk_claims, public.creator_promo_risk_requests, public.creator_promo_used_receipts to service_role;

create function public.retain_creator_trial_evidence() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid;
begin
  if new.confirmed_at is null then return new; end if;
  if new.store_transaction_id is not null then
    insert into public.creator_promo_used_receipts(delivery, original_transaction_id, user_id)
    values(new.delivery, coalesce(new.original_transaction_id, new.store_transaction_id), new.user_id)
    on conflict do nothing;
    select user_id into v_owner from public.creator_promo_used_receipts
      where delivery = new.delivery and original_transaction_id = coalesce(new.original_transaction_id, new.store_transaction_id);
    if v_owner <> new.user_id then
      raise unique_violation using message = 'Creator trial receipt already used';
    end if;
  end if;
  update public.creator_promo_risk_claims set confirmed = true where user_id = new.user_id;
  return new;
end $$;
create trigger retain_creator_trial_evidence after insert or update on public.creator_promo_redemptions
for each row execute function public.retain_creator_trial_evidence();
revoke all on function public.retain_creator_trial_evidence() from public, anon, authenticated;

alter function public.redeem_creator_promo(text,text,text) rename to redeem_creator_promo_unchecked;
revoke all on function public.redeem_creator_promo_unchecked(text,text,text) from public, anon, authenticated;
-- Keep an actionable response for old app builds, without an unguarded path.
create function public.redeem_creator_promo(p_code text, p_delivery text, p_terms_version text default null)
returns jsonb language sql set search_path = '' as $$ select jsonb_build_object('status','update_required'); $$;
revoke all on function public.redeem_creator_promo(text,text,text) from public, anon;
grant execute on function public.redeem_creator_promo(text,text,text) to authenticated;

create function public.redeem_creator_promo_screened(
  p_user uuid, p_code text, p_delivery text, p_terms_version text,
  p_email_hash text, p_installation_hash text, p_ip_hash text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_result jsonb; v_score integer := 0; v_attempts integer; v_ip_count integer; v_device_count integer;
  v_key text; v_existing boolean; v_existing_code text; v_existing_delivery text;
begin
  if not exists(select 1 from auth.users where id = p_user and not coalesce(is_anonymous,false)
      and email_confirmed_at is not null) then return jsonb_build_object('status','verification_required'); end if;
  if p_email_hash is null or p_email_hash !~ '^[0-9a-f]{64}$' or
     p_installation_hash is null or p_installation_hash !~ '^[0-9a-f]{64}$' or
     (p_ip_hash is not null and p_ip_hash !~ '^[0-9a-f]{64}$') then
    return jsonb_build_object('status','risk_unavailable');
  end if;
  insert into public.creator_promo_risk_requests(user_id) values(p_user)
  on conflict(user_id) do update set
    attempts = case when creator_promo_risk_requests.window_start < now() - interval '15 minutes' then 1 else creator_promo_risk_requests.attempts + 1 end,
    window_start = case when creator_promo_risk_requests.window_start < now() - interval '15 minutes' then now() else creator_promo_risk_requests.window_start end
  returning attempts into v_attempts;
  if v_attempts > 10 then return jsonb_build_object('status','rate_limited'); end if;

  -- Lock all signals in a deterministic order, across codes and accounts.
  -- Scoring and reservation are one transaction: parallel claims cannot both
  -- observe an unused identity and then both award a gift.
  for v_key in select distinct unnest(array['email:' || p_email_hash, 'device:' || p_installation_hash, 'ip:' || p_ip_hash]) order by 1 loop
    if v_key is not null then perform pg_advisory_xact_lock(hashtextextended(v_key, 0)); end if;
  end loop;
  -- Eligibility is global across creators and never resets when an offer ends.
  -- The per-user request row above serializes concurrent requests even when
  -- the caller changes device/IP. A same-code retry may recover its original
  -- claim; it must never reserve or award a second offer.
  select c.code, r.delivery into v_existing_code, v_existing_delivery
    from public.creator_promo_redemptions r
    join public.creator_promo_codes c on c.id = r.code_id where r.user_id = p_user;
  v_existing := found;
  if v_existing and (v_existing_code is distinct from upper(trim(p_code))
      or v_existing_delivery is distinct from p_delivery) then
    update public.creator_promo_risk_requests set last_decision = 'already_claimed' where user_id = p_user;
    return jsonb_build_object('status','already_claimed');
  end if;
  if not v_existing then
    -- Use Auth's immutable signup date, never the editable profile timestamp.
    -- Previously reserved store checkouts may still finish after day 30.
    if not exists(select 1 from auth.users where id = p_user
        and created_at >= now() - interval '30 days') then
      update public.creator_promo_risk_requests set last_decision = 'not_eligible' where user_id = p_user;
      return jsonb_build_object('status','not_eligible');
    end if;
    if exists(select 1 from public.creator_promo_risk_claims where email_hash = p_email_hash
        and expires_at > now() and (confirmed or claimed_at > now() - interval '24 hours')) then v_score := 100; end if;
    select count(*) into v_device_count from public.creator_promo_risk_claims where installation_hash = p_installation_hash
        and user_id <> p_user and expires_at > now() and (confirmed or claimed_at > now() - interval '24 hours');
    v_score := v_score + case when v_device_count >= 2 then 80 when v_device_count = 1 then 60 else 0 end;
    select count(*) into v_ip_count from public.creator_promo_risk_claims
      where ip_hash = p_ip_hash and claimed_at > now() - interval '24 hours' and user_id <> p_user;
    v_score := least(100, v_score + case when v_ip_count >= 10 then 40 when v_ip_count >= 3 then 20 else 0 end);
  end if;
  update public.creator_promo_risk_requests set last_score = v_score,
    last_decision = case when v_score >= 80 then 'trial_not_eligible' else 'screened' end where user_id = p_user;
  if v_score >= 80 then return jsonb_build_object('status','trial_not_eligible'); end if;

  -- Only this service-role-only function supplies identity to the original
  -- auth.uid()-scoped implementation. The handler obtains it via auth.getUser.
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  v_result := public.redeem_creator_promo_unchecked(p_code, p_delivery, p_terms_version);
  if v_result->>'status' in ('pending','confirmed') then
    insert into public.creator_promo_risk_claims(user_id,email_hash,installation_hash,ip_hash,score,confirmed)
    values(p_user,p_email_hash,p_installation_hash,p_ip_hash,v_score,v_result->>'status' = 'confirmed')
    on conflict(user_id) do nothing;
  end if;
  return v_result;
end $$;
revoke all on function public.redeem_creator_promo_screened(uuid,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.redeem_creator_promo_screened(uuid,text,text,text,text,text,text) to service_role;
-- Pseudonymous identity/installation evidence expires after two years; IP
-- signals are useful only for one day. Existing per-account and store receipt
-- ledgers continue to enforce one use independently of this retention window.
create function public.prune_creator_promo_risk() returns void
language sql security definer set search_path = '' as $$
  update public.creator_promo_risk_claims set ip_hash = null where ip_hash is not null and claimed_at < now() - interval '24 hours';
  delete from public.creator_promo_risk_claims where expires_at < now();
  delete from public.creator_promo_risk_requests where window_start < now() - interval '30 days';
$$;
revoke all on function public.prune_creator_promo_risk() from public, anon, authenticated;
grant execute on function public.prune_creator_promo_risk() to service_role;
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    execute $cron$select cron.schedule('prune-creator-promo-risk', '17 3 * * *', 'select public.prune_creator_promo_risk()')$cron$;
  end if;
end $$;
commit;
