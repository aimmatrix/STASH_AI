// supabase/functions/analyze-bank-statement/index.ts
// Supabase Edge Function — Deno Runtime
// Analyzes bank statement CSV/text using Gemini AI
// Deployed with verify_jwt: false — auth is handled internally via getUser()

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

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

const jsonResponse = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

// ── Gemini REST API helper ─────────────────────────────────────────────────
// Supports text-only OR multimodal (text + PDF inline_data parts)
async function callGemini(prompt: string, pdfBase64List: string[] = []): Promise<string> {
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) throw new Error('GEMINI_API_KEY not set');

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`;

    // Build parts: text prompt first, then any inline PDFs
    const parts: any[] = [{ text: prompt }];
    for (const b64 of pdfBase64List) {
        parts.push({
            inline_data: {
                mime_type: 'application/pdf',
                data: b64,
            },
        });
    }

    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: {
                temperature: 0.2,
                maxOutputTokens: 4096,
            },
        }),
    });

    if (!res.ok) {
        const errorBody = await res.text();
        throw new Error(`Gemini API error ${res.status}: ${errorBody}`);
    }

    const data = await res.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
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
    // Check for high ratio of non-printable characters in first 200 chars
    const sample = text.substring(0, 200);
    let nonPrintable = 0;
    for (let i = 0; i < sample.length; i++) {
        const code = sample.charCodeAt(i);
        if (code < 32 && code !== 9 && code !== 10 && code !== 13) nonPrintable++;
    }
    return nonPrintable > sample.length * 0.1;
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
                return jsonResponse({ error: 'Invalid or expired session. Please restart the app and try again.' }, 401, req);
            }
            userId = user.id;
        } else {
            return jsonResponse({ error: 'Missing Authorization header' }, 401, req);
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
                return jsonResponse({ error: 'Pro subscription required' }, 402, req);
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
            return jsonResponse({ error: 'Missing or invalid file_text(s) or file_pdfs in request body' }, 400, req);
        }

        // ── 2b. Validate file sizes ─────────────────────────────────────────
        for (let i = 0; i < fileTexts.length; i++) {
            if (fileTexts[i].length > MAX_FILE_SIZE) {
                return jsonResponse({ error: `File ${i + 1} exceeds the 10 MB size limit.` }, 400, req);
            }
        }
        for (let i = 0; i < filePdfs.length; i++) {
            // Base64 is ~33% larger than the raw binary
            const estimatedBytes = filePdfs[i].length * 0.75;
            if (estimatedBytes > MAX_FILE_SIZE) {
                return jsonResponse({ error: `PDF ${i + 1} exceeds the 10 MB size limit.` }, 400, req);
            }
        }

        // ── 3. Check text files for binary/PDF content ───────────────────────
        for (let i = 0; i < fileTexts.length; i++) {
            if (isBinaryContent(fileTexts[i])) {
                return jsonResponse({
                    error: `File ${i + 1} appears to be binary. For PDFs, they are supported and will be analysed automatically.`,
                }, 400, req);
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
            return jsonResponse({
                error: 'All files appear empty or contain no readable data.',
            }, 400, req);
        }
        const readableText = allReadableTexts.length > 0 ? allReadableTexts.join('\n\n') : '';

        // ── 6. GEMINI AI ANALYSIS ────────────────────────────────────────────
        const fileCount = fileTexts.length + filePdfs.length;
        const prompt = `You are an expert financial analyst. Analyze ${fileCount > 1 ? `these ${fileCount} bank statements` : 'this bank statement'} and provide a deeply personalised financial analysis.

TASKS:
1. **Recurring Subscriptions**: Find ALL regular payments (Netflix, Spotify, gym, insurance, SaaS tools, phone bills, etc.). For each: name, amount (monthly equivalent), frequency (monthly/yearly/weekly).

2. **Spending Breakdown** using 50/30/20:
   - Needs (50%): Rent/mortgage, utilities, groceries, insurance, transport, healthcare
   - Wants (30%): Dining out, takeaways, entertainment, subscriptions, shopping, hobbies
   - Savings (20%): Savings transfers, investments, extra debt payments

3. **Personalised Insights**: 3-5 specific, actionable insights based on THEIR actual spending patterns. Be direct, mention real amounts and categories you see. Examples: "You spent ${currencySymbol}X on coffee this month — that's ${currencySymbol}Y/year", "Your dining spend is 40% above average for your income bracket".

4. **Spending Warnings**: Identify top 2-3 "reckless" spending areas where they're overspending or could easily cut back.

IMPORTANT BUDGET RULE: The total suggested_budget (needs + wants + savings) must NEVER exceed the monthly_income_estimate.
- monthly_income_estimate should ONLY include regular recurring income (salary, wages, benefits) — NOT one-off deposits, transfers from other accounts, refunds, or irregular lump sums.
- If actual spending exceeds income, scale down each bucket proportionally so the total equals the income.
- Apply the 50/30/20 rule relative to the estimated monthly income, not relative to actual spending.

Use ${currencySymbol} as the currency symbol. Average figures across all statements if multiple provided.
${filePdfs.length > 0 ? `\nThe bank statement PDF(s) are attached as inline data — read the transaction rows directly from them.` : ''}
${readableText ? `\nTRANSACTION DATA (text/CSV):\n${readableText}` : ''}

RESPOND IN VALID JSON ONLY. No markdown, no code fences, no explanatory text. Exact structure:
{
  "subscriptions": [
    { "name": "Netflix", "amount": 15.99, "frequency": "monthly", "next_due_date": null }
  ],
  "suggested_budget": {
    "needs":   { "total": 0, "categories": { "Rent": 0, "Groceries": 0, "Transport": 0 } },
    "wants":   { "total": 0, "categories": { "Dining Out": 0, "Entertainment": 0, "Shopping": 0 } },
    "savings": { "total": 0, "categories": { "Emergency Fund": 0, "Investments": 0 } }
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

        // Pass PDFs as multimodal inline_data; text content is embedded in the prompt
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
        } catch {
            console.error('Failed to parse Gemini response:', rawResponse.substring(0, 500));
            return jsonResponse({ error: 'AI analysis returned an invalid format. Please try again.' }, 502, req);
        }

        // ── 7. RETURN ANALYSIS TO FRONTEND ───────────────────────────────────
        return jsonResponse({
            success: true,
            analysis,
            message: `Found ${analysis.subscriptions?.length || 0} recurring payment(s).`,
        }, 200, req);

    } catch (err: any) {
        console.error('Edge Function Error:', err.message);
        return jsonResponse({ error: err.message || 'Internal server error' }, 500, req);
    }
});
