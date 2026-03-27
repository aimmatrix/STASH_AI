-- Migration: Create category_budgets table
-- Run this in your Supabase SQL Editor

CREATE TABLE IF NOT EXISTS category_budgets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    category_name TEXT NOT NULL,
    monthly_limit NUMERIC NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id, category_name)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_category_budgets_user_id ON category_budgets(user_id);

-- RLS
ALTER TABLE category_budgets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own category budgets" ON category_budgets;
CREATE POLICY "Users can view their own category budgets"
    ON category_budgets FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own category budgets" ON category_budgets;
CREATE POLICY "Users can insert their own category budgets"
    ON category_budgets FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own category budgets" ON category_budgets;
CREATE POLICY "Users can update their own category budgets"
    ON category_budgets FOR UPDATE
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own category budgets" ON category_budgets;
CREATE POLICY "Users can delete their own category budgets"
    ON category_budgets FOR DELETE
    USING (auth.uid() = user_id);
