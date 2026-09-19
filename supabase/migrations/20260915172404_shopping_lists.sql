-- Shopping plans are independent of goals, wallets and transactions.
create table if not exists public.shopping_lists (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    plan jsonb not null,
    revision integer not null default 1 check (revision > 0),
    archived boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint shopping_plan_object check ((
        jsonb_typeof(plan) = 'object' and
        plan ?& array['name', 'store', 'currency_code', 'budget', 'buffer_percent', 'items'] and
        jsonb_typeof(plan -> 'name') = 'string' and
        char_length(plan ->> 'name') between 1 and 80 and
        jsonb_typeof(plan -> 'store') = 'string' and
        char_length(plan ->> 'store') <= 80 and
        plan ->> 'currency_code' in ('GBP', 'EUR', 'USD', 'CAD', 'AUD', 'NGN', 'AED', 'TRY', 'OMR') and
        jsonb_typeof(plan -> 'budget') = 'number' and
        (plan ->> 'budget')::numeric between 0 and 1000000 and
        jsonb_typeof(plan -> 'buffer_percent') = 'number' and
        (plan ->> 'buffer_percent')::numeric between 0 and 50 and
        jsonb_typeof(plan -> 'items') = 'array' and
        jsonb_array_length(plan -> 'items') <= 100 and
        octet_length(plan::text) <= 100000
    ) is true)
);
create index if not exists shopping_lists_user_updated on public.shopping_lists(user_id, updated_at desc);
alter table public.shopping_lists enable row level security;
create policy shopping_lists_owner_select on public.shopping_lists for select to authenticated using (auth.uid() = user_id);
create policy shopping_lists_owner_insert on public.shopping_lists for insert to authenticated with check (auth.uid() = user_id);
create policy shopping_lists_owner_update on public.shopping_lists for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy shopping_lists_owner_delete on public.shopping_lists for delete to authenticated using (auth.uid() = user_id);
grant select, insert, update, delete on public.shopping_lists to authenticated;
revoke all on public.shopping_lists from anon;
