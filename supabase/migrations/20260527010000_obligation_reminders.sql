-- Per-obligation payment reminders (client-scheduled local notifications).

ALTER TABLE obligations
    ADD COLUMN IF NOT EXISTS reminders_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS reminder_lead_days INTEGER[] NOT NULL DEFAULT ARRAY[7, 3, 1, 0]
        CHECK (
            COALESCE(array_length(reminder_lead_days, 1), 0) BETWEEN 1 AND 5
            AND array_position(reminder_lead_days, NULL) IS NULL
            AND reminder_lead_days <@ ARRAY[
                0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
                10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
                20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30
            ]::INTEGER[]
        );

COMMENT ON COLUMN obligations.reminders_enabled IS
    'When true, the app schedules local push reminders before next_due_date.';
COMMENT ON COLUMN obligations.reminder_lead_days IS
    'Days before next_due_date to fire reminders. Default [7,3,1,0].';
