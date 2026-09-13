-- Student status is separate from sign-in and can only be written by the server.
create table public.student_email_domains (
  domain text primary key check (domain = lower(domain)),
  include_subdomains boolean not null default false
);
insert into public.student_email_domains(domain, include_subdomains) values ('ac.uk', true), ('edu', true);
alter table public.student_email_domains enable row level security;
revoke all on public.student_email_domains from anon, authenticated;

create table public.student_verifications (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  verified_at timestamptz not null,
  valid_until timestamptz not null,
  check (valid_until > verified_at)
);
alter table public.student_verifications enable row level security;
revoke all on public.student_verifications from anon, authenticated;
grant select on public.student_verifications to authenticated;
create policy own_student_status on public.student_verifications for select to authenticated using(user_id = auth.uid());

create table public.student_email_challenges (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  challenge_id uuid not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  requested_at timestamptz not null default now(),
  window_start timestamptz not null default now(),
  send_count integer not null default 1
);
alter table public.student_email_challenges enable row level security;
revoke all on public.student_email_challenges from anon, authenticated;
grant all on public.student_email_domains, public.student_verifications, public.student_email_challenges to service_role;

-- Activation is deliberately separate from verification. Enable only after
-- configuring finite store offers that return to the standard renewal price.
create table public.student_pricing_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false
);
insert into public.student_pricing_settings(id, enabled) values(true, false);
alter table public.student_pricing_settings enable row level security;
revoke all on public.student_pricing_settings from anon, authenticated;
grant select on public.student_pricing_settings to authenticated;
grant all on public.student_pricing_settings to service_role;
create policy read_student_pricing on public.student_pricing_settings for select to authenticated using(true);

create or replace function public.student_verification_status()
returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object('eligible', coalesce(v.valid_until > now(), false),
    'email', v.email, 'verifiedAt', v.verified_at, 'validUntil', v.valid_until,
    'needsReverification', coalesce(v.valid_until <= now(), false),
    'pricingEnabled', coalesce((select enabled from student_pricing_settings where id), false))
  from (select auth.uid() as id) u left join student_verifications v on v.user_id = u.id;
$$;
revoke all on function public.student_verification_status() from public, anon;
grant execute on function public.student_verification_status() to authenticated;

create or replace function public.student_start_challenge(p_user uuid, p_email text, p_challenge uuid, p_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare previous student_email_challenges; domain_name text := split_part(p_email, '@', 2);
begin
  perform 1 from profiles where id = p_user for update;
  if not found then return jsonb_build_object('error', 'Profile not found'); end if;
  if not exists(select 1 from student_email_domains d where domain_name = d.domain
    or (d.include_subdomains and right(domain_name, length(d.domain) + 1) = '.' || d.domain))
    then return jsonb_build_object('error', 'This institution is not supported yet'); end if;
  select * into previous from student_email_challenges where user_id = p_user;
  if found and (previous.requested_at > now() - interval '60 seconds'
    or (previous.window_start > now() - interval '1 hour' and previous.send_count >= 5))
    then return jsonb_build_object('error', 'Please wait before requesting another code'); end if;
  insert into student_email_challenges(user_id,email,challenge_id,code_hash,expires_at)
    values(p_user,p_email,p_challenge,p_hash,now() + interval '10 minutes')
    on conflict(user_id) do update set email = excluded.email, challenge_id = excluded.challenge_id,
      code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, requested_at = now(),
      window_start = case when previous.window_start > now() - interval '1 hour' then previous.window_start else now() end,
      send_count = case when previous.window_start > now() - interval '1 hour' then previous.send_count + 1 else 1 end;
  return jsonb_build_object('ok',true);
end;
$$;

create or replace function public.student_finish_challenge(p_user uuid, p_challenge uuid, p_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c student_email_challenges; expiry timestamptz;
begin
  perform 1 from profiles where id = p_user for update;
  select * into c from student_email_challenges where user_id = p_user for update;
  if not found or c.challenge_id <> p_challenge or c.expires_at <= now() or c.attempts >= 5
    then return jsonb_build_object('error', 'Code expired. Request a new code.'); end if;
  -- Return instead of raising so failed attempts remain committed.
  update student_email_challenges set attempts = attempts + 1 where user_id = p_user;
  if c.code_hash <> p_hash then return jsonb_build_object('error', 'Incorrect code'); end if;
  expiry := make_timestamptz(extract(year from now() at time zone 'UTC')::integer,9,1,0,0,0,'UTC');
  if expiry <= now() then expiry := expiry + interval '1 year'; end if;
  begin
    insert into student_verifications(user_id,email,verified_at,valid_until) values(p_user,c.email,now(),expiry)
      on conflict(user_id) do update set email = excluded.email, verified_at = excluded.verified_at, valid_until = excluded.valid_until;
  exception when unique_violation then
    return jsonb_build_object('error', 'This student email is already linked to another account');
  end;
  -- Invalidate the code but keep send limits across successful verifications.
  update student_email_challenges set expires_at = now(), code_hash = '', attempts = 5 where user_id = p_user;
  return jsonb_build_object('ok',true,'eligible',true,'validUntil',expiry);
end;
$$;
revoke all on function public.student_start_challenge(uuid,text,uuid,text) from public, anon, authenticated;
revoke all on function public.student_finish_challenge(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.student_start_challenge(uuid,text,uuid,text) to service_role;
grant execute on function public.student_finish_challenge(uuid,uuid,text) to service_role;
