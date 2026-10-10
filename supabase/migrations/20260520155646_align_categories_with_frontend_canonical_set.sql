-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260520155646; name align_categories_with_frontend_canonical_set; statements array length 1, joined with newlines

-- Realign the categories table to match constants/Categories.ts so the
-- transaction_rules engine writes the SAME category strings the rest of the
-- app reads. Before this, the seed mixed "Dining"/"Groceries" with the
-- frontend's single "Food", and "Utilities" instead of "Bills". With zero
-- rules and zero transactions referencing the orphan names (verified before
-- running), this is a safe rewrite.

INSERT INTO public.categories (name) VALUES
    ('Food'),
    ('Housing'),
    ('Bills')
ON CONFLICT (name) DO NOTHING;

DELETE FROM public.categories
WHERE name IN ('Dining', 'Groceries', 'Utilities');

COMMENT ON TABLE public.categories IS 'Canonical transaction categories. Aligned 2026-05-20 with constants/Categories.ts. Set: Food, Transport, Housing, Bills, Shopping, Entertainment, Health, Subscriptions, Savings, Other, Income. Admin-managed; users get SELECT only.';
