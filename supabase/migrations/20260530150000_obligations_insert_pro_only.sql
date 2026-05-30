-- ============================================================================
-- Obligations: creating a new obligation is a Stash Pro feature.
-- ============================================================================
-- Bills & Obligations management becomes Pro for v2. To avoid being hostile to
-- existing free users who already added obligations, we gate ONLY INSERT — free
-- users keep full SELECT/UPDATE/DELETE on their own existing rows, but adding a
-- NEW obligation requires an active Stash Pro entitlement (profiles.is_pro).
--
-- The client also hides the "+ Add" affordance for non-Pro users (UX); this RLS
-- change is the security boundary so the gate can't be bypassed.
--
-- NOTE: this is NOT backward-compatible with the free tier (it removes a
-- previously-free write), so it must deploy together with the matching client
-- build, not ahead of it.
-- ============================================================================

DROP POLICY IF EXISTS "Users can insert their own obligations" ON obligations;

CREATE POLICY "Pro users can insert their own obligations"
    ON obligations FOR INSERT
    WITH CHECK (
        auth.uid() = user_id
        AND EXISTS (
            SELECT 1 FROM profiles p
             WHERE p.id = auth.uid()
               AND p.is_pro = true
        )
    );
