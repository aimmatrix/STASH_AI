-- ============================================================================
-- Migration: Family Chores
-- ============================================================================
--
-- A parent links with up to TWO family members (teens). The parent creates paid
-- chores; the member submits photo proof; the parent approves (money moves:
-- parent wallet debit → member's goal or member's wallet) or declines with a
-- reason. Members can also *request* money; parents can *gift* directly.
--
-- What this migration adds:
--
--   1. family_invites   — one live 6-char code per (user, role). RPC-only writes.
--   2. family_links     — parent ↔ member edge. Max 2 active members per parent.
--   3. family_chores    — chores / money requests / gifts. RPC-only writes.
--   4. profiles.family_pro_until  — server-only Pro grant marker (mirrors the
--                                   existing referral_pro_until machinery).
--  4b. guard_profile_entitlement_columns() — re-created from the LIVE definition
--                                   with family_pro_until pinned as well.
--   5. trg_protect_family_pro_window — preserves an active family Pro window
--                                   against later entitlement writes.
--   6. Private storage bucket `family-chore-proofs` + member-scoped policies.
--   7. RPCs (all SECURITY DEFINER, jsonb {error, message} returns — no
--      exceptions on user-facing failures, matching house style).
--
-- Design notes that the SQL cannot show:
--
--   • ALL writes to the three tables go through SECURITY DEFINER RPCs. The RLS
--     policies grant SELECT only — there are deliberately no INSERT/UPDATE/
--     DELETE policies, so the two-member cap, the Pro gate and the money path
--     live in exactly one place and cannot be bypassed from the client.
--
--   • The money path (approve / gift) validates EVERY precondition before the
--     first mutation and then runs debit + credit + status flip inside a single
--     function body (= one transaction). The project rule is: never return an
--     {error} after a money row has already changed, because the client will
--     retry and drift the balance.
--
--   • transactions rows are audit/history only — they carry NO currency column
--     in this schema (amount is in the row owner's profile currency). Sign
--     convention: expenses negative, income positive; `type` is REQUIRED
--     because the balance trigger (update_balance_on_transaction) discriminates
--     on it and no-ops without it.
--
--   • profiles.family_pro_until is guarded TWICE. It is NOT column-granted to
--     `authenticated` (profiles UPDATE is column-granted in this project — RLS
--     alone does not gate it), AND section 4b re-creates
--     guard_profile_entitlement_columns() so the column is pinned back to its
--     old value for authenticated/anon writers. The second gate means a future
--     migration that mistakenly GRANTs UPDATE on this column cannot hand a
--     client the ability to self-grant Pro.
--
--   • Section 4b's function body is the LIVE production definition copied
--     verbatim plus one line. Live drifts from the local migration history —
--     re-pull the live definition (not an older migration file) before touching it.
--
-- Safe to re-run: IF NOT EXISTS / CREATE OR REPLACE / DROP POLICY IF EXISTS.
-- ============================================================================


-- ============================================================================
-- 1. family_invites
-- ============================================================================

CREATE TABLE IF NOT EXISTS family_invites (
    id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    inviter_id   UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    inviter_role TEXT        NOT NULL CHECK (inviter_role IN ('parent', 'member')),
    invite_code  TEXT        NOT NULL UNIQUE,
    status       TEXT        NOT NULL DEFAULT 'pending'
                             CHECK (status IN ('pending', 'accepted', 'cancelled')),
    accepted_by  UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at   TIMESTAMPTZ NOT NULL DEFAULT now() + INTERVAL '7 days'
);

COMMENT ON TABLE family_invites IS
    'Family-link invite codes. inviter_role is the role the INVITER holds, so the '
    'joiner takes the opposite side. At most one pending invite per (inviter, role) '
    '— create_family_invite cancels the previous one. Writes are RPC-only.';

CREATE INDEX IF NOT EXISTS idx_family_invites_inviter_status
    ON family_invites (inviter_id, status);

ALTER TABLE family_invites ENABLE ROW LEVEL SECURITY;

-- SELECT: the inviter can see their own codes. Invitees never read this table
-- directly — get_family_invite_preview (SECURITY DEFINER) serves the preview.
DROP POLICY IF EXISTS "family_invites_select_own" ON family_invites;
CREATE POLICY "family_invites_select_own"
    ON family_invites
    FOR SELECT
    TO authenticated
    USING (inviter_id = auth.uid());

-- No INSERT/UPDATE/DELETE policies: writes go through the RPCs below.


-- ============================================================================
-- 2. family_links
-- ============================================================================

CREATE TABLE IF NOT EXISTS family_links (
    id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_id  UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    member_id  UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    status     TEXT        NOT NULL DEFAULT 'active'
                           CHECK (status IN ('active', 'removed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT family_links_no_self  CHECK (parent_id <> member_id),
    CONSTRAINT family_links_pair_uniq UNIQUE (parent_id, member_id)
);

COMMENT ON TABLE family_links IS
    'Parent ↔ member edge. A parent may hold at most 2 rows with status = active '
    '(enforced in create_family_invite / join_family, not by a constraint, because '
    'the cap is a product rule that may change). Removing a link sets status to '
    'removed rather than deleting, so the unique pair can be revived on re-invite '
    'and historical chores keep their FK.';

CREATE INDEX IF NOT EXISTS idx_family_links_parent ON family_links (parent_id);
CREATE INDEX IF NOT EXISTS idx_family_links_member ON family_links (member_id);

ALTER TABLE family_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "family_links_select_participants" ON family_links;
CREATE POLICY "family_links_select_participants"
    ON family_links
    FOR SELECT
    TO authenticated
    USING (auth.uid() IN (parent_id, member_id));

-- No write policies: RPC-only.


-- ============================================================================
-- 3. family_chores
-- ============================================================================

CREATE TABLE IF NOT EXISTS family_chores (
    id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    link_id           UUID        NOT NULL REFERENCES family_links(id) ON DELETE CASCADE,
    created_by        UUID        NOT NULL REFERENCES auth.users(id)   ON DELETE CASCADE,
    assignee_id       UUID        NOT NULL REFERENCES auth.users(id)   ON DELETE CASCADE,
    kind              TEXT        NOT NULL DEFAULT 'chore'
                                  CHECK (kind IN ('chore', 'request', 'gift')),
    title             TEXT        NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
    note              TEXT,
    reward_amount     NUMERIC     CHECK (reward_amount IS NULL OR reward_amount > 0),
    reward_currency   TEXT        NOT NULL,
    destination       TEXT        NOT NULL DEFAULT 'wallet'
                                  CHECK (destination IN ('wallet', 'goal')),
    goal_id           UUID        REFERENCES goals(id) ON DELETE SET NULL,
    status            TEXT        NOT NULL DEFAULT 'open'
                                  CHECK (status IN ('open', 'submitted', 'approved', 'declined', 'cancelled')),
    proof_path        TEXT,
    proof_submitted_at TIMESTAMPTZ,
    decline_reason    TEXT,
    decided_at        TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE family_chores IS
    'One row per chore / money request / gift on a family link. '
    'kind=chore   → parent created it, member submits proof, parent approves. '
    'kind=request → member asked for money; parent approves, declines, or turns '
    '               it into a chore via set_family_chore_task. '
    'kind=gift    → parent sent money directly; inserted already approved. '
    'Writes are RPC-only. goal_id is ON DELETE SET NULL — approve_family_chore '
    'therefore re-resolves the destination and falls back to wallet if the goal '
    'has vanished, rather than failing after the parent has been debited.';

COMMENT ON COLUMN family_chores.reward_currency IS
    'Currency of reward_amount. When destination = goal this is forced to the '
    'target goal''s currency_code so the goal credit needs no conversion.';

COMMENT ON COLUMN family_chores.proof_path IS
    'Object path inside the private family-chore-proofs bucket, namespaced as '
    '<chore_id>/<file>. The first path segment gates storage RLS.';

CREATE INDEX IF NOT EXISTS idx_family_chores_link
    ON family_chores (link_id);
CREATE INDEX IF NOT EXISTS idx_family_chores_assignee_status
    ON family_chores (assignee_id, status);

ALTER TABLE family_chores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "family_chores_select_participants" ON family_chores;
CREATE POLICY "family_chores_select_participants"
    ON family_chores
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM family_links l
             WHERE l.id = family_chores.link_id
               AND auth.uid() IN (l.parent_id, l.member_id)
        )
    );

-- No write policies: RPC-only.

-- updated_at maintenance — reuses the project-wide helper from
-- 20260307020000_fix_rls_gaps_2.sql.
DROP TRIGGER IF EXISTS trg_family_chores_set_updated_at ON family_chores;
CREATE TRIGGER trg_family_chores_set_updated_at
    BEFORE UPDATE ON family_chores
    FOR EACH ROW
    EXECUTE FUNCTION public._set_updated_at();


-- ============================================================================
-- 4. profiles.family_pro_until — server-only Pro grant marker
-- ============================================================================

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS family_pro_until TIMESTAMPTZ;

COMMENT ON COLUMN public.profiles.family_pro_until IS
    'End of an active Family Pro grant. SERVER-ONLY: written by SECURITY DEFINER '
    'RPCs / service_role. Two independent gates: it is NOT column-granted to '
    'authenticated (the primary gate — profiles UPDATE is column-granted in this '
    'project, RLS alone does not stop it), AND guard_profile_entitlement_columns() '
    'pins it back to its old value for authenticated/anon writers.';


-- ============================================================================
-- 4b. guard_profile_entitlement_columns — pin family_pro_until too
--
-- Defence in depth. The column grant is what actually stops a client writing
-- this column today, but the guard is the belt to that braces: if any future
-- migration ever GRANTs UPDATE on profiles.family_pro_until to authenticated,
-- a client could otherwise self-grant Pro (the trigger in section 5 derives
-- is_pro from this column). Pinning it here means that mistake is inert.
--
-- The body below is the LIVE PRODUCTION definition as of 2026-08-06, copied
-- verbatim, with exactly ONE line appended (family_pro_until, after
-- points_pro_until). Local migration files drift from live — do NOT reconstruct
-- this body from an older migration; re-pull the live definition before editing.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.guard_profile_entitlement_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if current_user in ('authenticated', 'anon') then
    new.is_pro                          := old.is_pro;
    new.subscription_status             := old.subscription_status;
    new.subscription_current_period_end := old.subscription_current_period_end;
    new.subscription_tier               := old.subscription_tier;
    new.subscription_expires_at         := old.subscription_expires_at;
    new.solon_free_call_used            := old.solon_free_call_used;
    new.solon_free_call_used_at         := old.solon_free_call_used_at;
    new.referral_pro_until              := old.referral_pro_until;
    new.referred_by                     := old.referred_by;
    new.referral_reward_granted_at      := old.referral_reward_granted_at;
    new.complaint_free_used             := old.complaint_free_used;
    new.complaint_free_used_at          := old.complaint_free_used_at;
    new.points_pro_until                := old.points_pro_until;
    new.family_pro_until                := old.family_pro_until;
  end if;
  return new;
end;
$function$;


-- ============================================================================
-- 5. protect_family_pro_window — preserve the window against later writes
--
-- Mirrors protect_referral_pro_window, WITHOUT its known bug: that one does
--   greatest(coalesce(period_end, family_until), family_until)
-- which promotes a NULL period end (= open-ended lifetime / comped Pro) into a
-- dated one, silently converting an unlimited entitlement into one that expires
-- with the family window. Here a NULL period end is preserved ONLY for a
-- pre-existing GENUINE open-ended Pro.
--
-- Why "genuine" needs three tests, not just old.is_pro: old.is_pro is ALSO true
-- for a member whose Pro comes from the family grant itself. Keying only on
-- old.is_pro therefore lets any writer that NULLs subscription_current_period_end
-- on a granted member (the promo-end reconcile does exactly this on 2026-08-15;
-- an RC webhook can too) leave is_pro = true with period_end = NULL — permanent
-- Pro that no cleanup keys on, because every cleanup keys on a date.
--
-- The four cases, when family_pro_until is live and the incoming period end is NULL:
--   a) genuine lifetime/comped Pro — old.is_pro, old period end NULL, no live
--      prior family grant                                  → keep NULL (unlimited).
--   b) family-granted member whose period end got NULLed by any writer
--      (old.family_pro_until still live)                   → re-pin to the window.
--   c) previously dated Pro (old period end NOT NULL) now being cleared
--                                                          → re-pin to the window.
--   d) not Pro before                                      → stamp the window.
--
-- NULL-inert: when family_pro_until is null or already past, this is a no-op, so
-- every existing row and every unrelated profile update behaves exactly as before.
--
-- Trigger name ordering matters: triggers fire alphabetically, so
-- trg_guard_profile_entitlement runs first (restoring the real column values for
-- client writes) and this trigger then reads trustworthy input.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.protect_family_pro_window()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
begin
  if new.family_pro_until is not null and new.family_pro_until > now() then
    new.is_pro := true;

    if new.subscription_current_period_end is not null then
      new.subscription_current_period_end :=
        greatest(new.subscription_current_period_end, new.family_pro_until);
    elsif not coalesce(old.is_pro, false)                                    -- case (d)
       or old.subscription_current_period_end is not null                    -- case (c)
       or coalesce(old.family_pro_until, '-infinity'::timestamptz) > now()   -- case (b)
    then
      -- Not a genuine pre-existing open-ended Pro: pin the period end to the
      -- family window so the grant is dated and can lapse / be reconciled.
      new.subscription_current_period_end := new.family_pro_until;
    end if;
    -- else: case (a) — already Pro, period end NULL, and no live family grant
    -- explaining it = genuine open-ended (lifetime/comped) Pro. Leave it NULL;
    -- stamping a date here would EXPIRE an unlimited entitlement.

    if coalesce(new.subscription_status, '') not in ('active', 'trialing', 'past_due') then
      new.subscription_status := 'active';
    end if;
  end if;
  return new;
