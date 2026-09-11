-- The in-app creator-code field shows "e.g. CREATOR01" as its placeholder.
-- A real code shown as an example gets claimed by everyone who reads the hint
-- (that is exactly what happened with JSMCC), so the placeholder must never be
-- issuable. scripts/creator-promos.mjs refuses it too; this is the backstop.
ALTER TABLE public.creator_promo_codes
    DROP CONSTRAINT IF EXISTS creator_promo_codes_placeholder_reserved;
ALTER TABLE public.creator_promo_codes
    ADD CONSTRAINT creator_promo_codes_placeholder_reserved
    CHECK (upper(code) <> 'CREATOR01');
