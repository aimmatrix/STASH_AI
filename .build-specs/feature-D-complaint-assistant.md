# SPEC — Feature D: AI Complaint Assistant (Phase 1 of "beat the competitors" roadmap)

> Builder = Sonnet. Build STRICTLY to this spec. If reality differs from a stated path/signature/field, **STOP and report to Opus** — do not improvise architecture. Mechanical fixes (imports, types) within spec are fine.
> Branch: `feat/affordability-split-receipt` (already checked out — continue here; do NOT switch/commit/push).
> Do NOT apply the migration or deploy the edge function — Opus applies/deploys after review.
> OpenWolf is RETIRED — do NOT touch `.wolf/*`.

## WHY (context)
Market research (`MARKET_RESEARCH.md` §7) found **57% of UK adults find complaining to a financial firm "difficult or impossible"** — the single biggest unsolved gap, and one no competitor (YNAB/Monarch/Plum/Emma/Snoop/Copilot) addresses. This is STASH's differentiator and on-wedge ("the AI that does the work for you"). The user describes a problem → AI drafts a formal complaint + a plain-English summary of their rights → they review/edit → export/email → track status with escalation guidance.

**Trust rule (non-negotiable):** RIGHTS, DEADLINES, and ESCALATION PATHS come from deterministic code in `lib/complaints.ts` (unit-tested) — the LLM only drafts the *letter prose*. Never let the model invent a regulator, a statutory deadline, or a legal claim. Every AI output carries a "general guidance, not legal advice" disclosure.

## GATING (founder decision — LOCKED)
Pro feature with **1 free draft per user (lifetime)** behind feature flag `FEATURE_FLAGS.complaintAssistant`. Mirror the existing `consume_solon_call` "one free use" pattern. After the free draft, AI drafting returns 402 → paywall. Viewing/editing/tracking existing complaints is ALWAYS free (it's the user's own data).

---

## CONFIRMED ANCHORS (verified by Opus recon — do not re-investigate unless contradicted)

