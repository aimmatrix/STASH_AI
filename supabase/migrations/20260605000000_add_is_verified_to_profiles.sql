-- Add profiles.is_verified — marks official / verified accounts (founder, Stash
-- team). Drives the VerifiedBadge ("FOUNDER" pill) shown next to a user's name
-- wherever the Pro badge appears.
--
-- SECURITY: is_verified is SERVER/ADMIN-ONLY. We deliberately do NOT
--   GRANT UPDATE (is_verified) ON profiles TO authenticated;
-- profiles uses COLUMN-LEVEL update grants (see
-- 20260603162542_grant_update_language_on_profiles.sql); a column with no grant
-- simply cannot be written by the client — so a user can never self-verify.
-- The flag is set only via service_role / SQL by an admin. Reading it is fine:
-- the existing "view own profile" RLS covers the owner reading their own row,
-- and other users see it only through the SECURITY DEFINER RPCs that already
-- hand-pick is_pro (list_friends_overview, get_member_profiles, etc. — see
-- 20260605000001_rpcs_return_is_verified.sql).

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT false;

-- Why a client can NEVER self-verify (verified 2026-06-05):
--   • UPDATE is COLUMN-level granted on profiles, and we add NO grant for
--     is_verified, so no client UPDATE can ever set it (the row is immutable on
--     this column to authenticated/anon). This is the primary, durable guard.
--   • INSERT/SELECT are TABLE-level grants (so they auto-cover the new column —
--     a column-scoped REVOKE INSERT can't remove a table-level grant, so we don't
--     bother). But the INSERT path is already dead: the SECURITY DEFINER
--     handle_new_user trigger (on_auth_user_created) creates the profiles row at
--     signup with is_verified = false (the default), and profiles.id is the
--     PRIMARY KEY with an RLS INSERT policy of auth.uid() = id — so a client's
--     only legal INSERT targets a row that already exists and fails on PK
--     conflict. There is no successful client INSERT that could set is_verified.
-- Net: is_verified is set ONLY by service_role / admin SQL. SELECT stays so the
-- owner can read their own badge; cross-user reads go through the SECURITY
-- DEFINER profile RPCs (see 20260605000001_rpcs_return_is_verified.sql).

COMMENT ON COLUMN public.profiles.is_verified IS
    'Official/verified account (founder, Stash team). Server/admin-only — NO client GRANT UPDATE, so users cannot self-verify. Read-only to clients via own-row RLS + SECURITY DEFINER profile RPCs.';
