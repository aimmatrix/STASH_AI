-- ============================================================================
-- Goal invites — friend-to-friend invites for shared goals
-- ============================================================================
-- Parallel to friend_requests in shape: directional row from sender to
-- recipient with a status. Status:
--   pending  → sent, recipient hasn't acted
--   accepted → recipient joined (a goal_contributors row is also created)
--   declined → recipient rejected
--   cancelled→ sender withdrew the invite before recipient acted
--
-- Both parties can read their rows (read-own RLS); all writes go through
-- SECURITY DEFINER RPCs so the friend-only invariant lives in one place.
-- ============================================================================

CREATE TABLE IF NOT EXISTS goal_invites (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    goal_id     UUID NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    sender_id   UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    recipient_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    status      TEXT NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
    seen_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT goal_invites_no_self CHECK (sender_id <> recipient_id)
);

-- One active row per (goal, recipient) pair so a single user can't be spammed
-- with duplicate invites for the same goal.
CREATE UNIQUE INDEX IF NOT EXISTS goal_invites_goal_recipient_unique
    ON goal_invites (goal_id, recipient_id);

CREATE INDEX IF NOT EXISTS goal_invites_recipient_status
    ON goal_invites (recipient_id, status);
CREATE INDEX IF NOT EXISTS goal_invites_sender_status
    ON goal_invites (sender_id, status);

ALTER TABLE goal_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "goal_invites_read_own" ON goal_invites;
CREATE POLICY "goal_invites_read_own"
    ON goal_invites FOR SELECT
    USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

-- ============================================================================
-- Helper: are these two users friends?
-- ============================================================================

CREATE OR REPLACE FUNCTION are_users_friends(p_user_a UUID, p_user_b UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM friend_requests
         WHERE status = 'accepted'
           AND ((sender_id = p_user_a AND recipient_id = p_user_b)
             OR (sender_id = p_user_b AND recipient_id = p_user_a))
    );
$$;

GRANT EXECUTE ON FUNCTION are_users_friends(UUID, UUID) TO authenticated;

-- ============================================================================
-- send_goal_invite — caller invites friend to a goal they own/contribute to
-- ============================================================================

CREATE OR REPLACE FUNCTION send_goal_invite(p_goal_id UUID, p_recipient_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_goal RECORD;
    v_is_member BOOLEAN := false;
    v_existing_id UUID;
    v_existing_status TEXT;
    v_invite_id UUID;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated');
    END IF;

    IF p_recipient_id IS NULL OR p_recipient_id = v_caller THEN
        RETURN jsonb_build_object('ok', false, 'code', 'invalid_target');
    END IF;

    -- Goal must exist AND be a shared-eligible goal.
    SELECT id, user_id, is_shared, name
      INTO v_goal
      FROM goals
     WHERE id = p_goal_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'code', 'goal_not_found');
    END IF;

    -- Caller must be a member of the goal (owner OR existing contributor).
    IF v_goal.user_id = v_caller THEN
        v_is_member := true;
    ELSE
        SELECT EXISTS (
            SELECT 1 FROM goal_contributors
             WHERE goal_id = p_goal_id AND user_id = v_caller
        ) INTO v_is_member;
    END IF;

    IF NOT v_is_member THEN
        RETURN jsonb_build_object('ok', false, 'code', 'not_a_member');
    END IF;

    -- Friend requirement: caller and recipient must be accepted friends.
    IF NOT are_users_friends(v_caller, p_recipient_id) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'not_friends');
    END IF;

    -- Already in the goal?
    IF v_goal.user_id = p_recipient_id OR EXISTS (
        SELECT 1 FROM goal_contributors WHERE goal_id = p_goal_id AND user_id = p_recipient_id
    ) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'already_member');
    END IF;

    -- Existing row for this (goal, recipient)?
    SELECT id, status INTO v_existing_id, v_existing_status
      FROM goal_invites
     WHERE goal_id = p_goal_id AND recipient_id = p_recipient_id
     LIMIT 1 FOR UPDATE;

    IF v_existing_status = 'pending' THEN
        RETURN jsonb_build_object('ok', false, 'code', 'already_pending', 'invite_id', v_existing_id);
    END IF;

    IF v_existing_status IN ('declined', 'cancelled') THEN
        -- Reopen
        UPDATE goal_invites
           SET status = 'pending', sender_id = v_caller, seen_at = NULL, updated_at = now()
         WHERE id = v_existing_id;
        RETURN jsonb_build_object('ok', true, 'invite_id', v_existing_id, 'result', 'reopened');
    END IF;

    INSERT INTO goal_invites (goal_id, sender_id, recipient_id, status)
    VALUES (p_goal_id, v_caller, p_recipient_id, 'pending')
    RETURNING id INTO v_invite_id;

    RETURN jsonb_build_object('ok', true, 'invite_id', v_invite_id, 'result', 'sent');