- **Free-use gating template:** `supabase/migrations/20260614000000_solon_free_call.sql` — adds guarded `profiles` columns + `consume_solon_call(p_user_id uuid) RETURNS TABLE(allowed bool, reason text, is_free_call bool)` (SECURITY DEFINER). A `guard_profile_entitlement_columns()` BEFORE-UPDATE trigger silently reverts client writes to entitlement columns. Client UX gate `canUseSolonCall()` in `lib/subscription.ts`. gemini-proxy calls the RPC via `authContext.serviceClient.rpc('consume_solon_call', { p_user_id })` and returns 402 `{ error, code:'pro_required', reason }` when `!allowed`.
- **gemini-proxy** (`supabase/functions/gemini-proxy/index.ts`): `FREE_ACTIONS` set (~L62), `PRO_ACTIONS` set (~L78), dispatch `switch (action)` (~L255), unknown-action 400 (~L135). `json(body,status,req)` helper (~L108). Auth: `if (PRO_ACTIONS.has(action)) requireProUser(req) else if (FREE_ACTIONS.has(action)) requireAuthenticatedUser(req)` (~L130) — both from `../_shared/auth.ts`; `authContext` has `.user.id` + `.serviceClient`. Gemini: `const genAI = new GoogleGenerativeAI(apiKey)` (~L121), `DEFAULT_GEMINI_MODEL='gemini-2.5-flash'` (~L10). **Text-action template = `ai_insights` (~L737):** `genAI.getGenerativeModel({ model:DEFAULT_GEMINI_MODEL, generationConfig:{ temperature:0.4, maxOutputTokens:8192, responseMimeType:'application/json', ...({thinkingConfig:{thinkingBudget:0}} as any) }})`; `result = (await model.generateContent(prompt)).response.text()`; slice first `{`..last `}` for truncation repair.
- **Atlas types:** `lib/gemini_v2.ts` `AtlasResponse` (~L501) `type: 'chat'|'simulation'|'cascade'|'affordability'`; has `affordability_data?` block (~L519). `getAtlasResponse(history, context, userMessage, persona, opts)` (~L727). Atlas system prompt + output JSON schema block live in the `atlas_chat` case of gemini-proxy (~L353–497); the affordability type was added there as a precedent (~L345–351, ~L474).
- **Render:** `app/assistant/[id].tsx` `renderMessage` (~L1815) parses `safeParseGeminiResponse(item.content)` (from `lib/api/geminiWrapper.ts`) then branches on `parsed?.type` — affordability (~L1835), cascade (~L1901), simulation (~L1912), default chat bubble (~L1925). Add a `complaint` branch alongside.
- **Pro status (client):** `context/ProStatusContext.tsx` → `useProStatus()` → `{ viewerIsPro, openPaywall(featureKey?), refreshProStatus }`.
- **RLS migration template:** `supabase/migrations/20260622000001_financial_personality.sql` — `CREATE TABLE IF NOT EXISTS ...; ALTER TABLE ... ENABLE ROW LEVEL SECURITY; CREATE POLICY ... FOR SELECT TO authenticated USING (auth.uid()=user_id);` + SECURITY DEFINER RPCs with `REVOKE ALL ... FROM public, anon; GRANT EXECUTE ... TO authenticated`.
- **i18n:** `constants/i18n/supplementalStrings.ts` `SUPPLEMENTAL_TRANSLATIONS: Partial<Record<LanguageCode, Record<string,string>>>`; 7 langs **ar, de, fr, es, it, nl, tr**. `translateUiString(text)` from `lib/i18n/translationStore.ts`.
- **Analytics:** `lib/analytics.ts` — `track(event, props?)` + `Analytics` object of named methods.
- **UI wrappers (MANDATORY):** import `Pressable` from `components/Pressable.tsx`, `TextInput` from `components/TextInput.tsx`.
- **transactions columns:** `id, user_id, amount(signed), merchant, category, type('expense'|'income'|'transfer'), is_one_off, created_at, currency?`. Recent-txn client query example in `lib/weeklyRecap.ts` (~L154).
- **featureFlags:** `constants/featureFlags.ts` already exists (from Feature A) with `FEATURE_FLAGS = { affordabilityEngine, productDiscovery, sponsoredProducts }`.

---

# D-BACKEND (build first)

## D0. `constants/featureFlags.ts` (EDIT)
Add one flag:
```ts
complaintAssistant: true,   // AI Complaint Assistant (Pro; 1 free draft/user)
```

## D1. Migration FILE (WRITE only — do NOT apply): `supabase/migrations/20260623000000_complaint_assistant.sql`

The guard-trigger body below is the **LIVE prod definition** (pulled via `pg_get_functiondef`) with the two new columns appended — use it verbatim; do NOT invent columns or reorder. The RPC mirrors the live `consume_solon_call` pattern (FOR UPDATE row lock + `is_pro AND period_end` Pro gate) but drops the 7-day/30-min windows since the complaint free draft is **1 per user, lifetime**.

Contents:
```sql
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
```

