-- Structural rollback for the seven-day access pilot migrations
-- (20261023120000 / 120100 / 120200, 20261025120000 the expired allowance, 20261028120000 existing accounts).
-- NOT the first response to an incident: the operator switches in
-- public.access_pilot_config are (RELEASE-HANDOFF.md) -- including
-- expired_allowance_enabled, which alone takes the allowance away again.
--
-- ===== part 1: remove enforcement and reporting (safe at any time) =====
-- Stops every refusal immediately. Keeps members, grants, assignments,
-- admissions, the allowance ledger and the profile mirror, so a running free
-- week keeps working through the existing *_pro_until pattern and nothing
-- promised is withdrawn.
begin;
update public.access_pilot_config
   set enrollment_enabled = false, enforcement_enabled = false, experiment_enabled = false,
       updated_by = 'rollback part 1'
 where id = 1;
-- The free weekly allowance (20261025120000) is switched off too. Dynamic so
-- the file also runs where that migration was never applied.
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'access_pilot_config'
                and column_name = 'expired_allowance_enabled') then
    execute 'update public.access_pilot_config set expired_allowance_enabled = false where id = 1';
  end if;
end $$;
-- Its two guards on transactions (section 4b: an allowance row stays a manual
-- expense; Undo within 10 minutes gives the slot back) go too. The ledger stays.
do $$
begin
  if to_regclass('public.transactions') is not null then
    execute 'drop trigger if exists trg_access_allowance_row_guard on public.transactions';
    execute 'drop trigger if exists trg_access_allowance_undo on public.transactions';
  end if;
end $$;
drop function if exists public.guard_allowance_row_update();
drop function if exists public.release_allowance_slot_on_delete();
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
drop function if exists public.access_raise_allowance_used();
drop function if exists public.export_my_transactions(timestamptz, timestamptz);
-- Existing accounts (20261028120000): the switch goes off, so only accounts after eligible_after can join again;
-- members who already joined keep their grants. Dynamic for the same reason as above.
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'access_pilot_config'
                and column_name = 'include_existing_accounts') then
    execute 'update public.access_pilot_config set include_existing_accounts = false where id = 1';
  end if;
end $$;
drop function if exists public.access_existing_accounts_report(timestamptz);
drop function if exists public.access_pilot_report(timestamptz, integer, numeric, jsonb);
commit;

-- ===== part 2: remove the pilot objects (ONLY when no grant is running) =====
-- Precondition, checked below: no access_grants row ends in the future. Run
-- it later, after exporting access_pilot_members/access_grants (and
-- access_allowance_uses, dropped below) for the experiment record.
-- profiles.access_pro_until is left in place (an inert,
-- server-only column); dropping it would rewrite a hot table for nothing.
begin;
do $$
begin
  if exists (select 1 from public.access_grants where ends_at > now()) then
    raise exception 'rollback part 2 refused: a free week is still running';
  end if;
end $$;
-- Idempotent repeat of part 1's guard removal, so part 2 never leaves a trigger
-- that reads the ledger table dropped below.
do $$
begin
  if to_regclass('public.transactions') is not null then
    execute 'drop trigger if exists trg_access_allowance_row_guard on public.transactions';
    execute 'drop trigger if exists trg_access_allowance_undo on public.transactions';
  end if;
end $$;
drop function if exists public.guard_allowance_row_update();
drop function if exists public.release_allowance_slot_on_delete();
drop trigger if exists trg_protect_access_pro_window on public.profiles;
drop trigger if exists trg_guard_access_pro_window on public.profiles;
drop function if exists public.protect_access_pro_window();
drop function if exists public.guard_access_pro_window();
drop function if exists public.start_access_period(uuid);
drop function if exists public.prepare_access_offer(text, text, text, text);
drop function if exists public.access_state(text, text);
drop function if exists public.access_offer_open(text, text);
drop function if exists public.access_state_for(uuid, text, text);
drop function if exists public.access_allowance_status(uuid, timestamptz);
drop function if exists public.access_allowance_applies(uuid, timestamptz);
drop function if exists public.access_allowance_week_start(timestamptz);
drop function if exists public.request_access_admission(text, integer);
drop function if exists public.register_admitted_writes(uuid, text[]);
drop function if exists public.admin_adjust_access_grant(uuid, timestamptz, text, text, boolean);
drop function if exists public.prune_access_pilot_evidence(integer);
drop function if exists public.access_existing_accounts_report(timestamptz);
drop function if exists public.access_eligibility(uuid, text, text, public.access_pilot_config);
drop function if exists public.access_arm_for(uuid, text);
drop function if exists public.access_enforced_users(uuid[]);
drop function if exists public.access_core_enforced(uuid, timestamptz);
drop function if exists public.access_entitled_until(uuid, timestamptz);
drop function if exists public.access_independent_entitlement(uuid, timestamptz);
drop function if exists public.access_profile_entitled(uuid, timestamptz);
drop function if exists public.access_email_hash(text);
drop table if exists public.access_allowance_uses;
drop table if exists public.access_admission_uses;
drop table if exists public.access_admissions;
drop table if exists public.access_grant_events;
drop table if exists public.access_grants;
drop table if exists public.access_pilot_members;
drop table if exists public.access_pilot_secrets;
drop trigger if exists trg_touch_access_pilot_config on public.access_pilot_config;
drop function if exists public.touch_access_pilot_config();
alter table if exists public.access_pilot_config
  drop column if exists expired_allowance_enabled,
  drop column if exists expired_allowance_per_week;
drop table if exists public.access_pilot_config;
commit;