end;
$$;

COMMENT ON FUNCTION public.protect_family_pro_window() IS
    'Preserves an active profiles.family_pro_until window against any later '
    'entitlement write (billing webhooks, reconcile crons). NULL-inert. Unlike '
    'protect_referral_pro_window it never fills a NULL subscription_current_period_end '
    'for a GENUINE open-ended (lifetime/comped) Pro — one that was already Pro, had no '
    'period end, and had no live family grant explaining it. A family-granted member '
    'whose period end is NULLed by any writer is re-pinned to the window instead, so '
    'the grant always stays dated and can never become permanent Pro.';

DROP TRIGGER IF EXISTS trg_protect_family_pro_window ON public.profiles;
CREATE TRIGGER trg_protect_family_pro_window
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.protect_family_pro_window();


-- ============================================================================
-- 6. Storage: private family-chore-proofs bucket
--
-- Objects are namespaced <chore_id>/<file>, so a single membership predicate
-- gates read/write. Bucket is PRIVATE — proof photos are of a teenager and are
-- rendered through short-lived signed URLs, so a leaked URL grants no standing
-- access. Mirrors the goal-chat-attachments bucket exactly.
-- ============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('family-chore-proofs', 'family-chore-proofs', false)
ON CONFLICT (id) DO NOTHING;