## D2. gemini-proxy `complaint_draft` action (EDIT `supabase/functions/gemini-proxy/index.ts`)
- Add `'complaint_draft'` to **FREE_ACTIONS** (free users must REACH it so the RPC can grant the 1 free draft; the case itself enforces gating).
- Add `case 'complaint_draft':` before the unknown-action 400. Steps:
  1. `const grant = (await authContext.serviceClient.rpc('consume_complaint_draft', { p_user_id: authContext.user.id })).data?.[0];`
  2. `if (!grant?.allowed) return json({ error: 'Upgrade to STASH Pro for unlimited complaint drafts.', code: 'pro_required', reason: grant?.reason ?? 'free_draft_spent' }, 402, req);`
  3. Payload `{ issueType, issueLabel, merchant='', amount=null, currency='GBP', dateOfIssue='', description='', desiredOutcome='', userName='', region='', rightsSummary='', escalation='' }`. **`rightsSummary` + `escalation` are passed IN from the client** (computed deterministically by `lib/complaints.ts`) — the model must NOT invent them; instruct it to weave the provided rights/escalation text verbatim into the letter and rights summary.
  4. Prompt (refine wording, keep JSON contract exact):
     > "You are a consumer-rights complaint-letter writer for a personal finance app. Draft a firm, polite, FORMAL complaint on the user's behalf. CONTEXT: issue type={issueLabel}; merchant/firm={merchant}; amount={currency}{amount}; date={dateOfIssue}; user's account name={userName}; region={region}. WHAT HAPPENED (user's words): {description}. DESIRED OUTCOME: {desiredOutcome}. AUTHORITATIVE RIGHTS (use VERBATIM, do not alter or invent others): {rightsSummary}. ESCALATION PATH (state verbatim if provided): {escalation}. RULES: professional business-letter tone; reference the facts given; do NOT fabricate account numbers, dates, regulators, or statutory deadlines beyond those provided; if a detail is missing use a clearly-bracketed placeholder like [account number]; keep under ~350 words; end by stating the desired outcome and a reasonable response timeframe. Return ONLY JSON: {\"subject\":string,\"body\":string,\"rights_summary\":string,\"key_points\":string[]}."
  5. Model = `DEFAULT_GEMINI_MODEL`, `generationConfig:{ temperature:0.4, maxOutputTokens:4096, responseMimeType:'application/json', ...({thinkingConfig:{thinkingBudget:0}} as any) }`. Generate, slice first `{`..last `}`, fallback `'{"subject":"","body":"","rights_summary":"","key_points":[]}'`, `return json({ result, is_free_draft: grant.is_free_draft }, 200, req)`.

## D3. `lib/complaints.ts` (NEW, PURE — no Date.now() inside pure fns; pass `now` in. Unit-tested)
The trustworthy deterministic core. Export:
```ts
export type ComplaintIssueType =
  | 'unauthorized_charge' | 'double_charge' | 'subscription_cancellation'
  | 'unfair_fee' | 'poor_service' | 'billing_error' | 'refund_refused' | 'other';
export type ComplaintStatus = 'draft'|'sent'|'awaiting_response'|'resolved'|'escalated';
export interface ComplaintIssue { type: ComplaintIssueType; label: string; promptHint: string; }
export const COMPLAINT_ISSUES: ComplaintIssue[];        // catalog of the 8 above with human labels + a hint shown in the describe step
export interface RightsInfo { rightsSummary: string; escalation: string; responseDeadlineDays: number | null; regulator: string | null; }
export function getRightsInfo(issueType: ComplaintIssueType, region: string): RightsInfo;
export const FOS_DEADLINE_DAYS = 56;                    // UK: firm has 8 weeks before you can escalate to the Financial Ombudsman
export function canEscalate(status: ComplaintStatus, sentAtISO: string | null, nowISO: string, region: string): boolean;
export function daysUntilEscalation(sentAtISO: string | null, nowISO: string, region: string): number | null;
export function nextStatuses(status: ComplaintStatus): ComplaintStatus[];   // legal status transitions for the tracker UI
export function validateComplaintInput(i: { issueType: string; description: string }): { ok: boolean; error?: string };
```
Logic:
- `COMPLAINT_ISSUES`: the 8 types with concise English labels (e.g. `unauthorized_charge`→"Unauthorised charge", `double_charge`→"Charged twice", `subscription_cancellation`→"Couldn't cancel a subscription", `unfair_fee`→"Unfair fee", `refund_refused`→"Refund refused", `billing_error`→"Billing error", `poor_service`→"Poor service", `other`→"Something else") + a one-line promptHint each.
- `getRightsInfo`: **region-aware, deterministic, conservative.** For `region` indicating UK/GB (case-insensitive match on 'UK','GB','United Kingdom','England','Scotland','Wales','Northern Ireland'): `regulator='the Financial Ombudsman Service (FOS)'`, `responseDeadlineDays=FOS_DEADLINE_DAYS`, `escalation='If the firm does not resolve your complaint within 8 weeks, or you are unhappy with their final response, you can refer it free of charge to the Financial Ombudsman Service.'`, and a per-issue `rightsSummary` (e.g. unauthorized/double charge → reference the right to a refund of unauthorised payments and to have errors corrected; subscription_cancellation → right to clear cancellation and to not be charged after a valid cancellation; unfair_fee → right to challenge fees and request a breakdown). Keep each rightsSummary to 1–3 plain sentences, generic enough to be accurate, NEVER citing a specific statute number. For any non-UK region: `regulator=null`, `responseDeadlineDays=null`, `escalation='Keep a written record. If the firm does not resolve your complaint in a reasonable time, ask for its final response and escalate to the relevant financial regulator or ombudsman in your country.'`, generic per-issue rightsSummary. ALWAYS append nothing legal-specific you can't stand behind.
- `canEscalate`: true only when `status==='awaiting_response'` (or 'sent') AND region has a deadline AND `daysUntilEscalation<=0`.
- `daysUntilEscalation`: if no deadline or no sentAt → null; else `deadlineDays - floor((now - sentAt)/86400000)`.
- `nextStatuses`: draft→[sent]; sent→[awaiting_response,resolved]; awaiting_response→[resolved,escalated]; escalated→[resolved]; resolved→[].
- `validateComplaintInput`: require a known issueType and `description.trim().length >= 10` else `{ok:false,error:'Add a bit more detail so I can draft a strong complaint.'}`.

