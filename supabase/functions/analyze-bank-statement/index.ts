// supabase/functions/analyze-bank-statement/index.ts
// Supabase Edge Function — Deno Runtime
// Analyzes bank statement CSV/text using Gemini AI
// Deployed with verify_jwt: false — auth is handled internally via getUser()

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { GoogleGenerativeAI } from 'npm:@google/generative-ai';

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    };
}

/** Maximum allowed size per file (10 MB) */
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

const jsonResponse = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

class FunctionHttpError extends Error {
    status: number;
    code: string;

    constructor(status: number, message: string, code: string) {
        super(message);
        this.name = 'FunctionHttpError';
        this.status = status;
        this.code = code;
    }
}

function errorResponse(req: Request, err: FunctionHttpError) {
    return jsonResponse(
        { error: err.message, code: err.code },
        err.status,
        req,
    );
}

function buildGeminiError(error: unknown) {
    const status = typeof (error as any)?.status === 'number'
        ? (error as any).status
        : undefined;
    const details = Array.isArray((error as any)?.errorDetails)
        ? JSON.stringify((error as any).errorDetails)
        : '';
    const message = error instanceof Error ? error.message : String(error ?? '');
    const lower = `${message} ${details}`.toLowerCase();

    if (status === 429 || lower.includes('resource_exhausted') || lower.includes('quota') || lower.includes('rate limit')) {
        return new FunctionHttpError(
            429,
            'AI analysis is busy right now. Please try again in a minute.',
            'RATE_LIMIT',
        );
    }

    if (status === 404 || lower.includes('models/') || lower.includes('model') || lower.includes('not found')) {
        return new FunctionHttpError(
            502,
            'The configured AI model is unavailable on the server. Please contact support.',
            'GEMINI_MODEL_UNAVAILABLE',
        );
    }

    if ([400, 401, 403].includes(status) || lower.includes('api key') || lower.includes('permission') || lower.includes('billing')) {
        return new FunctionHttpError(
            502,
            'The AI provider rejected the analysis request. Please contact support.',
            'GEMINI_REJECTED',
        );
    }

    if (status >= 500) {
        return new FunctionHttpError(
            502,
            'The AI provider is temporarily unavailable. Please try again later.',
            'GEMINI_UPSTREAM',
        );
    }

    return new FunctionHttpError(
        502,
        'The AI provider rejected the analysis request. Please try again later.',
        'GEMINI_UPSTREAM',
    );
}

// ── Gemini SDK helper ──────────────────────────────────────────────────────
// Uses the same SDK-backed model path as gemini-proxy so statement analysis
// and chat run against the same provider surface.
async function callGemini(prompt: string, pdfBase64List: string[] = []): Promise<string> {
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) {
        throw new FunctionHttpError(
            500,
            'AI service is not configured on the server. Please contact support.',
            'SERVER_CONFIG',
        );
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: DEFAULT_GEMINI_MODEL });
    const parts: any[] = [{ text: prompt }];
    for (const b64 of pdfBase64List) {
        parts.push({
            inlineData: {
                mimeType: 'application/pdf',
                data: b64,
            },
        });
    }

    try {
        console.log('[analyze-bank-statement] callGemini input', {
            promptChars: prompt.length,
            pdfCount: pdfBase64List.length,
            pdfBase64Chars: pdfBase64List.reduce((a, b) => a + b.length, 0),
        });

        const result = await model.generateContent({
            contents: [{ role: 'user', parts }],
            // Cast to any — the @google/generative-ai@0.24.1 typings have not
            // yet caught up with the runtime-supported thinkingConfig field.
            generationConfig: {
                temperature: 0.2,
                // gemini-2.5-flash is a thinking model — thinking tokens eat
                // into output budget. 24k gives headroom for thinking-model
                // overhead on long/complex statements.
                maxOutputTokens: 24576,
                responseMimeType: 'application/json',
                // Disable thinking entirely — for a strict JSON-output task
                // with a tight budget we do NOT want hidden CoT tokens
                // consuming the 24576 allotment (observed: empty / truncated
                // JSON responses under real bank-statement traffic).
                thinkingConfig: { thinkingBudget: 0 },
            } as any,
        });

        const text = result.response.text();
        const usage = (result.response as any).usageMetadata ?? null;
        const finishReason = (result.response as any).candidates?.[0]?.finishReason ?? null;
        console.log('[analyze-bank-statement] Gemini response', {
            textLen: text?.length ?? 0,
            thoughtsTokenCount: usage?.thoughtsTokenCount ?? 0,
            candidatesTokenCount: usage?.candidatesTokenCount ?? 0,
            totalTokenCount: usage?.totalTokenCount ?? 0,
            finishReason,
        });
        if (!text) {
            console.error('[analyze-bank-statement] Gemini returned no text candidate:', JSON.stringify(result.response).slice(0, 1200));
            throw new FunctionHttpError(
                502,
                'AI analysis returned an invalid format. Please try again.',
                'INVALID_PROVIDER_RESPONSE',
            );
        }
        return text;
    } catch (error) {
        if (error instanceof FunctionHttpError) {
            throw error;
        }

        console.error('Gemini upstream error:', {
            status: typeof (error as any)?.status === 'number' ? (error as any).status : null,
            message: error instanceof Error ? error.message : String(error),
            details: (error as any)?.errorDetails ?? null,
        });

        throw buildGeminiError(error);
    }
}

