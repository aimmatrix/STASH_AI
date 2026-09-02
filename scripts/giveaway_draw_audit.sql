-- ============================================================================
-- Back-to-school MacBook Neo giveaway — close-of-promo audit + draw
-- ============================================================================
-- Run BY HAND (Supabase SQL editor, as postgres/service role) after ends_at.
-- NOT a migration, never auto-applied. Read-only until step 6.
--
-- FLOW: 1–4 read-only → clear the review queue in the app
--       (stashai://giveaway/review) → 5 pick with a PUBLISHED seed → 6 dossier
--       on the winner → identity/age/guardian check off-platform → ship.
--
-- SEED: announce the seed source BEFORE the draw (e.g. "the closing FTSE 100
-- level on <date>" or a hash you post on Instagram beforehand). Anyone with
-- the seed + a frozen copy of giveaway_scores can re-run step 5 and get the
-- same winner — that is the point.
-- ============================================================================

-- Step 1 — config snapshot (is it actually closed?)
SELECT key, value, updated_at FROM giveaway_config ORDER BY key;

-- Step 2 — population by effective level + eligibility
SELECT effective_level, eligible, COUNT(*) AS entries, SUM(points) AS tickets,
       SUM(voided_referral_points) AS voided_referral
FROM giveaway_scores
GROUP BY 1, 2 ORDER BY 1, 2;

-- Step 3 — anything still awaiting review MUST be resolved before the draw
SELECT e.user_id, p.username, e.risk_score, e.risk_level, e.risk_reasons, s.points
FROM giveaway_entries e
JOIN profiles p ON p.id = e.user_id
JOIN giveaway_scores s ON s.user_id = e.user_id
WHERE e.risk_level IN ('review', 'excluded') AND e.review_verdict IS NULL
ORDER BY e.risk_score DESC;

-- Step 4 — top 25 by tickets, with the referral share (a top entry whose
-- points are mostly referral_points deserves a second look before step 5)
SELECT s.user_id, p.username, p.age, s.effective_level, s.eligible,
       s.points, s.entry_points, s.daily_points, s.referral_points,
       s.voided_referral_points, s.friends_credited, s.risk_score
FROM giveaway_scores s
JOIN profiles p ON p.id = s.user_id
ORDER BY s.points DESC, s.entered_at ASC
LIMIT 25;

-- Step 5 — THE DRAW. Replace the seed literally. Deterministic: same seed +
-- same scores = same winner. Re-run as many times as you like; it writes nothing.
--   SELECT giveaway_pick_winner('<published seed>');

-- Step 6 — winner dossier (replace <winner_user_id>)
--   6a identity + age (16–17 needs guardian consent BEFORE shipping;
--      stamp giveaway_entries.guardian_consent_at when you have it)
SELECT p.id, p.username, p.full_name, p.age, p.region_code, p.created_at,
       u.email, u.email_confirmed_at, u.last_sign_in_at,
       e.colour, e.entered_at, e.risk_score, e.risk_level, e.risk_reasons,
       e.review_verdict, e.guardian_consent_at
FROM profiles p
JOIN auth.users u ON u.id = p.id
JOIN giveaway_entries e ON e.user_id = p.id
WHERE p.id = '<winner_user_id>';

--   6b every device the winner used, and every OTHER entrant on those devices
SELECT d.device_hash, d.install_id, d.vendor_id, d.model, d.is_physical, d.seen_count,
       (SELECT array_agg(DISTINCT o.user_id) FROM giveaway_devices o
         WHERE o.user_id <> d.user_id
           AND (o.device_hash = d.device_hash
                OR (o.install_id IS NOT NULL AND o.install_id = d.install_id)
                OR (o.vendor_id IS NOT NULL AND o.vendor_id = d.vendor_id))) AS other_users_on_device
FROM giveaway_devices d
WHERE d.user_id = '<winner_user_id>';

--   6c IPs shared with other entrants (households are normal; 5+ is not)
SELECT i.ip_hash, i.seen_count,
       (SELECT COUNT(DISTINCT o.user_id) FROM giveaway_ips o
         WHERE o.ip_hash = i.ip_hash AND o.user_id <> i.user_id) AS other_users_same_ip
FROM giveaway_ips i
WHERE i.user_id = '<winner_user_id>';

--   6d the friends they were credited for — each one is a mini-audit
SELECT l.ref_id AS friend, fp.username, fp.created_at, fe.risk_score, fe.risk_level,
       fe.review_verdict, COUNT(*) AS days_credited
FROM giveaway_points_ledger l
JOIN profiles fp ON fp.id = l.ref_id
LEFT JOIN giveaway_entries fe ON fe.user_id = l.ref_id
WHERE l.user_id = '<winner_user_id>' AND l.source = 'referral_day'
GROUP BY 1, 2, 3, 4, 5, 6
ORDER BY fe.risk_score DESC NULLS LAST;

-- Step 7 — if the dossier fails, exclude and redraw with the SAME seed
-- (the ticket space changes, so the pick changes deterministically):
--   SELECT giveaway_review_resolve('<winner_user_id>', 'exclude', 'failed winner audit: <why>');
--   SELECT giveaway_pick_winner('<published seed>');

-- Step 8 — close the books (flip the switch; keeps every row for the record)
--   UPDATE giveaway_config SET value = 'false', updated_at = now() WHERE key = 'active';
