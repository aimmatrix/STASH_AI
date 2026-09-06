-- Per-function cron bearers (2026-09-06).
--
-- Before: all 14 pg_cron jobs sent one identical bearer, hardcoded in plaintext
-- in every cron.job.command. One captured bearer authorised payday-autosave,
-- promo-expiry, family-pro-reconcile and the mass email/push senders, and (via
-- the same value being the unsubscribe HMAC key) let anyone forge unsubscribe
-- links for any user id.
--
-- After: each job sends HMAC-SHA256(master, '<function-name>'). A captured
-- bearer is scoped to the one endpoint it was captured from and cannot be
-- inverted back to the master. The master is stored once, not 14 times.
--
-- Deno side: supabase/functions/_shared/cronAuth.ts computes the same value and
-- accepts it. It ALSO still accepts the raw master, which is what makes this
-- rollout safe in either order — a function deployed before or after this
-- migration authenticates either way, so no cron 401s during the window.
--
-- Rotation is now one statement:
--   update system_config_secrets set value = '<new>' where name = 'cron_master';
--   ...then set CRON_MASTER_SECRET to the same value in the edge env.

begin;

-- 1. Seed the master from an existing job command. Copied inside the database:
--    the value is never typed into this file.
insert into public.system_config_secrets (name, value)
select 'cron_master', (regexp_match(command, 'Bearer\s+([A-Za-z0-9._=-]{16,})'))[1]
from cron.job
where command ~ 'Bearer\s+[A-Za-z0-9._=-]{16,}'
  and not exists (select 1 from public.system_config_secrets where name = 'cron_master')
limit 1;

do $$
begin
  if not exists (select 1 from public.system_config_secrets where name = 'cron_master') then
    raise exception 'cron_master not seeded — no job command carried a bearer to copy';
  end if;
end $$;

-- 2. The derivation. SECURITY DEFINER so pg_cron can read the secret table;
--    raises rather than returning a wrong bearer, so a misconfiguration shows
--    up as a loud cron failure instead of silent 401s.
create or replace function public.cron_bearer(p_fn text)
returns text
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_master text;
begin
  select value into v_master from public.system_config_secrets where name = 'cron_master';
  if v_master is null or p_fn is null or p_fn = '' then
    raise exception 'cron_bearer: master secret or function name missing';
  end if;
  return 'Bearer ' || encode(extensions.hmac(p_fn, v_master, 'sha256'), 'hex');
end;
$$;

revoke all on function public.cron_bearer(text) from public, anon, authenticated, service_role;

-- 3. Rewrite every job: the inline bearer literal becomes a call to cron_bearer,
--    with the function name taken from the job's own URL.
do $$
declare
  r      record;
  v_fn   text;
  v_new  text;
  v_done int := 0;
begin
  for r in
    select jobname, schedule, command
    from cron.job
    where command ~ '/functions/v1/[a-z0-9-]+'
      and command ~ '''Bearer\s+[A-Za-z0-9._=-]{16,}'''
  loop
    v_fn := (regexp_match(r.command, '/functions/v1/([a-z0-9-]+)'))[1];
    v_new := regexp_replace(
      r.command,
      $re$'Bearer\s+[A-Za-z0-9._=-]{16,}'$re$,
      format('public.cron_bearer(%L)', v_fn),
      'g'
    );
    if v_new <> r.command then
      perform cron.schedule(r.jobname, r.schedule, v_new);
      v_done := v_done + 1;
    end if;
  end loop;
  raise notice 'per-function cron bearers: rewrote % job(s)', v_done;
end $$;

-- 4. No job may still carry a plaintext bearer.
do $$
declare v_left int;
begin
  select count(*) into v_left from cron.job
   where command ~ '''Bearer\s+[A-Za-z0-9._=-]{16,}''';
  if v_left > 0 then
    raise exception '% job(s) still carry a plaintext bearer', v_left;
  end if;
end $$;

commit;
