-- Stash for Business: business details (plan §6.1), a thin invoice register on
-- expected receipts (plan §6) and money records, the history of what has already
-- gone in and out (plan §6.2).
-- For a LOCAL stack or a NEW non-production project only. Never apply to the
-- personal-app project inilmwnucqhxdnznlidt.

-- 1. Business details. Every field is optional: unknown stays unknown (null).
alter table public.businesses
    add column legal_name text check (legal_name is null or char_length(btrim(legal_name)) between 1 and 200),
    -- The last day of the accounting year as 'MM-DD' (no year, so 29 Feb is refused).
    add column year_end text check (
        year_end is null
        or year_end ~ '^(01|03|05|07|08|10|12)-(0[1-9]|[12][0-9]|3[01])$'
        or year_end ~ '^(04|06|09|11)-(0[1-9]|[12][0-9]|30)$'
        or year_end ~ '^02-(0[1-9]|1[0-9]|2[0-8])$'
    ),
    add column vat_status text check (vat_status is null or vat_status in ('registered', 'not_registered', 'unknown')),
    add column vat_number text check (vat_number is null or char_length(btrim(vat_number)) between 1 and 40),
    add column accountant_name text check (accountant_name is null or char_length(btrim(accountant_name)) between 1 and 200),
    add column accountant_email text check (accountant_email is null or char_length(btrim(accountant_email)) between 3 and 320);
-- Members already update their own business through businesses_update
-- (20261028000000_business_workspace.sql); no new policy is needed.

-- 2. Invoice behind an expected receipt. Customer, number and both dates come
-- together or not at all. Presentation and reminders only: the cash engine reads
-- due_date (when the owner now expects the money), never invoice_due_on.
alter table public.obligations
    add column invoice_customer text check (invoice_customer is null or char_length(invoice_customer) <= 200),
    add column invoice_number text check (invoice_number is null or char_length(invoice_number) <= 80),
    add column invoice_issued_on date,
    add column invoice_due_on date,
    add column invoice_reminders_sent date[] default '{}',
    add column invoice_received_on date,
    add constraint obligations_invoice_complete check (
        (invoice_customer is null) = (invoice_number is null)
        and (invoice_customer is null) = (invoice_issued_on is null)
        and (invoice_customer is null) = (invoice_due_on is null)
    );

