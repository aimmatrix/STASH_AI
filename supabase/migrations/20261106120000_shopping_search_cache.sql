-- Saved shopping search results. Written and read only by the shopping-search
-- function (service role). Holds a hash, public product facts and a price limit the
-- user typed: no user id, no query text, never a limit worked out from their money.
-- Rows expire within a day of the price being read.

create table if not exists public.shopping_search_cache (
    cache_key text primary key,
    status text not null check (status in ('ok', 'partial')),
    price_min jsonb,
    price_max jsonb,
    offers jsonb not null,
    unconfirmed jsonb not null,
    expires_at timestamptz not null,
    created_at timestamptz not null default now()
);

create index if not exists shopping_search_cache_expires_at
    on public.shopping_search_cache(expires_at);

alter table public.shopping_search_cache enable row level security;
revoke all on public.shopping_search_cache from anon, authenticated;
