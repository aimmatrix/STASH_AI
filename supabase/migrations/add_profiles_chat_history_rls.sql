-- ============================================================================
-- Migration: Enable RLS on profiles & chat_history tables
-- Both tables were created without RLS — this is a critical security fix.
-- Edge Functions use serviceClient (service_role key) so they bypass RLS.
-- Safe to re-run (all operations are idempotent).
-- ============================================================================

-- ============================================================================
-- 1. PROFILES TABLE RLS
-- ============================================================================

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Users can only read their own profile
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
CREATE POLICY "Users can view own profile"
    ON profiles FOR SELECT
    USING (auth.uid() = id);

-- Users can only update their own profile
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
CREATE POLICY "Users can update own profile"
    ON profiles FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- Users can insert their own profile (needed for signup/onboarding)
DROP POLICY IF EXISTS "Users can insert own profile" ON profiles;
CREATE POLICY "Users can insert own profile"
    ON profiles FOR INSERT
    WITH CHECK (auth.uid() = id);

-- ============================================================================
-- 2. CHAT_HISTORY TABLE RLS
-- ============================================================================

ALTER TABLE chat_history ENABLE ROW LEVEL SECURITY;

-- Users can only read their own chat messages
DROP POLICY IF EXISTS "Users can view own chat history" ON chat_history;
CREATE POLICY "Users can view own chat history"
    ON chat_history FOR SELECT
    USING (auth.uid() = user_id);

-- Users can only insert their own chat messages
DROP POLICY IF EXISTS "Users can insert own chat history" ON chat_history;
CREATE POLICY "Users can insert own chat history"
    ON chat_history FOR INSERT
    WITH CHECK (auth.uid() = user_id);

-- Users can only update their own chat messages (e.g., conversation_id assignment)
DROP POLICY IF EXISTS "Users can update own chat history" ON chat_history;
CREATE POLICY "Users can update own chat history"
    ON chat_history FOR UPDATE
    USING (auth.uid() = user_id);

-- Users can only delete their own chat messages
DROP POLICY IF EXISTS "Users can delete own chat history" ON chat_history;
CREATE POLICY "Users can delete own chat history"
    ON chat_history FOR DELETE
    USING (auth.uid() = user_id);