// ── CSV Parser ─────────────────────────────────────────────────────────────
function parseCSV(text: string): string[][] {
    return text.trim().split(/\r?\n/).map(line => {
        const row: string[] = [];
        let current = '';
        let inQuotes = false;
        for (const char of line) {
            if (char === '"') {
                inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
                row.push(current.trim());
                current = '';
            } else {
                current += char;
            }
        }
        row.push(current.trim());
        return row;
    });
}

function csvToReadableText(csvRows: string[][]): string {
    if (csvRows.length === 0) return 'No data.';
    const headers = csvRows[0];
    // Cap at 200 data rows to stay within Gemini context limits
    return csvRows
        .slice(1, 201)
        .map(row => headers.map((h, i) => `${h}: ${row[i] ?? ''}`).join(', '))
        .join('\n');
}

// Check if content looks like binary (PDF, image, etc.) rather than text
function isBinaryContent(text: string): boolean {
    // PDF always starts with %PDF
    if (text.startsWith('%PDF')) return true;
    // Strip UTF-8 BOM if present so it doesn't count as non-printable
    const stripped = text.replace(/^\uFEFF/, '');
    // Check for very high ratio of non-printable characters in first 500 chars.
    // Real TXT/CSV files from banks occasionally contain control chars (form
    // feeds, non-breaking spaces) so allow up to 30% before flagging as binary.
    const sample = stripped.substring(0, 500);
    let nonPrintable = 0;
    for (let i = 0; i < sample.length; i++) {
        const code = sample.charCodeAt(i);
        if (code < 32 && code !== 9 && code !== 10 && code !== 13 && code !== 12) nonPrintable++;
    }
    return nonPrintable > sample.length * 0.3;
}

// Attempt to repair a truncated or malformed JSON string produced by the model.
// Handles: unclosed strings, missing closing braces/brackets, trailing commas.
function repairTruncatedJson(str: string): string {
    let s = str.trim();
    // Remove trailing commas before ] or }
    s = s.replace(/,\s*([\]}])/g, '$1');

    // Walk the string to count open/close brackets and detect unclosed strings
    let inString = false;
    let escape = false;
    let openBraces = 0;
    let openBrackets = 0;
    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (escape) { escape = false; continue; }
        if (ch === '\\') { escape = true; continue; }
        if (ch === '"') { inString = !inString; continue; }
        if (inString) continue;
        if (ch === '{') openBraces++;
        else if (ch === '}') openBraces--;
        else if (ch === '[') openBrackets++;
        else if (ch === ']') openBrackets--;
    }
    // Close any unterminated string
    if (inString) s += '"';
    // Close trailing arrays/objects in roughly the right order
    while (openBrackets-- > 0) s += ']';
    while (openBraces-- > 0) s += '}';
    return s;
}

