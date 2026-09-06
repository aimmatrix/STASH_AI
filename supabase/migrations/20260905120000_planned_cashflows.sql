-- Dated funding and accommodation instalments. These are plans, never ledger entries.
CREATE TABLE IF NOT EXISTS public.planned_cashflows (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    label text NOT NULL CHECK (length(trim(label)) BETWEEN 1 AND 120),
    direction text NOT NULL CHECK (direction IN ('income', 'expense')),
    source text NOT NULL DEFAULT 'other' CHECK (source IN ('student_finance', 'wages', 'bursary', 'family', 'rent', 'bill', 'other')),
    amount numeric CHECK (amount > 0 AND amount <= 10000000),
    currency_code text NOT NULL CHECK (currency_code ~ '^[A-Z]{3}$'),
    due_date date NOT NULL,
    status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'recorded', 'cancelled')),
    transaction_id uuid REFERENCES public.transactions(id) ON DELETE SET NULL,
    origin_key text,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (direction = 'income' OR amount IS NOT NULL),
    UNIQUE (user_id, origin_key)
);
CREATE INDEX IF NOT EXISTS planned_cashflows_user_date ON public.planned_cashflows(user_id, due_date);
CREATE UNIQUE INDEX IF NOT EXISTS planned_cashflows_one_match ON public.planned_cashflows(user_id, transaction_id) WHERE status = 'recorded' AND transaction_id IS NOT NULL;
ALTER TABLE public.planned_cashflows ENABLE ROW LEVEL SECURITY;
CREATE POLICY planned_cashflows_owner ON public.planned_cashflows FOR ALL TO authenticated
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id AND
        (transaction_id IS NULL OR EXISTS (SELECT 1 FROM public.transactions t WHERE t.id = transaction_id AND t.user_id = auth.uid())));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.planned_cashflows TO authenticated;
COMMENT ON TABLE public.planned_cashflows IS 'User-confirmed dates and amounts; never credit a wallet. Match recorded payments to transactions.';
-- Applied to live 2026-09-06. The original onboarding backfill into subscriptions was dropped:
-- it targeted a non-existent subscriptions.source column and had zero candidate rows.
NOTIFY pgrst, 'reload schema';
