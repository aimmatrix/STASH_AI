import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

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

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) })
  }

  try {
    const { rawCsvData } = await req.json()

    // 1. Get the Auth user making the request
    const authHeader = req.headers.get('Authorization')!
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } } }
    )

    const { data: { user }, error: userError } = await supabase.auth.getUser()
    if (userError || !user) throw new Error("Unauthorized")

    // 1b. Server-side Pro gate — client gates are UX-only; anon key is
    // extractable from release builds, so verify entitlement here too.
    // Source of truth = profiles (webhooks write here). The older check
    // queried `subscriptions.tier/status`, but that table holds detected
    // recurring payments, not Pro entitlement, so it rejected everyone.
    const serviceClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )
    const { data: profile } = await serviceClient
      .from('profiles')
      .select('is_pro, subscription_status, subscription_current_period_end')
      .eq('id', user.id)
      .maybeSingle()
    const now = new Date()
    const periodEnd = profile?.subscription_current_period_end
      ? new Date(profile.subscription_current_period_end)
      : null
    const statusOk = !profile?.subscription_status
      || profile.subscription_status === 'active'
      || profile.subscription_status === 'trialing'
      || profile.subscription_status === 'past_due'
    const isPro = !!profile?.is_pro && statusOk && (!periodEnd || periodEnd > now)
    if (!isPro) {
      return new Response(JSON.stringify({ error: 'Pro subscription required' }), {
        status: 402,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      })
    }

    // 2. Call the Gemini API (REST approach for Deno)
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY')
    const prompt = `
      You are a strict financial data parser. I am providing raw JSON from a bank CSV.
      Clean the merchant names, assign a category, and ensure amounts are formatted correctly.
      Return ONLY a valid JSON array of objects matching this exact schema:
      [{ "date": "YYYY-MM-DD", "name": "Clean Merchant Name", "amount": Number, "category": "Category Name", "type": "expense or income", "is_reviewed": false }]
      
      Raw Data: ${JSON.stringify(rawCsvData.slice(0, 50))} // Limiting to 50 for safety
    `

    const geminiRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
    })

    const geminiData = await geminiRes.json()

    // 3. Parse the AI's response
    let cleanedTransactions: any[] = []
    try {
      // Clean markdown formatting if Gemini added it
      let rawText = geminiData.candidates[0].content.parts[0].text
      rawText = rawText.replace(/```json/g, '').replace(/```/g, '').trim()
      cleanedTransactions = JSON.parse(rawText)
    } catch (e) {
      throw new Error("Failed to parse Gemini output")
    }

    // 4. Attach the user's ID to every transaction
    const recordsToInsert = cleanedTransactions.map((txn: any) => ({
      ...txn,
      user_id: user.id
    }))

    // 5. Insert directly into your Supabase transactions table
    const { error: insertError } = await supabase
      .from('transactions')
      .insert(recordsToInsert)

    if (insertError) throw insertError

    return new Response(JSON.stringify({ success: true, count: recordsToInsert.length }), {
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      status: 200,
    })
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      status: 400,
    })
  }
})
