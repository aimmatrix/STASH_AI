-- Family friend-requests: add a friend as family directly, no invite code.
--
-- STATUS: APPLIED TO PROD 2026-08-17 (recorded version 20260817004756 — this
-- file is named for the version the remote history recorded, not the version
-- it was authored under, so `supabase db push` sees it as already applied).
-- Verified live: both columns present, status CHECK now allows 'pending',
-- both functions SECURITY DEFINER + search_path=public, authenticated CAN
-- execute / anon CANNOT (advisor sweep shows neither function in the
-- anon_security_definer_function_executable set).
--
-- A friend picks "Add as family" on a friend row, chooses who the person is to
-- them (relationship label) and whether limits/monitoring is on the table, and
-- the counterpart accepts or declines from the Family hub. The pair must
-- already be friends (are_users_friends) — friendship is the trust boundary
-- that replaces knowing the invite code.
--
-- Schema: family_links grows a THIRD status ('pending'), a relationship label,
-- and requested_by (who initiated — the accept UI needs the direction, and
-- respond_family_link uses it to stop a requester accepting their own
-- request). Every live filter on family_links pins status='active'
-- (fetchFamilyLinks, FamilyHubCard, the monitoring cron, the summary RPC), so
-- pending rows are invisible to all existing surfaces by construction.
--
-- Monitoring seeding: a MEMBER-initiated request may carry the member's own
-- consent ("they can set spending limits for me") — requested+consented both
-- stamped, so monitoring is live the moment the parent accepts. A
-- PARENT-initiated request may carry a monitoring REQUEST only — consent stays
-- with the member, exactly like request_family_monitoring, and the existing
-- consent UI takes over once the link goes active.
--
-- Decline DELETES the pending row: nothing hangs off a pending link, and a
-- lingering 'declined' status would block the pair_uniq slot and complicate
-- every revive path for no benefit. (join_family's ON CONFLICT revive of
-- 'removed' rows is untouched.)
--
-- DEPLOY ORDER: this migration BEFORE the notify-chore redeploy (the function
-- selects the new requested_by column on the link-event path).
--
-- Live-def provenance: join_family / remove_family_link pulled from prod
-- 2026-08-17; conventions copied from join_family (jsonb {error,message},
-- SECURITY DEFINER + search_path, 2-member cap with profiles row lock,
-- revive-clears-monitoring). Neither function is modified here.

-- ── 1. Schema ────────────────────────────────────────────────────────────────

ALTER TABLE public.family_links
    DROP CONSTRAINT family_links_status_check;
ALTER TABLE public.family_links
    ADD CONSTRAINT family_links_status_check
    CHECK (status = ANY (ARRAY['active'::text, 'removed'::text, 'pending'::text]));

ALTER TABLE public.family_links
    ADD COLUMN IF NOT EXISTS relationship text
        CHECK (relationship IS NULL OR relationship IN
            ('parent', 'guardian', 'grandparent', 'child', 'sibling', 'partner', 'other')),
    ADD COLUMN IF NOT EXISTS requested_by uuid REFERENCES auth.users(id) ON DELETE CASCADE;

COMMENT ON COLUMN public.family_links.relationship IS
    'Who the counterpart is to the requester (label only — parent_id/member_id stay the money-role truth).';
COMMENT ON COLUMN public.family_links.requested_by IS
    'Initiator of a friend→family request. NULL for invite-code links.';

-- New client-readable columns ride the existing SELECT policy
-- (family_links_select_participants); there are no client INSERT/UPDATE
-- policies to extend — writes only happen through the DEFINER functions.

-- ── 2. request_family_link ──────────────────────────────────────────────────
-- p_role is the CALLER's role, matching create_family_invite's p_role.

CREATE OR REPLACE FUNCTION public.request_family_link(
    p_counterpart uuid,
    p_role text,
    p_relationship text DEFAULT NULL,
    p_request_monitoring boolean DEFAULT false,
    p_consent_monitoring boolean DEFAULT false
)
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

    -- Monitoring seed (see header): consent can only come from the member,
    -- and a member offering it implies the request marker too, so the
    -- requested+consented pair reads as active monitoring the moment the
    -- link itself activates.
    IF p_role = 'member' AND p_consent_monitoring THEN
        v_req_at  := now();
        v_cons_at := now();
    ELSIF p_role = 'parent' AND p_request_monitoring THEN
        v_req_at  := now();
        v_cons_at := NULL;
    END IF;

    -- Reviving a removed row starts from a clean slate, same as join_family:
    -- monitoring state and relationship from a previous incarnation of the
    -- link never carry over.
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

-- ── 3. respond_family_link ──────────────────────────────────────────────────
-- Counterpart accepts/declines; the requester may also call with
-- p_accept=false to cancel their own request. Decline/cancel DELETES the row.

CREATE OR REPLACE FUNCTION public.respond_family_link(
    p_link_id uuid,
    p_accept boolean
)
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
        -- Decline (counterpart) or cancel (requester) — either way the pending
        -- row disappears and the pair_uniq slot frees up.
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

-- ── 4. Grants ───────────────────────────────────────────────────────────────
-- anon inherits PUBLIC execute unless revoked (env gotcha) — revoke from both,
-- grant back to authenticated only.

REVOKE ALL ON FUNCTION public.request_family_link(uuid, text, text, boolean, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_family_link(uuid, text, text, boolean, boolean) TO authenticated;

REVOKE ALL ON FUNCTION public.respond_family_link(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_family_link(uuid, boolean) TO authenticated;
