-- Run the MacBook Neo giveaway from 00:00 UK time on 5 September 2026
-- until 00:00 UK time on 1 October 2026. The UK is on BST (UTC+1)
-- at both instants.
INSERT INTO public.giveaway_config (key, value) VALUES
    ('starts_at', '"2026-09-04T23:00:00Z"'::jsonb),
    ('ends_at',   '"2026-09-30T23:00:00Z"'::jsonb)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
