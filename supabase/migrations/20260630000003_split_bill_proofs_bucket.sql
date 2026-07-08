-- Private bucket for optional payment-screenshot proofs. Object path:
-- <split_bill_id>/<participant_id>/<key>.<ext> -> first segment is the bill id.
-- Read = bill creator OR a participant of the bill (via the anti-recursion
-- SECURITY DEFINER helpers). Writes mostly via the service-role edge fn.
INSERT INTO storage.buckets (id, name, public)
VALUES ('split-bill-proofs', 'split-bill-proofs', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "split_bill_proofs_select" ON storage.objects;
CREATE POLICY "split_bill_proofs_select" ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id = 'split-bill-proofs'
        AND (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
        AND (
            public._split_bill_is_creator(((storage.foldername(name))[1])::uuid)
            OR public._split_bill_has_participant(((storage.foldername(name))[1])::uuid)
        )
    );

DROP POLICY IF EXISTS "split_bill_proofs_insert" ON storage.objects;
CREATE POLICY "split_bill_proofs_insert" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'split-bill-proofs'
        AND owner = auth.uid()
        AND (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
        AND public._split_bill_has_participant(((storage.foldername(name))[1])::uuid)
    );

DROP POLICY IF EXISTS "split_bill_proofs_delete" ON storage.objects;
CREATE POLICY "split_bill_proofs_delete" ON storage.objects
    FOR DELETE TO authenticated
    USING (bucket_id = 'split-bill-proofs' AND owner = auth.uid());
