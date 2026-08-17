-- ============================================================================
-- Summer Challenge — weekly winner audit (run by hand, Supabase SQL editor)
-- ============================================================================
-- WHEN: after summer-week-close fires (Mon 00:05 London) and BEFORE paying
-- a prize. Payout is manual by design — this script is the audit checklist.
--
-- PREREQUISITES:
--   • Set :week below (the Monday key the cron wrote, e.g. '2026-09-07').
--   • Flag queue EMPTY for that week — triage flags first in the app at
--     stashai://summer/review (or via the summer-review fn). A pending flag
--     on a winner means audit cannot clear.
--
-- FLOW: run steps 1–4 read-only → eyeball the winner's shots via the review
-- screen (queue with status='approved' + user_id) → then run ONE of step 5's
-- statements. Prizes are paid by bank transfer AFTER audit_status='cleared';
-- stamp paid_at when the transfer is sent.

-- Step 0 — set the week under audit (edit in place; plain psql has no :vars
-- in the dashboard editor, so replace literally).
--   WEEK := '2026-09-07'

-- Step 1 — the closed week's snapshot (who won, current audit state).
SELECT week_key, winner_user_id, winner_squad_id, points, audit_status, paid_at
FROM summer_weeks
WHERE week_key = '2026-09-07';

-- Step 2 — any UNRESOLVED flags that week (must be zero before clearing;
-- p.username tells you if one belongs to the winner).
SELECT s.id, s.user_id, p.username, t.title, s.confidence, s.checks, s.created_at
FROM summer_submissions s
JOIN summer_tasks t ON t.id = s.task_id
LEFT JOIN profiles p ON p.id = s.user_id
WHERE s.status = 'flagged'
  AND t.day_key >= '2026-09-07'
  AND t.day_key <= to_char('2026-09-07'::date + 6, 'YYYY-MM-DD')
ORDER BY s.created_at;

-- Step 3 — the winner's week at a glance: per-day ledger vs the daily cap.
-- Replace <WINNER_USER_ID> from step 1. Anything over cap = bug, not cheating.
SELECT day_key, source, COUNT(*) AS rows, SUM(points) AS points
FROM summer_points_ledger
WHERE user_id = '<WINNER_USER_ID>'
  AND week_key = '2026-09-07'
GROUP BY day_key, source
ORDER BY day_key, source;

-- Step 4 — the winner's approved shots (then eyeball the photos in the
-- review screen: action=queue, status='approved', user_id=<WINNER_USER_ID>).
SELECT s.id, t.day_key, t.title, s.attempt_no, s.confidence,
       s.checks->>'ai_generated_suspicion' AS ai_susp,
       s.checks->>'gps' AS gps, s.points
FROM summer_submissions s
JOIN summer_tasks t ON t.id = s.task_id
WHERE s.user_id = '<WINNER_USER_ID>'
  AND s.status = 'approved'
  AND t.day_key >= '2026-09-07'
  AND t.day_key <= to_char('2026-09-07'::date + 6, 'YYYY-MM-DD')
ORDER BY t.day_key, s.created_at;

-- Step 4b — action-claim integrity: action tasks are verified against the
-- winner's own (client-writable) transactions, so a claim can be farmed by
-- logging expenses, claiming, then deleting them. The claim stores the counted
-- expense ids in checks->'claim'->'txn_ids'; this flags any claim whose logged
-- expenses no longer all exist (i.e. were deleted after the claim). Any hit =
-- treat that claim as fraudulent (revoke via the review screen before paying).
SELECT s.id AS submission_id, t.day_key, t.title,
       jsonb_array_length(s.checks->'claim'->'txn_ids') AS claimed_count,
       (SELECT COUNT(*) FROM transactions tx
        WHERE tx.id IN (
            SELECT (jsonb_array_elements_text(s.checks->'claim'->'txn_ids'))::uuid
        )) AS still_present
FROM summer_submissions s
JOIN summer_tasks t ON t.id = s.task_id
WHERE s.user_id = '<WINNER_USER_ID>'
  AND s.status = 'approved'
  AND t.kind = 'action'
  AND s.checks->'claim' ? 'txn_ids'
  AND t.day_key >= '2026-09-07'
  AND t.day_key <= to_char('2026-09-07'::date + 6, 'YYYY-MM-DD')
  AND jsonb_array_length(s.checks->'claim'->'txn_ids') <> (
      SELECT COUNT(*) FROM transactions tx
      WHERE tx.id IN (
          SELECT (jsonb_array_elements_text(s.checks->'claim'->'txn_ids'))::uuid
      )
  )
ORDER BY t.day_key;

-- Step 5 — verdict (run exactly ONE, after the eyeball pass):

-- 5a. CLEAR — winner is legitimate; pay, then stamp paid_at.
-- UPDATE summer_weeks SET audit_status = 'cleared'
-- WHERE week_key = '2026-09-07' AND audit_status = 'pending';
-- UPDATE summer_weeks SET paid_at = now()
-- WHERE week_key = '2026-09-07' AND audit_status = 'cleared' AND paid_at IS NULL;

-- 5b. OVERTURN — winner cheated. First revoke the guilty submissions via the
-- review screen/fn (summer_review_resolve handles ledger reversal + ban),
-- THEN re-derive the winner from the corrected ledger and update the row:
-- UPDATE summer_weeks SET audit_status = 'overturned' WHERE week_key = '2026-09-07';
-- SELECT user_id, SUM(points) AS pts
-- FROM summer_points_ledger WHERE week_key = '2026-09-07' AND squad_id IS NULL
-- GROUP BY user_id ORDER BY pts DESC LIMIT 5;   -- new solo standings
-- -- then set winner_user_id/points by hand from that result and audit again.
