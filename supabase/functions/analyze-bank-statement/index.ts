// supabase/functions/analyze-bank-statement/index.ts
// Supabase Edge Function — Deno Runtime
// Analyzes a bank statement CSV/text using Gemini AI

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// ── Gemini REST API helper ─────────────────────────────────────────────────
async function callGemini(prompt: string): Promise<string> {
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) throw new Error('GEMINI_API_KEY not set');

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`;

    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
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

// ── Main Handler ───────────────────────────────────────────────────────────
Deno.serve(async (req: Request) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    try {
        // ── 1. Validate caller JWT ───────────────────────────────────────────
        // We NEVER trust user_id from the request body.
        // The authenticated identity is derived solely from the JWT.
        const authHeader = req.headers.get('Authorization');
        if (!authHeader) {
            return new Response(
                JSON.stringify({ error: 'Missing Authorization header' }),
                { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

        // userClient validates the JWT and identifies the caller
        const userClient = createClient(supabaseUrl, supabaseAnonKey, {
            global: { headers: { Authorization: authHeader } },
        });

        // serviceClient is used only for trusted DB writes; bypasses RLS
        const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

        const { data: { user }, error: authError } = await userClient.auth.getUser();
        if (authError || !user) {
            return new Response(
                JSON.stringify({ error: 'Invalid or expired session' }),
                { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        const userId = user.id;

        // ── 2. Parse request body ────────────────────────────────────────────
        const body = await req.json();
        // Support both single file_text (legacy) and multiple file_texts array
        let fileTexts: string[] = [];
        if (body.file_texts && Array.isArray(body.file_texts)) {
            fileTexts = body.file_texts.filter((t: any) => typeof t === 'string' && t.length > 0).slice(0, 3);
        } else if (body.file_text && typeof body.file_text === 'string') {
            fileTexts = [body.file_text];
        }
        if (fileTexts.length === 0) {
            return new Response(
                JSON.stringify({ error: 'Missing or invalid file_text(s) in request body' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        // ── 3. PRO GATEKEEPER ────────────────────────────────────────────────
        const { data: profile, error: profileError } = await serviceClient
            .from('profiles')
            .select('is_pro, subscription_tier, currency_symbol')
            .eq('id', userId)
            .single();

        if (profileError || !profile) {
            return new Response(
                JSON.stringify({ error: 'User profile not found' }),
                { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        const userIsPro = profile.is_pro || profile.subscription_tier === 'pro';
        if (!userIsPro) {
            return new Response(
                JSON.stringify({
                    error: 'Pro subscription required. Upgrade to Stash Pro to use Bank Statement Analysis.',
                }),
                { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        const currencySymbol: string = profile.currency_symbol || '$';

        // ── 4. PARSE CSV / PLAIN TEXT (combine all files) ────────────────────
        const allReadableTexts: string[] = [];
        for (let i = 0; i < fileTexts.length; i++) {
            const csvRows = parseCSV(fileTexts[i]);
            if (csvRows.length >= 2) {
                allReadableTexts.push(`--- Statement ${i + 1} ---\n${csvToReadableText(csvRows)}`);
            }
        }
        if (allReadableTexts.length === 0) {
            return new Response(
                JSON.stringify({ error: 'All files appear empty or have no data rows.' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }
        const readableText = allReadableTexts.join('\n\n');

        // ── 5. GEMINI AI ANALYSIS ────────────────────────────────────────────
        const fileCount = fileTexts.length;
        const prompt = `You are an expert financial analyst. Analyze ${fileCount > 1 ? `these ${fileCount} bank statements` : 'this bank statement'} and provide a deeply personalised financial analysis.

TASKS:
1. **Recurring Subscriptions**: Find ALL regular payments (Netflix, Spotify, gym, insurance, SaaS tools, phone bills, etc.). For each: name, amount (monthly equivalent), frequency (monthly/yearly/weekly).

2. **Spending Breakdown** using 50/30/20:
   - Needs (50%): Rent/mortgage, utilities, groceries, insurance, transport, healthcare
   - Wants (30%): Dining out, takeaways, entertainment, subscriptions, shopping, hobbies
   - Savings (20%): Savings transfers, investments, extra debt payments

3. **Personalised Insights**: 3-5 specific, actionable insights based on THEIR actual spending patterns. Be direct, mention real amounts and categories you see. Examples: "You spent ${currencySymbol}X on coffee this month — that's ${currencySymbol}Y/year", "Your dining spend is 40% above average for your income bracket".

4. **Spending Warnings**: Identify top 2-3 "reckless" spending areas where they're overspending or could easily cut back.

Use ${currencySymbol} as the currency symbol. Average figures across all statements if multiple provided.

TRANSACTION DATA:
${readableText}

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

        const rawResponse = await callGemini(prompt);

        // Strip code fences in case Gemini wraps its output anyway
        const jsonStr = rawResponse.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
        let analysis: any;
        try {
            analysis = JSON.parse(jsonStr);
        } catch {
            console.error('Failed to parse Gemini response:', rawResponse.substring(0, 500));
            return new Response(
                JSON.stringify({ error: 'AI analysis returned invalid format. Please try again.' }),
                { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        // ── 6. RETURN ANALYSIS TO FRONTEND ───────────────────────────────────
        // DB Writes have been deferred to the frontend UI 'Apply to Profile' step.

        return new Response(
            JSON.stringify({
                success: true,
                analysis,
                message: `Found ${analysis.subscriptions?.length || 0} recurring payment(s).`,
            }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );

    } catch (err: any) {
        console.error('Edge Function Error:', err.message);
        return new Response(
            JSON.stringify({ error: err.message || 'Internal server error' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    }
});
