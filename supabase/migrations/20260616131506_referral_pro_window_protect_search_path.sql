-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260616131506; name referral_pro_window_protect_search_path; statements array length 1, joined with newlines

-- Pin the protect trigger's search_path (it only uses now()/greatest()/NEW, all
-- resolvable from pg_catalog) to satisfy function_search_path_mutable and avoid
-- any role-mutable resolution on this entitlement-table trigger.
create or replace function public.protect_referral_pro_window()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.referral_pro_until is not null and new.referral_pro_until > now() then
    new.is_pro := true;
    new.subscription_current_period_end :=
      greatest(coalesce(new.subscription_current_period_end, new.referral_pro_until), new.referral_pro_until);
    if coalesce(new.subscription_status, '') not in ('active', 'trialing', 'past_due') then
      new.subscription_status := 'active';
    end if;
  end if;
  return new;
end;
$$;
