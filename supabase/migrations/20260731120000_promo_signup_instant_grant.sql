-- Instant promo grant at signup (follow-up to promo_all_pro_aug2026).
--
-- The 10-minute top-up cron leaves a window where a brand-new user sees the
-- app locked before their grant lands. This BEFORE INSERT trigger stamps the
-- promo window onto the profile row as it is created, so a new signup is Pro
-- from their first second. Date-guarded on the promo end, so from
-- 2026-08-15 00:00 UTC it becomes a no-op on its own; post-promo cleanup
-- should still DROP the trigger + function (listed in the kill script and the
-- post-promo checklist).
--
-- Notes:
--  - profiles has no other BEFORE INSERT triggers (protect/guard triggers are
--    BEFORE UPDATE only), so there is no ordering interaction.
--  - A freshly inserted profile cannot be an open-ended comped Pro, so the
--    open-ended exclusion from the cron does not apply here.
--  - The cron's snapshot INSERT will capture these users post-grant; the
--    early-kill restore deliberately skips rows whose snapshot already holds
--    the promo values, so mid-promo signups keep Pro until natural expiry
--    even if the promo is cut short. That is accepted behavior.

create or replace function public.promo_grant_on_signup()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  if now() < timestamptz '2026-08-15 00:00:00+00' then
    new.is_pro := true;
    if coalesce(new.subscription_status, '') not in ('active', 'trialing', 'past_due') then
      new.subscription_status := 'active';
    end if;
    new.subscription_tier := coalesce(new.subscription_tier, 'pro');
    new.referral_pro_until := greatest(
      coalesce(new.referral_pro_until, timestamptz '2026-08-15 00:00:00+00'),
      timestamptz '2026-08-15 00:00:00+00'
    );
    new.subscription_current_period_end := greatest(
      coalesce(new.subscription_current_period_end, timestamptz '2026-08-15 00:00:00+00'),
      timestamptz '2026-08-15 00:00:00+00'
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_promo_grant_on_signup on public.profiles;
create trigger trg_promo_grant_on_signup
before insert on public.profiles
for each row execute function public.promo_grant_on_signup();
