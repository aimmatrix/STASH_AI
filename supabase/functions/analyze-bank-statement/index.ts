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
        const { file_text } = await req.json();
        if (!file_text || typeof file_text !== 'string') {
            return new Response(
                JSON.stringify({ error: 'Missing or invalid file_text in request body' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        // ── 3. PRO GATEKEEPER ────────────────────────────────────────────────
        const { data: profile, error: profileError } = await serviceClient
            .from('profiles')
            .select('is_pro, currency_symbol')
            .eq('id', userId)
            .single();

        if (profileError || !profile) {
            return new Response(
                JSON.stringify({ error: 'User profile not found' }),
                { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        if (!profile.is_pro) {
            return new Response(
                JSON.stringify({
                    error: 'Pro subscription required. Upgrade to Stash Pro to use Bank Statement Analysis.',
                }),
                { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        const currencySymbol: string = profile.currency_symbol || '$';

        // ── 4. PARSE CSV / PLAIN TEXT ────────────────────────────────────────
        const csvRows = parseCSV(file_text);
        if (csvRows.length < 2) {
            return new Response(
                JSON.stringify({ error: 'File appears empty or has no data rows.' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }
        const readableText = csvToReadableText(csvRows);

        // ── 5. GEMINI AI ANALYSIS ────────────────────────────────────────────
        const prompt = `Analyze these bank transactions. Identify:

1. **Recurring Subscriptions**: Look for regular payments (e.g., Netflix, Spotify, Gym memberships, insurance, phone bills). For each, return: name, amount, and frequency (monthly/yearly/weekly).

2. **Spending Habits**: Categorize ALL spending into the 50/30/20 framework:
   - **Needs** (50%): Rent, utilities, groceries, insurance, transport
   - **Wants** (30%): Dining out, entertainment, subscriptions, shopping
   - **Savings** (20%): Transfers to savings, investments, debt repayment above minimum

Use ${currencySymbol} as the currency symbol.

TRANSACTION DATA:
${readableText}

RESPOND IN VALID JSON ONLY. No markdown, no code fences, no explanatory text. Use this exact structure:
{
  "subscriptions": [
    { "name": "Service Name", "amount": 9.99, "frequency": "monthly" }
  ],
  "suggested_budget": {
    "needs":   { "total": 0, "categories": { "Rent": 0, "Groceries": 0 } },
    "wants":   { "total": 0, "categories": { "Dining": 0, "Entertainment": 0 } },
    "savings": { "total": 0, "categories": { "Savings Transfer": 0 } }
  },
  "monthly_income_estimate": 0,
  "monthly_spend_estimate": 0,
  "insights": [
    "One line insight about spending patterns"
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
