-- Completed shopping trips remain reusable, while explicitly opted-in item
-- prices contribute only to anonymous, thresholded estimates for Atlas.

alter table public.shopping_lists
    add column if not exists completed_at timestamptz,
    add column if not exists loyalty_used boolean not null default false,
    add column if not exists loyalty_program text,
    add column if not exists shared_prices boolean not null default false;

alter table public.shopping_lists
    drop constraint if exists shopping_lists_loyalty_program_length,
    add constraint shopping_lists_loyalty_program_length
        check (loyalty_program is null or char_length(loyalty_program) <= 80);

create index if not exists shopping_lists_user_status_updated
    on public.shopping_lists(user_id, completed_at, archived, updated_at desc);

create table if not exists public.shopping_price_observations (
    id bigint generated always as identity primary key,
    source_list_id uuid not null references public.shopping_lists(id) on delete cascade,
    item_id text not null,
    user_id uuid not null references auth.users(id) on delete cascade,
    item_name text not null check (char_length(item_name) between 1 and 100),
    normalized_name text not null check (char_length(normalized_name) between 1 and 100),
    store text not null default '' check (char_length(store) <= 80),
    region_code text check (region_code is null or region_code ~ '^[A-Z]{2}$'),
    currency_code text not null check (currency_code in ('GBP', 'EUR', 'USD', 'CAD', 'AUD', 'NGN', 'AED', 'TRY', 'OMR')),
    quantity integer not null check (quantity between 1 and 999),
    total_price numeric not null check (total_price between 0 and 1000000),
    unit_price numeric not null check (unit_price between 0 and 1000000),
    loyalty_used boolean not null default false,
    loyalty_program text check (loyalty_program is null or char_length(loyalty_program) <= 80),
    observed_at timestamptz not null default now(),
    unique(source_list_id, item_id)
);

create index if not exists shopping_price_observations_lookup
    on public.shopping_price_observations(currency_code, region_code, normalized_name, observed_at desc);

alter table public.shopping_price_observations enable row level security;
revoke all on public.shopping_price_observations from anon, authenticated;

