-- APPLIED 2026-09-28 to prod (inilmwnucqhxdnznlidt) as 20260928224832 creator_store_codes. Staged on feat/free-tries-creator-tracking (U5).
-- Apply by NAME through MCP apply_migration (name: creator_store_codes), never
-- `supabase db push`. Apply this BEFORE deploying the revenuecat-webhook that
-- calls record_store_offer_event. The webhook never fails on this call (it
-- logs a warning and answers 200 as before), so the wrong order only loses
-- store-code attribution for the events received in between.
--
-- Why: from 8 Oct each creator gets their own App Store Connect offer with ONE
-- custom code (e.g. SARA), shared as
--   https://apps.apple.com/redeem?ctx=offercodes&id=6760971684&code=SARA
-- That redemption never passes through the app, so the in-app creator system
-- (creator_promo_codes / creator_promo_redemptions / creator_subscription_
-- events, confirm_creator_store_promo) never attributes it. This is a SEPARATE,
-- simple ledger: the webhook offers every RevenueCat store event; the database
-- keeps the events that carry an offer_code, plus every later event of the same
-- subscription (store + original_transaction_id), because RENEWAL,
-- CANCELLATION and EXPIRATION carry no offer_code. Nothing here grants,
-- changes or reads entitlement, and the in-app creator objects are untouched.
--
-- RevenueCat's offer_code on the App Store is Apple's offerIdentifier, which
-- may be the custom code OR the offer's reference name; we do not know which
-- until the first real redemption, so the report matches both
-- (upper(offer_code) = code, or offer_code = apple_offer_reference) and
-- store_offer_codes_unmatched shows every production offer_code that matched
-- neither. On Google Play offer_code is the Play promotion code.
--
-- ── Pulled live, read-only, 2026-09-28 (project inilmwnucqhxdnznlidt) ────────
-- public.creator_partners(id uuid pk default gen_random_uuid(),
--   name text not null check (length(trim(name)) between 1 and 120),
--   contact text, status text not null default 'agreed'
--   check (status in ('prospect','agreed','paused')), created_at timestamptz)
--   name is NOT unique. Table grants: postgres + service_role only.
-- creator_promo_report / creator_trial_report: postgres + service_role only.
-- RevenueCat app_user_id is normally our Supabase user uuid but can be
-- '$RCAnonymousID:...', so it is stored as text with no FK.
--
-- ── Before applying: execute this file in PGlite (required, not optional) ──
-- The jest text guards cannot catch a syntax or plpgsql runtime error, and the
-- PGlite smoke in __tests__/creatorStoreCodesMigration.test.ts is skipped
-- unless PGLITE_MODULE is set. REQUIRE_SQL_SMOKE=1 turns that skip into a
-- failure, so the run below cannot pass without actually executing the SQL:
--   npm install --prefix "$SCRATCH" --ignore-scripts @electric-sql/pglite
--   REQUIRE_SQL_SMOKE=1 \
--   PGLITE_MODULE="$SCRATCH/node_modules/@electric-sql/pglite/dist/index.js" \
--     npx jest __tests__/creatorStoreCodesMigration.test.ts __tests__/creatorPromoWebhook.test.ts
--   # PASS = every test passed and 0 skipped. Do not apply on a skip.
--
-- ── Verify after applying (read-only) ──────────────────────────────────────
--   select version, name from supabase_migrations.schema_migrations
--    where name = 'creator_store_codes';
--   select c.relname, c.relkind, c.relrowsecurity, c.relacl::text
--     from pg_class c join pg_namespace n on n.oid = c.relnamespace
--    where n.nspname = 'public'
--      and c.relname in ('creator_store_codes','store_offer_code_events',
--                        'creator_store_code_report','store_offer_codes_unmatched');
--   -- tables: relrowsecurity = true; no anon= or authenticated= entry in any
--   -- relacl. Views: service_role + postgres only.
--   select count(*) from pg_policies
--    where schemaname = 'public'
--      and tablename in ('creator_store_codes','store_offer_code_events');  -- 0
--   select p.oid::regprocedure::text, p.prosecdef, p.proacl::text from pg_proc p
--     join pg_namespace n on n.oid = p.pronamespace
--    where n.nspname = 'public'
--      and p.proname in ('record_store_offer_event','register_creator_store_code');
--   -- both prosecdef = true; ACL postgres + service_role only (no =X/ PUBLIC).
--   select count(*) from public.store_offer_code_events;   -- grows only with
--   -- offer-code events after the webhook deploy; 0 straight after applying.
--   select * from public.creator_store_code_report;        -- one row per code
--   select * from public.store_offer_codes_unmatched;
--
-- ── Rollback ────────────────────────────────────────────────────────────────
-- The webhook tolerates the function being missing (it logs a warning per
-- event), so no redeploy is needed first. Then:
--   DROP VIEW IF EXISTS public.store_offer_codes_unmatched;
--   DROP VIEW IF EXISTS public.creator_store_code_report;
--   DROP FUNCTION IF EXISTS public.register_creator_store_code(text, text, text);
--   DROP FUNCTION IF EXISTS public.record_store_offer_event(jsonb);
--   DROP TABLE IF EXISTS public.store_offer_code_events;
--   DROP TABLE IF EXISTS public.creator_store_codes;
-- creator_partners rows created by register_creator_store_code stay; they are
-- ordinary partner rows the in-app program can also use.

