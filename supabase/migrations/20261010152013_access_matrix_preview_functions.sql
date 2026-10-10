-- Access matrix 2026-10, part 3: preview-by-code functions.
--
-- Workstream S2 (docs/security/access-matrix-2026-10.md). APPLIED to production 2026-10-10. Based on the LIVE
-- definitions pulled 2026-10-10 (s2-security/value-functions + previews.md).
--
-- Findings fixed:
--   * get_split_bill_preview, get_goal_preview_by_code, get_user_id_by_referral_code,
--     get_split_bill_open_slots and get_split_bill_items were executable with only the public anon
--     key (no JWT), had no rate limit, and codes are 6 characters (about 1e9 to 2e9 combinations).
--     get_split_bill_preview returned creator_id, payee_contact_name and payee_bank_account_id for
--     any bill status; get_goal_preview_by_code returned goal_id; get_user_id_by_referral_code maps
--     any referral code to a user uuid.
--   * get_challenge_preview and get_family_invite_preview worked for anonymous sessions (the
--     family one with no auth check at all) and were not rate-limited.
-- Now: anon loses EXECUTE; every caller must be a signed-in, non-anonymous account; every call
-- takes a per-user hit on public.rate_limit_hit (30 per minute per function, 30 for the
-- referral lookup). An over-limit call returns an ERROR / {error:'rate_limited'}, never an empty
-- result, because join-split clears a pending invite when the server answers "no such bill".
-- Previews for people who are not signed in are served by the invite-preview edge function
-- (IP-rate-limited, no ids), which this migration does not touch.
--
-- Compatibility: get_split_bill_preview keeps its exact column list, so deployed app builds keep
-- working; the three sensitive columns are filled in only for the bill's own creator. The goal
-- preview drops the goal_id key (no screen reads it). The functions change from STABLE to VOLATILE
-- because the limiter writes. Sender-facing screens already run signed in (the route guard sends
-- signed-out and anonymous sessions to onboarding before these screens), so nothing a person can
-- reach calls them with the anon role. If a 2.3.x build on a signed-out device does, it gets a
-- permission error, which join-split already treats as "keep the pending invite".
--
-- Apply by NAME with the Supabase MCP apply_migration after owner approval; never
-- `supabase db push`. Rollback: docs/security/rollback-access-matrix-2026-10.sql (part 3).

begin;

-- get_split_bill_preview
create or replace function public.get_split_bill_preview(p_code text)
 returns table(id uuid, creator_id uuid, title text, total_amount numeric, currency text, status text, direction text, payee_contact_name text, invite_code text, payee_bank_account_id uuid, created_at timestamp with time zone, completed_at timestamp with time zone, claim_mode text)
 language plpgsql
 volatile security definer
 set search_path to 'public'
as $function$
declare
    v_caller uuid := auth.uid();
begin
    if v_caller is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
        raise exception 'auth_required' using errcode = 'P0001';
    end if;
    if not public.rate_limit_hit('split_bill_preview', v_caller::text, 30, 60) then
        raise exception 'rate_limited' using errcode = 'P0001';
    end if;

    -- Same column list as before, so deployed app builds keep working. creator_id,
    -- payee_contact_name and payee_bank_account_id are filled in only for the bill's own creator
    -- (join-split compares creator_id to the viewer to detect "this is my bill"); everyone else
    -- gets NULL. No screen renders the payee fields.
    return query
    select b.id,
           case when b.creator_id = v_caller then b.creator_id end,
           b.title, b.total_amount, b.currency,
           b.status, b.direction,
           case when b.creator_id = v_caller then b.payee_contact_name end,
           b.invite_code,
           case when b.creator_id = v_caller then b.payee_bank_account_id end,
           b.created_at, b.completed_at, b.claim_mode
    from public.split_bills b
    where b.invite_code = upper(p_code)
    limit 1;
end;
$function$;

-- get_split_bill_open_slots
create or replace function public.get_split_bill_open_slots(p_code text)
 returns table(id uuid, split_bill_id uuid, user_id uuid, contact_name text, amount_owed numeric, amount_paid numeric, status text, payment_method text, payment_reference text, paid_at timestamp with time zone, is_self boolean, created_at timestamp with time zone)
 language plpgsql
 volatile security definer
 set search_path to 'public'
as $function$
declare
    v_caller uuid := auth.uid();
begin
    if v_caller is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
        raise exception 'auth_required' using errcode = 'P0001';
    end if;
    if not public.rate_limit_hit('split_bill_open_slots', v_caller::text, 30, 60) then
        raise exception 'rate_limited' using errcode = 'P0001';
    end if;

    return query
    select p.id, p.split_bill_id, p.user_id, p.contact_name, p.amount_owed,
           p.amount_paid, p.status, p.payment_method, p.payment_reference,
           p.paid_at, p.is_self, p.created_at
    from public.split_bill_participants p
    inner join public.split_bills b on b.id = p.split_bill_id
    where b.invite_code = upper(p_code)
      and b.status = 'open'
      and p.user_id is null
      and p.status = 'pending'
      and p.is_self = false
    order by p.created_at asc;
