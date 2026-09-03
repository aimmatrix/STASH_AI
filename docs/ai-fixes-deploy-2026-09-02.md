# AI response fixes — deploy runbook (2026-09-02)

Everything below touches LIVE prod (project `inilmwnucqhxdnznlidt`). Nothing in
this file has been applied. Run in order; each step is safe to stop after.

## 0. Why now

`gemini-2.5-flash-lite` was retired by Google on ~2026-09-01. Until step 2 lands,
`monthly_report`, `categorize_transactions` and `personality_summary` return
HTTP 500 in production (5 of 14 gemini-proxy calls failed on 2026-09-01).

## 1. Migration (telemetry + quota refund)

File: `supabase/migrations/20260902120000_ai_telemetry_and_refund.sql`

Creates `ai_calls` (service-role only), `ai_feedback` (RLS: own rows), the
`refund_atlas_message(uuid)` RPC (service role only) and a 90-day retention cron.

```bash
supabase db push --include-all
```

Or paste the file into the SQL editor. Then reload the API schema cache so the
client can write `ai_feedback`:

```sql
NOTIFY pgrst, 'reload schema';
```

Verify:

```sql
select has_function_privilege('anon', 'public.refund_atlas_message(uuid)', 'execute');   -- false
select has_function_privilege('service_role', 'public.refund_atlas_message(uuid)', 'execute'); -- true
select count(*) from public.ai_calls; -- 0
```

The edge functions tolerate the table/RPC being absent (they log and continue),
so function deploys can go first if you prefer, but you lose telemetry until
the migration is in.

## 2. Edge functions (in this order)

```bash
supabase functions deploy gemini-proxy
supabase functions deploy analyze-bank-statement
supabase functions deploy whisper-stt
supabase functions deploy tts-stream
supabase functions deploy solon-bench-gemini solon-bench-groq solon-bench-openai solon-bench-elevenlabs
```

`gemini-proxy` deploy removes the `uk_tax_chat` action. Older app builds that
still call it get a 400 "Unknown action" until they update; the UK tax card in
those builds already has the free calculator, only the chat button breaks. The
new client (this commit) routes GB through `tax_chat`.

## 3. Smoke tests after deploy

```bash
# retired-model path is gone: categorisation must return JSON, not 500
curl -s -X POST "$SUPABASE_URL/functions/v1/gemini-proxy" \
  -H "Authorization: Bearer $USER_JWT" -H "apikey: $ANON_KEY" -H "content-type: application/json" \
  -d '{"action":"categorize_transactions","payload":{"merchants":["TESCO STORES 3492","UBER TRIP"]}}'
```

Then in SQL, within a few minutes of real traffic:

```sql
select action, model, ok, error_class, fallback_used, count(*), round(avg(latency_ms)) as avg_ms
from public.ai_calls where created_at > now() - interval '1 hour'
group by 1,2,3,4,5 order by 6 desc;
```

Expect `ok = true` rows for `categorize_transactions` on `gemini-flash-lite-latest`
and `atlas_chat` on `gemini-2.5-flash`. Any `error_class = 'model_404'` row means
the pinned primary retired too; the call will already have succeeded on the
fallback (`fallback_used = true`) but bump `DEFAULT_GEMINI_MODEL` after re-running
`node scripts/ai-model-bench.mjs`.

## 4. Client

Ship with the next EAS build. Server changes are backward compatible except the
`uk_tax_chat` removal noted above.

## 5. Watch for a week

```sql
-- reply quality: thumbs
select surface, rating, count(*) from public.ai_feedback
where created_at > now() - interval '7 days' group by 1,2 order by 1,2;

-- silent-failure classes that used to be invisible
select action, error_class, count(*) from public.ai_calls
where ok = false and created_at > now() - interval '7 days' group by 1,2 order by 3 desc;
```