-- SECURITY DEFINER helper so the policy expressions stay readable and so the
-- lookup is not itself subject to family_chores / family_links RLS.
CREATE OR REPLACE FUNCTION public.is_family_chore_participant(p_chore_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
    SELECT EXISTS (
        SELECT 1
          FROM public.family_chores c
          JOIN public.family_links  l ON l.id = c.link_id
         WHERE c.id = p_chore_id
           AND auth.uid() IN (l.parent_id, l.member_id)
    );
$$;

COMMENT ON FUNCTION public.is_family_chore_participant(UUID) IS
    'True when the caller is on the family link that owns the given chore. '
    'Used by the family-chore-proofs storage policies (object path is <chore_id>/…).';

GRANT EXECUTE ON FUNCTION public.is_family_chore_participant(UUID) TO authenticated;

-- SELECT: either side of the link can view the proof.
-- The regex guard avoids a uuid-cast error on any malformed object name.
DROP POLICY IF EXISTS "family_chore_proof_select" ON storage.objects;
CREATE POLICY "family_chore_proof_select"
    ON storage.objects
    FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'family-chore-proofs'
        AND (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
        AND public.is_family_chore_participant(((storage.foldername(name))[1])::uuid)
    );

-- INSERT: either side can upload into the chore's folder; uploader owns the object.
DROP POLICY IF EXISTS "family_chore_proof_insert" ON storage.objects;
CREATE POLICY "family_chore_proof_insert"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'family-chore-proofs'
        AND owner = auth.uid()
        AND (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
        AND public.is_family_chore_participant(((storage.foldername(name))[1])::uuid)
    );

-- DELETE: uploader only (re-upload before a decision replaces their own object).
DROP POLICY IF EXISTS "family_chore_proof_delete" ON storage.objects;
CREATE POLICY "family_chore_proof_delete"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'family-chore-proofs'
        AND owner = auth.uid()
    );


-- ============================================================================
-- 7. Internal helpers (NOT granted to any client role)
-- ============================================================================

