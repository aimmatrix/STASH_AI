-- 20260930150000_web_audits.sql
--
-- STAGED, NOT APPLIED (feature/web-audit, 2026-09-30). Apply by NAME through
-- MCP apply_migration (name: web_audits), never `supabase db push`. Nothing
-- reads these tables until the website and the app ship, so applying it early
-- is harmless. Deploy order: this migration first, then analyze-bank-statement
-- (it calls create_web_audit only for save_web_audit: true; a missing RPC just
-- answers web_audit: null, it never fails the scan).
--
-- Purpose: the "website money check". On stashai.co.uk a visitor uploads 1-3
-- months of bank statements, gets an audit and a score, and can CONTINUE IN
-- THE APP without uploading again. The website stores only the parsed
-- analysis behind a short code; the app claims it by code (deep link, QR,
-- typed code) during onboarding and after sign-up. Spec: docs/web-audit/SPEC.md.
--
-- TRUST BOUNDARY: rows are only ever written by the analyze-bank-statement edge
-- function, with the service role, from the analysis it parsed itself
-- (supabase/functions/analyze-bank-statement/webAuditPayload.ts). The browser is
-- NOT in the trust path: create_web_audit is service_role only, so no client can
-- mint a code that carries text of its own choosing (a code is handed to other
-- people, and the app shows its contents as "your money check from
-- stashai.co.uk"). The browser can only READ its own audit back
-- (get_my_web_audit) and the app can only CLAIM by code (claim_web_audit).
--
-- Owner decisions (2026-09-30):
--   * Handoff = both: onboarding pre-fills from the web audit (anonymous,
--     read-only claim) AND after sign-up the full Money Scan opens with the
--     audit loaded (bound claim).
--   * Unclaimed web audits are kept 7 DAYS, then deleted (hourly pg_cron
--     purge below; expires_at also gates every read, so a late purge never
--     serves a stale audit). The uploaded file is NEVER stored: only the
--     parsed analysis jsonb is, minimised by the edge function (newest 120
--     itemized rows, each reduced to date/merchant/amount/type/category).
--
-- Tables (RLS on, NO policies, every client privilege revoked: the only way
-- in is the security-definer RPCs, which act as the table owner):
--   public.web_audits            one live UNCLAIMED audit per anonymous session
--                                (a claimed audit is detached from its session,
--                                see create_web_audit)
--   public.web_audit_daily_stats funnel counts (created / claimed per UTC day),
--                                no personal data
--
-- RPCs (every one revoked from public and anon; explicit grants below).
-- Anonymous Supabase sessions (the website visitor, the onboarding user) use
-- the `authenticated` Postgres role with an `is_anonymous: true` JWT claim, so
-- the two authenticated RPCs cover them:
--   public.create_web_audit(p_created_by uuid, p_payload jsonb)
--        returns jsonb  { code, expires_at }       SERVICE_ROLE ONLY
--        Called by analyze-bank-statement for an anonymous caller that sent
--        save_web_audit: true; p_created_by is that caller's user id, which is
--        the (anonymous) session the audit belongs to. Not callable by anon or
--        authenticated (permission denied), and it does not read auth.uid().
--        RAISES (P0001 unless noted) with these messages, all greppable:
--          web_audit_missing_creator   (errcode 22004) p_created_by is null
--          web_audit_invalid_payload   payload is not an object, or
--                                      payload.analysis is not an object
--          web_audit_payload_too_large > 65536 bytes (pg_column_size)
--          web_audit_rate_limited      more than 5 creates/hour for this session
--          web_audit_code_generation_failed   5 code collisions in a row
--        (23503 foreign_key_violation if p_created_by is not an auth user.)
--        Only the top-level keys v, analysis, closing_balance, reconciliation
--        and currency_code are kept. `score` is no longer written (the column
--        stays, always null: the score is computed client-side from the stored
--        analysis). A second create for the same session REPLACES its previous
--        audit only while that audit is UNCLAIMED (new code, new expiry). A
--        CLAIMED audit is the claimer's data and is immutable: it is detached
--        from the session (created_by -> null, the old code keeps working for
--        the claimer until it expires) and the new audit is a separate row. A
--        failed create rolls the detach back, so the old audit is left exactly
--        as it was.
--   public.get_my_web_audit() returns jsonb   AUTHENTICATED ONLY, raises only
--        web_audit_unauthenticated (42501). Lets the web page recover its own
--        result after a lost response or a same-tab reload:
--          { status: 'ok', code, expires_at, payload }   the caller's own
--                                      UNCLAIMED, unexpired audit
--          { status: 'none' }          nothing of the caller's, already claimed
--                                      by a real user, or expired
--          { status: 'rate_limited' }  60 reads/hour per caller
--   public.claim_web_audit(p_code text) returns jsonb   AUTHENTICATED ONLY,
--        always returns, never raises except web_audit_unauthenticated (42501):
--          { status: 'ok', payload, expires_at }
--          { status: 'not_found' }     bad format, unknown, expired, or bound
--                                      to someone else
--          { status: 'rate_limited' }  20 claims/hour per caller, or the
--                                      global miss breaker is tripped
--
-- Code rules (SPEC section 1):
--   * 10 chars from ABCDEFGHJKMNPQRSTUVWXYZ23456789 (31 chars, no I L O 0 1),
--     generated here from pgcrypto random bytes (byte % 31, which over-weights
--     the first 8 letters by 9/8; negligible against 31^10 ~ 8.2e14, noted
--     rather than rejection-sampled).
--   * Referral codes are always exactly 8 chars (gen_referral_code in
--     20260614000000 is hard-wired to `for i in 1..8`; every later writer,
--     20260917155206 and 20260923100200, only calls that function, and clients
--     have no write grant on the column), so a 10-char code is never a
--     referral code. CREATOR CODES MUST NEVER BE ISSUED AS EXACTLY 10 CHARS
--     OF THIS ALPHABET: the app checks isWebAuditCode first and a match never
--     reaches the referral or creator paths. Section 5 enforces that on
--     public.creator_promo_codes.code with a CHECK constraint.
--
-- Claim semantics (SPEC section 3):
--   * Anonymous caller (onboarding pre-fill) may READ an unbound audit but
--     never binds it.
--   * Real (non-anonymous) caller on an unbound audit BINDS it
--     (claimed_by, claimed_at, stats.claimed += 1). Re-claims by the same user
--     keep working until expiry ("tapped it twice").
--   * The global miss breaker (1000 misses/hour, all callers) only changes
--     what a MISS answers (rate_limited instead of not_found); a valid claim
--     is never blocked by it, so one abuser cannot lock real users out. A
--     code that exists but is bound to another user counts as a miss, so it
--     answers exactly like an unknown code.
--   * claimed_by is ON DELETE CASCADE: once a real user has claimed an audit
--     it is their financial data, so deleting their account deletes the audit
--     with it (and an audit can never fall back to unbound, where anyone
--     holding the code could bind it). created_by is ON DELETE SET NULL: an
--     unclaimed audit outlives its anonymous session until it expires, and a
--     claimed audit outlives the anonymous creator that made it.
--
-- The RPCs set search_path = public, pg_temp, so extension and auth functions
-- are schema-qualified (extensions.gen_random_bytes, auth.uid, auth.jwt).
-- auth.jwt() reads the request.jwt.claims GUC, which a security-definer
-- function inherits from the caller. create_web_audit reads neither: it runs
-- for the service role (no end-user JWT) and takes the session id as a parameter.
--
-- ── Before applying: execute this file in PGlite (required, not optional) ──
-- The jest text guards cannot catch a syntax or plpgsql runtime error, and the
-- PGlite smoke in __tests__/webAuditsMigration.test.ts is skipped unless
-- PGLITE_MODULE is set. REQUIRE_SQL_SMOKE=1 turns that skip into a failure, so
-- the run below cannot pass without actually executing the SQL:
--   npm install --prefix "$SCRATCH" --ignore-scripts @electric-sql/pglite
--   REQUIRE_SQL_SMOKE=1 \
--   PGLITE_MODULE="$SCRATCH/node_modules/@electric-sql/pglite/dist/index.js" \
--     npx jest __tests__/webAuditsMigration.test.ts
--   # PASS = every test passed and 0 skipped. Do not apply on a skip.
-- Section 5 adds a CHECK to public.creator_promo_codes, and ADD CONSTRAINT
-- validates every existing row: the migration FAILS at that statement if a
-- creator code already has the audit-code shape (every earlier statement is
-- idempotent, so a re-run after fixing the row is safe). Confirm it is 0 first
-- (live on 2026-09-30: 1 code, 5 chars, 0 matches):
--   select code from public.creator_promo_codes
--    where code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$';      -- 0 rows
--
-- ── Verify after applying (read-only) ──────────────────────────────────────
--   select version, name from supabase_migrations.schema_migrations
--    where name = 'web_audits';
--   select c.relname, c.relrowsecurity from pg_class c
--     join pg_namespace n on n.oid = c.relnamespace
--    where n.nspname = 'public'
--      and c.relname in ('web_audits', 'web_audit_daily_stats');   -- both true
--   select count(*) from pg_policies
--    where schemaname = 'public'
--      and tablename in ('web_audits', 'web_audit_daily_stats');   -- 0
--   select p.oid::regprocedure::text, p.proacl::text from pg_proc p
--     join pg_namespace n on n.oid = p.pronamespace
--    where n.nspname = 'public'
--      and p.proname in ('create_web_audit', 'claim_web_audit', 'get_my_web_audit');
--   -- create_web_audit(uuid,jsonb): postgres + service_role ONLY, NO authenticated,
--   --   no anon, no =X/ PUBLIC (this is the trust boundary).
--   -- claim_web_audit / get_my_web_audit: authenticated + postgres + service_role,
--   --   no anon, no =X/ PUBLIC.
--   select to_regprocedure('public.create_web_audit(jsonb,integer)');  -- null: the
--   --   client-callable draft signature must not exist.
--   select jobname, schedule from cron.job
--    where jobname = 'web-audits-purge';                           -- 17 * * * *
--   select conname, pg_get_constraintdef(oid) from pg_constraint
--    where conrelid = 'public.creator_promo_codes'::regclass
--      and conname = 'creator_code_not_web_audit_shape';           -- 1 row
--
-- ── Rollback ────────────────────────────────────────────────────────────────
-- Take the website, the app builds and the analyze-bank-statement save path
-- (everything that calls these RPCs) out of service first, then:
--   SELECT cron.unschedule('web-audits-purge');
--   DROP FUNCTION IF EXISTS public.claim_web_audit(text);
--   DROP FUNCTION IF EXISTS public.get_my_web_audit();
--   DROP FUNCTION IF EXISTS public.create_web_audit(uuid, jsonb);
--   DROP TABLE IF EXISTS public.web_audit_daily_stats;
--   DROP TABLE IF EXISTS public.web_audits;
--   ALTER TABLE public.creator_promo_codes
--     DROP CONSTRAINT IF EXISTS creator_code_not_web_audit_shape;

-- ── 1. Tables ──────────────────────────────────────────────────────────────

create table if not exists public.web_audits (
    id          uuid primary key default gen_random_uuid(),
    code        text not null unique
                check (code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$'),
    -- The (anonymous) session that made it. One live audit per session: create
    -- replaces an UNCLAIMED one and detaches (sets null) a CLAIMED one, so a
    -- claimed audit is never rewritten. UNIQUE allows any number of nulls.
    created_by  uuid unique references auth.users(id) on delete set null,
    -- { v: 1, analysis: {...}, closing_balance: {amount,date}|null,
    --   reconciliation: {...}|null, currency_code: 'GBP' } as written by
    -- analyze-bank-statement: its own analysis, minimised (newest 120 itemized
    -- rows reduced to date/merchant/amount/type/category).
    payload     jsonb not null check (pg_column_size(payload) <= 65536),
    -- Unused, always null: the score is computed client-side from the stored
    -- analysis, and nothing a client sends is stored here any more.
    score       smallint check (score between 0 and 100),
    created_at  timestamptz not null default now(),
    expires_at  timestamptz not null default now() + interval '7 days',
    claimed_by  uuid references auth.users(id) on delete cascade,
    claimed_at  timestamptz
);

-- The hourly purge and the expires_at read gate both scan on this.
create index if not exists web_audits_expires_at_idx
    on public.web_audits (expires_at);

alter table public.web_audits enable row level security;   -- no policies: deny-all to client roles
revoke all on table public.web_audits from public, anon, authenticated;

create table if not exists public.web_audit_daily_stats (
    day      date primary key,
    created  integer not null default 0,
    claimed  integer not null default 0
);

alter table public.web_audit_daily_stats enable row level security;   -- no policies
revoke all on table public.web_audit_daily_stats from public, anon, authenticated;

-- ── 2. create_web_audit (SERVICE ROLE ONLY) ────────────────────────────────
-- Called by analyze-bank-statement right after it parsed the statement, for an
-- anonymous caller that sent save_web_audit: true. Nothing a browser sends ever
-- reaches this function as the payload: the edge function builds it from its own
-- analysis. Replaces that session's previous audit while it is still UNCLAIMED
-- (new code, new 7-day expiry). A CLAIMED previous audit belongs to the user who
-- claimed it: it is detached from the session (created_by = null) and kept
-- untouched, and the new audit is a separate row.

-- An earlier draft had a client-callable create_web_audit(jsonb, integer)
-- (granted to `authenticated`, payload supplied by the browser). Drop it so a
-- re-run on a database that ever had that draft cannot leave it behind. It was
-- never applied remotely, so this is a no-op there.
drop function if exists public.create_web_audit(jsonb, integer);

create or replace function public.create_web_audit(p_created_by uuid, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_alphabet  constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    v_clean     jsonb;
    v_bytes     bytea;
    v_code      text;
    v_expires   timestamptz;
    v_done      boolean := false;
    v_attempt   integer;
    v_i         integer;
begin
    if p_created_by is null then
        raise exception 'web_audit_missing_creator' using errcode = '22004';
    end if;

    -- Shape and size first: cheap, no writes, and a rejected payload must not
    -- spend the session's hourly budget.
    if p_payload is null
       or jsonb_typeof(p_payload) is distinct from 'object'
       or jsonb_typeof(p_payload -> 'analysis') is distinct from 'object' then
        raise exception 'web_audit_invalid_payload';
    end if;
    if pg_column_size(p_payload) > 65536 then
        raise exception 'web_audit_payload_too_large';
    end if;

    if not public.rate_limit_hit('web_audit_create', p_created_by::text, 5, 3600) then
        raise exception 'web_audit_rate_limited';
    end if;

    -- Keep only the five known top-level keys (a missing key stays missing,
    -- it is not turned into a JSON null).
    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
      into v_clean
      from jsonb_each(p_payload) e
     where e.key in ('v', 'analysis', 'closing_balance', 'reconciliation', 'currency_code');
    -- Same cap on what is actually stored; the table CHECK is the backstop.
    if pg_column_size(v_clean) > 65536 then
        raise exception 'web_audit_payload_too_large';
    end if;

    for v_attempt in 1..5 loop
        v_bytes := extensions.gen_random_bytes(10);
        v_code := '';
        for v_i in 0..9 loop
            v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, v_i) % 31) + 1, 1);
        end loop;

        begin
            -- A CLAIMED audit is the claimer's financial data: never rewrite or
            -- un-bind it. Detach it from this session so the session's single
            -- created_by slot is free; its code keeps working for the claimer
            -- until it expires. Inside the block, so a failed attempt (and a
            -- failed create, which aborts the whole call) rolls the detach back.
            update public.web_audits wa
               set created_by = null
             where wa.created_by = p_created_by
               and wa.claimed_by is not null;

            -- Only an UNCLAIMED previous audit can still be here, and it is
            -- replaced atomically. The WHERE is the concurrent-claim guard: a
            -- real user can claim the previous audit between the detach above
            -- and this insert, and that claim must not be wiped. The update
            -- then does nothing, returns no row, and the next attempt detaches
            -- the now-claimed audit. So the only unique_violation that reaches
            -- the handler is a collision on code, which a fresh code fixes.
            -- score is not written: it stays null.
            insert into public.web_audits as wa (code, created_by, payload)
            values (v_code, p_created_by, v_clean)
            on conflict (created_by) do update
               set code       = excluded.code,
                   payload    = excluded.payload,
                   created_at = now(),
                   expires_at = now() + interval '7 days'
             where wa.claimed_by is null
            returning wa.expires_at into v_expires;
            if found then
                v_done := true;
                exit;
            end if;
        exception when unique_violation then
            null;   -- code collision: generate another
        end;
    end loop;

    if not v_done then
        raise exception 'web_audit_code_generation_failed';
    end if;

    insert into public.web_audit_daily_stats as s (day, created)
    values ((now() at time zone 'utc')::date, 1)
    on conflict (day) do update set created = s.created + 1;

    return jsonb_build_object('code', v_code, 'expires_at', v_expires);
