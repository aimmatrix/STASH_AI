-- Tier consistency for the signup grant: the profiles.subscription_tier column
-- DEFAULT ('free') is already applied to NEW before a BEFORE INSERT trigger
-- runs, so coalesce(new.subscription_tier, 'pro') kept 'free'. No gate reads
-- tier, but the batch grant left promo users at 'pro' — make signups match.
-- (Caught by the rollback-wrapped live INSERT test; second test confirms
-- is_pro=t status=active tier=pro until=2026-08-15.)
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
    if new.subscription_tier is null or new.subscription_tier = 'free' then
      new.subscription_tier := 'pro';
    end if;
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