-- ── 7a. _family_parent_is_pro ────────────────────────────────────────────────
-- Server-side Pro check. Creating/approving/gifting is a Pro feature on the
-- PARENT side only; the member side is always free.
-- EXISTS (not a bare projection) on purpose: a projection returns NULL when the
-- profile row is missing, and `IF NOT NULL THEN` is skipped — which would fail
-- OPEN and treat an unknown user as Pro. EXISTS is always true/false.
CREATE OR REPLACE FUNCTION public._family_parent_is_pro(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
    SELECT EXISTS (
        SELECT 1
          FROM public.profiles p
         WHERE p.id = p_user_id
           AND COALESCE(p.is_pro, false)
           AND COALESCE(p.subscription_status, '') IN ('active', 'trialing', 'past_due')
           AND (p.subscription_current_period_end IS NULL
                OR p.subscription_current_period_end > now())
    );
$$;

COMMENT ON FUNCTION public._family_parent_is_pro(UUID) IS
    'Internal: is this user an entitled Pro right now? A NULL '
    'subscription_current_period_end means open-ended (lifetime/comped) Pro. '
    'Not granted to any client role — called only from the family RPCs.';


-- ── 7b. _family_move_money ───────────────────────────────────────────────────
-- The single money-movement path, shared by approve_family_chore and
-- send_family_money so the debit/credit logic exists exactly once.
--
-- CALLER CONTRACT: every precondition (authorisation, state, amounts, currency,
-- destination resolution incl. "does the goal still exist and belong to the
-- member") MUST already be validated. That explicitly includes the FX gate: a
-- cross-currency move (p_currency <> the parent's profiles.currency_code) must
-- arrive with a real p_exchange_rate — the callers return {'error':'fx_required'}
-- rather than letting a defaulted rate of 1 reach this function, because by the
-- time we are here the debit is unavoidable. This function only mutates. It raises on
-- impossible input (missing profile) — which aborts the whole transaction
-- before anything is committed — rather than returning a soft error, because a
-- soft error here would leave a half-moved balance.
--
-- Deadlock avoidance: both profiles rows are locked in a single statement
-- ordered by id, so two concurrent approvals between the same pair (in either
-- direction) always take the locks in the same order.
CREATE OR REPLACE FUNCTION public._family_move_money(
    p_parent_id       UUID,
    p_member_id       UUID,
    p_amount          NUMERIC,   -- credited to the member, in p_currency
    p_currency        TEXT,      -- destination currency (goal currency when destination = goal)
    p_destination     TEXT,      -- 'wallet' | 'goal'  (already resolved)
    p_goal_id         UUID,      -- already validated to belong to p_member_id, or NULL
    p_source_amount   NUMERIC,   -- debited from the parent, in p_source_currency
    p_source_currency TEXT,
    p_exchange_rate   NUMERIC,
    p_label           TEXT       -- chore/gift title, used in the history rows
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
    -- Both profiles must exist. Checked before the lock so the failure mode is a
    -- clean abort rather than a half-locked, half-moved transaction.
    IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_parent_id)
       OR NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_member_id) THEN
        RAISE EXCEPTION '_family_move_money: parent or member profile missing';
    END IF;

    -- Lock BOTH profiles rows in one statement, ordered by id, before touching
    -- any balance: two concurrent approvals involving the same pair therefore
    -- always take the locks in the same order and cannot deadlock.
    PERFORM 1 FROM profiles
     WHERE id IN (p_parent_id, p_member_id)
     ORDER BY id
       FOR UPDATE;

    -- ── Debit the parent ────────────────────────────────────────────────────
    -- Both wallet columns move in lockstep (manual_wallet_balance is the visible
    -- one; wallet_balance is the legacy column kept in sync). Mirrors
    -- adjust_wallet_balance. No balance floor check: this is a manual-tracking
    -- app and every other money path here allows the wallet to go negative.
    UPDATE profiles
       SET manual_wallet_balance = COALESCE(manual_wallet_balance, 0) - p_source_amount,
           wallet_balance        = COALESCE(wallet_balance,        0) - p_source_amount
     WHERE id = p_parent_id;

    -- Parent history row. `type` is REQUIRED — the balance trigger discriminates
    -- on it and no-ops without it. Expenses are stored negative by convention.
    INSERT INTO transactions (user_id, amount, merchant, category, type, created_at)
    VALUES (
        p_parent_id,
        -p_source_amount,
        'Family: ' || COALESCE(NULLIF(TRIM(p_label), ''), 'chore reward'),
        'Family',
        'expense',
        now()
    );

    IF p_destination = 'goal' THEN
        -- ── Credit the member's goal ────────────────────────────────────────
        -- COALESCE, per every other goal-credit path in this repo: a NULL
        -- current_amount would make the sum NULL and silently swallow the money
        -- AFTER the parent has already been debited.
        UPDATE goals
           SET current_amount = COALESCE(current_amount, 0) + p_amount
         WHERE id = p_goal_id;

        -- goal_contributions has NOT NULL source_amount / source_currency /
        -- exchange_rate and CHECK (amount > 0) — all three must be supplied.
        INSERT INTO goal_contributions (
            goal_id,
            contributor_id,
            amount,
            note,
            source_amount,
            source_currency,
            exchange_rate
        )
        VALUES (
            p_goal_id,
            p_parent_id,
            p_amount,
            'Chore reward',
            p_source_amount,
            p_source_currency,
            p_exchange_rate
        );
    ELSE
        -- ── Credit the member's wallet ──────────────────────────────────────
        UPDATE profiles
           SET manual_wallet_balance = COALESCE(manual_wallet_balance, 0) + p_amount,
               wallet_balance        = COALESCE(wallet_balance,        0) + p_amount
         WHERE id = p_member_id;

        INSERT INTO transactions (user_id, amount, merchant, category, type, created_at)
        VALUES (
            p_member_id,
            p_amount,
            'Chore reward: ' || COALESCE(NULLIF(TRIM(p_label), ''), 'family chore'),
            'Family',
            'income',
            now()
        );
    END IF;
END;
$$;

COMMENT ON FUNCTION public._family_move_money(UUID, UUID, NUMERIC, TEXT, TEXT, UUID, NUMERIC, TEXT, NUMERIC, TEXT) IS
    'Internal: the one money path for Family Chores (parent debit → member goal or '
    'wallet + history rows). Assumes ALL preconditions are already validated and the '
    'destination already resolved. Not granted to any client role.';


-- ── 7c. generate_family_invite_code ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.generate_family_invite_code()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    chars   TEXT := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    code    TEXT;
    attempt INT  := 0;
BEGIN
    LOOP
        code := '';
        FOR i IN 1..6 LOOP
            code := code || substr(chars, floor(random() * length(chars) + 1)::INT, 1);
        END LOOP;

        -- Uniqueness is checked against EVERY row, not just pending ones:
        -- family_invites.invite_code carries a UNIQUE constraint, so a code that
        -- collides with a cancelled/accepted row would fail the INSERT.
        EXIT WHEN NOT EXISTS (
            SELECT 1 FROM family_invites WHERE invite_code = code
        );

        attempt := attempt + 1;
        IF attempt > 20 THEN
            RAISE EXCEPTION 'generate_family_invite_code: no unique code after 20 attempts';
        END IF;
    END LOOP;

    RETURN code;
END;
$$;

COMMENT ON FUNCTION public.generate_family_invite_code() IS
    'Internal: unique 6-char A-Z0-9 family invite code. Mirrors generate_invite_code() '
    'but checks family_invites.invite_code. Not granted to any client role.';


-- ============================================================================
-- 8. RPCs
-- ============================================================================

-- ── 8.1 create_family_invite ─────────────────────────────────────────────────
-- p_role is the role the CALLER holds. One live code per (caller, role): any
-- previous pending invite for the same role is cancelled first, so a stale code
-- shared in a group chat stops working once a new one is generated.
CREATE OR REPLACE FUNCTION public.create_family_invite(p_role TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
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

    -- One live code per (caller, role).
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
$$;


-- ── 8.2 get_family_invite_preview ────────────────────────────────────────────
-- Pre-join preview. SECURITY DEFINER because the invitee has no SELECT on the
-- inviter's family_invites row or profile.
CREATE OR REPLACE FUNCTION public.get_family_invite_preview(p_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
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
$$;


-- ── 8.3 join_family ──────────────────────────────────────────────────────────
-- Resolves who is the parent from the inviter's declared role, then creates (or
-- revives) the link and burns the code.
CREATE OR REPLACE FUNCTION public.join_family(p_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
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

    -- Already linked in EITHER direction?
    IF EXISTS (
        SELECT 1 FROM family_links
         WHERE status = 'active'
           AND ((parent_id = v_parent AND member_id = v_member)
             OR (parent_id = v_member AND member_id = v_parent))
    ) THEN
        RETURN jsonb_build_object('error', 'already_linked', 'message', 'You are already connected.');
    END IF;

    -- Serialise the cap check on the parent's own row. Without this, two people
    -- joining the same parent at the same moment (one via the parent's code, one
    -- via their own member code) would both read a count of 1 and both insert,
    -- leaving the parent with 3 members.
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

    -- Revive a previously removed pair rather than violating the unique index.
    INSERT INTO family_links (parent_id, member_id, status)
    VALUES (v_parent, v_member, 'active')
    ON CONFLICT (parent_id, member_id)
    DO UPDATE SET status = 'active'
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
$$;


-- ── 8.4 create_family_chore ──────────────────────────────────────────────────
-- Parent-only, Pro-gated. When destination = goal the reward currency is forced
-- to the goal's currency so the later credit needs no conversion.
CREATE OR REPLACE FUNCTION public.create_family_chore(
    p_link_id         UUID,
    p_title           TEXT,
    p_note            TEXT,
    p_reward_amount   NUMERIC,
    p_reward_currency TEXT,
    p_destination     TEXT,
    p_goal_id         UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_caller   UUID := auth.uid();
    v_link     RECORD;
    v_title    TEXT := TRIM(COALESCE(p_title, ''));
    v_dest     TEXT := lower(trim(COALESCE(p_destination, 'wallet')));
    v_currency TEXT;
    v_goal     RECORD;
    v_chore_id UUID;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    SELECT * INTO v_link FROM family_links WHERE id = p_link_id;
    IF NOT FOUND OR v_link.status <> 'active' OR v_link.parent_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized', 'message', 'You cannot add chores to this family.');
    END IF;

    IF NOT _family_parent_is_pro(v_caller) THEN
        RETURN jsonb_build_object('error', 'pro_required', 'message', 'Family Chores is a Pro feature.');
    END IF;

    IF v_title = '' OR char_length(v_title) > 200 THEN
        RETURN jsonb_build_object('error', 'invalid_title', 'message', 'Give the chore a name (1–200 characters).');
    END IF;

    IF p_reward_amount IS NULL OR p_reward_amount <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_amount', 'message', 'Reward must be greater than zero.');
    END IF;

    IF v_dest NOT IN ('wallet', 'goal') THEN
        RETURN jsonb_build_object('error', 'invalid_destination', 'message', 'Destination must be wallet or goal.');
    END IF;

    -- Default the currency to the parent's own so the client never has to guess.
    SELECT COALESCE(NULLIF(upper(trim(COALESCE(p_reward_currency, ''))), ''),
                    NULLIF(TRIM(currency_code), ''),
                    'GBP')
      INTO v_currency
      FROM profiles
     WHERE id = v_caller;
    v_currency := COALESCE(NULLIF(v_currency, ''), 'GBP');

    IF v_dest = 'goal' THEN
        IF p_goal_id IS NULL THEN
            RETURN jsonb_build_object('error', 'invalid_goal', 'message', 'Pick a goal for the reward.');
        END IF;

        SELECT * INTO v_goal
          FROM goals
         WHERE id = p_goal_id AND user_id = v_link.member_id;

        IF NOT FOUND THEN
            RETURN jsonb_build_object('error', 'invalid_goal', 'message', 'That goal does not belong to this family member.');
        END IF;

        -- Goal currency wins: the credit lands in the goal untouched.
        v_currency := COALESCE(NULLIF(TRIM(v_goal.currency_code), ''), v_currency);
    END IF;

    INSERT INTO family_chores (
        link_id, created_by, assignee_id, kind,
        title, note, reward_amount, reward_currency,
        destination, goal_id, status
    )
    VALUES (
        p_link_id, v_caller, v_link.member_id, 'chore',
        v_title, NULLIF(TRIM(COALESCE(p_note, '')), ''), p_reward_amount, v_currency,
        v_dest, CASE WHEN v_dest = 'goal' THEN p_goal_id ELSE NULL END, 'open'
    )
    RETURNING id INTO v_chore_id;

    RETURN jsonb_build_object('success', true, 'chore_id', v_chore_id);
END;
$$;


-- ── 8.5 request_family_money ─────────────────────────────────────────────────
-- Member-only. Deliberately NOT Pro-gated: the teen side of the feature is free,
-- only the parent (who pays) needs Pro.
CREATE OR REPLACE FUNCTION public.request_family_money(
    p_link_id     UUID,
    p_amount      NUMERIC,
    p_currency    TEXT,
    p_destination TEXT,
    p_goal_id     UUID,
    p_note        TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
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

    -- title is a fixed label — the client renders `note` as the ask.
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
$$;


-- ── 8.6 set_family_chore_task ────────────────────────────────────────────────
-- "Earn it instead": the parent converts an open money request into a chore the
-- member has to complete. Assignee is unchanged (still the member).
--
-- The conversion rewrites reward_amount, so it must re-resolve reward_currency
-- with it — the currency stored on the request was pinned by the MEMBER (to the
-- goal they picked, or their own profile currency) and a parent who re-prices
-- the chore is pricing it in their own money. Same resolution rule as
-- create_family_chore: goal currency wins when the destination is still a live
-- goal owned by the assignee, otherwise the parent's profile currency. The goal
-- is re-validated here because it may have been deleted or reassigned since the
-- request was made; if it has, the chore falls back to the member's wallet so
-- approve_family_chore never meets a dangling goal_id.
CREATE OR REPLACE FUNCTION public.set_family_chore_task(
    p_chore_id      UUID,
    p_title         TEXT,
    p_note          TEXT,
    p_reward_amount NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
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

    -- ── Re-resolve destination + currency alongside the new amount ──────────
    -- Parent's own currency is the baseline for a parent-priced chore.
    SELECT COALESCE(NULLIF(TRIM(currency_code), ''), 'GBP')
      INTO v_currency
      FROM profiles
     WHERE id = v_caller;
    v_currency := upper(COALESCE(NULLIF(v_currency, ''), 'GBP'));

    v_dest    := v_chore.destination;
    v_goal_id := v_chore.goal_id;

    IF v_dest = 'goal' AND v_goal_id IS NOT NULL THEN
        -- Re-validate: the goal must still exist AND still belong to the assignee.
        SELECT * INTO v_goal
          FROM goals
         WHERE id = v_goal_id AND user_id = v_chore.assignee_id;

        IF FOUND THEN
            -- Goal currency wins, exactly as in create_family_chore.
            v_currency := upper(COALESCE(NULLIF(TRIM(v_goal.currency_code), ''), v_currency));
        ELSE
            -- Goal gone or reassigned: fall back to the member's wallet in the
            -- parent's currency rather than leaving a dangling goal_id behind.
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
$$;


-- ── 8.7 submit_family_chore_proof ────────────────────────────────────────────
-- Member uploads to family-chore-proofs/<chore_id>/… then records the path here.
-- Re-upload is allowed while status is still 'submitted' (i.e. before a decision).
CREATE OR REPLACE FUNCTION public.submit_family_chore_proof(
    p_chore_id   UUID,
    p_proof_path TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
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

    -- The storage policies gate on the FIRST path segment being this chore's id,
    -- so a path outside <chore_id>/ can only point at another chore's folder (or
    -- at nothing). Recording it would either leak a sibling chore's photo into
    -- this row or leave a permanently unreadable proof. Reject it.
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
$$;


-- ── 8.8 approve_family_chore — THE MONEY PATH ────────────────────────────────
-- Everything below runs in ONE transaction. Every precondition is checked, and
-- the destination fully resolved, BEFORE the first mutation: if the target goal
-- was deleted since the chore was created we silently fall back to the member's
-- wallet instead of failing after the parent has already been debited.
--
-- FX: p_source_amount / p_source_currency / p_exchange_rate describe the PARENT
-- side of a cross-currency reward. They default to a 1:1 same-currency move —
-- but ONLY when it really is same-currency. If the reward is in a currency other
-- than the parent's own and no p_exchange_rate was supplied, this returns
-- {'error':'fx_required'} before touching anything, rather than debiting the
-- parent the reward's face value at an invented rate of 1.
CREATE OR REPLACE FUNCTION public.approve_family_chore(
    p_chore_id        UUID,
    p_source_amount   NUMERIC DEFAULT NULL,
    p_source_currency TEXT    DEFAULT NULL,
    p_exchange_rate   NUMERIC DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_caller   UUID := auth.uid();
    v_chore    RECORD;
    v_link     RECORD;
    v_goal     RECORD;
    v_dest     TEXT;
    v_goal_id  UUID;
    v_src_amt  NUMERIC;
    v_src_cur  TEXT;
    v_rate     NUMERIC;
    v_parent_cur TEXT;
    v_reward_cur TEXT;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    SELECT * INTO v_chore FROM family_chores WHERE id = p_chore_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'not_found', 'message', 'That chore no longer exists.');
    END IF;

    SELECT * INTO v_link FROM family_links WHERE id = v_chore.link_id;
    IF NOT FOUND OR v_link.status <> 'active' OR v_link.parent_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized', 'message', 'Only the parent can approve this.');
    END IF;

    IF NOT _family_parent_is_pro(v_caller) THEN
        RETURN jsonb_build_object('error', 'pro_required', 'message', 'Family Chores is a Pro feature.');
    END IF;

    -- Approvable states: a chore whose proof is in, or a request still open.
    IF NOT (
        (v_chore.kind = 'chore'   AND v_chore.status = 'submitted')
        OR (v_chore.kind = 'request' AND v_chore.status = 'open')
    ) THEN
        RETURN jsonb_build_object('error', 'invalid_state', 'message', 'This is not waiting for your approval.');
    END IF;

    IF v_chore.reward_amount IS NULL OR v_chore.reward_amount <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_amount', 'message', 'Set a reward amount first.');
    END IF;

    -- ── FX gate — BEFORE any mutation ───────────────────────────────────────
    -- Defaulting the rate to 1 is only honest when both sides are in the same
    -- currency. Cross-currency with no rate would debit the parent the reward's
    -- face value in the WRONG currency, so refuse and let the client re-call
    -- with a real rate (the RPC signature is unchanged — this is a new refusal,
    -- not a new parameter).
    SELECT NULLIF(upper(TRIM(COALESCE(currency_code, ''))), '')
      INTO v_parent_cur
      FROM profiles
     WHERE id = v_link.parent_id;
    v_parent_cur := COALESCE(v_parent_cur, 'GBP');
    v_reward_cur := COALESCE(NULLIF(upper(TRIM(COALESCE(v_chore.reward_currency, ''))), ''),
                             v_parent_cur);

    IF p_exchange_rate IS NULL AND v_reward_cur <> v_parent_cur THEN
        RETURN jsonb_build_object(
            'error',           'fx_required',
            'message',         'This reward is in a different currency. Retry with an exchange rate.',
            'reward_currency', v_reward_cur,
            'parent_currency', v_parent_cur
        );
    END IF;

    v_src_amt := COALESCE(p_source_amount, v_chore.reward_amount);
    v_rate    := COALESCE(p_exchange_rate, 1);
    v_src_cur := COALESCE(NULLIF(upper(trim(COALESCE(p_source_currency, ''))), ''),
                          v_chore.reward_currency);

    IF v_src_amt IS NULL OR v_src_amt <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_source_amount', 'message', 'Source amount must be greater than zero.');
    END IF;

    IF v_rate IS NULL OR v_rate <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_exchange_rate', 'message', 'Exchange rate must be greater than zero.');
    END IF;

    -- ── Resolve the destination BEFORE any mutation ─────────────────────────
    v_dest    := v_chore.destination;
    v_goal_id := v_chore.goal_id;

    IF v_dest = 'goal' THEN
        SELECT * INTO v_goal
          FROM goals
         WHERE id = v_goal_id AND user_id = v_chore.assignee_id;

        IF NOT FOUND THEN
            -- Goal deleted (or reassigned) since the chore was created. Falling
            -- back to the wallet keeps the money moving in one transaction —
            -- erroring here would still be safe today, but this path exists so
            -- no future edit can debit first and discover the missing goal after.
            -- NOTE: reward_currency was pinned to the (now gone) goal's currency,
            -- so on this fallback the credit lands in the member's wallet in that
            -- currency. The client should surface the currency from the response.
            v_dest    := 'wallet';
            v_goal_id := NULL;
        END IF;
    END IF;

    -- ── Mutations start here ────────────────────────────────────────────────
    PERFORM _family_move_money(
        v_link.parent_id,
        v_chore.assignee_id,
        v_chore.reward_amount,
        v_chore.reward_currency,
        v_dest,
        v_goal_id,
        v_src_amt,
        v_src_cur,
        v_rate,
        v_chore.title
    );

    UPDATE family_chores
       SET status     = 'approved',
           decided_at = now(),
           updated_at = now()
     WHERE id = p_chore_id;

    RETURN jsonb_build_object(
        'success',     true,
        'chore_id',    p_chore_id,
        'destination', v_dest,
        'amount',      v_chore.reward_amount,
        'currency',    v_chore.reward_currency
    );
END;
$$;


-- ── 8.9 decline_family_chore ─────────────────────────────────────────────────
-- Not Pro-gated on purpose: a lapsed parent must always be able to close out a
-- pending item, otherwise chores sit in limbo when a subscription ends.
CREATE OR REPLACE FUNCTION public.decline_family_chore(
    p_chore_id UUID,
    p_reason   TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_chore  RECORD;
    v_link   RECORD;
    v_reason TEXT := TRIM(COALESCE(p_reason, ''));
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    SELECT * INTO v_chore FROM family_chores WHERE id = p_chore_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'not_found', 'message', 'That chore no longer exists.');
    END IF;

    SELECT * INTO v_link FROM family_links WHERE id = v_chore.link_id;
    IF NOT FOUND OR v_link.status <> 'active' OR v_link.parent_id <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized', 'message', 'Only the parent can decline this.');
    END IF;

    IF NOT (
        (v_chore.kind = 'chore'   AND v_chore.status = 'submitted')
        OR (v_chore.kind = 'request' AND v_chore.status = 'open')
    ) THEN
        RETURN jsonb_build_object('error', 'invalid_state', 'message', 'This is not waiting for your decision.');
    END IF;

    IF v_reason = '' THEN
        RETURN jsonb_build_object('error', 'reason_required', 'message', 'Add a short reason so they know why.');
    END IF;

    UPDATE family_chores
       SET status         = 'declined',
           decline_reason = v_reason,
           decided_at     = now()
     WHERE id = p_chore_id;

    RETURN jsonb_build_object('success', true, 'chore_id', p_chore_id);
END;
$$;


-- ── 8.10 cancel_family_chore ─────────────────────────────────────────────────
-- Whoever created the row can withdraw it while it is still undecided.
CREATE OR REPLACE FUNCTION public.cancel_family_chore(p_chore_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_chore  RECORD;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    SELECT * INTO v_chore FROM family_chores WHERE id = p_chore_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'not_found', 'message', 'That chore no longer exists.');
    END IF;

    IF v_chore.created_by <> v_caller THEN
        RETURN jsonb_build_object('error', 'not_authorized', 'message', 'Only the person who created this can cancel it.');
    END IF;

    IF v_chore.status NOT IN ('open', 'submitted') THEN
        RETURN jsonb_build_object('error', 'invalid_state', 'message', 'This has already been decided.');
    END IF;

    UPDATE family_chores
       SET status = 'cancelled'
     WHERE id = p_chore_id;

    RETURN jsonb_build_object('success', true, 'chore_id', p_chore_id);
END;
$$;


-- ── 8.11 send_family_money — parent-initiated gift (money path) ──────────────
-- Same validate-everything-first discipline as approve_family_chore: the
-- family_chores row is written as already-approved and the money moves through
-- the same helper, so a gift and an approval are indistinguishable downstream.
-- Includes the same FX gate: cross-currency with no p_exchange_rate returns
-- {'error':'fx_required'} instead of silently applying a rate of 1.
CREATE OR REPLACE FUNCTION public.send_family_money(
    p_link_id         UUID,
    p_amount          NUMERIC,
    p_currency        TEXT,
    p_destination     TEXT,
    p_goal_id         UUID,
    p_note            TEXT,
    p_source_amount   NUMERIC DEFAULT NULL,
    p_source_currency TEXT    DEFAULT NULL,
    p_exchange_rate   NUMERIC DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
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

    -- ── FX gate — BEFORE any mutation ───────────────────────────────────────
    -- Same rule as approve_family_chore: a defaulted rate of 1 is only honest
    -- for a same-currency move. Sending into a goal denominated in another
    -- currency with no rate would debit the parent the face value at 1:1.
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

    -- ── Mutations start here ────────────────────────────────────────────────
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
$$;


-- ── 8.12 remove_family_link ──────────────────────────────────────────────────
-- Either side can unlink. Open/submitted items are cancelled in the same
-- transaction so nothing is left addressed to a family that no longer exists.
CREATE OR REPLACE FUNCTION public.remove_family_link(p_link_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_link   RECORD;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated', 'message', 'You must be signed in.');
    END IF;

    SELECT * INTO v_link FROM family_links WHERE id = p_link_id FOR UPDATE;
    IF NOT FOUND OR v_caller NOT IN (v_link.parent_id, v_link.member_id) THEN
        RETURN jsonb_build_object('error', 'not_authorized', 'message', 'That family link is not yours.');
    END IF;

    UPDATE family_chores
       SET status = 'cancelled'
     WHERE link_id = p_link_id
       AND status IN ('open', 'submitted');

    UPDATE family_links
       SET status = 'removed'
     WHERE id = p_link_id;

    RETURN jsonb_build_object('success', true, 'link_id', p_link_id);
END;
$$;


-- ============================================================================
-- 9. Grants
--
-- GOTCHA (project-wide): `REVOKE ... FROM anon` alone is a NO-OP, because anon
-- inherits EXECUTE via PUBLIC. Every function must be revoked FROM PUBLIC first.
-- ============================================================================

-- ── 9a. Internal helpers — no client role may call these ─────────────────────
REVOKE ALL ON FUNCTION public._family_parent_is_pro(UUID)
    FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public._family_move_money(UUID, UUID, NUMERIC, TEXT, TEXT, UUID, NUMERIC, TEXT, NUMERIC, TEXT)
    FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.generate_family_invite_code()
    FROM PUBLIC, anon, authenticated;

-- protect_family_pro_window() is deliberately NOT revoked, mirroring
-- protect_referral_pro_window: it is only ever reached as a trigger, and leaving
-- its default grants alone keeps this migration incapable of breaking ordinary
-- profile updates.

-- ── 9b. Storage-policy helper — must be callable by authenticated ────────────
REVOKE ALL ON FUNCTION public.is_family_chore_participant(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_family_chore_participant(UUID) TO authenticated;

-- ── 9c. Client RPCs ──────────────────────────────────────────────────────────
REVOKE ALL ON FUNCTION public.create_family_invite(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_family_invite(TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_family_invite_preview(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_family_invite_preview(TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.join_family(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_family(TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.create_family_chore(UUID, TEXT, TEXT, NUMERIC, TEXT, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_family_chore(UUID, TEXT, TEXT, NUMERIC, TEXT, TEXT, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.request_family_money(UUID, NUMERIC, TEXT, TEXT, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_family_money(UUID, NUMERIC, TEXT, TEXT, UUID, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.set_family_chore_task(UUID, TEXT, TEXT, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_family_chore_task(UUID, TEXT, TEXT, NUMERIC) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.submit_family_chore_proof(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_family_chore_proof(UUID, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.approve_family_chore(UUID, NUMERIC, TEXT, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_family_chore(UUID, NUMERIC, TEXT, NUMERIC) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.decline_family_chore(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decline_family_chore(UUID, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.cancel_family_chore(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_family_chore(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.send_family_money(UUID, NUMERIC, TEXT, TEXT, UUID, TEXT, NUMERIC, TEXT, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_family_money(UUID, NUMERIC, TEXT, TEXT, UUID, TEXT, NUMERIC, TEXT, NUMERIC) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.remove_family_link(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_family_link(UUID) TO authenticated, service_role;

-- ── 9d. Table grants — SELECT only; RLS narrows to the caller's own rows ─────
-- anon is revoked explicitly: Supabase's default privileges hand new public
-- tables to anon, and while RLS (policies are all TO authenticated) already
-- blocks it, the grant should not be there in the first place.
REVOKE ALL ON family_invites FROM anon;
REVOKE ALL ON family_links   FROM anon;
REVOKE ALL ON family_chores  FROM anon;

REVOKE ALL ON family_invites FROM authenticated;
REVOKE ALL ON family_links   FROM authenticated;
REVOKE ALL ON family_chores  FROM authenticated;

GRANT SELECT ON family_invites TO authenticated;
GRANT SELECT ON family_links   TO authenticated;
GRANT SELECT ON family_chores  TO authenticated;
