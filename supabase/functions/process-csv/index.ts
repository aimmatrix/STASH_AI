import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { GoogleGenerativeAI } from 'npm:@google/generative-ai';
import { reconcileProEntitlement } from '../_shared/auth.ts';

const ALLOWED_ORIGINS = [
  'https://stashai.co.uk',
  'https://www.stashai.co.uk',
  'http://localhost:8081',
  'http://localhost:19006',
];

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

function getCorsHeaders(req?: Request) {
  const origin = req?.headers.get('Origin') ?? '';
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };
}

function jsonResponse(body: unknown, status = 200, req?: Request) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
  });
}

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
    return new FunctionHttpError(429, 'AI import is busy right now. Please try again in a minute.', 'RATE_LIMIT');
  }

  if (status === 404 || lower.includes('models/') || lower.includes('model') || lower.includes('not found')) {
    return new FunctionHttpError(502, 'The configured AI model is unavailable on the server. Please contact support.', 'GEMINI_MODEL_UNAVAILABLE');
  }

  if ([400, 401, 403].includes(status ?? -1) || lower.includes('api key') || lower.includes('permission') || lower.includes('billing')) {
    return new FunctionHttpError(502, 'The AI provider rejected the import request. Please contact support.', 'GEMINI_REJECTED');
  }

  if ((status ?? 0) >= 500) {
    return new FunctionHttpError(502, 'The AI provider is temporarily unavailable. Please try again later.', 'GEMINI_UPSTREAM');
  }

  return new FunctionHttpError(502, 'The AI provider rejected the import request. Please try again later.', 'GEMINI_UPSTREAM');
}

