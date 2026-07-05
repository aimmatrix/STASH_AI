// supabase/functions/validate-avatar/index.ts
// Supabase Edge Function — Deno Runtime
//
// Content-moderates a user-uploaded avatar via Gemini Vision before the
// client commits it to storage. Returns:
//   { ok: true }                     — image is safe to use
//   { ok: false, reason: 'unsafe', detail?: string }  — blocked
//   { ok: false, reason: 'too_big' | 'bad_request' | 'gemini_error', ... }
//
// Input shape:
//   { image_base64: string, mime_type: 'image/jpeg' | 'image/png' | ... }
//
// User must be authenticated. Returns 401 if not.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

const MAX_BYTES = 2 * 1024 * 1024; // 2 MB — matches bucket cap
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
const GEMINI_MODEL = 'gemini-2.5-flash';

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

const json = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

function requireEnv(name: string): string {
    const v = Deno.env.get(name);
    if (!v) throw new Error(`${name} env var not set`);
    return v;
}

class AuthError extends Error {
    constructor(public status: number, message: string) {
        super(message);
        this.name = 'AuthError';
    }
}

async function requireAuthenticatedUser(req: Request): Promise<{ user: { id: string }; serviceClient: SupabaseClient }> {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) throw new AuthError(401, 'Missing Authorization header');
    const supabaseUrl = requireEnv('SUPABASE_URL');
    const supabaseAnonKey = requireEnv('SUPABASE_ANON_KEY');
    const supabaseServiceKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY');
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error } = await userClient.auth.getUser();
    if (error || !user) throw new AuthError(401, `Unauthorized: ${error?.message ?? 'no user'}`);
    const serviceClient = createClient(supabaseUrl, supabaseServiceKey);
    return { user, serviceClient };
}

interface ValidatePayload {
    image_base64?: string;
    mime_type?: string;
}

const SAFETY_PROMPT = `You are validating an image submitted as a user profile picture for a personal-finance app used by people of all ages.

Reply with EXACTLY one JSON object, no markdown, no explanation outside it:
{ "safe": <true|false>, "reason": "<short kebab-case label or empty>" }

Mark "safe": false if the image contains ANY of:
- Nudity, partial nudity, sexually suggestive content
- Graphic violence, gore, weapons aimed at viewer
- Hate symbols, supremacist iconography, swastikas, KKK
- Illegal drugs, drug paraphernalia, drug use
- Self-harm or suicide imagery
- Children in suggestive or compromising contexts
- Real currency in a way that implies illicit activity
- Identifiable other people without consent (a recognizable face that is clearly not the apparent user)
- QR codes, payment links, or anything that looks like a scam invitation
- Text overlays that contain slurs, threats, or solicitation

Otherwise mark "safe": true. Photos of a real person's face, cartoon characters, abstract art, pets, landscapes, emoji-style avatars, or non-offensive memes are all OK.

If you cannot tell what the image is (corrupted, blank, all-white, all-black), mark "safe": false with reason "unrecognizable".

Reason values to use when safe=false (pick the closest): "nudity", "violence", "hate", "drugs", "self-harm", "minor-safety", "scam", "slur-text", "unrecognizable", "other-policy".`;

