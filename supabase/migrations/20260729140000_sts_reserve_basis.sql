-- profiles.sts_reserve_basis — has the user adopted the target-reserved figure
-- as their daily safe-to-spend?
--
-- WHY: the dashboard hero can now explain itself. Tapping the safe-to-spend
-- number expands the card to show which targets are reserving money and how
-- much each takes per day (lib/goalReserve.ts). Inside that expanded state the
-- user can confirm "use this as my daily safe to spend", which switches the
-- headline from the raw allowance to the allowance MINUS the target reserve.
--
-- This is a preference, not a derived value. It is deliberately NOT inferred
-- from the presence of targets: seeing the breakdown must never change the
-- user's money basis on its own. Only the explicit confirm writes here.
--
-- Defaults to false so every existing user keeps exactly today's headline until
-- they opt in. Strictly additive.

alter table public.profiles
    add column if not exists sts_reserve_basis boolean not null default false;

-- Column grants are mandatory for client-writable profiles columns.
-- RLS alone is NOT enough — without this the client update silently fails.
grant update (sts_reserve_basis) on public.profiles to authenticated;