-- 3. Money records: history, not forecast.
create table public.money_records (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null references public.businesses (id) on delete cascade,
    record_date date not null,
    label text not null check (char_length(btrim(label)) between 1 and 200),
    -- Always positive; direction says which way it went.
    amount_pence bigint not null check (amount_pence > 0),
    currency text not null default 'GBP' check (currency = 'GBP'),
    direction text not null check (direction in ('in', 'out')),
    -- Cash is not profit (plan §7): owner pay, transfers, tax and loans are kept apart from sales and costs.
    kind text not null check (kind in ('sale', 'expense', 'owner', 'transfer', 'tax', 'loan')),
    category text not null check (char_length(btrim(category)) between 1 and 120),
    -- Imported rows are always reviewed by the owner before saving.
    source text not null default 'manual' check (source in ('manual', 'statement', 'screenshot', 'demo')),
    -- Cash taken in person, not through a bank account.
    is_cash boolean not null default false,
    -- Removed rows are kept for the audit trail, never counted.
    status text not null default 'active' check (status in ('active', 'removed')),
    created_by uuid not null default auth.uid() references auth.users (id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index money_records_business_date on public.money_records (business_id, record_date);

alter table public.money_records enable row level security;
create policy money_records_select on public.money_records for select to authenticated using (public.is_business_member(business_id));
create policy money_records_insert on public.money_records for insert to authenticated
    with check (public.is_business_member(business_id) and created_by = (select auth.uid()));
create policy money_records_update on public.money_records for update to authenticated
    using (public.is_business_member(business_id)) with check (public.is_business_member(business_id));
create policy money_records_delete on public.money_records for delete to authenticated using (public.is_business_member(business_id));
revoke all on public.money_records from anon;

-- 4. save_business_inputs now writes the invoice fields too. Everything else is unchanged.
create or replace function public.save_business_inputs(p_business_id uuid, p_inputs jsonb) returns void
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
    -- An absent or null "invoice" clears every invoice column.
    insert into public.obligations (id, business_id, direction, label, amount_pence, currency, due_date, repeat, nature, confirmed, status, duplicate_of, distinct_from, reserve_id,
                                    invoice_customer, invoice_number, invoice_issued_on, invoice_due_on, invoice_reminders_sent, invoice_received_on)
    select (o ->> 'id')::uuid, p_business_id, o ->> 'direction', o ->> 'label', (o ->> 'amountPence')::bigint, o ->> 'currency', (o ->> 'dueDate')::date,
           o ->> 'repeat', o ->> 'nature', (o ->> 'confirmed')::boolean, o ->> 'status', nullif(o ->> 'duplicateOf', '')::uuid,
           coalesce(array(select jsonb_array_elements_text(coalesce(o -> 'distinctFrom', '[]')))::uuid[], '{}'), nullif(o ->> 'reserveId', '')::uuid,
           i.inv ->> 'customer', i.inv ->> 'number', nullif(i.inv ->> 'issuedOn', '')::date, nullif(i.inv ->> 'dueOn', '')::date,
           case when i.inv is null then null
                else coalesce(array(select jsonb_array_elements_text(case when jsonb_typeof(i.inv -> 'remindersSent') = 'array' then i.inv -> 'remindersSent' else '[]' end))::date[], '{}') end,
           nullif(i.inv ->> 'receivedOn', '')::date
    from jsonb_array_elements(p_inputs -> 'obligations') o
    cross join lateral (select case when jsonb_typeof(o -> 'invoice') = 'object' then o -> 'invoice' end as inv) i
    on conflict (id) do update set
        direction = excluded.direction, label = excluded.label, amount_pence = excluded.amount_pence, due_date = excluded.due_date,
        repeat = excluded.repeat, nature = excluded.nature, confirmed = excluded.confirmed, status = excluded.status,
        duplicate_of = excluded.duplicate_of, distinct_from = excluded.distinct_from, reserve_id = excluded.reserve_id,
        invoice_customer = excluded.invoice_customer, invoice_number = excluded.invoice_number, invoice_issued_on = excluded.invoice_issued_on,
        invoice_due_on = excluded.invoice_due_on, invoice_reminders_sent = excluded.invoice_reminders_sent, invoice_received_on = excluded.invoice_received_on,
        updated_at = now()
    where public.obligations.business_id = p_business_id;
    -- Removed rows are kept for the audit trail, never counted.
    update public.obligations set status = 'removed', updated_at = now()
    where business_id = p_business_id and status <> 'removed' and not (id = any (v_keep_obligations));
end;
$$;
revoke all on function public.save_business_inputs(uuid, jsonb) from public;
grant execute on function public.save_business_inputs(uuid, jsonb) to authenticated;

-- 5. The accountant export now carries money records too (removed ones included, for the audit trail).
create or replace function public.export_business(p_business_id uuid) returns jsonb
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
        'decisions', (select coalesce(jsonb_agg(to_jsonb(d) order by d.created_at), '[]') from public.decisions d where d.business_id = p_business_id),
        'weekly_reviews', (select coalesce(jsonb_agg(to_jsonb(w) order by w.created_at), '[]') from public.weekly_reviews w where w.business_id = p_business_id),
        'money_records', (select coalesce(jsonb_agg(to_jsonb(m) order by m.record_date, m.created_at), '[]') from public.money_records m where m.business_id = p_business_id)
    );
end;
$$;
revoke all on function public.export_business(uuid) from public;
grant execute on function public.export_business(uuid) to authenticated;
