-- Stash for Business, first website slice: business workspaces and their cash records.
-- For a LOCAL stack or a NEW non-production project only (brief, "Data and isolation").
-- Never apply to the personal-app project inilmwnucqhxdnznlidt.
--
-- Isolation model: every financial row carries business_id; a user reads or writes a
-- business's rows only through membership (business_members). Clients cannot add
-- members directly: a business and its owner membership are created together by
-- create_business(). Money is integer pence, one currency (GBP).

create table public.businesses (
    id uuid primary key default gen_random_uuid(),
    trading_name text not null check (char_length(btrim(trading_name)) between 1 and 120),
    entity_type text not null check (entity_type in ('sole_trader', 'limited_company')),
    currency text not null default 'GBP' check (currency = 'GBP'),
    -- Unknown, confirmed none and entered are different states (plan §7).
    bills_state text not null default 'unknown' check (bills_state in ('unknown', 'confirmed_none', 'entered')),
    reserves_state text not null default 'unknown' check (reserves_state in ('unknown', 'confirmed_none', 'entered')),
    buffer_pence bigint check (buffer_pence >= 0),
    source text not null default 'manual',
    status text not null default 'active' check (status in ('active', 'archived')),
    created_by uuid not null references auth.users (id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table public.business_members (
    business_id uuid not null references public.businesses (id) on delete cascade,
    user_id uuid not null references auth.users (id) on delete cascade,
    role text not null default 'owner' check (role in ('owner', 'member')),
    source text not null default 'manual',
    status text not null default 'active' check (status in ('active', 'removed')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (business_id, user_id)
);

create table public.balance_snapshots (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null references public.businesses (id) on delete cascade,
    amount_pence bigint not null,
    currency text not null default 'GBP' check (currency = 'GBP'),
    as_of date not null,
    source text not null default 'manual',
    -- Only one current snapshot per business; earlier ones stay as history.
    status text not null default 'current' check (status in ('current', 'superseded')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create unique index balance_snapshots_one_current on public.balance_snapshots (business_id) where status = 'current';

create table public.reserves (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null references public.businesses (id) on delete cascade,
    label text not null check (char_length(btrim(label)) between 1 and 120),
    amount_pence bigint not null check (amount_pence >= 0),
    currency text not null default 'GBP' check (currency = 'GBP'),
    source text not null default 'manual',
    status text not null default 'active' check (status in ('active', 'removed')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- Bills and expected receipts.
create table public.obligations (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null references public.businesses (id) on delete cascade,
    direction text not null check (direction in ('payment', 'receipt')),
    label text not null check (char_length(btrim(label)) between 1 and 120),
    amount_pence bigint not null check (amount_pence > 0),
    currency text not null default 'GBP' check (currency = 'GBP'),
    due_date date not null,
    repeat text not null default 'none' check (repeat in ('none', 'monthly')),
    nature text not null default 'trading' check (nature in ('trading', 'internal_transfer', 'owner_money', 'loan')),
    confirmed boolean not null default true,
    status text not null default 'expected' check (status in ('expected', 'paid', 'cancelled', 'duplicate', 'removed')),
    duplicate_of uuid references public.obligations (id),
    distinct_from uuid[] not null default '{}',
    reserve_id uuid references public.reserves (id),
    source text not null default 'manual',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index obligations_business on public.obligations (business_id);

create table public.decisions (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null references public.businesses (id) on delete cascade,
    label text not null,
    amount_pence bigint not null check (amount_pence > 0),
    currency text not null default 'GBP' check (currency = 'GBP'),
    decision_date date not null,
    repeat text not null check (repeat in ('none', 'monthly')),
    fits boolean not null,
    headroom_after_pence bigint not null,
    first_shortfall_date date,
    calculated_on date not null,
    calc_version text not null,
    inputs_fingerprint text not null,
    explanation jsonb not null default '[]',
    source text not null default 'manual',
    status text not null default 'saved' check (status in ('saved', 'removed')),
    created_by uuid not null default auth.uid() references auth.users (id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index decisions_business on public.decisions (business_id);

-- Membership check used by every policy. SECURITY DEFINER so it can read
-- business_members without recursing through that table's own policy.
create function public.is_business_member(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
    select exists (
        select 1 from public.business_members m
        where m.business_id = b and m.user_id = (select auth.uid()) and m.status = 'active'
    );
$$;
revoke all on function public.is_business_member(uuid) from public;
grant execute on function public.is_business_member(uuid) to authenticated;

alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.balance_snapshots enable row level security;
alter table public.reserves enable row level security;
alter table public.obligations enable row level security;
alter table public.decisions enable row level security;

-- businesses: read and update your own; create only through create_business().
create policy businesses_select on public.businesses for select to authenticated using (public.is_business_member(id));
create policy businesses_update on public.businesses for update to authenticated using (public.is_business_member(id)) with check (public.is_business_member(id));

-- business_members: read your own memberships; no client writes at all.
create policy members_select on public.business_members for select to authenticated using (user_id = (select auth.uid()));

-- Financial records: full access for members of that business, nothing for anyone else.
create policy balance_all on public.balance_snapshots for all to authenticated using (public.is_business_member(business_id)) with check (public.is_business_member(business_id));
create policy reserves_all on public.reserves for all to authenticated using (public.is_business_member(business_id)) with check (public.is_business_member(business_id));
create policy obligations_all on public.obligations for all to authenticated using (public.is_business_member(business_id)) with check (public.is_business_member(business_id));
create policy decisions_select on public.decisions for select to authenticated using (public.is_business_member(business_id));
create policy decisions_insert on public.decisions for insert to authenticated with check (public.is_business_member(business_id) and created_by = (select auth.uid()));

-- Anonymous visitors get nothing.
revoke all on public.businesses, public.business_members, public.balance_snapshots, public.reserves, public.obligations, public.decisions from anon;

-- Create a business and its owner membership together.
create function public.create_business(p_trading_name text, p_entity_type text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
    v_user uuid := auth.uid();
    v_id uuid;
begin
    if v_user is null then
        raise exception 'sign in first' using errcode = '42501';
    end if;
    insert into public.businesses (trading_name, entity_type, created_by)
    values (btrim(p_trading_name), p_entity_type, v_user)
    returning id into v_id;
    insert into public.business_members (business_id, user_id, role) values (v_id, v_user, 'owner');
    return v_id;
end;
$$;
revoke all on function public.create_business(text, text) from public;
grant execute on function public.create_business(text, text) to authenticated;

-- Save the whole money setup in one transaction. SECURITY INVOKER: every write
-- below still goes through the policies above, and a non-member is refused first.
create function public.save_business_inputs(p_business_id uuid, p_inputs jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
    v_balance jsonb := p_inputs -> 'balance';
    v_keep_obligations uuid[];
    v_keep_reserves uuid[];
begin
    if not public.is_business_member(p_business_id) then
        raise exception 'not a member of this business' using errcode = '42501';
    end if;

    update public.businesses set
        bills_state = p_inputs ->> 'billsState',
        reserves_state = p_inputs ->> 'reservesState',
        buffer_pence = (p_inputs ->> 'bufferPence')::bigint,
        updated_at = now()
    where id = p_business_id;

    -- A changed balance becomes the new current snapshot; the old one is kept as history.
    if v_balance is null or jsonb_typeof(v_balance) = 'null' then
        update public.balance_snapshots set status = 'superseded', updated_at = now()
        where business_id = p_business_id and status = 'current';
    elsif not exists (
        select 1 from public.balance_snapshots s
        where s.business_id = p_business_id and s.status = 'current'
          and s.amount_pence = (v_balance ->> 'amountPence')::bigint and s.as_of = (v_balance ->> 'asOf')::date
    ) then
        update public.balance_snapshots set status = 'superseded', updated_at = now()
        where business_id = p_business_id and status = 'current';
        insert into public.balance_snapshots (business_id, amount_pence, currency, as_of)
        values (p_business_id, (v_balance ->> 'amountPence')::bigint, v_balance ->> 'currency', (v_balance ->> 'asOf')::date);
    end if;

    select coalesce(array_agg((r ->> 'id')::uuid), '{}') into v_keep_reserves from jsonb_array_elements(p_inputs -> 'reserves') r;
    insert into public.reserves (id, business_id, label, amount_pence, currency, status)
    select (r ->> 'id')::uuid, p_business_id, r ->> 'label', (r ->> 'amountPence')::bigint, r ->> 'currency', 'active'
    from jsonb_array_elements(p_inputs -> 'reserves') r
    on conflict (id) do update set label = excluded.label, amount_pence = excluded.amount_pence, status = 'active', updated_at = now()
    where public.reserves.business_id = p_business_id;
    update public.reserves set status = 'removed', updated_at = now()
    where business_id = p_business_id and status = 'active' and not (id = any (v_keep_reserves));

    select coalesce(array_agg((o ->> 'id')::uuid), '{}') into v_keep_obligations from jsonb_array_elements(p_inputs -> 'obligations') o;
    insert into public.obligations (id, business_id, direction, label, amount_pence, currency, due_date, repeat, nature, confirmed, status, duplicate_of, distinct_from, reserve_id)
    select (o ->> 'id')::uuid, p_business_id, o ->> 'direction', o ->> 'label', (o ->> 'amountPence')::bigint, o ->> 'currency', (o ->> 'dueDate')::date,
           o ->> 'repeat', o ->> 'nature', (o ->> 'confirmed')::boolean, o ->> 'status', nullif(o ->> 'duplicateOf', '')::uuid,
           coalesce(array(select jsonb_array_elements_text(coalesce(o -> 'distinctFrom', '[]')))::uuid[], '{}'), nullif(o ->> 'reserveId', '')::uuid
    from jsonb_array_elements(p_inputs -> 'obligations') o
    on conflict (id) do update set
        direction = excluded.direction, label = excluded.label, amount_pence = excluded.amount_pence, due_date = excluded.due_date,
        repeat = excluded.repeat, nature = excluded.nature, confirmed = excluded.confirmed, status = excluded.status,
        duplicate_of = excluded.duplicate_of, distinct_from = excluded.distinct_from, reserve_id = excluded.reserve_id, updated_at = now()
    where public.obligations.business_id = p_business_id;
    -- Removed rows are kept for the audit trail, never counted.
    update public.obligations set status = 'removed', updated_at = now()
    where business_id = p_business_id and status <> 'removed' and not (id = any (v_keep_obligations));
end;
$$;
revoke all on function public.save_business_inputs(uuid, jsonb) from public;
grant execute on function public.save_business_inputs(uuid, jsonb) to authenticated;

-- Everything a business holds, for the owner to take to an accountant. SECURITY INVOKER + membership check.
create function public.export_business(p_business_id uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
    if not public.is_business_member(p_business_id) then
        raise exception 'not a member of this business' using errcode = '42501';
    end if;
    return jsonb_build_object(
        'business', (select to_jsonb(b) from public.businesses b where b.id = p_business_id),
        'balance_snapshots', (select coalesce(jsonb_agg(to_jsonb(s) order by s.created_at), '[]') from public.balance_snapshots s where s.business_id = p_business_id),
        'reserves', (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]') from public.reserves r where r.business_id = p_business_id),
        'obligations', (select coalesce(jsonb_agg(to_jsonb(o) order by o.due_date), '[]') from public.obligations o where o.business_id = p_business_id),
        'decisions', (select coalesce(jsonb_agg(to_jsonb(d) order by d.created_at), '[]') from public.decisions d where d.business_id = p_business_id)
    );
end;
$$;
revoke all on function public.export_business(uuid) from public;
grant execute on function public.export_business(uuid) to authenticated;