### D3-TESTS `__tests__/complaints.test.ts` (NEW, ≥12 assertions)
Cover: every issue has a label+hint; getRightsInfo UK has FOS + 56-day deadline + non-empty escalation; getRightsInfo non-UK has null regulator/deadline + generic escalation; rightsSummary never empty; canEscalate false before 56 days, true at/after when awaiting_response, false when draft/resolved regardless of time; daysUntilEscalation math (sent 60 days ago → negative; 10 days ago → 46; null when no sentAt or non-UK); nextStatuses transitions; validateComplaintInput rejects short/empty + unknown type, accepts a good one.

## D4. `lib/complaintService.ts` (NEW — client orchestration, NOT pure)
```ts
export interface DraftedComplaint { subject: string; body: string; rightsSummary: string; keyPoints: string[]; isFreeDraft: boolean; }
export interface ComplaintRow { /* mirror the complaints table columns, camelCased */ }
export async function draftComplaint(params: {
  issueType: ComplaintIssueType; issueLabel: string; merchant?: string; amount?: number|null;
  currency: string; dateOfIssue?: string; description: string; desiredOutcome?: string;
  userName?: string; region?: string;
}): Promise<DraftedComplaint>;                  // builds rights via getRightsInfo, calls invokeGeminiProxy('complaint_draft', {...incl rightsSummary+escalation}); throws ProRequiredError on 402 (reuse lib/functionsErrorInfo.ts isProRequiredError)
export async function saveComplaint(row: Partial<ComplaintRow>): Promise<ComplaintRow>;   // supabase insert (RLS owner)
export async function listComplaints(): Promise<ComplaintRow[]>;
export async function updateComplaintStatus(id: string, status: ComplaintStatus): Promise<void>;  // also stamps sent_at/resolved_at appropriately
export async function deleteComplaint(id: string): Promise<void>;
```
- Reuse the existing gemini invoke wrapper (grep `invokeGeminiProxy` in `lib/gemini_v2.ts`) and the existing supabase client import used elsewhere in `lib/`.
- 402 handling: classify via `lib/functionsErrorInfo.ts` `isProRequiredError` (per project convention — never console.error a Pro 402). Surface a typed error the UI maps to `openPaywall`.

## D5. AtlasResponse `complaint` type (EDIT)
- `lib/gemini_v2.ts`: extend `AtlasResponse.type` union with `'complaint'`; add optional field:
  ```ts
  complaint_data?: { issue_type: string; merchant: string | null; amount: number | null; suggested_description: string | null } | null;
  ```
  (getAtlasResponse returns the parsed object; just widen the type — additive, keep all existing types working.)
