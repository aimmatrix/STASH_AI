-- profiles.avatar_url — populated by the AvatarPicker upload flow via the
-- set_avatar_url RPC. Public-read alongside the other display fields surfaced
-- through get_member_profiles / list_friends_overview / etc.
ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS avatar_url TEXT;

COMMENT ON COLUMN profiles.avatar_url IS
    'Public URL of the user''s avatar image stored in the avatars bucket. '
    'NULL = use initials. Set via set_avatar_url RPC.';