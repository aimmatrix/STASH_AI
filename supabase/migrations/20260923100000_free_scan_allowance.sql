-- STAGED 2026-09-23 (feat/uk-activation-2026-09, W9). NOT APPLIED.
-- Apply by NAME through MCP apply_migration (name: free_scan_allowance), never
-- `supabase db push`. Apply this BEFORE deploying the gemini-proxy that calls
-- consume_free_scan / refund_free_scan: the new proxy fails closed (503) on a
-- free scan while these functions are missing, and Pro scans are unaffected.
--
-- Why: screenshot scanning (gemini-proxy action 'scan_transactions') is Pro
-- only today. Every auth user id now gets free_scan_cap() = 1 LIFETIME scan.
-- The anonymous onboarding session and the real account are different ids,
-- which gives a new student "1 while signing up + 1 after sign-up". Pro users
-- never reach consume_free_scan (the proxy checks reconcileProEntitlement
-- first). The proxy refunds the scan when it reads nothing the app will show
-- (no rows, or only rows lib/scanParsing.ts drops) or throws. It does NOT
-- refund once the 'ai:scan:free:month' loop cap (5 allowed scans per 30 days)
-- trips: that scan stays spent and the proxy answers 402 free_scan_used, so
-- get_free_scan_allowance reads 0 and the app stops offering the scanner.
-- Stored in the existing free_action_usage ledger as action
-- 'scan_free_lifetime' with reset_at NULL, and never reset. consume_free_action
-- (the rolling 24h meter) is NOT redefined or called for this action.
--
-- ── Pulled live, read-only, 2026-09-23 (project inilmwnucqhxdnznlidt) ────────
-- Latest applied migration: 20260922234020 transactions_currency_stamp_trigger.
-- Functions named %free_scan%: none. (consume_free_action, consume_complaint_
-- draft exist and are untouched.)
--
-- public.free_action_usage:
--   user_id  uuid        NOT NULL
--   action   text        NOT NULL
--   used     integer     NOT NULL DEFAULT 0
--   reset_at timestamptz NULL
--   PRIMARY KEY (user_id, action)
--   FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
--   RLS enabled, no policies, no triggers. Table grants: postgres, service_role
--   only (anon/authenticated have none).
--   Rows today: action 'chat' only (19 rows). No 'scan_free_lifetime' rows.
-- Anonymous users get a profiles row from on_auth_user_created/handle_new_user
-- (live: 5 of 5 anonymous users have one), so the "no profiles row → fail
-- closed" branch below does not block onboarding. The only accounts with no
-- profiles row are 5 non-anonymous legacy sign-ups (created 27 Feb–19 Mar
-- 2026, no sign-in since 1 Sep). For them BOTH consume_free_scan and
-- get_free_scan_allowance say "no free scan", so the app never offers a scan
-- the server then refuses.
-- Default function ACL here (pg_default_acl, role postgres, schema public):
-- {postgres=X/postgres, service_role=X/postgres}, plus the built-in PUBLIC
-- EXECUTE that each function below revokes.
-- rate_limit_hit(text,text,integer,integer) takes a text p_ip and keeps 31
-- days of windows, so the proxy's 'anon-ip:<ip>' key and 30-day bucket work.
--
-- Style reference (live, unchanged by this file):
--   CREATE OR REPLACE FUNCTION public.consume_free_action(p_user_id uuid, p_action text, p_cap integer)
--    RETURNS TABLE(allowed boolean, used integer, cap integer, reset_at timestamp with time zone)
--    LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
--   AS $function$
--   declare v_is_pro boolean; v_used integer; v_reset timestamptz; v_now timestamptz := now();
--   begin
--       if p_user_id is null or p_action is null or p_cap is null or p_cap <= 0 then
--           return query select true, 0, coalesce(p_cap, 0), null::timestamptz; return;
--       end if;
--       select coalesce(profiles.is_pro, false) into v_is_pro from profiles where profiles.id = p_user_id;
--       if not found then return query select true, 0, p_cap, null::timestamptz; return; end if;
--       if v_is_pro then return query select true, 0, 2147483647, null::timestamptz; return; end if;
--       insert into free_action_usage (user_id, action, used, reset_at)
--       values (p_user_id, p_action, 0, v_now + interval '24 hours') on conflict (user_id, action) do nothing;
--       select fau.used, fau.reset_at into v_used, v_reset from free_action_usage fau
--        where fau.user_id = p_user_id and fau.action = p_action for update;
--       if v_reset is null or v_now >= v_reset then v_used := 0; v_reset := v_now + interval '24 hours'; end if;
--       if v_used >= p_cap then return query select false, v_used, p_cap, v_reset; return; end if;
--       v_used := v_used + 1;
--       update free_action_usage fau set used = v_used, reset_at = v_reset
--        where fau.user_id = p_user_id and fau.action = p_action;
--       return query select true, v_used, p_cap, v_reset;
--   end; $function$
--   ACL: {postgres=X/postgres,service_role=X/postgres}
-- Differences on purpose: consume_free_scan fails CLOSED (a plumbing miss must
-- never become a free vision call), has no Pro bypass (the proxy decides Pro),
-- and never resets. NOTE: consume_free_action treats reset_at NULL as an
-- expired window, so it must never be pointed at 'scan_free_lifetime'.
--
-- ── Before applying: execute this file in PGlite (required, not optional) ──
-- The jest text guards cannot catch a syntax or plpgsql runtime error, and the
-- PGlite smoke in __tests__/freeScanAllowanceMigration.test.ts is skipped
-- unless PGLITE_MODULE is set. REQUIRE_SQL_SMOKE=1 turns that skip into a
-- failure, so the run below cannot pass without actually executing the SQL:
--   npm install --prefix "$SCRATCH" --ignore-scripts @electric-sql/pglite
--   REQUIRE_SQL_SMOKE=1 \
--   PGLITE_MODULE="$SCRATCH/node_modules/@electric-sql/pglite/dist/index.js" \
--     npx jest __tests__/freeScanAllowanceMigration.test.ts
--   # PASS = every test passed and 0 skipped. Do not apply on a skip.
--
-- ── Verify after applying (read-only) ──────────────────────────────────────
--   select version, name from supabase_migrations.schema_migrations
--    where name = 'free_scan_allowance';
--   select public.free_scan_cap();                                -- 1
--   select p.oid::regprocedure::text, p.proacl::text from pg_proc p
--     join pg_namespace n on n.oid = p.pronamespace
--    where n.nspname = 'public'
--      and p.proname in ('free_scan_cap','consume_free_scan','refund_free_scan','get_free_scan_allowance');
--   -- consume/refund ACL: postgres + service_role only.
--   -- get_free_scan_allowance ACL: postgres + service_role + authenticated
--   --   (no anon, no =X/ PUBLIC entry). service_role comes from the default ACL.
--   -- free_scan_cap ACL: postgres + service_role + authenticated (no anon, no PUBLIC).
--
-- ── Hard gate after deploying gemini-proxy: the anonymous scan probe ────────
-- (Runbook step "After W9". Run from a shell; nothing here is sent anywhere
-- except the project's own auth and gemini-proxy endpoints.)
--   export SUPABASE_URL=https://inilmwnucqhxdnznlidt.supabase.co
--   export ANON_KEY=<the project's anon/publishable key: dashboard → API, or
--                    MCP get_publishable_keys. Do NOT source the app .env.>
--   # 1. Sign up anonymously with the anon key (what onboarding does).
--   SESSION=$(curl -sS -X POST "$SUPABASE_URL/auth/v1/signup" \
--     -H "apikey: $ANON_KEY" -H 'Content-Type: application/json' -d '{"data":{}}')
--   TOKEN=$(printf '%s' "$SESSION" | python3 -c 'import sys,json; print(json.load(sys.stdin)["access_token"])')
--   PROBE_UID=$(printf '%s' "$SESSION" | python3 -c 'import sys,json; print(json.load(sys.stdin)["user"]["id"])')
--   echo "probe user: $PROBE_UID"
--   # 1b. BEFORE 2026-10-01 00:00 UTC ONLY: the all-Pro promo makes every new
--   #     account Pro, anonymous ones included (promo_grant_on_signup sets
--   #     is_pro, period_end and referral_pro_until to 1 Oct; live 2026-09-23:
--   #     all 5 anonymous users created in the last 30 days are Pro). The
--   #     probe would then pass on the PRO path and prove nothing about the
--   #     free path. Demote the probe user first (a prod WRITE, on the
--   #     throwaway probe row only, shown to the user and run only with their
--   #     approval; clearing referral_pro_until is required or
--   #     protect_referral_pro_window puts Pro straight back. Checked against
--   #     the live profiles triggers 2026-09-23: a fresh probe row has no
--   #     creator/family/points/retention window, so nothing else re-grants):
--   --   update public.profiles
--   --      set referral_pro_until = null, is_pro = false,
--   --          subscription_current_period_end = now() - interval '1 minute'
--   --    where id = '<PROBE_UID>';
--   --   select is_pro, referral_pro_until from public.profiles where id = '<PROBE_UID>';
--   --   -- expect: false, null. If is_pro is still true, run the probe after 1 Oct.
--   # 2. One small screenshot. The 1x1 PNG below is enough for the gate: it
--   #    must return 200 with {"transactions":[]} (and is refunded). PROBE_IMG
--   #    (a PNG/JPEG < 5 MB) is optional and only adds an extraction check; use
--   #    a made-up or test-account screenshot, never your own banking. The
--   #    files live in a private temp dir that step 6 deletes.
--   PROBE_DIR=$(mktemp -d)
--   if [ -n "$PROBE_IMG" ]; then IMG_B64=$(base64 < "$PROBE_IMG" | tr -d '\n'); MIME=$(file -b --mime-type "$PROBE_IMG");
--   else IMG_B64='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=='; MIME=image/png; fi
--   printf '{"action":"scan_transactions","payload":{"images":[{"data":"%s","mimeType":"%s"}],"currencyCode":"GBP","todayISO":"%s"}}' \
--     "$IMG_B64" "$MIME" "$(date +%F)" > "$PROBE_DIR/probe.json"; unset IMG_B64
--   # 3. POST it. PASS = HTTP 200 (NOT 402). 503 quota_check_unavailable = this
--   #    migration is not applied; 402 "Pro subscription required" = the old
--   #    gemini-proxy is still deployed.
--   curl -sS -o "$PROBE_DIR/probe.out" -w 'HTTP %{http_code}\n' -X POST \
--     "$SUPABASE_URL/functions/v1/gemini-proxy" \
--     -H "Authorization: Bearer $TOKEN" -H "apikey: $ANON_KEY" -H 'Content-Type: application/json' \
--     --data-binary @"$PROBE_DIR/probe.json"
--   head -c 600 "$PROBE_DIR/probe.out"; echo
--   # 4. With a real screenshot (>= 1 row read), a SECOND identical POST must
--   #    return HTTP 402 {"error":"free_scan_used","code":"pro_required"}.
--   # 5. Ledger check (read-only SQL via MCP execute_sql; substitute the id).
--   #    This is what proves the FREE path ran: the Pro path never writes a row.
--   --   select used, reset_at from public.free_action_usage
--   --    where user_id = '<PROBE_UID>' and action = 'scan_free_lifetime';
--   --   -- real screenshot: used = 1, reset_at NULL. 1x1 PNG: used = 0 (refunded).
--   --   -- NO ROW = the request took the Pro path (see 1b); the probe did not count.
--   # 6. Clean up: the probe files (they hold the image and any rows read) and
--   #    the session token, then delete the probe user in the dashboard
--   #    (Authentication → Users → <PROBE_UID>) so it doesn't count as an
--   #    anonymous sign-up.
--   rm -rf "$PROBE_DIR"; unset TOKEN SESSION PROBE_DIR
--
-- ── Rollback ────────────────────────────────────────────────────────────────
-- Redeploy the previous gemini-proxy FIRST (it lists scan_transactions in
-- PRO_ACTIONS and never calls these), then:
--   DROP FUNCTION IF EXISTS public.get_free_scan_allowance();
--   DROP FUNCTION IF EXISTS public.refund_free_scan(uuid);
--   DROP FUNCTION IF EXISTS public.consume_free_scan(uuid);
--   DROP FUNCTION IF EXISTS public.free_scan_cap();
--   DELETE FROM public.free_action_usage WHERE action = 'scan_free_lifetime';

-- The single knob (Decision D12). Lifetime screenshot scans per auth user id.
create or replace function public.free_scan_cap()
returns integer
language sql
immutable
set search_path = ''
as $$
    select 1
$$;

revoke all on function public.free_scan_cap() from public, anon;
grant execute on function public.free_scan_cap() to authenticated, service_role;

-- Spends one lifetime free scan. Called ONLY by gemini-proxy (service_role),
-- and only for a user reconcileProEntitlement says is not Pro.
create or replace function public.consume_free_scan(p_user_id uuid)
returns table (allowed boolean, used_count integer, cap_count integer)
language plpgsql
security definer
set search_path = public
as $$
declare
    v_cap  integer := public.free_scan_cap();
    v_used integer;
begin
    -- Fail CLOSED on bad input or a missing profile: unlike the rolling C8
    -- meters, a miss here would hand out a free vision call. Answered like a
    -- spent scan (the proxy's 402) on purpose: get_free_scan_allowance reports
    -- remaining = 0 for the same accounts, so the app never offers this scan.
    if p_user_id is null then
        return query select false, 0, v_cap;
        return;
    end if;

    perform 1
      from public.profiles pr
     where pr.id = p_user_id;

    if not found then
        return query select false, 0, v_cap;
        return;
    end if;

    insert into public.free_action_usage (user_id, action, used, reset_at)
    values (p_user_id, 'scan_free_lifetime', 0, null)
    on conflict (user_id, action) do nothing;

    -- Row lock: two concurrent scans from one account cannot both pass.
    select coalesce(fau.used, 0)
      into v_used
      from public.free_action_usage fau
     where fau.user_id = p_user_id
       and fau.action = 'scan_free_lifetime'
       for update;

    -- Only a concurrent delete gets here; still never a free vision call.
    if not found then
        return query select false, 0, v_cap;
        return;
    end if;

    if v_used >= v_cap then
        return query select false, v_used, v_cap;
        return;
    end if;

    update public.free_action_usage fau
       set used = v_used + 1
     where fau.user_id = p_user_id
       and fau.action = 'scan_free_lifetime';

    return query select true, v_used + 1, v_cap;
end;
$$;

revoke all on function public.consume_free_scan(uuid) from public, anon, authenticated;
grant execute on function public.consume_free_scan(uuid) to service_role;

-- Hands a spent scan back (the scan read no transactions, or the provider
-- call threw). Never goes below zero; a no-op when there is no row.
create or replace function public.refund_free_scan(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
    if p_user_id is null then
        return;
    end if;

    update public.free_action_usage fau
       set used = greatest(0, fau.used - 1)
     where fau.user_id = p_user_id
       and fau.action = 'scan_free_lifetime';
end;
$$;

revoke all on function public.refund_free_scan(uuid) from public, anon, authenticated;
grant execute on function public.refund_free_scan(uuid) to service_role;

-- What the app shows: the caller's own allowance, keyed on auth.uid() (never
-- a parameter, so nobody can read another user's row). (0, cap, cap) when the
-- caller has never scanned. remaining = 0 when the caller has no profiles row,
-- the same rule consume_free_scan fails closed on, so the app and the server
-- agree. That row is (0, cap, 0), so used_count + remaining <> cap_count for
-- this one case, on purpose (BUILD_SPEC §7 wrote "(0, cap, cap) when there's
-- no row" before this rule): lib/scanAllowance.ts reads only remaining and
-- cap_count, and used_count stays the true ledger count (nothing was spent).
-- Informational only: gemini-proxy is the authority, and Pro is decided
-- client-side from the entitlement, not from this.
create or replace function public.get_free_scan_allowance()
returns table (used_count integer, cap_count integer, remaining integer)
language sql
stable
security definer
set search_path = ''
as $$
    select coalesce(fau.used, 0)::integer as used_count,
           public.free_scan_cap()         as cap_count,
           case
               when pr.id is null then 0
               else greatest(public.free_scan_cap() - coalesce(fau.used, 0), 0)
           end::integer                   as remaining
      from (select auth.uid() as uid) me
      left join public.profiles pr
        on pr.id = me.uid
      left join public.free_action_usage fau
        on fau.user_id = me.uid
       and fau.action = 'scan_free_lifetime'
     where me.uid is not null
$$;

revoke all on function public.get_free_scan_allowance() from public, anon;
grant execute on function public.get_free_scan_allowance() to authenticated;