- `supabase/functions/gemini-proxy/index.ts` `atlas_chat` system prompt (the JSON-schema block ~L474): add `complaint` to the documented `type` union and add a `complaint_data` block to the schema example (mirror how `affordability` was added). Add a rules paragraph:
  > "If the user describes a problem with a company/charge they want to dispute or complain about (e.g. 'I was charged twice by X', 'Netflix won't let me cancel', 'I want a refund from Y', 'this fee is unfair'), respond with type 'complaint'. Set complaint_data.issue_type to one of: unauthorized_charge, double_charge, subscription_cancellation, unfair_fee, poor_service, billing_error, refund_refused, other. Set merchant/amount if stated (else null). Set suggested_description to a one-sentence neutral summary of their problem. Keep text_reply to ONE short empathetic sentence offering to draft a formal complaint — DO NOT write the complaint itself here. simulation_data, cascade_data, affordability_data must be null."

## D-BACKEND GATE
`npx tsc --noEmit` (grep ONLY the changed files — project has ~52 pre-existing unrelated errors; new files must add 0). `npx jest __tests__/complaints.test.ts`. `npx eslint lib/complaints.ts lib/complaintService.ts constants/featureFlags.ts`. Report RAW output + paste `lib/complaints.ts` (getRightsInfo + canEscalate) + the `complaint_draft` case + the migration file + any STOP/deviation. Do NOT deploy/apply.

---

# D-UI (build after D-BACKEND review passes)

## D6a. `components/ComplaintCard.tsx` (NEW) — the in-chat Atlas entry card
- Match the visual language of `components/AffordabilityCard.tsx` / `SimulationCard.tsx` (read one first for tokens).
- Props: `{ data: { issue_type; merchant; amount; suggested_description }; currencySymbol: string; onStartDraft: () => void; }`.
- Render: a small card — icon ⚖️/🏛️, title `translateUiString('Draft a complaint')`, a one-line summary of the detected issue (merchant + amount if present), and a primary `Pressable` "Draft my complaint" → `onStartDraft`. Subtle disclosure line: `translateUiString('General guidance, not legal advice.')`.

