# Bank Import Regression Investigation

**Date:** 2026-04-23
**Feature:** Pro bank statement analysis (PDF/TXT/CSV → subscriptions + budget)
**Report symptom:** "AI couldn't read — try a smaller file" on every upload, across all 3 formats
**Error code firing:** `INVALID_PROVIDER_RESPONSE` (from `BankImportScreen.tsx:244`)

---

## Current flow (end-to-end trace)

### 1. Client — `components/BankImportScreen.tsx`

1. `handleAddFile()` → `DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/plain', 'application/pdf', ...] })`. File is stored as `{ name, uri }`.
2. `handleAnalyse()` (line 161) — live re-checks Pro via `getSubscriptionStatus()`, then for each file:
   - **PDF (ext === 'pdf')** → `FileSystem.readAsStringAsync(file.uri, { encoding: Base64 })`. If empty/short or throws, falls back to `fetch(uri) → arrayBuffer → btoa`. Base64 string pushed to `filePdfs[]`.
   - **Other (csv/txt)** → `fetch(file.uri).then(r => r.text())`. Trimmed <20 chars aborts with "Empty File" alert. Raw UTF-8 string pushed to `fileTexts[]`.
3. `invokeAuthedFunction('analyze-bank-statement', { body: { file_texts, file_pdfs } })` (line 230). `functionAuth.ts` proactively refreshes the JWT if <60s to expiry.
4. On `error`: `parseFunctionInvokeError` reads `error.context.json()` to extract `{error, code}`. If `code === 'INVALID_PROVIDER_RESPONSE'` (line 244) → two-button Alert ("Try Again" / "Use a Smaller Statement"). Otherwise a generic alert with the status-mapped message.

### 2. Edge function — `supabase/functions/analyze-bank-statement/index.ts`

1. `OPTIONS` → CORS ok.
2. **Auth** (254–286): Service-role client, `getUser(jwt)`. 401 if invalid.
3. **Pro gate** (298–322): Reads `profiles.is_pro` + `subscription_status` + `subscription_current_period_end`. 402 if not Pro.
4. **Body parse** (325–347): `file_texts[]` capped at 3, `file_pdfs[]` capped at 3. 400 if both empty.
5. **Size check** (350–367): 10 MB max per file (text length or base64 × 0.75).
6. **Binary sniff** (370–381): `isBinaryContent(text)` — `startsWith('%PDF')` OR >30% non-printable in first 500 chars (after BOM strip, FF allowed). 400 if triggered.
7. **Currency fetch** (384–390).
8. **Text prep** (393–417): For each text file, `parseCSV` — if ≥2 rows, format as "header: value, …" (cap 200 data rows). Otherwise, if trimmed >50 chars, keep first 8000 chars of raw text.
9. **Prompt construction** (420–464): See audit below.
10. **`callGemini(prompt, filePdfs)`** (107–165): Uses `@google/generative-ai` SDK → `gemini-2.5-flash` → `maxOutputTokens: 24576`, `temperature: 0.2`, `responseMimeType: 'application/json'`. PDFs sent as `inlineData { mimeType, data }`. Empty text candidate → 502 `INVALID_PROVIDER_RESPONSE`. Any other error → `buildGeminiError` → 429 / 502 with specific codes.
11. **Parse path** (470–537):
    - Strip code fences, slice from first `{` to last `}`.
    - `JSON.parse(jsonStr)` — success → pass.
    - **Fail path 1**: `repairTruncatedJson(jsonStr)` + parse — success logs "Recovered from truncated…".
    - **Fail path 2**: re-call Gemini with simplified fallback prompt (readableText sliced to 4000 chars, no insights/warnings). Parse → repair → if BOTH fail → **502 `INVALID_PROVIDER_RESPONSE`**. This is exactly the error the user sees.
12. **Shape normalize** (540–548).
13. **Return** (551–555): `{ success, analysis, message }`.

### 3. On failure the client sees

```json
HTTP 502
{"error":"AI analysis returned an invalid format. Please try again with a smaller or clearer statement.","code":"INVALID_PROVIDER_RESPONSE"}
```

The alert with "Try Again / Use a Smaller Statement" buttons is the NEW (bug-075) error UX. Its presence confirms the parse pipeline failed **twice** (original prompt and simplified retry). The flow is otherwise intact.

---

## Prompt audit

- **Main prompt literal** (index.ts:421–464): **~2968 chars ≈ ~740 tokens** (measured).
- **Simplified retry prompt** (index.ts:492–511): **~1049 chars + first 4000 chars of readableText ≈ ~1300 tokens (without tx data) / ~2300 tokens (with 4000 chars)**.
- **Transaction data budget** (per statement): up to 200 CSV rows as `"date: …, description: …, amount: …"`, or 8000 chars of raw text. Three statements combined → potentially ~40k chars of CSV text = **~10k tokens**.
- **PDF inline data**: each PDF up to 7.5 MB raw; Gemini doesn't bill input tokens for inline PDFs separately but they DO count against overall context.

