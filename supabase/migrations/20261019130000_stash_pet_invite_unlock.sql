-- NOT APPLIED YET. Apply by NAME through MCP apply_migration (name: stash_pet_invite_unlock),
-- AFTER stash_pet_pro_perks (20261019120000). Never `supabase db push`.
--
-- The invite reward (owner request 2026-10-19): share your Stash Bot, and when a
-- friend signs up with your invite code you unlock the Propeller cap (hat:propeller).
--
-- "Signs up with your code" is a row in referral_redemptions (20260917155206_referral_reward_at_signup):
-- redeem_referral() writes one per referee, once, with the referrer's id. A trigger on
-- that table gives the referrer the cap. Free and Pro users alike: it is the growth loop.
--
-- How it stays unbuyable (the same way as the founder's set):
--   * the catalogue row is INACTIVE and priced at the ceiling, so stash_pet_buy()
--     refuses it ('unknown_item') and the app's price list never offers it;
--   * stash_pet_set_look() only lets it through once it is owned, and clients
--     cannot write stash_pet_items;
--   * starting a new Stash Bot keeps it: stash_pet_reboot() only deletes items
--     whose catalogue row is active.
-- The grant never blocks a referral: it skips a referrer with no account and
-- swallows any error, so redeem_referral() works exactly as before.
--
-- Rollback:
--   drop trigger if exists trg_stash_pet_invite_reward on public.referral_redemptions;
--   drop function if exists public.stash_pet_grant_invite_reward();
--   delete from public.stash_pet_items where item_key = 'hat:propeller';
--   delete from public.stash_pet_catalog where item_key = 'hat:propeller';

insert into public.stash_pet_catalog (item_key, price, min_stage, active) values
  ('hat:propeller', 100000, 'baby', false)
on conflict (item_key) do update set price = excluded.price, min_stage = excluded.min_stage, active = false;

create or replace function public.stash_pet_grant_invite_reward()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    if new.referrer_id is not null and exists (select 1 from auth.users u where u.id = new.referrer_id) then
      insert into public.stash_pet_items (user_id, item_key, price_paid)
      values (new.referrer_id, 'hat:propeller', 0)
      on conflict (user_id, item_key) do nothing;
    end if;
  exception when others then
    raise warning 'stash_pet_grant_invite_reward skipped: %', sqlerrm; -- never fail the referral over a hat
  end;
  return new;
end;
$$;

drop trigger if exists trg_stash_pet_invite_reward on public.referral_redemptions;
create trigger trg_stash_pet_invite_reward
  after insert on public.referral_redemptions
  for each row execute function public.stash_pet_grant_invite_reward();

-- Everyone who has already brought a friend in gets it now.
insert into public.stash_pet_items (user_id, item_key, price_paid)
select distinct r.referrer_id, 'hat:propeller', 0
from public.referral_redemptions r
join auth.users u on u.id = r.referrer_id
on conflict (user_id, item_key) do nothing;

revoke all on function public.stash_pet_grant_invite_reward() from public, anon, authenticated;
