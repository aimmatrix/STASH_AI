-- Rollback for the access-matrix migrations of 2026-10-10. Pre-change LIVE definitions,
-- taken from the production pull of 2026-10-10 (s2-security/value-functions). Run only the
-- section for the migration that has to be undone. Nothing here has been run.

-- ===== part 1: anonymous guards (20261010151807) =====

begin;

-- points_daily_checkin
CREATE OR REPLACE FUNCTION public.points_daily_checkin()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    v_user uuid := auth.uid();
    v_today date := (now() at time zone 'utc')::date;
    v_row public.user_points;
    v_streak integer := 1;
    v_bonus boolean := false;
begin
    if v_user is null then
        return jsonb_build_object('ok', false, 'status', 'unauthenticated');
    end if;

    insert into public.user_points (user_id) values (v_user)
    on conflict (user_id) do nothing;

    select * into v_row from public.user_points where user_id = v_user for update;

    if v_row.last_checkin_date = v_today then
        return jsonb_build_object('ok', true, 'status', 'already_checked_in',
            'balance', v_row.balance, 'streak', v_row.current_streak);
    end if;

    if v_row.last_checkin_date = v_today - 1 then
        v_streak := v_row.current_streak + 1;
    end if;

    perform public.points_award(v_user, 'daily_checkin', 5, v_today::text,
        jsonb_build_object('streak', v_streak));

    if v_streak % 7 = 0 then
        v_bonus := public.points_award(v_user, 'streak_bonus', 50, v_today::text,
            jsonb_build_object('streak', v_streak));
    end if;

    update public.user_points
       set current_streak = v_streak,
           last_checkin_date = v_today,
           updated_at = now()
     where user_id = v_user;

    select * into v_row from public.user_points where user_id = v_user;
    return jsonb_build_object('ok', true, 'status', 'awarded',
        'points', 5 + case when v_bonus then 50 else 0 end,
        'streak', v_streak, 'streak_bonus', v_bonus, 'balance', v_row.balance);
end;
$function$;

-- points_first_statement_import
CREATE OR REPLACE FUNCTION public.points_first_statement_import()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
    v_user uuid := auth.uid();
    v_valid boolean;
    v_awarded boolean;
begin
    if v_user is null then
        return jsonb_build_object('ok', false, 'status', 'unauthenticated');
    end if;

    select exists (
        select 1 from public.recurring_payments
         where user_id = v_user and source = 'ai_detected'
    ) or exists (
        select 1 from public.profiles
         where id = v_user and budget_limits is not null
    ) into v_valid;

    if not v_valid then
        return jsonb_build_object('ok', false, 'status', 'not_validated');
    end if;

    v_awarded := public.points_award(v_user, 'first_statement_import', 50, 'first_import');
    return jsonb_build_object('ok', true,
        'status', case when v_awarded then 'awarded' else 'already_awarded' end);
end;
$function$;

-- create_challenge
CREATE OR REPLACE FUNCTION public.create_challenge(p_template text, p_name text, p_currency text, p_start_date date, p_end_date date, p_cap_amount numeric DEFAULT NULL::numeric, p_category text DEFAULT NULL::text, p_runway_id uuid DEFAULT NULL::uuid)
 RETURNS challenges
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_caller  uuid := auth.uid();
    v_is_pro  boolean;
    v_active  int;
    v_code    text;
    v_row     challenges;
    v_name    text := btrim(coalesce(p_name, ''));
    v_tries   int := 0;
begin
    if v_caller is null then
        raise exception 'auth_required' using errcode = 'P0001';
    end if;
    if v_name = '' then
        raise exception 'validation_failed: name required' using errcode = 'P0001';
    end if;
    if p_start_date is null or p_end_date is null or p_end_date <= p_start_date then
        raise exception 'validation_failed: end_date must be after start_date' using errcode = 'P0001';
    end if;
    -- A challenge that started before you created it cannot be evaluated
    -- honestly, and a year-long one is not a challenge.
    if p_start_date < current_date - 1 then
        raise exception 'validation_failed: start_date is in the past' using errcode = 'P0001';
    end if;
    if p_end_date > p_start_date + 90 then
        raise exception 'validation_failed: challenge is too long' using errcode = 'P0001';
    end if;

    -- Free-tier cap: 1 challenge you CREATED that is still active. Joining is
    -- always unlimited (see the header).
    select (
        coalesce(is_pro, false)
        and (subscription_status is null or subscription_status in ('active', 'trialing', 'past_due'))
        and (subscription_current_period_end is null or subscription_current_period_end > now())
    ) into v_is_pro from profiles where id = v_caller;

    if not coalesce(v_is_pro, false) then
        select count(*) into v_active
        from challenges
        where creator_id = v_caller and status = 'active';
        if v_active >= 1 then
            raise exception 'free_challenge_limit' using errcode = 'P0001';
        end if;
    end if;

    -- Retry on the (astronomically unlikely) code collision rather than
    -- surfacing a unique-violation the client would have to interpret.
    loop
        v_tries := v_tries + 1;
        v_code := gen_challenge_code();
        begin
            insert into challenges (
                creator_id, template, name, cap_amount, category,
                currency, start_date, end_date, invite_code
            ) values (
                v_caller, p_template, v_name, p_cap_amount, p_category,
                upper(coalesce(p_currency, 'GBP')), p_start_date, p_end_date, v_code
            )
            returning * into v_row;
            exit;
        exception when unique_violation then
            if v_tries >= 5 then raise; end if;
        end;
    end loop;

    insert into challenge_members (challenge_id, user_id, runway_id)
    values (v_row.id, v_caller, p_runway_id)
    on conflict do nothing;

    return v_row;
end;
$function$;