end;
$function$;

-- get_split_bill_items
create or replace function public.get_split_bill_items(p_code text)
 returns table(id uuid, name text, quantity numeric, unit_price numeric, line_total numeric, kind text, claimed_qty numeric)
 language plpgsql
 volatile security definer
 set search_path to 'public'
as $function$
declare
    v_caller uuid := auth.uid();
begin
    if v_caller is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
        raise exception 'auth_required' using errcode = 'P0001';
    end if;
    if not public.rate_limit_hit('split_bill_items', v_caller::text, 30, 60) then
        raise exception 'rate_limited' using errcode = 'P0001';
    end if;

    return query
    select li.id, li.name, li.quantity, li.unit_price, li.line_total, li.kind,
           coalesce((select sum(c.claimed_qty) from public.split_item_claims c where c.line_item_id = li.id), 0)
    from public.split_line_items li
    join public.split_bills b on b.id = li.split_bill_id
    where b.invite_code = upper(p_code) and b.status = 'open';
end;
$function$;

-- get_goal_preview_by_code (live body + gate, goal_id removed)
CREATE OR REPLACE FUNCTION public.get_goal_preview_by_code(p_invite_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 VOLATILE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_goal goals%ROWTYPE;
    v_percent NUMERIC;
    v_member_count INT;
    v_members JSONB;
    v_caller UUID := auth.uid();
BEGIN
    -- ADDED 2026-10-10 (access matrix): signed-in real accounts only, and rate-limited per user.
    -- (The logged-out web preview is the invite-preview edge function, which is IP-rate-limited
    -- and returns no ids.) Over the limit is an error the app can retry, never 'not_found'.
    IF v_caller IS NULL OR coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
        RETURN jsonb_build_object('error', 'auth_required');
    END IF;
    IF NOT public.rate_limit_hit('goal_preview', v_caller::text, 30, 60) THEN
        RETURN jsonb_build_object('error', 'rate_limited');
    END IF;

    SELECT * INTO v_goal FROM goals
     WHERE invite_code = UPPER(TRIM(p_invite_code)) AND is_shared = true;

    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'not_found'); END IF;

    IF v_goal.target_amount IS NULL OR v_goal.target_amount = 0 THEN
        v_percent := 0;
    ELSE
        v_percent := LEAST(ROUND((v_goal.current_amount / v_goal.target_amount) * 100), 100);
    END IF;

    WITH member_ids AS (
        SELECT v_goal.user_id AS user_id, 0 AS ord, v_goal.created_at AS joined_at
        UNION
        SELECT gc.user_id, 1, gc.joined_at
          FROM goal_contributors gc
         WHERE gc.goal_id = v_goal.id
           AND gc.user_id IS DISTINCT FROM v_goal.user_id
    ),
    named AS (
        SELECT
            m.ord,
            m.joined_at,
            split_part(
                NULLIF(TRIM(COALESCE(p.nickname, p.full_name, p.username, '')), ''),
                ' ', 1
            ) AS first_name
          FROM member_ids m
          LEFT JOIN profiles p ON p.id = m.user_id
    )
    SELECT
        (SELECT COUNT(*)::int FROM named),
        COALESCE(
            (SELECT jsonb_agg(x.name ORDER BY x.ord, x.joined_at)
               FROM (
                    SELECT ord, joined_at, COALESCE(NULLIF(first_name, ''), 'Someone') AS name
                      FROM named
                     ORDER BY ord, joined_at
                     LIMIT 4
               ) x),
            '[]'::jsonb
        )
      INTO v_member_count, v_members;

    RETURN jsonb_build_object(
        -- 'goal_id' removed 2026-10-10: no screen reads it from the preview (join_shared_goal returns it
        -- after a join), and it let any code holder learn an internal id without joining.
        'name', v_goal.name,
        'emoji', v_goal.emoji,
        'target_amount', v_goal.target_amount,
        'current_amount', v_goal.current_amount,
        'currency_code', v_goal.currency_code,
        'percent_complete', v_percent,
        'target_date', v_goal.target_date,
        'member_count', v_member_count,
        'members', v_members
    );
END;
$function$;

-- get_user_id_by_referral_code
create or replace function public.get_user_id_by_referral_code(p_code text)
 returns uuid
 language plpgsql
 volatile security definer
 set search_path to 'public'
as $function$
declare
    v_caller uuid := auth.uid();
    v_id uuid;
