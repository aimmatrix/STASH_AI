-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20261008001942; name creator_program_report; statements array length 1, joined with newlines

create table public.creator_download_counts (
    id bigint generated always as identity primary key,
    creator_id uuid not null references public.creator_partners(id),
    as_of date not null,
    downloads_total integer not null check (downloads_total >= 0),
    source text not null default 'app_store_connect_campaign'
        check (length(btrim(source)) between 1 and 80),
    note text check (note is null or length(note) <= 500),
    recorded_at timestamptz not null default now()
);
create index creator_download_counts_latest_idx
    on public.creator_download_counts (creator_id, as_of desc, id desc);
alter table public.creator_download_counts enable row level security;
revoke all on table public.creator_download_counts from public, anon, authenticated;
grant select, insert on table public.creator_download_counts to service_role;

create or replace function public.record_creator_downloads(
    p_creator text, p_total integer, p_as_of date default current_date, p_note text default null)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_creator uuid;
    v_id bigint;
begin
    if p_total is null or p_total < 0 then
        raise exception 'Download total must be zero or more';
    end if;
    select cp.id into v_creator
      from public.creator_partners cp
     where lower(btrim(cp.name)) = lower(btrim(p_creator))
     order by cp.created_at, cp.id
     limit 1;
    if v_creator is null then
        raise exception 'No creator named %', p_creator;
    end if;
    insert into public.creator_download_counts (creator_id, as_of, downloads_total, note)
    values (v_creator, coalesce(p_as_of, current_date), p_total, p_note)
    returning id into v_id;
    return v_id;
end;
$$;
revoke all on function public.record_creator_downloads(text, integer, date, text) from public, anon, authenticated;
grant execute on function public.record_creator_downloads(text, integer, date, text) to service_role;

create view public.creator_program_report with (security_invoker = true) as
with app as (
    select c.code, c.creator_id, c.status, c.offer_mode, c.gift_days, c.trial_days,
        count(r.user_id) as entered,
        count(r.user_id) filter (where r.confirmed_at is not null) as confirmed,
        count(r.user_id) filter (where r.offer_mode = 'gift' and r.confirmed_at is not null and (
            exists (select 1 from public.recurring_payments rp
                     where rp.user_id = r.user_id and rp.source = 'stash_pro')
            or exists (select 1 from public.profiles p
                        where p.id = r.user_id and p.pro_plan is not null))) as gift_subscribed,
        count(o.user_id) filter (where o.converted_to_paid) as trial_converted,
        count(o.user_id) filter (where o.cancelled_during_trial) as trial_cancelled,
        min(r.confirmed_at) as first_redeemed_at,
        max(r.confirmed_at) as last_redeemed_at
      from public.creator_promo_codes c
      left join public.creator_promo_redemptions r on r.code_id = c.id
      left join public.creator_trial_outcomes o on o.user_id = r.user_id and o.code_id = r.code_id
     group by c.id
),
codes as (
    select code, creator_id from public.creator_promo_codes
    union
    select code, creator_id from public.creator_store_codes
)
select k.code,
    k.creator_id,
    cp.name as creator,
    case
        when a.code is null then 'store link only (card trial)'
        when a.offer_mode = 'gift' then coalesce(a.gift_days::text || '-day', '1-month') || ' gift (no card)'
        else coalesce(a.trial_days::text || '-day', '1-month') || ' card trial'
    end as kind,
    coalesce(a.status, 'link only') as status,
    coalesce(a.entered, 0)::integer as entered_code,
    (case when a.offer_mode = 'gift' then a.confirmed
          else greatest(coalesce(s.redemptions, 0), coalesce(a.confirmed, 0)) end)::integer as redeemed,
    (case when a.offer_mode = 'gift' then a.gift_subscribed
          else greatest(coalesce(s.paid, 0), coalesce(a.trial_converted, 0)) end)::integer as converted,
    case when a.offer_mode = 'gift'
         then case when a.confirmed > 0 then round(100.0 * a.gift_subscribed / a.confirmed, 1) end
         else case when greatest(coalesce(s.redemptions, 0), coalesce(a.confirmed, 0)) > 0
                   then round(100.0 * greatest(coalesce(s.paid, 0), coalesce(a.trial_converted, 0))
                              / greatest(coalesce(s.redemptions, 0), coalesce(a.confirmed, 0)), 1) end
    end as converted_pct,
    greatest(coalesce(s.cancelled, 0), coalesce(a.trial_cancelled, 0))::integer as cancelled,
    case when a.offer_mode = 'gift'
         then 'started a billed Stash subscription after the gift'
         else 'paid after the free trial' end as converted_means,
    a.first_redeemed_at,
    a.last_redeemed_at
  from codes k
  join public.creator_partners cp on cp.id = k.creator_id
  left join app a on a.code = k.code
  left join public.creator_store_code_report s on s.code = k.code;

create view public.creator_program_summary with (security_invoker = true) as
with latest as (
    select distinct on (creator_id) creator_id, downloads_total, as_of
      from public.creator_download_counts
     order by creator_id, as_of desc, id desc
)
select r.creator,
    r.creator_id,
    string_agg(r.code, ', ' order by r.code) as codes,
    d.downloads_total as downloads_reported,
    d.as_of as downloads_as_of,
    sum(r.entered_code)::integer as entered_code,
    sum(r.redeemed)::integer as redeemed,
    sum(r.converted)::integer as converted,
    case when sum(r.redeemed) > 0 then round(100.0 * sum(r.converted) / sum(r.redeemed), 1) end as converted_pct
  from public.creator_program_report r
  left join latest d on d.creator_id = r.creator_id
 group by r.creator, r.creator_id, d.downloads_total, d.as_of;

revoke all on public.creator_program_report, public.creator_program_summary from public, anon, authenticated;
grant select on public.creator_program_report, public.creator_program_summary to service_role;
