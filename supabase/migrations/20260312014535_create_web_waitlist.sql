CREATE TABLE IF NOT EXISTS web_waitlist (
    id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    email      TEXT NOT NULL,
    feature    TEXT NOT NULL DEFAULT 'general',
    position   INTEGER,
    source     TEXT DEFAULT 'web',
    joined_at  TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (email, feature)
);

CREATE OR REPLACE FUNCTION set_web_waitlist_position()
RETURNS TRIGGER AS $$
BEGIN
    NEW.position := (
        SELECT COALESCE(MAX(position), 0) + 1
        FROM web_waitlist
        WHERE feature = NEW.feature
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS web_waitlist_position_trigger ON web_waitlist;
CREATE TRIGGER web_waitlist_position_trigger
    BEFORE INSERT ON web_waitlist
    FOR EACH ROW EXECUTE FUNCTION set_web_waitlist_position();

CREATE INDEX IF NOT EXISTS idx_web_waitlist_feature ON web_waitlist (feature, position);

ALTER TABLE web_waitlist ENABLE ROW LEVEL SECURITY;

CREATE POLICY "web_waitlist_anon_select"
    ON web_waitlist FOR SELECT TO anon USING (true);