-- join_challenge_by_code
CREATE OR REPLACE FUNCTION public.join_challenge_by_code(p_code text, p_runway_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_caller uuid := auth.uid();
    v_ch     challenges;
    v_count  int;
begin
    if v_caller is null then
        raise exception 'auth_required' using errcode = 'P0001';
    end if;

    select * into v_ch from challenges where invite_code = upper(btrim(coalesce(p_code, '')));
    if v_ch.id is null then
        raise exception 'challenge_not_found' using errcode = 'P0001';
    end if;
    if v_ch.status <> 'active' then
        raise exception 'challenge_closed' using errcode = 'P0001';
    end if;
    -- Joining mid-challenge is fine (you just carry the days you missed);
    -- joining one that is over is not.
    if v_ch.end_date < current_date then
        raise exception 'challenge_closed' using errcode = 'P0001';
    end if;

    -- Small groups only. No public leaderboards, no scale — this is a feature
    -- for people who actually know each other.
    select count(*) into v_count
    from challenge_members where challenge_id = v_ch.id and status <> 'left';
    if v_count >= 20 then
        raise exception 'challenge_full' using errcode = 'P0001';
    end if;

    -- Re-joining after a leave restores the row rather than duplicating it.
    insert into challenge_members (challenge_id, user_id, runway_id)
    values (v_ch.id, v_caller, p_runway_id)
    on conflict (challenge_id, user_id) do update
        set status = 'active',
            joined_at = now(),
            runway_id = coalesce(excluded.runway_id, challenge_members.runway_id);

    return v_ch.id;
end;
$function$;

-- create_family_invite
CREATE OR REPLACE FUNCTION public.create_family_invite(p_role text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_role   TEXT := lower(trim(COALESCE(p_role, '')));
    v_count  INT;
    v_code   TEXT;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    IF v_role NOT IN ('parent', 'member') THEN
        RETURN jsonb_build_object('error', 'invalid_role', 'message', 'Role must be parent or member.');
    END IF;

    IF v_role = 'parent' THEN
        SELECT count(*) INTO v_count
          FROM family_links
         WHERE parent_id = v_caller AND status = 'active';

        IF v_count >= 2 THEN
            RETURN jsonb_build_object(
                'error',   'member_limit',
                'message', 'You can link up to 2 family members. Remove one first.'
            );
        END IF;
    END IF;

    UPDATE family_invites
       SET status = 'cancelled'
     WHERE inviter_id   = v_caller
       AND inviter_role = v_role
       AND status       = 'pending';

    v_code := generate_family_invite_code();

    INSERT INTO family_invites (inviter_id, inviter_role, invite_code, status)
    VALUES (v_caller, v_role, v_code, 'pending');

    RETURN jsonb_build_object('success', true, 'code', v_code);
END;
$function$;

-- join_family
CREATE OR REPLACE FUNCTION public.join_family(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller  UUID := auth.uid();
    v_inv     RECORD;
    v_parent  UUID;
    v_member  UUID;
    v_count   INT;
    v_link_id UUID;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    SELECT * INTO v_inv
      FROM family_invites
     WHERE invite_code = upper(trim(COALESCE(p_code, '')))
     FOR UPDATE;

    IF NOT FOUND OR v_inv.status <> 'pending' OR v_inv.expires_at <= now() THEN
        RETURN jsonb_build_object('error', 'invalid_code', 'message', 'That code is not valid any more.');
    END IF;

    IF v_inv.inviter_id = v_caller THEN
        RETURN jsonb_build_object('error', 'own_code', 'message', 'That is your own invite code.');
    END IF;

    IF v_inv.inviter_role = 'parent' THEN
        v_parent := v_inv.inviter_id;
        v_member := v_caller;
    ELSE
        v_parent := v_caller;
        v_member := v_inv.inviter_id;
    END IF;

    IF EXISTS (
        SELECT 1 FROM family_links
         WHERE status = 'active'
           AND ((parent_id = v_parent AND member_id = v_member)
             OR (parent_id = v_member AND member_id = v_parent))
    ) THEN
        RETURN jsonb_build_object('error', 'already_linked', 'message', 'You are already connected.');
    END IF;

    PERFORM 1 FROM profiles WHERE id = v_parent FOR UPDATE;

    SELECT count(*) INTO v_count
      FROM family_links
     WHERE parent_id = v_parent AND status = 'active';

    IF v_count >= 2 THEN
        RETURN jsonb_build_object(
            'error',   'member_limit',
            'message', 'That family already has 2 members linked.'
        );
    END IF;

    -- Reviving a removed row starts from a clean monitoring slate: consent
    -- given for a previous incarnation of the link never carries over.
    INSERT INTO family_links (parent_id, member_id, status)
    VALUES (v_parent, v_member, 'active')
    ON CONFLICT (parent_id, member_id)
    DO UPDATE SET status = 'active',
                  monitoring_requested_at = NULL,
                  monitoring_consented_at = NULL,
                  monitoring_declined_at  = NULL
    RETURNING id INTO v_link_id;

    UPDATE family_invites
       SET status      = 'accepted',
           accepted_by = v_caller
     WHERE id = v_inv.id;

    RETURN jsonb_build_object(
        'success',   true,
        'link_id',   v_link_id,
        'parent_id', v_parent,
        'member_id', v_member
    );
END;
$function$;

-- send_friend_request
CREATE OR REPLACE FUNCTION public.send_friend_request(p_username text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_clean TEXT := trim(coalesce(p_username, ''));
    v_target_id UUID;
    v_existing_status TEXT;
    v_existing_id UUID;
    v_request_id UUID;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated');
    END IF;

    IF NOT public.username_matches_format(v_clean) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'invalid_username');
    END IF;

    SELECT id INTO v_target_id
      FROM profiles
     WHERE username = v_clean::citext
     LIMIT 1;

    IF v_target_id IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'code', 'not_found');
    END IF;

    IF v_target_id = v_caller THEN
        RETURN jsonb_build_object('ok', false, 'code', 'self');
    END IF;

    SELECT id, status INTO v_existing_id, v_existing_status
      FROM friend_requests
     WHERE sender_id = v_target_id AND recipient_id = v_caller
     LIMIT 1
     FOR UPDATE;

    IF v_existing_status = 'pending' THEN
        UPDATE friend_requests
           SET status = 'accepted', updated_at = now()
         WHERE id = v_existing_id;
        RETURN jsonb_build_object('ok', true, 'request_id', v_existing_id, 'result', 'accepted_reciprocal');
    END IF;

    SELECT id, status INTO v_existing_id, v_existing_status
      FROM friend_requests
     WHERE sender_id = v_caller AND recipient_id = v_target_id
     LIMIT 1
     FOR UPDATE;

    IF v_existing_status = 'accepted' THEN
        RETURN jsonb_build_object('ok', false, 'code', 'already_friends', 'request_id', v_existing_id);
    END IF;
    IF v_existing_status = 'pending' THEN
        RETURN jsonb_build_object('ok', false, 'code', 'already_pending', 'request_id', v_existing_id);
    END IF;
    IF v_existing_status = 'rejected' THEN
        UPDATE friend_requests
           SET status = 'pending', updated_at = now()
         WHERE id = v_existing_id;
        RETURN jsonb_build_object('ok', true, 'request_id', v_existing_id, 'result', 'sent');
    END IF;

    INSERT INTO friend_requests (sender_id, recipient_id, status)
    VALUES (v_caller, v_target_id, 'pending')
    RETURNING id INTO v_request_id;

    RETURN jsonb_build_object('ok', true, 'request_id', v_request_id, 'result', 'sent');
END;
$function$;

-- respond_to_friend_request
CREATE OR REPLACE FUNCTION public.respond_to_friend_request(p_request_id uuid, p_accept boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_req RECORD;
BEGIN
    IF v_caller IS NULL THEN RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated'); END IF;
    SELECT * INTO v_req FROM friend_requests WHERE id = p_request_id FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'not_found'); END IF;
    IF v_req.recipient_id <> v_caller THEN RETURN jsonb_build_object('ok', false, 'code', 'not_recipient'); END IF;
    IF v_req.status <> 'pending' THEN RETURN jsonb_build_object('ok', false, 'code', 'not_pending'); END IF;
    UPDATE friend_requests SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'rejected' END, updated_at = now() WHERE id = p_request_id;
    RETURN jsonb_build_object('ok', true, 'result', CASE WHEN p_accept THEN 'accepted' ELSE 'rejected' END);
END;
$function$;

-- send_goal_invite
CREATE OR REPLACE FUNCTION public.send_goal_invite(p_goal_id uuid, p_recipient_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_goal RECORD;
    v_is_member BOOLEAN := false;
    v_existing_id UUID;
    v_existing_status TEXT;
    v_invite_id UUID;
BEGIN
    IF v_caller IS NULL THEN RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated'); END IF;
    IF p_recipient_id IS NULL OR p_recipient_id = v_caller THEN RETURN jsonb_build_object('ok', false, 'code', 'invalid_target'); END IF;
    SELECT id, user_id, is_shared, name INTO v_goal FROM goals WHERE id = p_goal_id;
    IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'goal_not_found'); END IF;
    IF v_goal.user_id = v_caller THEN v_is_member := true;
    ELSE SELECT EXISTS (SELECT 1 FROM goal_contributors WHERE goal_id = p_goal_id AND user_id = v_caller) INTO v_is_member; END IF;
    IF NOT v_is_member THEN RETURN jsonb_build_object('ok', false, 'code', 'not_a_member'); END IF;
    IF NOT are_users_friends(v_caller, p_recipient_id) THEN RETURN jsonb_build_object('ok', false, 'code', 'not_friends'); END IF;
    IF v_goal.user_id = p_recipient_id OR EXISTS (SELECT 1 FROM goal_contributors WHERE goal_id = p_goal_id AND user_id = p_recipient_id) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'already_member');
    END IF;
    SELECT id, status INTO v_existing_id, v_existing_status
      FROM goal_invites WHERE goal_id = p_goal_id AND recipient_id = p_recipient_id LIMIT 1 FOR UPDATE;
    IF v_existing_status = 'pending' THEN RETURN jsonb_build_object('ok', false, 'code', 'already_pending', 'invite_id', v_existing_id); END IF;
    IF v_existing_status IN ('declined', 'cancelled') THEN
        UPDATE goal_invites SET status = 'pending', sender_id = v_caller, seen_at = NULL, updated_at = now() WHERE id = v_existing_id;
        RETURN jsonb_build_object('ok', true, 'invite_id', v_existing_id, 'result', 'reopened');
    END IF;
    INSERT INTO goal_invites (goal_id, sender_id, recipient_id, status) VALUES (p_goal_id, v_caller, p_recipient_id, 'pending') RETURNING id INTO v_invite_id;
    RETURN jsonb_build_object('ok', true, 'invite_id', v_invite_id, 'result', 'sent');
END;
$function$;

-- respond_to_goal_invite
CREATE OR REPLACE FUNCTION public.respond_to_goal_invite(p_invite_id uuid, p_accept boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_inv RECORD;
    v_is_pro BOOLEAN;
    v_joined_count INT;
BEGIN
    IF v_caller IS NULL THEN RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated'); END IF;
    SELECT * INTO v_inv FROM goal_invites WHERE id = p_invite_id FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'not_found'); END IF;
    IF v_inv.recipient_id <> v_caller THEN RETURN jsonb_build_object('ok', false, 'code', 'not_recipient'); END IF;
    IF v_inv.status <> 'pending' THEN RETURN jsonb_build_object('ok', false, 'code', 'not_pending'); END IF;

    -- Free-tier limit, mirrored from join_shared_goal. Checked before the
    -- status flip so a blocked accept leaves the invite pending.
    IF p_accept THEN
        SELECT is_pro INTO v_is_pro FROM profiles WHERE id = v_caller;

        IF NOT COALESCE(v_is_pro, false) THEN
            SELECT COUNT(*) INTO v_joined_count
              FROM goal_contributors gc
              JOIN goals g ON g.id = gc.goal_id
             WHERE gc.user_id = v_caller AND g.is_shared = true;

            IF v_joined_count >= 1 THEN
                RETURN jsonb_build_object('ok', false, 'code', 'free_tier_limit',
                    'message', 'Free accounts can join 1 shared goal. Upgrade to Pro for unlimited shared goals.');
            END IF;
        END IF;
    END IF;

    UPDATE goal_invites SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'declined' END, updated_at = now() WHERE id = p_invite_id;
    IF p_accept THEN
        INSERT INTO goal_contributors (goal_id, user_id, joined_at) VALUES (v_inv.goal_id, v_caller, now()) ON CONFLICT (goal_id, user_id) DO NOTHING;
        UPDATE goals SET is_shared = true WHERE id = v_inv.goal_id AND is_shared IS DISTINCT FROM true;
    END IF;
    RETURN jsonb_build_object('ok', true, 'result', CASE WHEN p_accept THEN 'accepted' ELSE 'declined' END, 'goal_id', v_inv.goal_id);
END;
$function$;

-- join_shared_goal
CREATE OR REPLACE FUNCTION public.join_shared_goal(p_invite_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller        UUID := auth.uid();
    v_goal          goals%ROWTYPE;
    v_is_pro        BOOLEAN;
    v_joined_count  INT;
BEGIN
    SELECT * INTO v_goal FROM goals
     WHERE invite_code = UPPER(TRIM(p_invite_code)) AND is_shared = true;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'invalid_code',
            'message', 'No shared goal found for that code. Double-check and try again.');
    END IF;

    IF v_goal.user_id = v_caller THEN
        RETURN jsonb_build_object('error', 'own_goal',
            'message', 'This is your own goal — you''re already the creator.',
            'goal_id', v_goal.id);
    END IF;

    IF EXISTS (SELECT 1 FROM goal_contributors WHERE goal_id = v_goal.id AND user_id = v_caller) THEN
        RETURN jsonb_build_object('error', 'already_member',
            'message', 'You''re already contributing to this goal.',
            'goal_id', v_goal.id, 'goal_name', v_goal.name, 'goal_emoji', v_goal.emoji,
            'target_amount', v_goal.target_amount, 'current_amount', v_goal.current_amount,
            'goal_currency', v_goal.currency_code);
    END IF;

    SELECT is_pro INTO v_is_pro FROM profiles WHERE id = v_caller;

    IF NOT COALESCE(v_is_pro, false) THEN
        SELECT COUNT(*) INTO v_joined_count
          FROM goal_contributors gc
          JOIN goals g ON g.id = gc.goal_id
         WHERE gc.user_id = v_caller AND g.is_shared = true;

        IF v_joined_count >= 1 THEN
            RETURN jsonb_build_object('error', 'free_tier_limit',
                'message', 'Free accounts can join 1 shared goal. Upgrade to Pro for unlimited shared goals.');
        END IF;
    END IF;

    INSERT INTO goal_contributors (goal_id, user_id) VALUES (v_goal.id, v_caller);

    RETURN jsonb_build_object('success', true,
        'goal_id', v_goal.id, 'goal_name', v_goal.name, 'goal_emoji', v_goal.emoji,
        'target_amount', v_goal.target_amount, 'current_amount', v_goal.current_amount,
        'goal_currency', v_goal.currency_code);
END;
$function$;

-- consume_free_try
CREATE OR REPLACE FUNCTION public.consume_free_try(p_user_id uuid, p_action text)
 RETURNS TABLE(allowed boolean, used_count integer, cap_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_cap  integer := public.free_try_cap(p_action);
    v_used integer;
begin
    -- Fail CLOSED on bad input, an action with no free tries, or a missing
    -- profile: a plumbing miss must never become a free Pro action.
    -- get_free_tries reports 0 remaining for the same accounts, so the app
    -- never offers a try the server then refuses.
    if p_user_id is null or p_action is null or v_cap <= 0 then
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
    values (p_user_id, p_action, 0, null)
    on conflict (user_id, action) do nothing;

    -- Row lock: two concurrent tries from one account cannot both pass.
    select coalesce(fau.used, 0)
      into v_used
      from public.free_action_usage fau
     where fau.user_id = p_user_id
       and fau.action = p_action
       for update;

    -- Only a concurrent delete gets here; still never a free Pro action.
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
       and fau.action = p_action;

    return query select true, v_used + 1, v_cap;
end;
$function$;

-- user_badges policy
alter policy "Users can earn their own badges" on public.user_badges
    to public
    with check ((select auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.is_challenge_member(p_challenge_id uuid, p_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select exists (
        select 1 from challenge_members m
        where m.challenge_id = p_challenge_id
          and m.user_id = p_user_id
          and m.status <> 'left'
    );
$function$;

commit;


-- ===== part 2: anonymous-party trigger (20261010151905) =====

begin;
drop trigger if exists trg_a_reject_anonymous_party on public.family_links;
drop trigger if exists trg_a_reject_anonymous_party on public.split_bills;
drop trigger if exists trg_a_reject_anonymous_party on public.split_bill_participants;
drop function if exists public.reject_anonymous_party();
commit;
-- ===== part 3: preview functions (20261010152013) =====

begin;

-- get_split_bill_preview
CREATE OR REPLACE FUNCTION public.get_split_bill_preview(p_code text)
 RETURNS TABLE(id uuid, creator_id uuid, title text, total_amount numeric, currency text, status text, direction text, payee_contact_name text, invite_code text, payee_bank_account_id uuid, created_at timestamp with time zone, completed_at timestamp with time zone, claim_mode text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    SELECT b.id, b.creator_id, b.title, b.total_amount, b.currency,
           b.status, b.direction, b.payee_contact_name, b.invite_code,
           b.payee_bank_account_id, b.created_at, b.completed_at, b.claim_mode
    FROM public.split_bills b
    WHERE b.invite_code = upper(p_code)
    LIMIT 1;
$function$;

-- get_split_bill_open_slots
CREATE OR REPLACE FUNCTION public.get_split_bill_open_slots(p_code text)
 RETURNS TABLE(id uuid, split_bill_id uuid, user_id uuid, contact_name text, amount_owed numeric, amount_paid numeric, status text, payment_method text, payment_reference text, paid_at timestamp with time zone, is_self boolean, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    SELECT p.id, p.split_bill_id, p.user_id, p.contact_name, p.amount_owed,
           p.amount_paid, p.status, p.payment_method, p.payment_reference,
           p.paid_at, p.is_self, p.created_at
    FROM public.split_bill_participants p
    INNER JOIN public.split_bills b ON b.id = p.split_bill_id
    WHERE b.invite_code = upper(p_code)
      AND b.status = 'open'
      AND p.user_id IS NULL
      AND p.status = 'pending'
      AND p.is_self = false
    ORDER BY p.created_at ASC;
$function$;

-- get_split_bill_items
CREATE OR REPLACE FUNCTION public.get_split_bill_items(p_code text)
 RETURNS TABLE(id uuid, name text, quantity numeric, unit_price numeric, line_total numeric, kind text, claimed_qty numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT li.id, li.name, li.quantity, li.unit_price, li.line_total, li.kind,
         COALESCE((SELECT SUM(c.claimed_qty) FROM public.split_item_claims c WHERE c.line_item_id = li.id),0)
  FROM public.split_line_items li
  JOIN public.split_bills b ON b.id = li.split_bill_id
  WHERE b.invite_code = upper(p_code) AND b.status = 'open';
$function$;

-- get_goal_preview_by_code
CREATE OR REPLACE FUNCTION public.get_goal_preview_by_code(p_invite_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_goal goals%ROWTYPE;
    v_percent NUMERIC;
    v_member_count INT;
    v_members JSONB;
BEGIN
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
        'goal_id', v_goal.id,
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
CREATE OR REPLACE FUNCTION public.get_user_id_by_referral_code(p_code text)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select id from public.profiles
   where referral_code = upper(trim(coalesce(p_code, '')))
   limit 1;
$function$;

-- get_challenge_preview
CREATE OR REPLACE FUNCTION public.get_challenge_preview(p_code text)
 RETURNS TABLE(id uuid, template text, name text, cap_amount numeric, category text, currency text, start_date date, end_date date, status text, member_count integer, creator_name text, already_in boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_caller uuid := auth.uid();
begin
    if v_caller is null then
        raise exception 'auth_required' using errcode = 'P0001';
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

-- get_family_invite_preview
CREATE OR REPLACE FUNCTION public.get_family_invite_preview(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_inv  RECORD;
    v_prof RECORD;
BEGIN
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

-- Pre-change ACL: the five code-based functions were anon-executable (kept by the 2026-09-06 lockdown).
grant execute on function public.get_split_bill_preview(text) to anon;
grant execute on function public.get_split_bill_open_slots(text) to anon;
grant execute on function public.get_split_bill_items(text) to anon;
grant execute on function public.get_goal_preview_by_code(text) to anon;
grant execute on function public.get_user_id_by_referral_code(text) to anon;

commit;

-- ===== part 4: anon helpers, search_path pins, waitlist (20261010151916) =====

begin;
alter policy "split_item_claims_creator_delete" on public.split_item_claims to public;
alter policy "split_item_claims_creator_insert" on public.split_item_claims to public;
alter policy "split_item_claims_creator_update" on public.split_item_claims to public;
alter policy "split_item_claims_member_select"  on public.split_item_claims to public;
alter policy "split_line_items_creator_delete"  on public.split_line_items  to public;
alter policy "split_line_items_creator_insert"  on public.split_line_items  to public;
alter policy "split_line_items_creator_update"  on public.split_line_items  to public;
alter policy "split_line_items_member_select"   on public.split_line_items  to public;

grant execute on function public._split_bill_has_participant(uuid) to anon;
grant execute on function public._split_bill_is_creator(uuid) to anon;
grant execute on function public.can_select_pis_payment(uuid) to anon;
grant execute on function public.is_goal_member(uuid) to anon;
grant execute on function public.is_family_chore_participant(uuid) to anon;
grant execute on function public.is_summer_squad_member(uuid) to anon;
grant execute on function public.has_summer_squad_row(uuid) to anon;
grant execute on function public.is_challenge_member(uuid, uuid) to anon;
grant execute on function public.lifecycle_messages_classify() to anon;
grant execute on function public.student_email_key(text) to anon;
grant execute on function public.student_min_graduation_year() to anon;
grant execute on function public.waitlist_feature_count(text) to anon;

alter function public.student_email_key(text) reset search_path;
alter function public.student_min_graduation_year() reset search_path;

create policy "Allow public insert" on public.waitlist for insert to anon with check (true);
grant select, insert on table public.waitlist to anon;   -- pre-change ACL was anon=arm (also MAINTAIN, PG17)
commit;
-- ===== part 5: bank_connections columns + realtime (20261010151924) =====

begin;
revoke select (
    id, user_id, provider, institution_id, institution_name, institution_logo_url,
    status, last_error, last_error_at, consent_expires_at, last_synced_at,
    sync_in_progress, created_at, updated_at
) on table public.bank_connections from authenticated;
grant select on table public.bank_connections to anon, authenticated;   -- pre-change ACL was anon=rm, authenticated=rm

do $$
begin
    if exists (select 1 from pg_publication_tables
                where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bank_connections') then
        alter publication supabase_realtime drop table public.bank_connections;
    end if;
    alter publication supabase_realtime add table public.bank_connections;   -- all 19 columns, as before
end
$$;
commit;

-- ===== part 6: follow-up guards (20261010153108) =====

begin;

-- request_family_link
CREATE OR REPLACE FUNCTION public.request_family_link(p_counterpart uuid, p_role text, p_relationship text DEFAULT NULL::text, p_request_monitoring boolean DEFAULT false, p_consent_monitoring boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller  UUID := auth.uid();
    v_parent  UUID;
    v_member  UUID;
    v_count   INT;
    v_link_id UUID;
    v_req_at  TIMESTAMPTZ;
    v_cons_at TIMESTAMPTZ;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    IF p_counterpart IS NULL OR p_counterpart = v_caller THEN
        RETURN jsonb_build_object('error', 'self', 'message', 'You cannot add yourself as family.');
    END IF;

    IF p_role IS NULL OR p_role NOT IN ('parent', 'member') THEN
        RETURN jsonb_build_object('error', 'invalid_role', 'message', 'Invalid role.');
    END IF;

    IF p_relationship IS NOT NULL AND p_relationship NOT IN
        ('parent', 'guardian', 'grandparent', 'child', 'sibling', 'partner', 'other') THEN
        RETURN jsonb_build_object('error', 'invalid_relationship', 'message', 'Invalid relationship.');
    END IF;

    -- Friendship is the trust boundary. No friendship, no request — this is
    -- what stops a stranger cold-adding an arbitrary user id as "family".
    IF NOT are_users_friends(v_caller, p_counterpart) THEN
        RETURN jsonb_build_object('error', 'not_friends', 'message', 'You can only add friends as family.');
    END IF;

    IF p_role = 'parent' THEN
        v_parent := v_caller;
        v_member := p_counterpart;
    ELSE
        v_parent := p_counterpart;
        v_member := v_caller;
    END IF;

    IF EXISTS (
        SELECT 1 FROM family_links
         WHERE status = 'active'
           AND ((parent_id = v_parent AND member_id = v_member)
             OR (parent_id = v_member AND member_id = v_parent))
    ) THEN
        RETURN jsonb_build_object('error', 'already_linked', 'message', 'You are already connected.');
    END IF;

    IF EXISTS (
        SELECT 1 FROM family_links
         WHERE status = 'pending'
           AND ((parent_id = v_parent AND member_id = v_member)
             OR (parent_id = v_member AND member_id = v_parent))
    ) THEN
        RETURN jsonb_build_object('error', 'already_pending', 'message', 'There is already a pending request between you.');
    END IF;

    -- Same cap + serialization as join_family. Soft here (the pair could race
    -- other joins while pending) — respond_family_link re-checks on accept.
    PERFORM 1 FROM profiles WHERE id = v_parent FOR UPDATE;

    SELECT count(*) INTO v_count
      FROM family_links
     WHERE parent_id = v_parent AND status = 'active';

    IF v_count >= 2 THEN
        RETURN jsonb_build_object('error', 'member_limit', 'message', 'That family already has 2 members linked.');
    END IF;

    -- Monitoring seed: consent can only come from the member, and a member
    -- offering it implies the request marker too.
    IF p_role = 'member' AND p_consent_monitoring THEN
        v_req_at  := now();
        v_cons_at := now();
    ELSIF p_role = 'parent' AND p_request_monitoring THEN
        v_req_at  := now();
        v_cons_at := NULL;
    END IF;

    -- Reviving a removed row starts from a clean slate, same as join_family.
    INSERT INTO family_links (parent_id, member_id, status, relationship, requested_by,
                              monitoring_requested_at, monitoring_consented_at, monitoring_declined_at)
    VALUES (v_parent, v_member, 'pending', p_relationship, v_caller, v_req_at, v_cons_at, NULL)
    ON CONFLICT (parent_id, member_id)
    DO UPDATE SET status                  = 'pending',
                  relationship            = EXCLUDED.relationship,
                  requested_by            = EXCLUDED.requested_by,
                  created_at              = now(),
                  monitoring_requested_at = EXCLUDED.monitoring_requested_at,
                  monitoring_consented_at = EXCLUDED.monitoring_consented_at,
                  monitoring_declined_at  = NULL
    RETURNING id INTO v_link_id;

    RETURN jsonb_build_object('success', true, 'link_id', v_link_id);
END;
$function$;

-- respond_family_link
CREATE OR REPLACE FUNCTION public.respond_family_link(p_link_id uuid, p_accept boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_link   RECORD;
    v_count  INT;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    SELECT * INTO v_link
      FROM family_links
     WHERE id = p_link_id
     FOR UPDATE;

    IF NOT FOUND OR v_link.status <> 'pending' THEN
        RETURN jsonb_build_object('error', 'invalid_request', 'message', 'That request is no longer open.');
    END IF;

    IF v_caller <> v_link.parent_id AND v_caller <> v_link.member_id THEN
        RETURN jsonb_build_object('error', 'not_participant', 'message', 'Not your request.');
    END IF;

    IF NOT p_accept THEN
        -- Decline (counterpart) or cancel (requester) — the pending row
        -- disappears and the pair_uniq slot frees up.
        DELETE FROM family_links WHERE id = v_link.id;
        RETURN jsonb_build_object('success', true, 'declined', true);
    END IF;

    -- Only the counterpart can turn a request into a live link.
    IF v_link.requested_by IS NOT NULL AND v_caller = v_link.requested_by THEN
        RETURN jsonb_build_object('error', 'own_request', 'message', 'Waiting for them to accept.');
    END IF;

    -- Authoritative cap check, same lock discipline as join_family.
    PERFORM 1 FROM profiles WHERE id = v_link.parent_id FOR UPDATE;

    SELECT count(*) INTO v_count
      FROM family_links
     WHERE parent_id = v_link.parent_id AND status = 'active';

    IF v_count >= 2 THEN
        RETURN jsonb_build_object('error', 'member_limit', 'message', 'That family already has 2 members linked.');
    END IF;

    UPDATE family_links
       SET status = 'active'
     WHERE id = v_link.id;

    RETURN jsonb_build_object(
        'success',   true,
        'link_id',   v_link.id,
        'parent_id', v_link.parent_id,
        'member_id', v_link.member_id,
        'monitoring_active', v_link.monitoring_consented_at IS NOT NULL
    );
END;
$function$;

-- request_family_money
CREATE OR REPLACE FUNCTION public.request_family_money(p_link_id uuid, p_amount numeric, p_currency text, p_destination text, p_goal_id uuid, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller   UUID := auth.uid();
    v_link     RECORD;
    v_dest     TEXT := lower(trim(COALESCE(p_destination, 'wallet')));
    v_currency TEXT;
    v_goal     RECORD;
    v_chore_id UUID;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    SELECT * INTO v_link FROM family_links WHERE id = p_link_id;
    IF NOT FOUND OR v_link.status <> 'active' OR v_link.member_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized', 'message', 'You cannot ask this family for money.');
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_amount', 'message', 'Amount must be greater than zero.');
    END IF;

    IF v_dest NOT IN ('wallet', 'goal') THEN
        RETURN jsonb_build_object('error', 'invalid_destination', 'message', 'Destination must be wallet or goal.');
    END IF;

    SELECT COALESCE(NULLIF(upper(trim(COALESCE(p_currency, ''))), ''),
                    NULLIF(TRIM(currency_code), ''),
                    'GBP')
      INTO v_currency
      FROM profiles
     WHERE id = v_caller;
    v_currency := COALESCE(NULLIF(v_currency, ''), 'GBP');

    IF v_dest = 'goal' THEN
        IF p_goal_id IS NULL THEN
            RETURN jsonb_build_object('error', 'invalid_goal', 'message', 'Pick one of your goals.');
        END IF;

        SELECT * INTO v_goal
          FROM goals
         WHERE id = p_goal_id AND user_id = v_caller;

        IF NOT FOUND THEN
            RETURN jsonb_build_object('error', 'invalid_goal', 'message', 'That goal is not yours.');
        END IF;

        v_currency := COALESCE(NULLIF(TRIM(v_goal.currency_code), ''), v_currency);
    END IF;

    INSERT INTO family_chores (
        link_id, created_by, assignee_id, kind,
        title, note, reward_amount, reward_currency,
        destination, goal_id, status
    )
    VALUES (
        p_link_id, v_caller, v_caller, 'request',
        'Money request', NULLIF(TRIM(COALESCE(p_note, '')), ''), p_amount, v_currency,
        v_dest, CASE WHEN v_dest = 'goal' THEN p_goal_id ELSE NULL END, 'open'
    )
    RETURNING id INTO v_chore_id;

    RETURN jsonb_build_object('success', true, 'chore_id', v_chore_id);
END;
$function$;

-- send_family_money
CREATE OR REPLACE FUNCTION public.send_family_money(p_link_id uuid, p_amount numeric, p_currency text, p_destination text, p_goal_id uuid, p_note text, p_source_amount numeric DEFAULT NULL::numeric, p_source_currency text DEFAULT NULL::text, p_exchange_rate numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller   UUID := auth.uid();
    v_link     RECORD;
    v_goal     RECORD;
    v_dest     TEXT := lower(trim(COALESCE(p_destination, 'wallet')));
    v_goal_id  UUID := NULL;
    v_currency TEXT;
    v_src_amt  NUMERIC;
    v_src_cur  TEXT;
    v_rate     NUMERIC;
    v_parent_cur TEXT;
    v_chore_id UUID;
    v_title    CONSTANT TEXT := 'Gift';
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    SELECT * INTO v_link FROM family_links WHERE id = p_link_id;
    IF NOT FOUND OR v_link.status <> 'active' OR v_link.parent_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized', 'message', 'You cannot send money to this family.');
    END IF;

    IF NOT _family_parent_is_pro(v_caller) THEN
        RETURN jsonb_build_object('error', 'pro_required', 'message', 'Family Chores is a Pro feature.');
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_amount', 'message', 'Amount must be greater than zero.');
    END IF;

    IF v_dest NOT IN ('wallet', 'goal') THEN
        RETURN jsonb_build_object('error', 'invalid_destination', 'message', 'Destination must be wallet or goal.');
    END IF;

    SELECT COALESCE(NULLIF(upper(trim(COALESCE(p_currency, ''))), ''),
                    NULLIF(TRIM(currency_code), ''),
                    'GBP')
      INTO v_currency
      FROM profiles
     WHERE id = v_caller;
    v_currency := COALESCE(NULLIF(v_currency, ''), 'GBP');

    IF v_dest = 'goal' THEN
        IF p_goal_id IS NULL THEN
            RETURN jsonb_build_object('error', 'invalid_goal', 'message', 'Pick a goal to send this to.');
        END IF;

        SELECT * INTO v_goal
          FROM goals
         WHERE id = p_goal_id AND user_id = v_link.member_id;

        IF NOT FOUND THEN
            RETURN jsonb_build_object('error', 'invalid_goal', 'message', 'That goal does not belong to this family member.');
        END IF;

        v_goal_id  := p_goal_id;
        v_currency := COALESCE(NULLIF(TRIM(v_goal.currency_code), ''), v_currency);
    END IF;
    v_currency := upper(v_currency);

    SELECT NULLIF(upper(TRIM(COALESCE(currency_code, ''))), '')
      INTO v_parent_cur
      FROM profiles
     WHERE id = v_link.parent_id;
    v_parent_cur := COALESCE(v_parent_cur, 'GBP');

    IF p_exchange_rate IS NULL AND v_currency <> v_parent_cur THEN
        RETURN jsonb_build_object(
            'error',           'fx_required',
            'message',         'This gift is in a different currency. Retry with an exchange rate.',
            'reward_currency', v_currency,
            'parent_currency', v_parent_cur
        );
    END IF;

    v_src_amt := COALESCE(p_source_amount, p_amount);
    v_rate    := COALESCE(p_exchange_rate, 1);
    v_src_cur := COALESCE(NULLIF(upper(trim(COALESCE(p_source_currency, ''))), ''), v_currency);

    IF v_src_amt IS NULL OR v_src_amt <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_source_amount', 'message', 'Source amount must be greater than zero.');
    END IF;

    IF v_rate IS NULL OR v_rate <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_exchange_rate', 'message', 'Exchange rate must be greater than zero.');
    END IF;

    INSERT INTO family_chores (
        link_id, created_by, assignee_id, kind,
        title, note, reward_amount, reward_currency,
        destination, goal_id, status, decided_at
    )
    VALUES (
        p_link_id, v_caller, v_link.member_id, 'gift',
        v_title, NULLIF(TRIM(COALESCE(p_note, '')), ''), p_amount, v_currency,
        v_dest, v_goal_id, 'approved', now()
    )
    RETURNING id INTO v_chore_id;

    PERFORM _family_move_money(
        v_link.parent_id,
        v_link.member_id,
        p_amount,
        v_currency,
        v_dest,
        v_goal_id,
        v_src_amt,
        v_src_cur,
        v_rate,
        v_title
    );

    RETURN jsonb_build_object(
        'success',     true,
        'chore_id',    v_chore_id,
        'destination', v_dest,
        'amount',      p_amount,
        'currency',    v_currency
    );
END;
$function$;

-- request_family_monitoring
CREATE OR REPLACE FUNCTION public.request_family_monitoring(p_link_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_link   public.family_links%ROWTYPE;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    SELECT * INTO v_link FROM public.family_links WHERE id = p_link_id FOR UPDATE;
    IF NOT FOUND OR v_link.status <> 'active' THEN
        RETURN jsonb_build_object('error', 'link_not_found');
    END IF;
    IF v_link.parent_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized');
    END IF;
    IF v_link.monitoring_consented_at IS NOT NULL THEN
        RETURN jsonb_build_object('error', 'already_active');
    END IF;
    IF NOT public._family_parent_is_pro(v_caller) THEN
        RETURN jsonb_build_object('error', 'pro_required',
                                  'message', 'Family monitoring needs Stash Pro.');
    END IF;
    -- Anti-pestering cooldown: after a decline (or a member-initiated stop),
    -- the parent cannot re-ask for 72h. Tunable; the member always keeps the
    -- final say regardless.
    IF v_link.monitoring_declined_at IS NOT NULL
       AND v_link.monitoring_declined_at > now() - interval '72 hours' THEN
        RETURN jsonb_build_object('error', 'declined_recently');
    END IF;

    -- Idempotent: re-requesting just refreshes the timestamp.
    UPDATE public.family_links
       SET monitoring_requested_at = now()
     WHERE id = p_link_id;

    RETURN jsonb_build_object('success', true);
END;
$function$;

-- respond_family_monitoring
CREATE OR REPLACE FUNCTION public.respond_family_monitoring(p_link_id uuid, p_accept boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_link   public.family_links%ROWTYPE;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;
    IF p_accept IS NULL THEN
        RETURN jsonb_build_object('error', 'invalid_response');
    END IF;

    SELECT * INTO v_link FROM public.family_links WHERE id = p_link_id FOR UPDATE;
    IF NOT FOUND OR v_link.status <> 'active' THEN
        RETURN jsonb_build_object('error', 'link_not_found');
    END IF;
    IF v_link.member_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized');
    END IF;
    IF v_link.monitoring_requested_at IS NULL THEN
        RETURN jsonb_build_object('error', 'no_pending_request');
    END IF;
    IF v_link.monitoring_consented_at IS NOT NULL THEN
        RETURN jsonb_build_object('error', 'already_active');
    END IF;

    IF p_accept THEN
        UPDATE public.family_links
           SET monitoring_consented_at = now(),
               monitoring_declined_at  = NULL
         WHERE id = p_link_id;
    ELSE
        UPDATE public.family_links
           SET monitoring_requested_at = NULL,
               monitoring_declined_at  = now()
         WHERE id = p_link_id;
    END IF;

    RETURN jsonb_build_object('success', true, 'accepted', p_accept);
END;
$function$;

-- set_family_chore_task
CREATE OR REPLACE FUNCTION public.set_family_chore_task(p_chore_id uuid, p_title text, p_note text, p_reward_amount numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller   UUID := auth.uid();
    v_chore    RECORD;
    v_link     RECORD;
    v_goal     RECORD;
    v_title    TEXT := TRIM(COALESCE(p_title, ''));
    v_dest     TEXT;
    v_goal_id  UUID;
    v_currency TEXT;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    SELECT * INTO v_chore FROM family_chores WHERE id = p_chore_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'not_found', 'message', 'That request no longer exists.');
    END IF;

    SELECT * INTO v_link FROM family_links WHERE id = v_chore.link_id;
    IF NOT FOUND OR v_link.status <> 'active' OR v_link.parent_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized', 'message', 'Only the parent can do this.');
    END IF;

    IF NOT _family_parent_is_pro(v_caller) THEN
        RETURN jsonb_build_object('error', 'pro_required', 'message', 'Family Chores is a Pro feature.');
    END IF;

    IF v_chore.kind <> 'request' OR v_chore.status <> 'open' THEN
        RETURN jsonb_build_object('error', 'invalid_state', 'message', 'This request can no longer be changed.');
    END IF;

    IF v_title = '' OR char_length(v_title) > 200 THEN
        RETURN jsonb_build_object('error', 'invalid_title', 'message', 'Give the chore a name (1–200 characters).');
    END IF;

    IF p_reward_amount IS NULL OR p_reward_amount <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_amount', 'message', 'Reward must be greater than zero.');
    END IF;

    SELECT COALESCE(NULLIF(TRIM(currency_code), ''), 'GBP')
      INTO v_currency
      FROM profiles
     WHERE id = v_caller;
    v_currency := upper(COALESCE(NULLIF(v_currency, ''), 'GBP'));

    v_dest    := v_chore.destination;
    v_goal_id := v_chore.goal_id;

    IF v_dest = 'goal' AND v_goal_id IS NOT NULL THEN
        SELECT * INTO v_goal
          FROM goals
         WHERE id = v_goal_id AND user_id = v_chore.assignee_id;

        IF FOUND THEN
            v_currency := upper(COALESCE(NULLIF(TRIM(v_goal.currency_code), ''), v_currency));
        ELSE
            v_dest    := 'wallet';
            v_goal_id := NULL;
        END IF;
    ELSIF v_dest = 'goal' THEN
        v_dest := 'wallet';
    END IF;

    UPDATE family_chores
       SET kind            = 'chore',
           title           = v_title,
           note            = NULLIF(TRIM(COALESCE(p_note, '')), ''),
           reward_amount   = p_reward_amount,
           reward_currency = v_currency,
           destination     = v_dest,
           goal_id         = v_goal_id
     WHERE id = p_chore_id;

    RETURN jsonb_build_object(
        'success',     true,
        'chore_id',    p_chore_id,
        'destination', v_dest,
        'currency',    v_currency
    );
END;
$function$;

-- set_family_spending_limit
CREATE OR REPLACE FUNCTION public.set_family_spending_limit(p_link_id uuid, p_category text, p_period text, p_amount numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller   UUID := auth.uid();
    v_link     public.family_links%ROWTYPE;
    v_category TEXT := NULLIF(TRIM(COALESCE(p_category, '')), '');
    v_currency TEXT;
    v_id       UUID;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    SELECT * INTO v_link FROM public.family_links WHERE id = p_link_id FOR UPDATE;
    IF NOT FOUND OR v_link.status <> 'active' THEN
        RETURN jsonb_build_object('error', 'link_not_found');
    END IF;
    IF v_link.parent_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized');
    END IF;
    IF v_link.monitoring_consented_at IS NULL THEN
        RETURN jsonb_build_object('error', 'not_consented');
    END IF;
    IF NOT public._family_parent_is_pro(v_caller) THEN
        RETURN jsonb_build_object('error', 'pro_required',
                                  'message', 'Family monitoring needs Stash Pro.');
    END IF;
    IF p_period IS NULL OR p_period NOT IN ('weekly', 'monthly') THEN
        RETURN jsonb_build_object('error', 'invalid_period');
    END IF;
    IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 1000000 THEN
        RETURN jsonb_build_object('error', 'invalid_amount');
    END IF;
    IF v_category IS NOT NULL AND char_length(v_category) > 60 THEN
        RETURN jsonb_build_object('error', 'invalid_category');
    END IF;

    -- Limits live in the MEMBER's home currency — that is the currency their
    -- transaction amounts are denominated in (transactions carry no currency
    -- column), so comparisons need no FX.
    SELECT COALESCE(currency_code, 'GBP') INTO v_currency
      FROM public.profiles WHERE id = v_link.member_id;
    v_currency := COALESCE(v_currency, 'GBP');

    INSERT INTO public.family_spending_limits
        (link_id, category, period, limit_amount, currency_code, created_by)
    VALUES
        (p_link_id, v_category, p_period, ROUND(p_amount, 2), v_currency, v_caller)
    ON CONFLICT (link_id, COALESCE(category, '__overall__'))
    DO UPDATE SET period        = EXCLUDED.period,
                  limit_amount  = EXCLUDED.limit_amount,
                  currency_code = EXCLUDED.currency_code,
                  updated_at    = now()
    RETURNING id INTO v_id;

    -- New configuration ⇒ fresh alert state (a raised limit may re-cross 80%
    -- later and should alert again; a changed period changes the window).
    DELETE FROM public.family_limit_alerts WHERE limit_id = v_id;

    RETURN jsonb_build_object('success', true, 'limit_id', v_id);
END;
$function$;

-- stop_family_monitoring
CREATE OR REPLACE FUNCTION public.stop_family_monitoring(p_link_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_link   public.family_links%ROWTYPE;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    SELECT * INTO v_link FROM public.family_links WHERE id = p_link_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'link_not_found');
    END IF;
    IF v_caller NOT IN (v_link.parent_id, v_link.member_id) THEN
        RETURN jsonb_build_object('error', 'not_authorized');
    END IF;
    IF v_link.monitoring_requested_at IS NULL AND v_link.monitoring_consented_at IS NULL THEN
        RETURN jsonb_build_object('error', 'not_active');
    END IF;

    -- A member-initiated stop is a revocation — stamp the decline cooldown so
    -- the parent can't fire a re-request the same minute. A parent-initiated
    -- stop leaves it untouched.
    UPDATE public.family_links
       SET monitoring_requested_at = NULL,
           monitoring_consented_at = NULL,
           monitoring_declined_at  = CASE WHEN v_caller = v_link.member_id
                                          THEN now()
                                          ELSE monitoring_declined_at END
     WHERE id = p_link_id;

    -- Limits make no sense without monitoring; alerts cascade with them.
    DELETE FROM public.family_spending_limits WHERE link_id = p_link_id;

    RETURN jsonb_build_object('success', true);
END;
$function$;

-- submit_family_chore_proof
CREATE OR REPLACE FUNCTION public.submit_family_chore_proof(p_chore_id uuid, p_proof_path text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_chore  RECORD;
    v_path   TEXT := TRIM(COALESCE(p_proof_path, ''));
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    SELECT * INTO v_chore FROM family_chores WHERE id = p_chore_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'not_found', 'message', 'That chore no longer exists.');
    END IF;

    IF v_chore.assignee_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized', 'message', 'This chore is not yours.');
    END IF;

    IF v_chore.kind <> 'chore' OR v_chore.status NOT IN ('open', 'submitted') THEN
        RETURN jsonb_build_object('error', 'invalid_state', 'message', 'This chore is not waiting for proof.');
    END IF;

    IF v_path = '' THEN
        RETURN jsonb_build_object('error', 'invalid_proof', 'message', 'Upload a photo first.');
    END IF;

    IF v_path NOT LIKE p_chore_id::text || '/%' THEN
        RETURN jsonb_build_object('error', 'invalid_proof', 'message', 'That photo does not belong to this chore.');
    END IF;

    UPDATE family_chores
       SET proof_path         = v_path,
           proof_submitted_at = now(),
           status             = 'submitted'
     WHERE id = p_chore_id;

    RETURN jsonb_build_object('success', true, 'chore_id', p_chore_id);
END;
$function$;

-- search_users_by_prefix
CREATE OR REPLACE FUNCTION public.search_users_by_prefix(p_prefix text, p_limit integer DEFAULT 8)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_clean TEXT := trim(coalesce(p_prefix, ''));
    v_limit INT := LEAST(GREATEST(coalesce(p_limit, 8), 1), 20);
    v_results JSONB;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('results', '[]'::jsonb);
    END IF;

    IF length(v_clean) < 1 THEN
        RETURN jsonb_build_object('results', '[]'::jsonb);
    END IF;

    v_clean := substring(v_clean, 1, 30);

    v_clean := replace(replace(v_clean, '\', '\\'), '%', '\%');
    v_clean := replace(v_clean, '_', '\_');

    WITH matches AS (
        SELECT p.id, p.username, p.nickname, p.full_name, p.avatar_url, p.is_pro, p.is_verified
          FROM profiles p
         WHERE p.username IS NOT NULL
           AND p.id <> v_caller
           AND (
                 p.username LIKE (v_clean || '%')::citext ESCAPE '\'
              OR (p.nickname IS NOT NULL AND p.nickname ILIKE (v_clean || '%') ESCAPE '\')
               )
         ORDER BY (p.username LIKE (v_clean || '%')::citext ESCAPE '\') DESC,
                  p.username::text ASC
         LIMIT v_limit
    ),
    enriched AS (
        SELECT
            m.id,
            m.username,
            m.nickname,
            m.full_name,
            m.avatar_url,
            m.is_pro,
            m.is_verified,
            fr.id AS request_id,
            fr.status AS request_status,
            (fr.sender_id = v_caller) AS is_outgoing
          FROM matches m
          LEFT JOIN LATERAL (
              SELECT id, status, sender_id
                FROM friend_requests
               WHERE (sender_id = v_caller AND recipient_id = m.id)
                  OR (sender_id = m.id AND recipient_id = v_caller)
               ORDER BY updated_at DESC
               LIMIT 1
          ) fr ON true
    )
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'user_id', id,
            'username', username,
            'nickname', nickname,
            'full_name', full_name,
            'avatar_url', avatar_url,
            'is_pro', COALESCE(is_pro, false),
            'is_verified', COALESCE(is_verified, false),
            'relationship', CASE
                WHEN request_status IS NULL THEN 'none'
                WHEN request_status = 'accepted' THEN 'friends'
                WHEN request_status = 'pending' AND is_outgoing THEN 'pending_sent'
                WHEN request_status = 'pending' AND NOT is_outgoing THEN 'pending_received'
                ELSE 'none'
            END,
            'request_id', request_id
        )
        ORDER BY username::text ASC
    ), '[]'::jsonb)
      INTO v_results
      FROM enriched;

    RETURN jsonb_build_object('results', v_results);
END;
$function$;

-- find_user_by_username
CREATE OR REPLACE FUNCTION public.find_user_by_username(p_username text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller UUID := auth.uid();
    v_clean TEXT := trim(coalesce(p_username, ''));
    v_user RECORD;
    v_request_status TEXT;
    v_request_id UUID;
    v_is_outgoing BOOLEAN;
BEGIN
    IF v_caller IS NULL THEN RETURN jsonb_build_object('found', false, 'reason', 'unauthenticated'); END IF;
    IF NOT public.username_matches_format(v_clean) THEN RETURN jsonb_build_object('found', false, 'reason', 'invalid'); END IF;
    SELECT id, username, full_name, is_pro, is_verified INTO v_user FROM profiles WHERE username = v_clean::citext LIMIT 1;
    IF v_user.id IS NULL THEN RETURN jsonb_build_object('found', false, 'reason', 'not_found'); END IF;
    IF v_user.id = v_caller THEN RETURN jsonb_build_object('found', false, 'reason', 'self'); END IF;
    SELECT id, status, sender_id = v_caller INTO v_request_id, v_request_status, v_is_outgoing
      FROM friend_requests
     WHERE (sender_id = v_caller AND recipient_id = v_user.id) OR (sender_id = v_user.id AND recipient_id = v_caller)
     ORDER BY updated_at DESC LIMIT 1;
    RETURN jsonb_build_object('found', true,
        'user', jsonb_build_object(
            'id', v_user.id,
            'username', v_user.username,
            'full_name', v_user.full_name,
            'is_pro', COALESCE(v_user.is_pro, false),
            'is_verified', COALESCE(v_user.is_verified, false)
        ),
        'relationship', CASE
            WHEN v_request_status IS NULL THEN 'none'
            WHEN v_request_status = 'accepted' THEN 'friends'
            WHEN v_request_status = 'pending' AND v_is_outgoing THEN 'pending_sent'
            WHEN v_request_status = 'pending' AND NOT v_is_outgoing THEN 'pending_received'
            WHEN v_request_status = 'rejected' AND v_is_outgoing THEN 'rejected_sent'
            ELSE 'none' END,
        'request_id', v_request_id);
END;
$function$;

-- get_member_profiles
CREATE OR REPLACE FUNCTION public.get_member_profiles(p_user_ids uuid[])
 RETURNS TABLE(id uuid, nickname text, username text, avatar_url text, is_pro boolean, is_verified boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
    IF p_user_ids IS NULL OR cardinality(p_user_ids) = 0 THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT
        p.id,
        p.nickname::text,
        p.username::text,
        p.avatar_url::text,
        COALESCE(p.is_pro, false)      AS is_pro,
        COALESCE(p.is_verified, false) AS is_verified
    FROM profiles p
    WHERE p.id = ANY(p_user_ids);
END;
$function$;

-- is_member_of_goal
CREATE OR REPLACE FUNCTION public.is_member_of_goal(p_goal_id uuid, p_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    SELECT EXISTS (
        SELECT 1 FROM goals
        WHERE id = p_goal_id
          AND (
              user_id = p_user_id
              OR id IN (SELECT goal_id FROM goal_contributors WHERE user_id = p_user_id)
          )
    );
$function$;

-- transfer_to_pot
CREATE OR REPLACE FUNCTION public.transfer_to_pot(p_user_id uuid, p_pot_id uuid, p_amount numeric, OUT new_wallet_balance numeric, OUT new_pot_amount numeric)
 RETURNS record
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_current_balance numeric;
    v_rows            int;
BEGIN
    IF NOT ((coalesce(auth.role(),'') = 'service_role' OR (session_user IN ('postgres','supabase_admin') AND current_setting('role',true) IN ('none','postgres','supabase_admin')))
            OR coalesce((SELECT auth.uid()) = p_user_id,false)) THEN
        RAISE EXCEPTION 'Not authorized';
    END IF;

    SELECT manual_wallet_balance
    INTO   v_current_balance
    FROM   profiles
    WHERE  id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'User profile not found';
    END IF;

    IF v_current_balance < p_amount THEN
        RAISE EXCEPTION 'Insufficient funds';
    END IF;

    UPDATE profiles
    SET
        manual_wallet_balance = manual_wallet_balance - p_amount,
        wallet_balance        = wallet_balance        - p_amount
    WHERE  id = p_user_id
    RETURNING manual_wallet_balance INTO new_wallet_balance;

    UPDATE pots
    SET    amount_locked = amount_locked + p_amount
    WHERE  id = p_pot_id
      AND  user_id = p_user_id
    RETURNING amount_locked INTO new_pot_amount;

    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
        RAISE EXCEPTION 'Pot not found or access denied';
    END IF;
END;
$function$;

commit;