begin
    if v_caller is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
        raise exception 'auth_required' using errcode = 'P0001';
    end if;
    if not public.rate_limit_hit('referral_lookup', v_caller::text, 30, 60) then
        raise exception 'rate_limited' using errcode = 'P0001';
    end if;

    select p.id into v_id
      from public.profiles p
     where p.referral_code = upper(trim(coalesce(p_code, '')))
     limit 1;
    return v_id;
end;
$function$;

-- get_challenge_preview (live body + gate)
CREATE OR REPLACE FUNCTION public.get_challenge_preview(p_code text)
 RETURNS TABLE(id uuid, template text, name text, cap_amount numeric, category text, currency text, start_date date, end_date date, status text, member_count integer, creator_name text, already_in boolean)
 LANGUAGE plpgsql
 VOLATILE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_caller uuid := auth.uid();
begin
    if v_caller is null then
        raise exception 'auth_required' using errcode = 'P0001';
    end if;

    -- ADDED 2026-10-10 (access matrix): real accounts only, rate-limited per user.
    if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
        raise exception 'auth_required' using errcode = 'P0001';
    end if;
    if not public.rate_limit_hit('challenge_preview', v_caller::text, 30, 60) then
        raise exception 'rate_limited' using errcode = 'P0001';
    end if;

    return query
    select
        c.id, c.template, c.name, c.cap_amount, c.category, c.currency,
        c.start_date, c.end_date, c.status,
        (select count(*)::int from challenge_members m
          where m.challenge_id = c.id and m.status <> 'left'),
        coalesce(p.nickname, p.username, p.full_name),
        exists (select 1 from challenge_members m2
                 where m2.challenge_id = c.id and m2.user_id = v_caller and m2.status <> 'left')
    from challenges c
    left join profiles p on p.id = c.creator_id
    where c.invite_code = upper(btrim(p_code));
end;
$function$;

-- get_family_invite_preview (live body + gate)
CREATE OR REPLACE FUNCTION public.get_family_invite_preview(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 VOLATILE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_inv  RECORD;
    v_prof RECORD;
    v_caller UUID := auth.uid();
BEGIN
    -- ADDED 2026-10-10 (access matrix): the live body accepted any JWT, anonymous included, and
    -- returns the inviter's full name. Real accounts only, rate-limited per user.
    IF v_caller IS NULL OR coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN
        RETURN jsonb_build_object('error', 'auth_required', 'message', 'Create an account to use family features.');
    END IF;
    IF NOT public.rate_limit_hit('family_invite_preview', v_caller::text, 30, 60) THEN
        RETURN jsonb_build_object('error', 'rate_limited', 'message', 'Too many tries. Wait a minute and try again.');
    END IF;

    SELECT * INTO v_inv
      FROM family_invites
     WHERE invite_code = upper(trim(COALESCE(p_code, '')))
       AND status      = 'pending'
       AND expires_at  > now();

    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'invalid_code', 'message', 'That code is not valid any more.');
    END IF;

    SELECT full_name, username, avatar_url
      INTO v_prof
      FROM profiles
     WHERE id = v_inv.inviter_id;

    RETURN jsonb_build_object(
        'inviter_name', COALESCE(NULLIF(TRIM(v_prof.full_name), ''),
                                 NULLIF(TRIM(v_prof.username::text), ''),
                                 'A family member'),
        'inviter_role', v_inv.inviter_role,
        'avatar_url',   v_prof.avatar_url
    );
END;
$function$;

-- ACLs. CREATE OR REPLACE keeps the old grants, so say it explicitly. anon (and PUBLIC) lose EXECUTE
-- on the five code-based functions; the two authenticated-only previews are restated for clarity.
revoke execute on function public.get_split_bill_preview(text) from public, anon;
revoke execute on function public.get_split_bill_open_slots(text) from public, anon;
revoke execute on function public.get_split_bill_items(text) from public, anon;
revoke execute on function public.get_goal_preview_by_code(text) from public, anon;
revoke execute on function public.get_user_id_by_referral_code(text) from public, anon;
revoke execute on function public.get_challenge_preview(text) from public, anon;
revoke execute on function public.get_family_invite_preview(text) from public, anon;
grant execute on function public.get_split_bill_preview(text) to authenticated, service_role;
grant execute on function public.get_split_bill_open_slots(text) to authenticated, service_role;
grant execute on function public.get_split_bill_items(text) to authenticated, service_role;
grant execute on function public.get_goal_preview_by_code(text) to authenticated, service_role;
grant execute on function public.get_user_id_by_referral_code(text) to authenticated, service_role;
grant execute on function public.get_challenge_preview(text) to authenticated, service_role;
grant execute on function public.get_family_invite_preview(text) to authenticated, service_role;

commit;
