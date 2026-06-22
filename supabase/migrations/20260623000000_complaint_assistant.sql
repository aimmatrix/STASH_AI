-- Feature D: AI Complaint Assistant — gating columns + complaints table + RPCs.

-- 1) "1 free draft per user (lifetime)" gating columns on profiles (server-only, guarded).
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS complaint_free_used    boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS complaint_free_used_at timestamptz;

-- 1b) Extend the entitlement guard so clients cannot reset their own free-draft flag.
--     (Verbatim live prod body + the two new columns appended.)
CREATE OR REPLACE FUNCTION public.guard_profile_entitlement_columns()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if current_user in ('authenticated', 'anon') then
    new.is_pro                          := old.is_pro;
    new.subscription_status             := old.subscription_status;
    new.subscription_current_period_end := old.subscription_current_period_end;
    new.subscription_tier               := old.subscription_tier;
    new.subscription_expires_at         := old.subscription_expires_at;
    new.solon_free_call_used            := old.solon_free_call_used;
    new.solon_free_call_used_at         := old.solon_free_call_used_at;
    new.referral_pro_until              := old.referral_pro_until;
    new.referred_by                     := old.referred_by;
    new.referral_reward_granted_at      := old.referral_reward_granted_at;
    new.complaint_free_used             := old.complaint_free_used;
    new.complaint_free_used_at          := old.complaint_free_used_at;
  end if;
  return new;
end;
$function$;

-- 2) consume_complaint_draft: gate AI drafting. Pro = unlimited; free = 1 lifetime.
CREATE OR REPLACE FUNCTION public.consume_complaint_draft(p_user_id uuid)
RETURNS TABLE(allowed boolean, reason text, is_free_draft boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_is_pro     boolean;
  v_period_end timestamptz;
  v_used       boolean;
  v_now        timestamptz := now();
BEGIN
  IF p_user_id IS NULL THEN
    RETURN QUERY SELECT false, 'no_user'::text, false; RETURN;
  END IF;

  SELECT COALESCE(is_pro,false), subscription_current_period_end, COALESCE(complaint_free_used,false)
    INTO v_is_pro, v_period_end, v_used
  FROM profiles WHERE id = p_user_id FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'no_profile'::text, false; RETURN;
  END IF;

  IF v_is_pro AND (v_period_end IS NULL OR v_period_end > v_now) THEN
    RETURN QUERY SELECT true, 'pro'::text, false; RETURN;
  END IF;

  IF v_used THEN
    RETURN QUERY SELECT false, 'free_draft_spent'::text, false; RETURN;
  END IF;

  UPDATE profiles SET complaint_free_used = true, complaint_free_used_at = v_now WHERE id = p_user_id;
  RETURN QUERY SELECT true, 'free_draft_started'::text, true;
END;
$$;
REVOKE ALL ON FUNCTION public.consume_complaint_draft(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.consume_complaint_draft(uuid) TO authenticated, service_role;

-- 3) complaints table — user-owned, client-writable via RLS (like goals/journals).
CREATE TABLE IF NOT EXISTS public.complaints (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  issue_type      text NOT NULL DEFAULT 'other',
  merchant        text,
  amount          numeric,
  currency        text,
  region          text,                 -- region at filing time; fixes escalation path even if user later switches country
  date_of_issue   date,
  description     text NOT NULL DEFAULT '',
  desired_outcome text,
  subject         text,
  body            text,                 -- the editable drafted letter
  rights_summary  text,
  status          text NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft','sent','awaiting_response','resolved','escalated')),
  sent_at         timestamptz,
  resolved_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_complaints_user_created ON public.complaints(user_id, created_at DESC);

ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS complaints_select_own ON public.complaints;
CREATE POLICY complaints_select_own ON public.complaints FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS complaints_insert_own ON public.complaints;
CREATE POLICY complaints_insert_own ON public.complaints FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS complaints_update_own ON public.complaints;
CREATE POLICY complaints_update_own ON public.complaints FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS complaints_delete_own ON public.complaints;
CREATE POLICY complaints_delete_own ON public.complaints FOR DELETE TO authenticated USING (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.complaints TO authenticated;

-- keep updated_at fresh
CREATE OR REPLACE FUNCTION public.touch_complaints_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
DROP TRIGGER IF EXISTS trg_complaints_updated_at ON public.complaints;
CREATE TRIGGER trg_complaints_updated_at BEFORE UPDATE ON public.complaints
  FOR EACH ROW EXECUTE FUNCTION public.touch_complaints_updated_at();