end;
$$;

-- The trust boundary: ONLY the service role (the edge function) may create.
revoke all on function public.create_web_audit(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.create_web_audit(uuid, jsonb) to service_role;

-- ── 2b. get_my_web_audit ───────────────────────────────────────────────────
-- Lets the web page (an anonymous session) recover its OWN result after a lost
-- response, a 402 (its one free check is already spent) or a same-tab reload,
-- without another scan. Only the caller's own audit, only while it is unclaimed
-- and unexpired; a real user's claim makes it `none` for the creating session.

create or replace function public.get_my_web_audit()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_uid  uuid := auth.uid();
    v_row  public.web_audits%rowtype;
begin
    if v_uid is null then
        raise exception 'web_audit_unauthenticated' using errcode = '42501';
    end if;

    -- Returns (not raises) so the counter increment is committed.
    if not public.rate_limit_hit('web_audit_get_mine', v_uid::text, 60, 3600) then
        return jsonb_build_object('status', 'rate_limited');
    end if;

    -- created_by is unique, so this is at most one row.
    select *
      into v_row
      from public.web_audits wa
     where wa.created_by = v_uid
       and wa.claimed_by is null
       and wa.expires_at > now();

    if not found then
        return jsonb_build_object('status', 'none');
    end if;

    return jsonb_build_object(
        'status', 'ok',
        'code', v_row.code,
        'expires_at', v_row.expires_at,
        'payload', v_row.payload
    );
end;
$$;

revoke all on function public.get_my_web_audit() from public, anon;
grant execute on function public.get_my_web_audit() to authenticated;

-- ── 3. claim_web_audit ─────────────────────────────────────────────────────
-- Called by the app (deep link, QR, typed code). Anonymous = onboarding
-- pre-fill (read only). Real user = bound claim (the full Money Scan).

create or replace function public.claim_web_audit(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_uid      uuid := auth.uid();
    v_code     text;
    v_is_anon  boolean;
    v_row      public.web_audits%rowtype;
begin
    if v_uid is null then
        raise exception 'web_audit_unauthenticated' using errcode = '42501';
    end if;

    -- Per caller, before anything else. Returns (not raises) below so the
    -- counter increments are committed.
    if not public.rate_limit_hit('web_audit_claim', v_uid::text, 20, 3600) then
        return jsonb_build_object('status', 'rate_limited');
    end if;

    -- Normalise exactly like the app (lib/webAudit.ts): uppercase, then drop
    -- every char that is not A-Z or 0-9. The left() bounds the work on junk.
    v_code := regexp_replace(upper(left(coalesce(p_code, ''), 200)), '[^A-Z0-9]', '', 'g');
    if v_code !~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$' then
        -- A malformed code cannot be a guess at a real one: no breaker hit.
        return jsonb_build_object('status', 'not_found');
    end if;

    -- Row lock: two real users opening the same link cannot both bind it.
    select *
      into v_row
      from public.web_audits wa
     where wa.code = v_code
       and wa.expires_at > now()
       for update;

    if not found or (v_row.claimed_by is not null and v_row.claimed_by <> v_uid) then
        -- Unknown, expired, or bound to someone else: one answer for all
        -- three. Global breaker on misses only (valid claims never reach it).
        if not public.rate_limit_hit('web_audit_claim_miss', 'global', 1000, 3600) then
            return jsonb_build_object('status', 'rate_limited');
        end if;
        return jsonb_build_object('status', 'not_found');
    end if;

    v_is_anon := coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false);

    if not v_is_anon and v_row.claimed_by is null then
        update public.web_audits wa
           set claimed_by = v_uid,
               claimed_at = now()
         where wa.id = v_row.id;

        insert into public.web_audit_daily_stats as s (day, claimed)
        values ((now() at time zone 'utc')::date, 1)
        on conflict (day) do update set claimed = s.claimed + 1;
    end if;

    return jsonb_build_object(
        'status', 'ok',
        'payload', v_row.payload,
        'expires_at', v_row.expires_at
    );
end;
$$;

revoke all on function public.claim_web_audit(text) from public, anon;
grant execute on function public.claim_web_audit(text) to authenticated;

-- ── 4. Purge: unclaimed AND claimed audits are deleted 7 days after creation
-- (expires_at is never extended). Hourly at :17. ──────────────────────────────

create extension if not exists pg_cron;

select cron.unschedule('web-audits-purge')
where exists (select 1 from cron.job where jobname = 'web-audits-purge');

select cron.schedule(
    'web-audits-purge',
    '17 * * * *',
    $$delete from public.web_audits where expires_at < now()$$
);

-- ── 5. Creator codes must never look like an audit code ────────────────────
-- The app routes any typed code that is exactly 10 chars of the audit alphabet
-- to claim_web_audit BEFORE the creator path (isWebAuditCode is checked first),
-- so a creator code of that shape could never be redeemed: it would be answered
-- as an unknown audit. creator_promo_codes.code allows it today (CHECK
-- ^[A-Z0-9]{4,32}$ in 20260909190000, and issue_creator_promo inserts any
-- code), so the collision is closed here rather than trusted to the operator.
-- Live on 2026-09-30: 1 creator code, 5 chars, 0 audit-shaped rows, so this
-- validates cleanly. Only `code` is typed in the app; apple_code is not.
-- Same drop-then-add shape as 20260911120000 so it re-runs cleanly.
alter table public.creator_promo_codes
    drop constraint if exists creator_code_not_web_audit_shape;
alter table public.creator_promo_codes
    add constraint creator_code_not_web_audit_shape
    check (code !~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$');

notify pgrst, 'reload schema';
