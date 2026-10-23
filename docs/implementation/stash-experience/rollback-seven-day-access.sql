-- Structural rollback for the seven-day access pilot migrations
-- (20261023120000 / 120100 / 120200). NOT the first response to an incident:
-- the operator switches in public.access_pilot_config are (RELEASE-HANDOFF.md).
--
-- ===== part 1: remove enforcement and reporting (safe at any time) =====
-- Stops every refusal immediately. Keeps members, grants, assignments,
-- admissions and the profile mirror, so a running free week keeps working
-- through the existing *_pro_until pattern and nothing promised is withdrawn.
begin;
update public.access_pilot_config
   set enrollment_enabled = false, enforcement_enabled = false, experiment_enabled = false,
       updated_by = 'rollback part 1'
 where id = 1;
do $$
declare t text;
begin
  for t in select c.relname from pg_trigger tg join pg_class c on c.oid = tg.tgrelid
            join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and tg.tgname in ('trg_access_enforce_core', 'trg_access_enforce_quota') loop
    execute format('drop trigger if exists trg_access_enforce_core on public.%I', t);
    execute format('drop trigger if exists trg_access_enforce_quota on public.%I', t);
  end loop;
end $$;
drop function if exists public.enforce_core_access();
drop function if exists public.enforce_core_access_transactions();
drop function if exists public.enforce_free_quota_owner();
drop function if exists public.enforce_free_action_usage();
drop function if exists public.enforce_free_quota_profile();
drop function if exists public.access_raise_required();
drop function if exists public.export_my_transactions(timestamptz, timestamptz);
drop function if exists public.access_pilot_report(timestamptz, integer, numeric, jsonb);
commit;

-- ===== part 2: remove the pilot objects (ONLY when no grant is running) =====
-- Precondition, checked below: no access_grants row ends in the future. Run
-- it later, after exporting access_pilot_members/access_grants for the
-- experiment record. profiles.access_pro_until is left in place (an inert,
-- server-only column); dropping it would rewrite a hot table for nothing.
begin;
do $$
begin
  if exists (select 1 from public.access_grants where ends_at > now()) then
    raise exception 'rollback part 2 refused: a free week is still running';
  end if;
end $$;
drop trigger if exists trg_protect_access_pro_window on public.profiles;
drop trigger if exists trg_guard_access_pro_window on public.profiles;
drop function if exists public.protect_access_pro_window();
drop function if exists public.guard_access_pro_window();
drop function if exists public.start_access_period(uuid);
drop function if exists public.prepare_access_offer(text, text, text, text);
drop function if exists public.access_state(text, text);
drop function if exists public.access_offer_open(text, text);
drop function if exists public.access_state_for(uuid, text, text);
drop function if exists public.request_access_admission(text, integer);
drop function if exists public.register_admitted_writes(uuid, text[]);
drop function if exists public.admin_adjust_access_grant(uuid, timestamptz, text, text, boolean);
drop function if exists public.prune_access_pilot_evidence(integer);
drop function if exists public.access_eligibility(uuid, text, text, public.access_pilot_config);
drop function if exists public.access_arm_for(uuid, text);
drop function if exists public.access_enforced_users(uuid[]);
drop function if exists public.access_core_enforced(uuid, timestamptz);
drop function if exists public.access_entitled_until(uuid, timestamptz);
drop function if exists public.access_independent_entitlement(uuid, timestamptz);
drop function if exists public.access_profile_entitled(uuid, timestamptz);
drop function if exists public.access_email_hash(text);
drop table if exists public.access_admission_uses;
drop table if exists public.access_admissions;
drop table if exists public.access_grant_events;
drop table if exists public.access_grants;
drop table if exists public.access_pilot_members;
drop table if exists public.access_pilot_secrets;
drop trigger if exists trg_touch_access_pilot_config on public.access_pilot_config;
drop function if exists public.touch_access_pilot_config();
drop table if exists public.access_pilot_config;
commit;