create or replace function public.complete_shopping_list(
    p_list_id uuid,
    p_expected_revision integer,
    p_plan jsonb,
    p_loyalty_used boolean default false,
    p_loyalty_program text default null,
    p_share_prices boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_user_id uuid := auth.uid();
    v_list public.shopping_lists;
    v_item jsonb;
    v_program text := case when p_loyalty_used then nullif(left(btrim(coalesce(p_loyalty_program, '')), 80), '') else null end;
    v_region_code text;
    v_item_ids text[] := array[]::text[];
    v_quantity numeric;
    v_estimated numeric;
    v_actual numeric;
    v_bought_count integer := 0;
begin
    if v_user_id is null then
        raise exception 'shopping_list_unauthenticated' using errcode = '42501';
    end if;
    if jsonb_typeof(p_plan) is distinct from 'object'
       or jsonb_typeof(p_plan -> 'items') is distinct from 'array'
       or jsonb_array_length(p_plan -> 'items') > 100 then
        raise exception 'shopping_list_invalid_plan' using errcode = '22023';
    end if;

    -- The table constraint protects the plan header. Validate every item here
    -- before storing or learning from client supplied JSON.
    for v_item in select value from jsonb_array_elements(p_plan -> 'items') loop
        if jsonb_typeof(v_item) is distinct from 'object'
           or jsonb_typeof(v_item -> 'id') is distinct from 'string'
           or (v_item ->> 'id') !~ '^[a-zA-Z0-9_-]{1,100}$'
           or (v_item ->> 'id') = any(v_item_ids)
           or jsonb_typeof(v_item -> 'name') is distinct from 'string'
           or char_length(btrim(v_item ->> 'name')) not between 1 and 100
           or jsonb_typeof(v_item -> 'category') is distinct from 'string'
           or char_length(btrim(v_item ->> 'category')) not between 1 and 40
           or jsonb_typeof(v_item -> 'quantity') is distinct from 'number'
           or jsonb_typeof(v_item -> 'priority') is distinct from 'string'
           or (v_item ->> 'priority') not in ('essential', 'important', 'optional')
           or jsonb_typeof(v_item -> 'purchased') is distinct from 'boolean'
           or coalesce(jsonb_typeof(v_item -> 'estimated_unit_price'), 'missing') not in ('number', 'null')
           or coalesce(jsonb_typeof(v_item -> 'actual_total'), 'missing') not in ('number', 'null') then
            raise exception 'shopping_list_invalid_item' using errcode = '22023';
        end if;

        v_quantity := (v_item ->> 'quantity')::numeric;
        if v_quantity <> trunc(v_quantity) or v_quantity not between 1 and 999 then
            raise exception 'shopping_list_invalid_quantity' using errcode = '22023';
        end if;
        if jsonb_typeof(v_item -> 'estimated_unit_price') = 'number' then
            v_estimated := (v_item ->> 'estimated_unit_price')::numeric;
            if v_estimated not between 0 and 1000000 then
                raise exception 'shopping_list_invalid_price' using errcode = '22023';
            end if;
        end if;
        if jsonb_typeof(v_item -> 'actual_total') = 'number' then
            v_actual := (v_item ->> 'actual_total')::numeric;
            if v_actual not between 0 and 1000000 then
                raise exception 'shopping_list_invalid_price' using errcode = '22023';
            end if;
        end if;
        if (v_item ->> 'purchased')::boolean then
            v_bought_count := v_bought_count + 1;
            if jsonb_typeof(v_item -> 'actual_total') is distinct from 'number' then
                raise exception 'shopping_list_missing_paid_price' using errcode = '22023';
            end if;
        elsif jsonb_typeof(v_item -> 'actual_total') is distinct from 'null' then
            raise exception 'shopping_list_unbought_paid_price' using errcode = '22023';
        end if;
        v_item_ids := array_append(v_item_ids, v_item ->> 'id');
    end loop;

    if v_bought_count = 0 then
        raise exception 'shopping_list_no_purchases' using errcode = '22023';
    end if;

    update public.shopping_lists
    set plan = p_plan,
        revision = revision + 1,
        completed_at = now(),
        loyalty_used = p_loyalty_used,
        loyalty_program = v_program,
        shared_prices = p_share_prices,
        updated_at = now()
    where id = p_list_id
      and user_id = v_user_id
      and revision = p_expected_revision
      and archived = false
      and completed_at is null
    returning * into v_list;

    if v_list.id is null then
        raise exception 'shopping_list_stale' using errcode = 'P0001';
    end if;

    select case when upper(btrim(region_code)) ~ '^[A-Z]{2}$' then upper(btrim(region_code)) end into v_region_code
    from public.profiles where id = v_user_id;

    if p_share_prices then
        for v_item in select value from jsonb_array_elements(p_plan -> 'items') loop
            if v_item ->> 'purchased' = 'true' then
                insert into public.shopping_price_observations (
                    source_list_id, item_id, user_id, item_name, normalized_name, store, region_code, currency_code,
                    quantity, total_price, unit_price, loyalty_used, loyalty_program, observed_at
                ) values (
                    p_list_id,
                    v_item ->> 'id',
                    v_user_id,
                    btrim(v_item ->> 'name'),
                    regexp_replace(lower(btrim(v_item ->> 'name')), '\s+', ' ', 'g'),
                    coalesce(p_plan ->> 'store', ''),
                    v_region_code,
                    p_plan ->> 'currency_code',
                    (v_item ->> 'quantity')::integer,
                    (v_item ->> 'actual_total')::numeric,
                    (v_item ->> 'actual_total')::numeric / (v_item ->> 'quantity')::integer,
                    p_loyalty_used,
                    v_program,
                    now()
                ) on conflict (source_list_id, item_id) do nothing;
            end if;
        end loop;
    end if;

    return to_jsonb(v_list);
end;
$$;

revoke all on function public.complete_shopping_list(uuid, integer, jsonb, boolean, text, boolean) from public, anon;
grant execute on function public.complete_shopping_list(uuid, integer, jsonb, boolean, text, boolean) to authenticated;

create or replace function public.shopping_price_estimates(
    p_item_names text[],
    p_currency_code text,
    p_store text default null,
    p_region_code text default null
) returns table (
    item_name text,
    median_unit_price numeric,
    loyalty_median_unit_price numeric,
    regular_median_unit_price numeric,
    sample_users bigint,
    observed_since timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
    with requested as (
        select distinct regexp_replace(lower(btrim(name)), '\s+', ' ', 'g') as normalized_name
        from unnest(p_item_names[1:100]) as requested_name(name)
        where char_length(btrim(name)) between 1 and 100
    ), eligible as (
        select o.*
        from public.shopping_price_observations o
        join requested r using (normalized_name)
        where o.currency_code = p_currency_code
          and o.observed_at >= now() - interval '365 days'
          and (nullif(btrim(coalesce(p_region_code, '')), '') is null
               or o.region_code = upper(btrim(p_region_code)))
          and (nullif(btrim(coalesce(p_store, '')), '') is null
               or lower(btrim(o.store)) = lower(btrim(p_store)))
    )
    select e.normalized_name as item_name,
        (percentile_cont(0.5) within group (order by e.unit_price))::numeric as median_unit_price,
        case when count(distinct e.user_id) filter (where e.loyalty_used) >= 3
            then (percentile_cont(0.5) within group (order by e.unit_price) filter (where e.loyalty_used))::numeric end,
        case when count(distinct e.user_id) filter (where not e.loyalty_used) >= 3
            then (percentile_cont(0.5) within group (order by e.unit_price) filter (where not e.loyalty_used))::numeric end,
        count(distinct e.user_id) as sample_users,
        min(e.observed_at) as observed_since
    from eligible e
    group by e.normalized_name
    having count(distinct e.user_id) >= 3;
$$;

revoke all on function public.shopping_price_estimates(text[], text, text, text) from public, anon, authenticated;
grant execute on function public.shopping_price_estimates(text[], text, text, text) to service_role;