## D6b. `app/complaints/new.tsx` (NEW) — composer stepper
Local state `step: 'describe'|'drafting'|'review'`. Use `Pressable` (components/Pressable.tsx), `TextInput` (components/TextInput.tsx), `parseMoneyInput` for amount, `translateUiString`. Read currency/region/userName from existing profile hooks (grep how another screen sources `currency_symbol`/`region`/name — reuse, don't add fetches). Accepts optional route params to prefill from Atlas (`issueType, merchant, amount, description`).
1. **describe:** issue-type chooser (chips from `COMPLAINT_ISSUES`), merchant input, amount input (parseMoneyInput), date (optional), a multiline "what happened" (`description`), desired-outcome input. "Draft my complaint" button → validate via `validateComplaintInput`; if invalid show the error. On valid:
   - Gate check: if `!FEATURE_FLAGS.complaintAssistant` hide entry entirely. Pro/free is enforced server-side, but pre-check UX: it's fine to attempt; on `ProRequiredError` call `openPaywall('complaint_assistant')`.
   - → step 'drafting'; call `draftComplaint(...)`. `Analytics.complaintDraftRequested({ issue_type })`.
2. **drafting:** loader (reuse an existing animation/spinner; a simple ActivityIndicator with copy "Drafting your complaint…" is acceptable). On success → step 'review' with the drafted subject/body/rights. On `ProRequiredError` → `openPaywall('complaint_assistant')` and return to 'describe'. `Analytics.complaintDrafted({ issue_type, is_free_draft })`.
3. **review:** editable subject + editable body (multiline) + a read-only "Your rights" panel (`rightsSummary` from the draft, which already incorporates `getRightsInfo`) + the escalation line. Buttons:
   - **Copy** (expo-clipboard if available; else share) → `Analytics.complaintCopied(...)`.
   - **Email it** → `expo-mail-composer` if installed else `Linking.openURL('mailto:?subject=...&body=...')`. (Grep whether `expo-mail-composer` is a dep; if not, use mailto.)
   - **Save & track** → `saveComplaint({...fields, subject, body, rightsSummary, status:'draft'})` then `router.replace('/complaints')`. `Analytics.complaintSaved(...)`.
   - Disclosure footer always visible.

## D6c. `app/complaints/index.tsx` (NEW) — tracker list
- `listComplaints()` on focus. Each row: merchant/issue label, amount, status pill, created date. Tapping a row opens a detail/edit (can reuse `new.tsx` in an "edit" mode via param, OR a lightweight inline status changer — keep Phase 1 simple: row shows status + a status-change control offering `nextStatuses(status)` via `updateComplaintStatus`).
- When a complaint is `awaiting_response`/`sent` and `canEscalate(...)` is true, show an amber "Ready to escalate to {regulator}" hint; if `daysUntilEscalation>0`, show "You can escalate in N days." (Compute with `new Date().toISOString()` as now at call site — fine in the component.)
- Empty state: a short explainer + "New complaint" CTA → `/complaints/new`.
- Header "New complaint" button → `/complaints/new`.

## D6d. Wire entry points
- **Atlas chat:** in `app/assistant/[id].tsx` `renderMessage`, add a branch: when `parsed?.type === 'complaint'`, render the `text_reply` bubble THEN `<ComplaintCard data={parsed.complaint_data} currencySymbol={...} onStartDraft={() => router.push({ pathname:'/complaints/new', params:{ issueType: data.issue_type, merchant: data.merchant ?? '', amount: data.amount ?? '', description: data.suggested_description ?? '' } })} />`. Guard for `parsed.complaint_data` null (fall back to plain bubble).
- **A discoverable home for it:** add a "Complaints" entry where the other tools live. Grep how the audit tab / a tools/more menu lists features (e.g. a card on `app/(tabs)/audit.tsx` or a row in a settings/tools list) and add a "Complaint Assistant" item → `/complaints`. If the right host is unclear, add the entry to the most tool-like existing list and STOP-report where you put it.

## D7. Analytics (EDIT `lib/analytics.ts`)
Add to `Analytics`:
```ts
complaintDraftRequested: (p: { issue_type: string }) => track('complaint_draft_requested', p),
complaintDrafted: (p: { issue_type: string; is_free_draft: boolean }) => track('complaint_drafted', p),
complaintCopied: (p: { issue_type: string }) => track('complaint_copied', p),
complaintEmailed: (p: { issue_type: string }) => track('complaint_emailed', p),
complaintSaved: (p: { issue_type: string }) => track('complaint_saved', p),
complaintStatusChanged: (p: { from: string; to: string }) => track('complaint_status_changed', p),
complaintPaywallHit: () => track('complaint_paywall_hit'),
```

## D8. i18n ×7 (EDIT `constants/i18n/supplementalStrings.ts`)
Add genuine native translations (ar/de/fr/es/it/nl/tr) for ALL new English UI strings: `Draft a complaint`, `Draft my complaint`, `General guidance, not legal advice.`, `Complaint Assistant`, `New complaint`, issue labels (the 8), `What happened?`, `Which company?`, `Amount (optional)`, `When did it happen?`, `What outcome do you want?`, `Drafting your complaint…`, `Your rights`, `Copy`, `Email it`, `Save & track`, status labels (`Draft`,`Sent`,`Awaiting response`,`Resolved`,`Escalated`), `Ready to escalate to {regulator}`, `You can escalate in {days} days.`, and the empty-state explainer. Keep `{...}` placeholders verbatim. If unsure of a translation provide a best-effort native one — do NOT leave English.

## D-UI GATE
`npx tsc --noEmit` (grep changed files — 0 new). `npx eslint app/complaints/new.tsx app/complaints/index.tsx components/ComplaintCard.tsx`. Report RAW + the step structure of `new.tsx` + how it calls `draftComplaint`/`saveComplaint` + the renderMessage complaint branch + where you put the discoverable entry point + any STOP. Simulator build is run separately by the verification dispatch.

---

## REPORT AT END (to Opus)
What shipped; tests passing; the migration (flag for prod apply + the guard-trigger TODO); a **FOUNDER-DECISIONS** list: free-draft = 1 lifetime (tunable), gating flag default ON, email vs mailto choice, the discoverable entry-point location, and anything deferred (e.g. server-side "follow up on your complaint" reminder push — DEFERRED to a later sub-spec, mirror Feature B's deferred merchant push).
