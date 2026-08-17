-- ============================================================================
-- Summer Challenge — High-severity fixes (bug-hunt 2026-08-15, batch 2)
-- ============================================================================
-- Additive only.
--
--   #11 A squad CREATOR deleting their account cascaded the whole summer_squads
--       row away — wiping every co-member's membership, the shared task set
--       (incl. the weekly special) and, via the task cascade, their proof
--       submissions. The squad must outlive its creator: created_by becomes
--       nullable ON DELETE SET NULL. The leaver's own member/participant/ledger
--       rows still cascade via their own FKs — only THEIR data goes.
--
--   #12 The under-budget bonus was settled only by "the first load of the NEXT
--       day": skip that day and the bonus was silently lost forever. summer-day
--       now runs a bounded catch-up loop over unsettled prior days; this column
--       is its once-only marker (the old ledger-row check couldn't distinguish
--       "evaluated and failed" from "never evaluated", so failed days would be
--       re-evaluated forever — an exploit surface via late transaction edits).

-- ── #11: squads outlive their creator ────────────────────────────────────────
ALTER TABLE summer_squads ALTER COLUMN created_by DROP NOT NULL;
ALTER TABLE summer_squads DROP CONSTRAINT IF EXISTS summer_squads_created_by_fkey;
ALTER TABLE summer_squads
    ADD CONSTRAINT summer_squads_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL;

-- Same bug class, found by the live cascade proof: invited_by CASCADE meant
-- deleting the INVITER's account wiped every membership row they had invited —
-- other people's memberships. The trigger only reads invited_by at INSERT
-- time, so SET NULL is safe.
ALTER TABLE summer_squad_members ALTER COLUMN invited_by DROP NOT NULL;
ALTER TABLE summer_squad_members DROP CONSTRAINT IF EXISTS summer_squad_members_invited_by_fkey;
ALTER TABLE summer_squad_members
    ADD CONSTRAINT summer_squad_members_invited_by_fkey
    FOREIGN KEY (invited_by) REFERENCES profiles(id) ON DELETE SET NULL;

-- ── #12: once-only settle marker for the under-budget bonus ──────────────────
ALTER TABLE summer_days ADD COLUMN IF NOT EXISTS bonus_settled_at TIMESTAMPTZ;