async function callGemini(rawCsvData: unknown[]) {
  const geminiApiKey = Deno.env.get('GEMINI_API_KEY');
  if (!geminiApiKey) {
    throw new FunctionHttpError(500, 'AI service is not configured on the server. Please contact support.', 'SERVER_CONFIG');
  }

  const genAI = new GoogleGenerativeAI(geminiApiKey);
  const model = genAI.getGenerativeModel({ model: DEFAULT_GEMINI_MODEL });
  const prompt = `You are a strict financial data parser. Clean the merchant names, assign a category, and ensure amounts are formatted correctly.

Return ONLY a valid JSON array of objects matching this exact schema:
[{"date":"YYYY-MM-DD","name":"Clean Merchant Name","amount":0,"category":"Category Name","type":"expense or income","is_reviewed":false}]

Rules:
- Keep the response compact.
- Use one object per input row.
- Do not use markdown or code fences.
- If a field is missing, infer the best value from the row.

Raw Data: ${JSON.stringify(rawCsvData.slice(0, 50))}`;

  try {
    const result = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 8192,
        responseMimeType: 'application/json',
        // gemini-2.5-flash otherwise burns its default THINKING budget in output
        // tokens and can truncate large JSON arrays (MAX_TOKENS) — same gotcha as
        // gemini-proxy's monthly_audit/atlas_chat.
        ...({ thinkingConfig: { thinkingBudget: 0 } } as any),
      },
    });

    let rawText = result.response.text().trim();
    rawText = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(rawText);

    if (!Array.isArray(parsed)) {
      throw new FunctionHttpError(502, 'AI import returned an invalid format. Please try again.', 'INVALID_PROVIDER_RESPONSE');
    }

    return parsed;
  } catch (error) {
    if (error instanceof FunctionHttpError) {
      throw error;
    }

    console.error('process-csv Gemini error:', {
      status: typeof (error as any)?.status === 'number' ? (error as any).status : null,
      message: error instanceof Error ? error.message : String(error),
      details: (error as any)?.errorDetails ?? null,
    });

    if (error instanceof SyntaxError) {
      throw new FunctionHttpError(502, 'AI import returned an invalid format. Please try again.', 'INVALID_PROVIDER_RESPONSE');
    }

    throw buildGeminiError(error);
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      throw new FunctionHttpError(401, 'Missing Authorization header.', 'MISSING_AUTH_HEADER');
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      throw new FunctionHttpError(500, 'Edge function not configured correctly.', 'SERVER_CONFIG');
    }

    const body = await req.json();
    const rawCsvData = Array.isArray(body?.rawCsvData) ? body.rawCsvData : null;
    if (!rawCsvData || rawCsvData.length === 0) {
      throw new FunctionHttpError(400, 'Missing or invalid rawCsvData.', 'INVALID_REQUEST');
    }

    const serviceClient = createClient(supabaseUrl, serviceRoleKey);
    const jwt = authHeader.replace('Bearer ', '');
    const { data: { user }, error: userError } = await serviceClient.auth.getUser(jwt);
    if (userError || !user) {
      throw new FunctionHttpError(401, 'Invalid or expired session. Please sign out and sign back in.', 'INVALID_SESSION');
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    // Pro gate with RevenueCat fallback (see _shared/auth.ts): trusts
    // profiles.is_pro and, when it's still false, confirms against RevenueCat
    // and backfills — so an entitled trial user whose webhook hasn't landed
    // isn't wrongly rejected.
    if (!(await reconcileProEntitlement(serviceClient, user.id))) {
      throw new FunctionHttpError(402, 'Pro subscription required', 'PRO_REQUIRED');
    }

    const cleanedTransactions = await callGemini(rawCsvData);

    // De-duplicate within the uploaded statement before inserting. Bank exports
    // sometimes list the same charge twice (pending + posted, or a genuine
    // duplicate line), which previously imported as two identical transactions.
    // Drop repeats by a normalized date|amount|merchant key.
    const seenDupeKeys = new Set<string>();
    const dedupedTransactions = cleanedTransactions.filter((txn: any) => {
      const normDate = typeof txn?.date === 'string' && !Number.isNaN(Date.parse(txn.date))
        ? new Date(txn.date).toISOString().slice(0, 10)
        : 'nodate';
      const normAmount = Math.abs(Number(txn?.amount) || 0).toFixed(2);
      const normMerchant = String(txn?.name ?? txn?.merchant ?? 'unknown')
        .toLowerCase().replace(/\s+/g, ' ').trim();
      const key = `${normDate}|${normAmount}|${normMerchant}`;
      if (seenDupeKeys.has(key)) return false;
      seenDupeKeys.add(key);
      return true;
    });

    const recordsToInsert = dedupedTransactions.map((txn: any) => {
      const parsedAmount = Number(txn?.amount);
      const fallbackDate = new Date().toISOString();
      const createdAt = typeof txn?.date === 'string' && !Number.isNaN(Date.parse(txn.date))
        ? new Date(txn.date).toISOString()
        : fallbackDate;

      return {
        user_id: user.id,
        amount: Number.isFinite(parsedAmount) ? parsedAmount : 0,
        merchant: String(txn?.name ?? txn?.merchant ?? 'Imported transaction').trim() || 'Imported transaction',
        category: String(txn?.category ?? 'General').trim() || 'General',
        type: txn?.type === 'income' || txn?.type === 'expense'
          ? txn.type
          : (Number.isFinite(parsedAmount) && parsedAmount >= 0 ? 'income' : 'expense'),
        description: typeof txn?.name === 'string' ? txn.name : null,
        is_reviewed: false,
        created_at: createdAt,
      };
    });

    const { error: insertError } = await supabase
      .from('transactions')
      .insert(recordsToInsert);

    if (insertError) {
      console.error('process-csv insert error:', insertError);
      throw new FunctionHttpError(500, 'Could not save imported transactions. Please try again.', 'INSERT_FAILED');
    }

    return jsonResponse({ success: true, count: recordsToInsert.length }, 200, req);
  } catch (error: any) {
    if (error instanceof FunctionHttpError) {
      return jsonResponse({ error: error.message, code: error.code }, error.status, req);
    }

    console.error('process-csv error:', error);
    return jsonResponse({ error: 'Internal server error', code: 'INTERNAL_ERROR' }, 500, req);
  }
});
