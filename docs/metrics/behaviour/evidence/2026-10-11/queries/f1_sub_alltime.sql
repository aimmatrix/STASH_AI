SELECT event, toString(properties.$lib) AS lib, count() AS ev, uniq(person_id) AS p, min(timestamp) AS first_ts, max(timestamp) AS last_ts
FROM events
WHERE event IN ('subscription_started','trial_started','free_trial_started','subscription_renewed','subscription_expired','subscription_billing_issue','subscription_cancelled','subscription_refunded','trial_converted','subscription_product_changed','purchases_restored','paywall_viewed','paywall_purchase_tapped','pro_gate_viewed','deep_link_opened','attribution_recorded','notification_opened')
  AND timestamp > toDateTime('2026-01-01 00:00:00')
GROUP BY event, lib ORDER BY event, lib LIMIT 200
