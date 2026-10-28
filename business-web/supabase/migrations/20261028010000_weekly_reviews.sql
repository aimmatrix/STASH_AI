-- Stash for Business: weekly reviews (plan §6.8). Each row records the owner's
-- response to one weekly briefing's next action, with the figures of that day,
-- so next week's briefing can say what changed.
-- For a LOCAL stack or a NEW non-production project only. Never apply to the
-- personal-app project inilmwnucqhxdnznlidt.

create table public.weekly_reviews (
    id uuid primary key default gen_random_uuid(),
    business_id uuid not null references public.businesses (id) on delete cascade,
    reviewed_on date not null,
    -- null when the forecast was incomplete that day.
    uncommitted_pence bigint,
    first_shortfall_date date,
    action_kind text not null check (action_kind in (
        'complete_records', 'chase_overdue', 'cover_shortfall', 'mark_paid',
        'update_balance', 'recheck_decisions', 'confirm_receipts', 'check_purchase'
    )),
    action_title text not null check (char_length(btrim(action_title)) between 1 and 200),
    outcome text not null check (outcome in ('done', 'not_now')),
    calc_version text not null,
    inputs_fingerprint text not null,
    currency text not null default 'GBP' check (currency = 'GBP'),
    source text not null default 'manual',
    status text not null default 'saved' check (status in ('saved', 'removed')),
    created_by uuid not null default auth.uid() references auth.users (id),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index weekly_reviews_business on public.weekly_reviews (business_id, created_at desc);

alter table public.weekly_reviews enable row level security;
create policy weekly_reviews_select on public.weekly_reviews for select to authenticated using (public.is_business_member(business_id));
create policy weekly_reviews_insert on public.weekly_reviews for insert to authenticated
    with check (public.is_business_member(business_id) and created_by = (select auth.uid()));
revoke all on public.weekly_reviews from anon;

-- The accountant export now carries the reviews too.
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
        'weekly_reviews', (select coalesce(jsonb_agg(to_jsonb(w) order by w.created_at), '[]') from public.weekly_reviews w where w.business_id = p_business_id)
    );
end;
$$;