### Output-token budget: 24 576

Per `cerebrum.md` and the Gemini docs, **`gemini-2.5-flash` has thinking mode enabled by default** and thinking tokens count against `maxOutputTokens` on the SDK (`@google/generative-ai`). Nowhere in this file (or any of the Supabase functions) is `thinkingConfig.thinkingBudget` set — i.e. thinking is uncapped.

A 2.5-flash response doing a full subscription + budget + 3 insights + 2 warnings analysis can easily consume 5–10k thinking tokens before emitting any user-visible JSON. At 24k total, that leaves only 14–19k for the answer. On long statements (long sub lists, multi-statement merges) the JSON can still get truncated.

### Critical observation: `responseMimeType: 'application/json'` + thinking is the likely failure mode

When `responseMimeType` forces JSON output, the model's user-visible output is JSON-only. But thinking tokens still count. If thinking eats nearly all the 24k budget, the model returns a valid JSON-shaped-but-truncated candidate, or even **zero text** (handled at index.ts:143 → 502 `INVALID_PROVIDER_RESPONSE`). Combined with `thinkingConfig.thinkingBudget: 0` never being set, this is the most likely current failure mode.

---

## Recent relevant commits (local git)

```
5bc0410 Your commit message                                          — moved SDK (npm:@google/generative-ai), switched gemini-2.0-flash → gemini-2.5-flash, maxOutputTokens 4096 → 24576, added responseMimeType application/json, repairTruncatedJson, simplified retry prompt, new error codes; client: parseFunctionInvokeError + actionable alert
aa55a21 Fix Yapily registration, bank import, subscriptions, ...    — first large round (per buglog.json bug-021, 022, 027)
35ceea8 Initial commit                                              — original REST fetch to gemini-2.0-flash, maxOutputTokens 4096
```

**The delta that introduces the regression is commit `5bc0410`** (the latest "Your commit message"). Before that commit the function was running `gemini-2.0-flash` over REST — a non-thinking model where `maxOutputTokens: 4096` was sufficient and no truncation was observed. The switch to `gemini-2.5-flash` via the SDK, compounded by thinking-mode consuming the output budget, is the regression vector.

---

## Most likely root cause (ranked)

1. **`gemini-2.5-flash` thinking mode with no `thinkingBudget` cap is eating the output budget** (index.ts:130–140). The model is either returning empty text (`!text` branch at line 143) or truncated JSON that can't be repaired. Simplified retry suffers the same disease because thinking isn't disabled there either.
2. **Prompt bloat from bug-047 is not the root cause** — the prompt is only ~740 tokens. CATEGORIES list adds ~60 tokens. Insignificant vs. the output-side truncation.
3. **`isBinaryContent` false positive** is unlikely — the user sees the bug-075 alert, which only fires from the Gemini parse-fail path. `BINARY_FILE` (line 377) has a different error code and message.
4. **`repairTruncatedJson` edge cases** — the function is reasonable (tracks `inString`/`escape`, appends `]`/`}` in order). BUT: on a very-truncated response it may append enough closers that the result is syntactically valid but SEMANTICALLY empty/wrong. Not a blocker here because the simplified retry runs AFTER the repair fails — and IT also fails.
5. **CORS / auth / size limits** — ruled out; the error code is `INVALID_PROVIDER_RESPONSE`, meaning we got past the Gemini call and the parse is what's failing.
6. **Upstream Gemini model drift** — possible, but the smoking gun above is more specific. Nothing in the logs (as far as we can see without live data) points to a change in model behaviour; we have explicit self-inflicted output pressure.

### Evidence summary

- `gemini-2.5-flash` was introduced in the SAME commit that added the retry path. Before that, `gemini-2.0-flash` + 4096 tokens was working. The move to 2.5-flash without setting `thinkingBudget: 0` is the regression.
- `cerebrum.md` itself notes "default thinking can produce `{}` chars in pre-response output" and "maxOutputTokens: 512 was too small for atlas_chat" — both symptoms of the same underlying "thinking eats the budget" issue. The proxy was bumped to 1024 / 16384 / 24576 incrementally; bank-statement is next.
- The client retry ("Try Again") will ALWAYS fire the same failure mode deterministically for the same file, which matches the user report of "all three formats fail every time".

---

## Proposed fix

### Primary (near-zero risk, high impact)

**File:** `supabase/functions/analyze-bank-statement/index.ts`
**Lines:** 130–140 (the first `generateContent` call) AND 511–513 (the fallback retry)
**Change:** Add `thinkingConfig: { thinkingBudget: 0 }` to both `generationConfig` blocks.

