-- ============================================================================
-- Migration: Remove retired Yapily / TrueLayer token tables
-- ============================================================================
--
-- These providers are no longer used by the app. Drop their token-storage
-- tables so stale consent and OAuth tokens do not linger in the database.
-- ============================================================================

DROP TABLE IF EXISTS public.yapily_tokens CASCADE;
DROP TABLE IF EXISTS public.truelayer_tokens CASCADE;
