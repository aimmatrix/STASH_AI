-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260815232300; name summer_high_fixes_invited_by; statements array length 1, joined with newlines

-- Same bug class as created_by: invited_by CASCADE wiped invitees' memberships
-- when the inviter deleted their account. Trigger reads invited_by only at
-- INSERT time, so SET NULL is safe.
ALTER TABLE summer_squad_members ALTER COLUMN invited_by DROP NOT NULL;
ALTER TABLE summer_squad_members DROP CONSTRAINT IF EXISTS summer_squad_members_invited_by_fkey;
ALTER TABLE summer_squad_members
    ADD CONSTRAINT summer_squad_members_invited_by_fkey
    FOREIGN KEY (invited_by) REFERENCES profiles(id) ON DELETE SET NULL;