-- One row per App Store custom offer code a creator shares.
create table public.creator_store_codes (
    code text primary key
        constraint creator_store_codes_code_format
        check (code = upper(code) and length(code) between 3 and 64 and code ~ '^[A-Z0-9]+$'),
    creator_id uuid not null references public.creator_partners(id),
    -- The ASC offer's reference name, in case Apple reports that instead of the code.
    apple_offer_reference text unique
        constraint creator_store_codes_reference_format
        check (apple_offer_reference is null or length(btrim(apple_offer_reference)) between 1 and 200),
    note text,
    created_at timestamptz not null default now()
);
create index creator_store_codes_creator_idx on public.creator_store_codes (creator_id);

-- Offer-code subscription events, as RevenueCat sent them (SANDBOX included).
create table public.store_offer_code_events (
    event_id text primary key,
    environment text not null,
    store text not null check (store in ('APP_STORE','PLAY_STORE')),
    event_type text not null,
    app_user_id text not null,
    original_transaction_id text not null,
    product_id text,
    offer_code text,
    period_type text,
    price numeric,
    currency text,
    purchased_at timestamptz,
    event_at timestamptz not null,
    cancel_reason text,
    received_at timestamptz not null default now()
);
create index store_offer_code_events_subscription_idx
    on public.store_offer_code_events (original_transaction_id, store);
create index store_offer_code_events_offer_idx
    on public.store_offer_code_events (upper(offer_code))
    where offer_code is not null;

alter table public.creator_store_codes enable row level security;
alter table public.store_offer_code_events enable row level security;
revoke all on public.creator_store_codes, public.store_offer_code_events from public, anon, authenticated;
grant all on public.creator_store_codes to service_role;
grant select, insert on public.store_offer_code_events to service_role;