// ── Main Handler ───────────────────────────────────────────────────────────
Deno.serve(async (req: Request) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: getCorsHeaders(req) });
    }

    try {
        // ── 1. Authenticate caller ──────────────────────────────────────────
        const authHeader = req.headers.get('Authorization');
        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

        // Service client for trusted DB reads (bypasses RLS)
        const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

        let userId: string;

        if (authHeader) {
            // Validate user JWT via the service client's auth.getUser(jwt)
            const jwt = authHeader.replace('Bearer ', '');
            const { data: { user }, error: authError } = await serviceClient.auth.getUser(jwt);
            if (authError || !user) {
                console.error('Auth failed:', authError?.message);
                return errorResponse(
                    req,
                    new FunctionHttpError(
                        401,
                        'Invalid or expired session. Please sign out and sign back in.',
                        'INVALID_SESSION',
                    ),
                );
            }
            userId = user.id;
        } else {
            return errorResponse(
                req,
                new FunctionHttpError(401, 'Missing Authorization header.', 'MISSING_AUTH_HEADER'),
            );
        }

        // ── 1b. Gate: bank-statement analysis is a Pro-only feature ─────────
        // Client UI already gates this, but the anon key is extractable from
        // release builds so we verify server-side too — otherwise anyone with
        // a valid session could bypass the paywall and burn Gemini quota.
        //
        // Source of truth = profiles.is_pro (written by revenuecat-webhook and
        // stripe-webhook). The old check queried `subscriptions.tier/status`,
        // but that table stores DETECTED recurring payments (Netflix, etc.),
        // not the Pro entitlement — so it rejected every caller, including
        // active subscribers.
        {
            const { data: profile } = await serviceClient
                .from('profiles')
                .select('is_pro, subscription_status, subscription_current_period_end')
                .eq('id', userId)
                .maybeSingle();

            const now = new Date();
            const periodEnd = profile?.subscription_current_period_end
                ? new Date(profile.subscription_current_period_end)
                : null;

            const statusOk = !profile?.subscription_status
                || profile.subscription_status === 'active'
                || profile.subscription_status === 'trialing'
                || profile.subscription_status === 'past_due';

            const isPro = !!profile?.is_pro && statusOk && (!periodEnd || periodEnd > now);
            if (!isPro) {
                return errorResponse(
                    req,
                    new FunctionHttpError(402, 'Pro subscription required', 'PRO_REQUIRED'),
                );
            }
        }

        // ── 2. Parse request body ────────────────────────────────────────────
        const body = await req.json();
        // Support both single file_text (legacy) and multiple file_texts array
        let fileTexts: string[] = [];
        if (body.file_texts && Array.isArray(body.file_texts)) {
            fileTexts = body.file_texts.filter((t: any) => typeof t === 'string' && t.length > 0).slice(0, 3);
        } else if (body.file_text && typeof body.file_text === 'string') {
            fileTexts = [body.file_text];
        }
        // PDF files sent as base64 strings for Gemini multimodal
        const filePdfs: string[] = Array.isArray(body.file_pdfs)
            ? body.file_pdfs.filter((p: any) => typeof p === 'string' && p.length > 0).slice(0, 3)
            : [];

        if (fileTexts.length === 0 && filePdfs.length === 0) {
            return errorResponse(
                req,
                new FunctionHttpError(
                    400,
                    'Missing or invalid file_text(s) or file_pdfs in request body',
                    'INVALID_REQUEST',
                ),
            );
        }

        // ── 2b. Validate file sizes ─────────────────────────────────────────
        for (let i = 0; i < fileTexts.length; i++) {
            if (fileTexts[i].length > MAX_FILE_SIZE) {
                return errorResponse(
                    req,
                    new FunctionHttpError(400, `File ${i + 1} exceeds the 10 MB size limit.`, 'FILE_TOO_LARGE'),
                );
            }
        }
        for (let i = 0; i < filePdfs.length; i++) {
            // Base64 is ~33% larger than the raw binary
            const estimatedBytes = filePdfs[i].length * 0.75;
            if (estimatedBytes > MAX_FILE_SIZE) {
                return errorResponse(
                    req,
                    new FunctionHttpError(400, `PDF ${i + 1} exceeds the 10 MB size limit.`, 'FILE_TOO_LARGE'),
                );
            }
        }

        // ── 3. Check text files for binary/PDF content ───────────────────────
        for (let i = 0; i < fileTexts.length; i++) {
            if (isBinaryContent(fileTexts[i])) {
                return errorResponse(
                    req,
                    new FunctionHttpError(
                        400,
                        `File ${i + 1} appears to be binary. For PDFs, they are supported and will be analysed automatically.`,
                        'BINARY_FILE',
                    ),
                );
            }
        }

        // ── 4. Fetch user currency (skip Pro gate — client already checks) ──
        const { data: profile } = await serviceClient
            .from('profiles')
            .select('currency_symbol')
            .eq('id', userId)
            .single();

        const currencySymbol: string = profile?.currency_symbol || '£';

        // ── 5. PARSE CSV / PLAIN TEXT (combine all text files) ──────────────
        const allReadableTexts: string[] = [];
        for (let i = 0; i < fileTexts.length; i++) {
            const text = fileTexts[i];
            const csvRows = parseCSV(text);
            if (csvRows.length >= 2) {
                allReadableTexts.push(`--- Statement ${i + 1} ---\n${csvToReadableText(csvRows)}`);
            } else {
                if (text.trim().length > 50) {
                    allReadableTexts.push(`--- Statement ${i + 1} (raw text) ---\n${text.trim().substring(0, 8000)}`);
                }
            }
        }

        // If no text content AND no PDFs, bail
        if (allReadableTexts.length === 0 && filePdfs.length === 0) {
            return errorResponse(
                req,
                new FunctionHttpError(
                    400,
                    'All files appear empty or contain no readable data.',
                    'EMPTY_FILE',
                ),
            );
        }
        const readableText = allReadableTexts.length > 0 ? allReadableTexts.join('\n\n') : '';

        // ── 6. GEMINI AI ANALYSIS ────────────────────────────────────────────
        const fileCount = fileTexts.length + filePdfs.length;
        const prompt = `You are an expert financial analyst. Analyze ${fileCount > 1 ? `these ${fileCount} bank statements` : 'this bank statement'} and provide a deeply personalised financial analysis.

TASKS:
1. **Recurring Subscriptions**: Find ALL regular payments (Netflix, Spotify, gym, insurance, SaaS tools, phone bills, etc.). For each: name, amount (monthly equivalent), frequency (monthly/yearly/weekly).

2. **Spending Breakdown** using 50/30/20:
   - Needs (50%): Housing, Bills, Food (groceries), Transport, Health
   - Wants (30%): Food (dining out), Entertainment, Shopping
   - Savings (20%): Savings (includes investments, emergency fund, extra debt payments)

3. **Personalised Insights**: Return exactly 3 specific, actionable insights based on THEIR actual spending patterns. Keep each insight to one sentence. Be direct, mention real amounts and categories you see. Examples: "You spent ${currencySymbol}X on coffee this month — that's ${currencySymbol}Y/year", "Your dining spend is 40% above average for your income bracket".

4. **Spending Warnings**: Return exactly 2 concise warnings about overspending or easy cutbacks. Keep each warning to one sentence and do not use markdown formatting.

IMPORTANT BUDGET RULE: The total suggested_budget (needs + wants + savings) must NEVER exceed the monthly_income_estimate.
- monthly_income_estimate should ONLY include regular recurring income (salary, wages, benefits) — NOT one-off deposits, transfers from other accounts, refunds, or irregular lump sums.
- If actual spending exceeds income, scale down each bucket proportionally so the total equals the income.
- Apply the 50/30/20 rule relative to the estimated monthly income, not relative to actual spending.

Use ${currencySymbol} as the currency symbol. Average figures across all statements if multiple provided.
${filePdfs.length > 0 ? `\nThe bank statement PDF(s) are attached as inline data — read the transaction rows directly from them.` : ''}
${readableText ? `\nTRANSACTION DATA (text/CSV):\n${readableText}` : ''}

Use ONLY these category names: Food, Transport, Housing, Bills, Shopping, Entertainment, Health, Subscriptions, Savings, Other. Do not invent other category names.

RESPOND IN VALID JSON ONLY. No markdown, no code fences, no explanatory text. Keep the response compact. Exact structure:
{
  "subscriptions": [
    { "name": "Netflix", "amount": 15.99, "frequency": "monthly", "next_due_date": null }
  ],
  "suggested_budget": {
    "needs":   { "total": 0, "categories": { "Housing": 0, "Bills": 0, "Food": 0, "Transport": 0 } },
    "wants":   { "total": 0, "categories": { "Food": 0, "Entertainment": 0, "Shopping": 0 } },
    "savings": { "total": 0, "categories": { "Savings": 0 } }
  },
  "monthly_income_estimate": 0,
  "monthly_spend_estimate": 0,
  "insights": [
    "Specific insight with real amounts from their data"
  ],
  "warnings": [
    "Specific warning about reckless spending area"
  ]
}`;

        // Pass PDFs as multimodal inline data; text content is embedded in the prompt
        console.log('[analyze-bank-statement] pre-call sizes', {
            fileCount,
            promptChars: prompt.length,
            readableTextChars: readableText.length,
            pdfCount: filePdfs.length,
            pdfByteCount: filePdfs.reduce((a, b) => a + Math.floor(b.length * 0.75), 0),
        });
        const rawResponse = await callGemini(prompt, filePdfs);

        // Strip code fences and find JSON boundaries (robust extraction)
        let jsonStr = rawResponse.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
        const firstBrace = jsonStr.indexOf('{');
        const lastBrace = jsonStr.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
            jsonStr = jsonStr.slice(firstBrace, lastBrace + 1);
        }

        let analysis: any;
        try {
            analysis = JSON.parse(jsonStr);
        } catch (firstErr) {
            // Attempt recovery — the thinking model sometimes truncates JSON
            // mid-object when it exhausts its output budget.
            try {
                analysis = JSON.parse(repairTruncatedJson(jsonStr));
                console.warn('Recovered from truncated Gemini JSON response');
            } catch {
                console.error('Failed to parse Gemini response. First 400:', rawResponse.substring(0, 400));
                console.error('Failed to parse Gemini response. Last 400:', rawResponse.substring(Math.max(0, rawResponse.length - 400)));
                console.error('Response length:', rawResponse.length, 'jsonStr length:', jsonStr.length);
                // ── One-shot retry with simplified prompt ─────────────────────
                try {
                    const fallbackPrompt = `You are a financial analyst. Output ONLY valid JSON — no markdown, no code fences.

Analyze ${fileCount > 1 ? `these ${fileCount} bank statements` : 'this bank statement'} and return:
{
  "subscriptions": [{ "name": "", "amount": 0, "frequency": "monthly", "next_due_date": null }],
  "suggested_budget": {
    "needs":   { "total": 0, "categories": { "Housing": 0, "Bills": 0, "Food": 0, "Transport": 0 } },
    "wants":   { "total": 0, "categories": { "Food": 0, "Entertainment": 0, "Shopping": 0 } },
    "savings": { "total": 0, "categories": { "Savings": 0 } }
  },
  "monthly_income_estimate": 0,
  "monthly_spend_estimate": 0,
  "insights": [],
  "warnings": []
}

Use ONLY these category names: Food, Transport, Housing, Bills, Shopping, Entertainment, Health, Subscriptions, Savings, Other.
Use ${currencySymbol} as currency.
${filePdfs.length > 0 ? 'Bank statement PDFs are attached — read them directly.' : ''}
${readableText ? `\nTRANSACTION DATA:\n${readableText.slice(0, 4000)}` : ''}`;

                    const retryRaw = await callGemini(fallbackPrompt, filePdfs);
                    let retryJson = retryRaw.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
                    const rfb = retryJson.indexOf('{');
                    const rlb = retryJson.lastIndexOf('}');
                    if (rfb !== -1 && rlb !== -1 && rlb > rfb) retryJson = retryJson.slice(rfb, rlb + 1);
                    try {
                        analysis = JSON.parse(retryJson);
                        console.warn('Recovered via simplified retry prompt');
                    } catch {
                        analysis = JSON.parse(repairTruncatedJson(retryJson));
                        console.warn('Recovered via simplified retry + repair');
                    }
                } catch (retryErr) {
                    console.error('Retry also failed:', retryErr instanceof Error ? retryErr.message : String(retryErr));
                    return errorResponse(
                        req,
                        new FunctionHttpError(
                            502,
                            'AI analysis returned an invalid format. Please try again with a smaller or clearer statement.',
                            'INVALID_PROVIDER_RESPONSE',
                        ),
                    );
                }
            }
        }

        // Safety net — ensure minimum shape so the client never crashes
        if (!analysis || typeof analysis !== 'object') {
            analysis = {};
        }
        analysis.subscriptions = Array.isArray(analysis.subscriptions) ? analysis.subscriptions : [];
        analysis.suggested_budget = analysis.suggested_budget ?? { needs: { total: 0, categories: {} }, wants: { total: 0, categories: {} }, savings: { total: 0, categories: {} } };
        analysis.insights = Array.isArray(analysis.insights) ? analysis.insights : [];
        analysis.warnings = Array.isArray(analysis.warnings) ? analysis.warnings : [];
        analysis.monthly_income_estimate = Number(analysis.monthly_income_estimate ?? 0);
        analysis.monthly_spend_estimate = Number(analysis.monthly_spend_estimate ?? 0);

        // ── 7. RETURN ANALYSIS TO FRONTEND ───────────────────────────────────
        return jsonResponse({
            success: true,
            analysis,
            message: `Found ${analysis.subscriptions?.length || 0} recurring payment(s).`,
        }, 200, req);

    } catch (err: any) {
        if (err instanceof FunctionHttpError) {
            return errorResponse(req, err);
        }

        console.error('Edge Function Error:', err?.message ?? err);
        return errorResponse(
            req,
            new FunctionHttpError(500, 'Internal server error', 'INTERNAL_ERROR'),
        );
    }
});