END;
$$;

GRANT EXECUTE ON FUNCTION send_goal_invite(UUID, UUID) TO authenticated;

-- ============================================================================
-- respond_to_goal_invite — recipient accepts or declines
-- ============================================================================
-- On accept: adds the recipient as a goal_contributors row so they show up
-- on the shared-goal detail screen immediately.
-- ============================================================================

CREATE OR REPLACE FUNCTION respond_to_goal_invite(p_invite_id UUID, p_accept BOOLEAN)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_inv RECORD;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated');
    END IF;

    SELECT * INTO v_inv FROM goal_invites WHERE id = p_invite_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'code', 'not_found');
    END IF;
    IF v_inv.recipient_id <> v_caller THEN
        RETURN jsonb_build_object('ok', false, 'code', 'not_recipient');
    END IF;
    IF v_inv.status <> 'pending' THEN
        RETURN jsonb_build_object('ok', false, 'code', 'not_pending');
    END IF;

    UPDATE goal_invites
       SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'declined' END,
           updated_at = now()
     WHERE id = p_invite_id;

    IF p_accept THEN
        -- Add the recipient as a contributor (idempotent).
        INSERT INTO goal_contributors (goal_id, user_id, joined_at)
        VALUES (v_inv.goal_id, v_caller, now())
        ON CONFLICT (goal_id, user_id) DO NOTHING;
        -- Flip goal to shared if it wasn't yet.
        UPDATE goals SET is_shared = true WHERE id = v_inv.goal_id AND is_shared IS DISTINCT FROM true;
    END IF;

    RETURN jsonb_build_object('ok', true, 'result', CASE WHEN p_accept THEN 'accepted' ELSE 'declined' END, 'goal_id', v_inv.goal_id);
END;
$$;

GRANT EXECUTE ON FUNCTION respond_to_goal_invite(UUID, BOOLEAN) TO authenticated;

-- ============================================================================
-- cancel_goal_invite — sender withdraws a pending invite
-- ============================================================================

CREATE OR REPLACE FUNCTION cancel_goal_invite(p_invite_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_inv RECORD;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated');
    END IF;
    SELECT * INTO v_inv FROM goal_invites WHERE id = p_invite_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'code', 'not_found');
    END IF;
    IF v_inv.sender_id <> v_caller THEN
        RETURN jsonb_build_object('ok', false, 'code', 'not_sender');
    END IF;
    IF v_inv.status <> 'pending' THEN
        RETURN jsonb_build_object('ok', false, 'code', 'not_pending');
    END IF;
    UPDATE goal_invites SET status = 'cancelled', updated_at = now() WHERE id = p_invite_id;
    RETURN jsonb_build_object('ok', true);
END;
$$;

GRANT EXECUTE ON FUNCTION cancel_goal_invite(UUID) TO authenticated;

-- ============================================================================
-- list_goal_invites — pending invites for the caller (incoming + outgoing)
-- ============================================================================

CREATE OR REPLACE FUNCTION list_goal_invites()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_incoming JSONB;
    v_outgoing JSONB;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'unauthenticated');
    END IF;

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'invite_id', gi.id,
        'goal_id', gi.goal_id,
        'goal_name', g.name,
        'goal_target', g.target_amount,
        'goal_currency', COALESCE(g.currency_code, 'GBP'),
        'sender_id', gi.sender_id,
        'sender_username', sender.username,
        'sender_full_name', sender.full_name,
        'created_at', gi.created_at
    ) ORDER BY gi.created_at DESC), '[]'::jsonb)
      INTO v_incoming
      FROM goal_invites gi
      JOIN goals g ON g.id = gi.goal_id
      JOIN profiles sender ON sender.id = gi.sender_id
     WHERE gi.recipient_id = v_caller AND gi.status = 'pending';

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'invite_id', gi.id,
        'goal_id', gi.goal_id,
        'goal_name', g.name,
        'recipient_id', gi.recipient_id,
        'recipient_username', recipient.username,
        'recipient_full_name', recipient.full_name,
        'created_at', gi.created_at
    ) ORDER BY gi.created_at DESC), '[]'::jsonb)
      INTO v_outgoing
      FROM goal_invites gi
      JOIN goals g ON g.id = gi.goal_id
      JOIN profiles recipient ON recipient.id = gi.recipient_id
     WHERE gi.sender_id = v_caller AND gi.status = 'pending';

    RETURN jsonb_build_object('incoming', v_incoming, 'outgoing', v_outgoing);
END;
$$;

GRANT EXECUTE ON FUNCTION list_goal_invites() TO authenticated;