-- Called by revenuecat-webhook for EVERY store event. Keeps it when it carries
-- an offer_code, or when the same subscription is already in the ledger (the
-- no-code RENEWAL / CANCELLATION / EXPIRATION that follow a code redemption).
-- Returns true only when a row was inserted. Bad input returns false and never
-- raises; RevenueCat redelivery is a no-op on event_id.
create or replace function public.record_store_offer_event(p jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_event_id     text;
    v_environment  text;
    v_store        text;
    v_type         text;
    v_user         text;
    v_otx          text;
    v_offer        text;
    v_price        numeric;
    v_event_at     timestamptz;
    v_purchased_at timestamptz;
    v_rows         integer;
begin
    if p is null or jsonb_typeof(p) <> 'object' then
        return false;
    end if;

    -- Required identifiers must be JSON strings with content.
    if jsonb_typeof(p->'event_id') is distinct from 'string'
       or jsonb_typeof(p->'environment') is distinct from 'string'
       or jsonb_typeof(p->'store') is distinct from 'string'
       or jsonb_typeof(p->'event_type') is distinct from 'string'
       or jsonb_typeof(p->'app_user_id') is distinct from 'string'
       or jsonb_typeof(p->'original_transaction_id') is distinct from 'string'
       or jsonb_typeof(p->'event_at') is distinct from 'string' then
        return false;
    end if;

    v_event_id    := nullif(btrim(p->>'event_id'), '');
    v_environment := nullif(btrim(p->>'environment'), '');
    v_store       := p->>'store';
    v_type        := nullif(btrim(p->>'event_type'), '');
    v_user        := nullif(btrim(p->>'app_user_id'), '');
    v_otx         := nullif(btrim(p->>'original_transaction_id'), '');
    if v_event_id is null or v_environment is null or v_type is null
       or v_user is null or v_otx is null
       or v_store not in ('APP_STORE','PLAY_STORE') then
        return false;
    end if;

    begin
        v_event_at := (p->>'event_at')::timestamptz;
        v_purchased_at := case when jsonb_typeof(p->'purchased_at') = 'string'
                               then (p->>'purchased_at')::timestamptz end;
    exception when others then
        return false;
    end;
    v_price := case when jsonb_typeof(p->'price') = 'number' then (p->>'price')::numeric end;
    v_offer := case when jsonb_typeof(p->'offer_code') = 'string'
                    then nullif(btrim(p->>'offer_code'), '') end;

    if v_offer is null and not exists (
        select 1
          from public.store_offer_code_events e
         where e.original_transaction_id = v_otx
           and e.store = v_store
    ) then
        return false;
    end if;

    insert into public.store_offer_code_events (
        event_id, environment, store, event_type, app_user_id, original_transaction_id,
        product_id, offer_code, period_type, price, currency, purchased_at, event_at, cancel_reason)
    values (
        v_event_id, v_environment, v_store, v_type, v_user, v_otx,
        case when jsonb_typeof(p->'product_id') = 'string' then nullif(p->>'product_id', '') end,
        v_offer,
        case when jsonb_typeof(p->'period_type') = 'string' then nullif(p->>'period_type', '') end,
        v_price,
        case when jsonb_typeof(p->'currency') = 'string' then nullif(p->>'currency', '') end,
        v_purchased_at, v_event_at,
        case when jsonb_typeof(p->'cancel_reason') = 'string' then nullif(p->>'cancel_reason', '') end)
    on conflict (event_id) do nothing;

    get diagnostics v_rows = row_count;
    return v_rows > 0;
end;
$$;

revoke all on function public.record_store_offer_event(jsonb) from public, anon, authenticated;
grant execute on function public.record_store_offer_event(jsonb) to service_role;

-- Operator registration (scripts/creator-promos.mjs store-code, or MCP).
-- Reuses the OLDEST creator_partners row whose trimmed name matches
-- case-insensitively, else creates one with status 'agreed'. Re-running for the
-- same creator is a no-op that can add the offer reference later; a code owned
-- by another creator, or a reference that would match another code, raises.
create or replace function public.register_creator_store_code(
    p_name text,
    p_code text,
    p_offer_reference text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_name     text := btrim(p_name);
    v_code     text := upper(btrim(p_code));
    v_ref      text := nullif(btrim(p_offer_reference), '');
    v_creator  uuid;
    v_owner    uuid;
    v_conflict text;
begin
    if v_name is null or length(v_name) not between 1 and 120 then
        raise exception 'Creator name must be 1-120 characters';
    end if;
    if v_code is null or v_code !~ '^[A-Z0-9]{3,64}$' then
        raise exception 'Store code must be 3-64 characters, A-Z and 0-9 only (got %)', coalesce(p_code, 'null');
    end if;
    if v_ref is not null and length(v_ref) > 200 then
        raise exception 'Offer reference must be at most 200 characters';
    end if;

    -- One registration at a time: the partner lookup-or-insert and the
    -- cross-code collision checks below must not interleave.
    perform pg_advisory_xact_lock(hashtext('public.register_creator_store_code'));

    select cp.id
      into v_creator
      from public.creator_partners cp
     where lower(btrim(cp.name)) = lower(v_name)
     order by cp.created_at, cp.id
     limit 1;

    select csc.creator_id
      into v_owner
      from public.creator_store_codes csc
     where csc.code = v_code;
    if found and v_owner is distinct from v_creator then
        raise exception 'Store code % already belongs to another creator (creator_id %)', v_code, v_owner;
    end if;

    if v_ref is not null then
        select csc.code
          into v_conflict
          from public.creator_store_codes csc
         where csc.code <> v_code
           and (csc.apple_offer_reference = v_ref or csc.code = upper(v_ref))
         limit 1;
        if found then
            raise exception 'Offer reference % would also match store code %', v_ref, v_conflict;
        end if;
    end if;
    select csc.code
      into v_conflict
      from public.creator_store_codes csc
     where csc.code <> v_code
       and upper(csc.apple_offer_reference) = v_code
     limit 1;
    if found then
        raise exception 'Store code % equals the offer reference of store code %', v_code, v_conflict;
    end if;

    if v_creator is null then
        insert into public.creator_partners (name, status)
        values (v_name, 'agreed')
        returning id into v_creator;
    end if;

    insert into public.creator_store_codes (code, creator_id, apple_offer_reference)
    values (v_code, v_creator, v_ref)
    on conflict (code) do update
        set apple_offer_reference = coalesce(excluded.apple_offer_reference,
                                             public.creator_store_codes.apple_offer_reference);

    return v_creator;
end;
$$;

revoke all on function public.register_creator_store_code(text, text, text) from public, anon, authenticated;
grant execute on function public.register_creator_store_code(text, text, text) to service_role;

-- One row per registered code. A redemption is a PRODUCTION subscription
-- (store + original_transaction_id) whose FIRST offer-code event matches the
-- code, by the code itself or by the ASC offer reference name; an exact code
-- match wins, so no subscription is ever counted under two codes.
create view public.creator_store_code_report with (security_invoker = true) as
with prod as (
    select *
      from public.store_offer_code_events
     where environment = 'PRODUCTION'
),
first_offer as (
    select distinct on (store, original_transaction_id)
           store, original_transaction_id, offer_code
      from prod
     where offer_code is not null
     order by store, original_transaction_id, event_at, received_at, event_id
),
attributed as (
    select m.code, f.store, f.original_transaction_id
      from first_offer f
      cross join lateral (
          select c.code
            from public.creator_store_codes c
           where c.code = upper(f.offer_code)
              or c.apple_offer_reference = f.offer_code
           order by (c.code = upper(f.offer_code)) desc, c.code
           limit 1
      ) m
),
subscriptions as (
    select a.code, a.store, a.original_transaction_id,
           -- A charge, not a notice: a discounted first month counts as
           -- paying; a CANCELLATION/EXPIRATION price (or a refund) never does.
           bool_or(e.price > 0 and e.event_type in
                   ('INITIAL_PURCHASE','RENEWAL','PRODUCT_CHANGE','NON_RENEWING_PURCHASE')) as paid,
           bool_or(e.event_type = 'RENEWAL' and e.price > 0)                          as renewed,
           bool_or(e.event_type = 'CANCELLATION' and e.cancel_reason = 'UNSUBSCRIBE') as cancelled,
           bool_or(e.event_type = 'EXPIRATION')                                       as expired,
           max(e.event_at)                                                            as last_event_at
      from attributed a
      join prod e
        on e.store = a.store
       and e.original_transaction_id = a.original_transaction_id
     group by a.code, a.store, a.original_transaction_id
)
select c.code,
       cp.name                                                 as creator,
       c.creator_id,
       c.apple_offer_reference,
       count(s.original_transaction_id)::integer               as redemptions,
       count(*) filter (where s.paid)::integer                 as paid,
       count(*) filter (where s.renewed)::integer              as renewed,
       count(*) filter (where s.cancelled)::integer            as cancelled,
       count(*) filter (where s.expired)::integer              as expired,
       max(s.last_event_at)                                    as last_event_at,
       c.created_at                                            as registered_at
  from public.creator_store_codes c
  join public.creator_partners cp on cp.id = c.creator_id
  left join subscriptions s on s.code = c.code
 group by c.code, cp.name, c.creator_id, c.apple_offer_reference, c.created_at;

-- PRODUCTION offer codes that match no registered code or reference. The
-- first creator redemption shows up here if Apple reports something other
-- than what was registered (e.g. the reference name): register that value as
-- --offer-ref and it moves into the report, history included.
create view public.store_offer_codes_unmatched with (security_invoker = true) as
select e.offer_code,
       e.store,
       count(distinct e.original_transaction_id)::integer as subscriptions,
       count(*)::integer                                  as events,
       min(e.event_at)                                    as first_seen_at,
       max(e.event_at)                                    as last_seen_at
  from public.store_offer_code_events e
 where e.environment = 'PRODUCTION'
   and e.offer_code is not null
   and not exists (
       select 1
         from public.creator_store_codes c
        where c.code = upper(e.offer_code)
           or c.apple_offer_reference = e.offer_code
   )
 group by e.offer_code, e.store;

revoke all on public.creator_store_code_report, public.store_offer_codes_unmatched from public, anon, authenticated;
grant select on public.creator_store_code_report, public.store_offer_codes_unmatched to service_role;
