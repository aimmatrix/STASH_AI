-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260621013053; name split_line_items_and_claims; statements array length 1, joined with newlines


CREATE TABLE IF NOT EXISTS public.split_line_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  split_bill_id uuid NOT NULL REFERENCES public.split_bills(id) ON DELETE CASCADE,
  name text NOT NULL,
  quantity numeric NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price numeric NOT NULL CHECK (unit_price >= 0),
  line_total numeric NOT NULL CHECK (line_total >= 0),
  currency text NOT NULL DEFAULT 'GBP',
  kind text NOT NULL DEFAULT 'item' CHECK (kind IN ('item','tax','service','discount')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_split_line_items_bill ON public.split_line_items(split_bill_id);

CREATE TABLE IF NOT EXISTS public.split_item_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  line_item_id uuid NOT NULL REFERENCES public.split_line_items(id) ON DELETE CASCADE,
  participant_id uuid NOT NULL REFERENCES public.split_bill_participants(id) ON DELETE CASCADE,
  claimed_qty numeric NOT NULL DEFAULT 0 CHECK (claimed_qty >= 0),
  claimed_amount numeric NOT NULL DEFAULT 0 CHECK (claimed_amount >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (line_item_id, participant_id)
);
CREATE INDEX IF NOT EXISTS idx_split_item_claims_item ON public.split_item_claims(line_item_id);
CREATE INDEX IF NOT EXISTS idx_split_item_claims_participant ON public.split_item_claims(participant_id);

ALTER TABLE public.split_line_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.split_item_claims ENABLE ROW LEVEL SECURITY;

CREATE POLICY split_line_items_member_select ON public.split_line_items FOR SELECT
  USING (public._split_bill_is_creator(split_bill_id) OR public._split_bill_has_participant(split_bill_id));
CREATE POLICY split_line_items_creator_insert ON public.split_line_items FOR INSERT
  WITH CHECK (public._split_bill_is_creator(split_bill_id));
CREATE POLICY split_line_items_creator_update ON public.split_line_items FOR UPDATE
  USING (public._split_bill_is_creator(split_bill_id)) WITH CHECK (public._split_bill_is_creator(split_bill_id));
CREATE POLICY split_line_items_creator_delete ON public.split_line_items FOR DELETE
  USING (public._split_bill_is_creator(split_bill_id));

CREATE POLICY split_item_claims_member_select ON public.split_item_claims FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.split_line_items li WHERE li.id = line_item_id
    AND (public._split_bill_is_creator(li.split_bill_id) OR public._split_bill_has_participant(li.split_bill_id))));
CREATE POLICY split_item_claims_creator_insert ON public.split_item_claims FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.split_line_items li WHERE li.id = line_item_id AND public._split_bill_is_creator(li.split_bill_id)));
CREATE POLICY split_item_claims_creator_update ON public.split_item_claims FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.split_line_items li WHERE li.id = line_item_id AND public._split_bill_is_creator(li.split_bill_id)));
CREATE POLICY split_item_claims_creator_delete ON public.split_item_claims FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.split_line_items li WHERE li.id = line_item_id AND public._split_bill_is_creator(li.split_bill_id)));
