-- ============================================================================
-- Back-to-school MacBook Neo giveaway — close-of-promo audit + draw
-- ============================================================================
-- Run BY HAND (Supabase SQL editor, as postgres/service role) after ends_at.
-- NOT a migration, never auto-applied. Read-only apart from steps 5 and 8.
--
-- FLOW: recompute every risk score (POST giveaway {action:'recompute'} as an
--       admin) → 1–4 read-only → clear the review queue in the app
--       (stashai://giveaway/review) → 5 CLOSE THE BOOKS → 6 pick with a
--       PUBLISHED seed → 7 dossier on the winner → identity/age/guardian check
--       off-platform → ship.
--
-- FROZEN TICKET SPACE: every ledger row carries `phase`. Main-draw rows can
-- only be minted while giveaway_phase(now()) = 'main', i.e. before ends_at, so
-- once ends_at has passed the MacBook ticket space cannot change on its own
-- and the published seed reproduces the winner forever. Do NOT flip `active`
-- off before the main draw — that would also stop the retention window (round
-- two). The one thing that CAN still add a main row is a founder `adjustment`:
-- don't run one between drawing and publishing.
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
       SUM(quest_points) AS quest, SUM(streak_points) AS streak,
       SUM(voided_referral_points) AS voided_referral,
       SUM(retention_points) AS round_two_tickets
FROM giveaway_scores
GROUP BY 1, 2 ORDER BY 1, 2;

-- Step 3 — anything still awaiting review MUST be resolved before the draw.
-- risk_computed_at IS NULL is included on purpose: that entry was NEVER
-- SCORED (it just carries the 'ok' column default), so it needs the admin
-- recompute sweep and then a human, not a free pass into the draw.
SELECT e.user_id, p.username, e.risk_score, e.risk_level, e.risk_computed_at,
       e.risk_reasons, s.points
FROM giveaway_entries e
JOIN profiles p ON p.id = e.user_id
JOIN giveaway_scores s ON s.user_id = e.user_id
WHERE e.review_verdict IS NULL
  AND (e.risk_level IN ('review', 'excluded') OR e.risk_computed_at IS NULL)
ORDER BY e.risk_computed_at NULLS FIRST, e.risk_score DESC;

-- Step 4 — top 25 by tickets, with the referral share (a top entry whose
-- points are mostly referral_points deserves a second look before step 5)
SELECT s.user_id, p.username, p.age, s.effective_level, s.eligible,
       s.points, s.entry_points, s.daily_points, s.referral_points,
       s.voided_referral_points, s.friends_credited, s.risk_score
FROM giveaway_scores s
JOIN profiles p ON p.id = s.user_id
ORDER BY s.points DESC, s.entered_at ASC
LIMIT 25;

-- Step 5 — CONFIRM THE BOOKS ARE CLOSED. Must return 'retention' (or NULL if
-- round two is disabled) and true: the main window has passed and no main row
-- can be minted any more. Do NOT flip `active` here (see header).
SELECT public.giveaway_phase(now()) AS phase_now,
       now() >= (SELECT (value #>> '{}')::timestamptz FROM giveaway_config WHERE key = 'ends_at') AS main_window_closed;

-- Step 6 — THE DRAW. Replace the seed literally. Deterministic: same seed +
-- same scores = same winner. Re-run as many times as you like; it writes nothing.
--   SELECT giveaway_pick_winner('<published seed>');            -- = ('<seed>', 'main')

-- Step 7 — winner dossier (replace <winner_user_id>)
--   7a identity + age. A NULL or 0 age is UNKNOWN, not verified: those users
--      were allowed to enter and stay eligible on purpose (an onboarding quirk
--      writes 0), so a winner with p.age NULL or <= 0 MUST prove they are 16+
--      off-platform before the prize ships — there is no server-side evidence
--      of their age at all. 16–17 needs guardian consent BEFORE shipping;
--      stamp giveaway_entries.guardian_consent_at when you have it.
SELECT p.id, p.username, p.full_name, p.age, p.region_code, p.created_at,
       u.email, u.email_confirmed_at, u.last_sign_in_at,
       e.colour, e.entered_at, e.risk_score, e.risk_level, e.risk_reasons,
       e.review_verdict, e.guardian_consent_at
FROM profiles p
JOIN auth.users u ON u.id = p.id
JOIN giveaway_entries e ON e.user_id = p.id
WHERE p.id = '<winner_user_id>';

--   7b every device the winner used, and every OTHER entrant on those devices.
--      Cross-user linkage is install_id / vendor_id; device_hash only counts
--      on the install_id branch, because a hash written without a hardware id
--      is salted with the user_id (see deviceHashOf) and is a per-account key,
--      not a device key.
SELECT d.device_hash, d.install_id, d.vendor_id, d.model, d.is_physical, d.seen_count,
       (SELECT array_agg(DISTINCT o.user_id) FROM giveaway_devices o
         WHERE o.user_id <> d.user_id
           AND ((o.install_id IS NOT NULL AND o.install_id = d.install_id)
                OR (o.vendor_id IS NOT NULL AND o.vendor_id = d.vendor_id)
                OR (d.install_id IS NOT NULL AND o.device_hash = d.device_hash))) AS other_users_on_device
FROM giveaway_devices d
WHERE d.user_id = '<winner_user_id>';

--   7c IPs shared with other entrants (households are normal; 5+ is not)
SELECT i.ip_hash, i.seen_count,
       (SELECT COUNT(DISTINCT o.user_id) FROM giveaway_ips o
         WHERE o.ip_hash = i.ip_hash AND o.user_id <> i.user_id) AS other_users_same_ip
FROM giveaway_ips i
WHERE i.user_id = '<winner_user_id>';

--   7d the friends they were credited for — each one is a mini-audit
SELECT l.ref_id AS friend, fp.username, fp.created_at, fe.risk_score, fe.risk_level,
       fe.review_verdict, COUNT(*) AS days_credited
FROM giveaway_points_ledger l
JOIN profiles fp ON fp.id = l.ref_id
LEFT JOIN giveaway_entries fe ON fe.user_id = l.ref_id
WHERE l.user_id = '<winner_user_id>' AND l.source = 'referral_day'
GROUP BY 1, 2, 3, 4, 5, 6
ORDER BY fe.risk_score DESC NULLS LAST;

-- Step 8 — if the dossier fails, exclude and redraw with the SAME seed
-- (the ticket space changes, so the pick changes deterministically):
--   SELECT giveaway_review_resolve('<winner_user_id>', 'exclude', 'failed winner audit: <why>');
--   SELECT giveaway_pick_winner('<published seed>');

-- ============================================================================
-- Step 9 — ROUND TWO (retention draw), after retention_ends_at.
-- ============================================================================
-- Recompute + triage the queue again first (steps 1–3). Then confirm the
-- retention window has closed — phase must be NULL:
SELECT public.giveaway_phase(now()) AS phase_now,
       now() >= (SELECT NULLIF(value, 'null'::jsonb) #>> '{}' FROM giveaway_config WHERE key = 'retention_ends_at')::timestamptz AS round_two_closed;

-- Round-two field: who kept logging after the MacBook draw.
SELECT s.user_id, p.username, s.effective_level, s.eligible, s.retention_points, s.points AS main_points
FROM giveaway_scores s JOIN profiles p ON p.id = s.user_id
WHERE s.retention_points > 0
ORDER BY s.retention_points DESC, s.entered_at ASC
LIMIT 25;

-- The draw: a second PUBLISHED seed, over retention_points only. Same
-- eligibility rules; the phase is mixed into the hash so the same seed never
-- lands on the same ticket index in both draws.
--   SELECT giveaway_pick_winner('<published seed 2>', 'retention');
-- Then run the step-7 dossier on this winner too (7a–7d, swapping the id).
-- Only NOW close everything:
--   UPDATE giveaway_config SET value = 'false', updated_at = now() WHERE key = 'active';