async function callGeminiVision(base64: string, mimeType: string): Promise<{ safe: boolean; reason: string }> {
    const apiKey = requireEnv('GEMINI_API_KEY');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
    const body = {
        contents: [{
            role: 'user',
            parts: [
                { text: SAFETY_PROMPT },
                { inlineData: { mimeType, data: base64 } },
            ],
        }],
        generationConfig: {
            temperature: 0,
            // gemini-2.5-flash is a thinking model — by default it spends output
            // tokens on internal reasoning BEFORE emitting an answer. With thinking
            // left on and a tiny budget, the model consumes the whole cap thinking,
            // returns empty text + finishReason MAX_TOKENS, JSON.parse fails, and we
            // fail closed → EVERY avatar gets rejected. Disable thinking (matches
            // analyze-bank-statement / gemini-proxy) so the budget goes to the JSON.
            thinkingConfig: { thinkingBudget: 0 },
            maxOutputTokens: 256,
            responseMimeType: 'application/json',
        },
        safetySettings: [
            { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
            { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
            { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
            { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
        ],
    };
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    if (!res.ok) {
        const errText = await res.text();
        throw new Error(`gemini_http_${res.status}: ${errText.slice(0, 200)}`);
    }
    const data = await res.json();
    // If Gemini's own safety filter blocked the response, treat as unsafe.
    const candidate = data?.candidates?.[0];
    if (!candidate || candidate.finishReason === 'SAFETY' || candidate.finishReason === 'BLOCKLIST') {
        return { safe: false, reason: 'blocked-by-classifier' };
    }
    // Truncation (MAX_TOKENS) means the model never finished the JSON — this is a
    // classifier malfunction, not a real safety verdict. Surface it distinctly so
    // it's visible in logs rather than masquerading as "unsafe". With thinking
    // disabled above this should never fire for a normal image.
    if (candidate.finishReason === 'MAX_TOKENS') {
        console.error('validate-avatar: response truncated (MAX_TOKENS) — raise maxOutputTokens or check thinkingConfig');
        return { safe: false, reason: 'classifier-truncated' };
    }
    const text = candidate?.content?.parts?.[0]?.text ?? '';
    try {
        const parsed = JSON.parse(text);
        return { safe: Boolean(parsed.safe), reason: String(parsed.reason ?? '') };
    } catch {
        // Couldn't parse — fail closed.
        console.error('validate-avatar: failed to parse Gemini response:', text.slice(0, 200));
        return { safe: false, reason: 'classifier-parse-error' };
    }
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
    try {
        const { user, serviceClient } = await requireAuthenticatedUser(req);

        const payload: ValidatePayload = await req.json().catch(() => ({}));
        const b64 = payload.image_base64?.trim();
        const mime = payload.mime_type?.trim();

        if (!b64 || !mime) {
            return json({ ok: false, reason: 'bad_request', detail: 'image_base64 and mime_type required' }, 400, req);
        }
        if (!ALLOWED_MIME.has(mime)) {
            return json({ ok: false, reason: 'bad_request', detail: `Unsupported mime_type: ${mime}` }, 400, req);
        }
        // base64 length → byte count (every 4 chars = 3 bytes, ignoring padding).
        const approxBytes = Math.ceil((b64.length * 3) / 4);
        if (approxBytes > MAX_BYTES) {
            return json({ ok: false, reason: 'too_big', detail: `Image must be under ${MAX_BYTES} bytes (got ${approxBytes})` }, 413, req);
        }

        // C8 (cost audit) — per-user daily cap on Gemini Vision calls. Legit
        // users change avatars a handful of times ever; this bounds scripted
        // abuse via an extracted token. Pro bypasses inside the RPC; fails
        // OPEN on any infra error so a hiccup never blocks a real upload.
        try {
            const { data, error } = await serviceClient.rpc('consume_free_action', {
                p_user_id: user.id,
                p_action: 'validate_avatar',
                p_cap: 10,
            });
            const quota = Array.isArray(data) ? data[0] : data;
            if (!error && quota && quota.allowed === false) {
                return json({ ok: false, reason: 'rate_limited', detail: 'Daily avatar validation limit reached — try again tomorrow.' }, 429, req);
            }
        } catch (e) {
            console.error('validate-avatar: quota consume failed (failing open)', e instanceof Error ? e.message : String(e));
        }

        const result = await callGeminiVision(b64, mime);
        if (!result.safe) {
            return json({ ok: false, reason: 'unsafe', detail: result.reason || 'flagged-by-classifier' }, 200, req);
        }
        return json({ ok: true }, 200, req);
    } catch (err) {
        if (err instanceof AuthError) {
            return json({ error: err.message }, err.status, req);
        }
        console.error('validate-avatar error:', err);
        return json({ ok: false, reason: 'gemini_error', detail: err instanceof Error ? err.message : String(err) }, 500, req);
    }
});