```ts
generationConfig: {
    temperature: 0.2,
    maxOutputTokens: 24576,
    responseMimeType: 'application/json',
    thinkingConfig: { thinkingBudget: 0 }, // disable thinking — output budget is for answer only
},
```

Why: gives the full 24k to the JSON response, which is far more than any plausible analysis needs (a complete response is typically ~3–5k tokens). Eliminates the output-truncation root cause. Matches what the repo does implicitly via `responseMimeType` — now explicit for thinking too.

Note: there is no prior entry in cerebrum or code that sets this, so the fix is new territory. Verify the `@google/generative-ai` SDK version supports `thinkingConfig` (it was added in v0.21; `npm:@google/generative-ai` latest resolves well past this).

### Secondary (defensive)

1. **Clamp per-statement tx data aggressively** (line 401): `.substring(0, 8000)` per statement × 3 = 24 KB of prompt text. Fine for input, but reduce to 6000 if fix 1 alone doesn't restore. Today it's already a sensible cap.

2. **Fallback prompt still uses `readableText.slice(0, 4000)`** (line 511) — fine, but if the primary fix is applied, ensure the fallback also sets `thinkingBudget: 0` so it doesn't suffer the same truncation on retry.

3. **Hardening `repairTruncatedJson`:** If the last unclosed token is a number (e.g. `"amount": 15.9`) the function doesn't handle that — the parser will fail on `15.9}`. This is an edge case; fix only if diagnostic logs show it occurring.

---

## Diagnostic additions needed

Even with a clear root cause, we should instrument before deploying the fix so we can confirm the hypothesis against prod data:

**File:** `supabase/functions/analyze-bank-statement/index.ts`

1. **Before `callGemini`** (line 467) — log input sizes:
   ```ts
   console.log('Gemini input sizes', {
       promptChars: prompt.length,
       readableTextChars: readableText.length,
       pdfCount: filePdfs.length,
       pdfBase64Chars: filePdfs.reduce((a, b) => a + b.length, 0),
   });
   ```

2. **Inside `callGemini`** after the SDK call (line 142) — log output sizes + usage metadata:
   ```ts
   console.log('Gemini output', {
       textLen: text?.length ?? 0,
       usage: (result.response as any).usageMetadata ?? null,  // includes candidatesTokenCount AND thoughtsTokenCount
       finishReason: (result.response as any).candidates?.[0]?.finishReason,
   });
   ```
   `usageMetadata.thoughtsTokenCount` on 2.5-flash directly confirms or refutes the thinking-eats-budget hypothesis. `finishReason === 'MAX_TOKENS'` proves truncation.

3. Keep existing parse-fail logs (lines 487–489) — they're already good.

The existing logs are adequate for post-mortem diagnosis (we know the response length and the first/last 400 chars), but they do NOT tell us WHY truncation happened. `usageMetadata.thoughtsTokenCount` is the missing signal.

---

## Supabase logs access

The deferred MCP tool `mcp__8cc36abe-e87d-42dc-a942-ddc4e3db3cd1__get_logs` is available — we CAN fetch live edge-function logs before/after any fix to correlate truncation against thinking tokens. Recommend fetching logs for the `analyze-bank-statement` function over the last 24h to validate the diagnosis against a real failing invocation BEFORE shipping code changes.

---

## Files to touch (once user confirms fix)

1. `supabase/functions/analyze-bank-statement/index.ts`
   - Line 131–140: add `thinkingConfig: { thinkingBudget: 0 }` to primary generationConfig
   - Line 513 (`retryRaw = await callGemini(fallbackPrompt, filePdfs)`) — no change needed IF `thinkingConfig` is in `callGemini` itself (apply fix at the single `generateContent` site, line 130–140, since both calls route through the same helper)
   - Line 467 + line 142: add diagnostic `console.log`s described above
2. No client-side changes needed. Client already handles `INVALID_PROVIDER_RESPONSE` correctly.

**Single-edit version:** because `callGemini` is the only place `generateContent` is called (both primary and retry route through it), adding `thinkingConfig: { thinkingBudget: 0 }` once to the generationConfig at lines 132–139 covers both attempts.

---

## TL;DR

The regression was introduced when commit `5bc0410` switched `gemini-2.0-flash` (non-thinking, REST, 4096 tokens) to `gemini-2.5-flash` via the SDK with `maxOutputTokens: 24576` but did not cap `thinkingBudget`. Thinking tokens on 2.5-flash eat output budget, so long statements produce empty/truncated responses. `INVALID_PROVIDER_RESPONSE` fires, client shows the bug-075 alert. Fix: add `thinkingConfig: { thinkingBudget: 0 }` to `generationConfig` in `callGemini` (single site). Before shipping, add usage-metadata logs to confirm against live requests.
