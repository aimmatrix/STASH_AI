-- Reserve the founder's brand handles so no one can claim them as a username
-- (impersonation protection). Exact-match list consumed by check_username_available
-- and set_username (see 20260525000000_username_foundation.sql).
--
-- 'ammad.mt' is intentionally NOT reserved here: the username format
-- (^[A-Za-z0-9_]{3,20}$) already rejects the dot, so it can never be a username.
-- It's blocked as a NICKNAME instead, via the nickname_blocklist table — which is
-- seeded out-of-band (kept out of git by convention; see 20260516000010_nickname.sql),
-- so that term does not appear in this file.
INSERT INTO public.username_reserved (name) VALUES
    ('aim_matrix'), ('matrix'), ('aimmatrix')
ON CONFLICT DO NOTHING;
