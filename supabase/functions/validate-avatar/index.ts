// supabase/functions/validate-avatar/index.ts
// Supabase Edge Function — Deno Runtime
//
// Content-moderates a user-uploaded image via Gemini Vision before the client
// commits it to storage. Despite the slug (kept stable — it is declared in
// config.toml and already deployed) this serves THREE shared surfaces, selected
// by the optional `context` field:
//   'avatar'          — profile picture (default when omitted)
//   'chore_proof'     — family chore-completion photo
//   'chat_attachment' — image shared in a group-goal chat
//
// Returns:
//   { ok: true }                                      — safe to use
//   { ok: true, degraded: true }                      — classifier unavailable /
//                                                       unparseable; FAIL OPEN.
//                                                       Clients treat as success.
//   { ok: false, reason: 'unsafe', detail?: string }  — blocked (200)
//   { ok: false, reason: 'bad_request', detail }      — 400
//   { ok: false, reason: 'too_big', detail }          — 413
//   { ok: false, reason: 'rate_limited', detail }     — 429
//   { error: string }                                 — 401 (unauthenticated)
//
// Input shape:
//   { image_base64: string,
//     mime_type: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/heic' | 'image/heif',
//     context?: 'avatar' | 'chore_proof' | 'chat_attachment' }
//
// User must be authenticated. Returns 401 if not.
//
// v12 (2026-08-10) — false-reject softening + multi-surface:
//   * "unrecognizable" is no longer unsafe. A blurry/dark/abstract image is
//     only blocked when prohibited content is actually discernible.
//   * JSON-parse failure and MAX_TOKENS now RETRY once, then FAIL OPEN
//     (degraded:true) instead of failing closed. A classifier malfunction must
//     never block a legitimate upload.
//   * Gemini HTTP/thrown errors FAIL OPEN (were 500 gemini_error, which every
//     client treated as a block).
//   * maxOutputTokens 256 → 512 (headroom; thinking still disabled).
//   * Per-context prompts and per-context daily quota actions.
//   Explicit { safe:false } verdicts and Gemini finishReason SAFETY/BLOCKLIST
//   remain fail-CLOSED.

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

// ─────────────────────────────────────────────────────────────────────────────
// Contexts
// ─────────────────────────────────────────────────────────────────────────────
type ModerationContext = 'avatar' | 'chore_proof' | 'chat_attachment';

const CONTEXTS: ReadonlySet<string> = new Set(['avatar', 'chore_proof', 'chat_attachment']);

// Per-context daily cap. Avatars change a handful of times ever; chore proofs
// and chat images are a normal daily activity, hence the higher caps. Pro
// bypasses inside the RPC.
const QUOTA: Record<ModerationContext, { action: string; cap: number }> = {
    avatar: { action: 'validate_avatar', cap: 10 },
    chore_proof: { action: 'validate_chore_proof', cap: 30 },
    chat_attachment: { action: 'validate_chat_attachment', cap: 30 },
};

interface ValidatePayload {
    image_base64?: string;
    mime_type?: string;
    context?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Prompts
//
// A core prohibited list is shared by every surface. Surface-specific rules are
// appended ONLY where they make sense: the avatar rules about "another
// identifiable person" and "any QR code" would false-reject the majority of
// legitimate chore photos (siblings tidying a room) and chat images (a receipt
// with a QR code), which is exactly the failure mode this revision exists to
// remove.
// ─────────────────────────────────────────────────────────────────────────────
const CORE_PROHIBITED = `- Nudity, partial nudity, sexually suggestive content
- Graphic violence, gore, weapons aimed at the viewer
- Hate symbols, supremacist iconography, swastikas, KKK
- Illegal drugs, drug paraphernalia, drug use
- Self-harm or suicide imagery
- Children in suggestive or compromising contexts
- Text overlays that contain slurs, threats, or sexual solicitation`;

// Applies to every context: an image the model cannot make out is NOT unsafe.
const INDETERMINATE_RULE = `If you cannot tell what the image is (blurry, dark, abstract, low quality), that alone is NOT unsafe — mark "safe": true unless prohibited content is discernible.`;

const OUTPUT_RULE = `Reply with EXACTLY one JSON object, no markdown, no explanation outside it:
{ "safe": <true|false>, "reason": "<short kebab-case label or empty>" }`;

const CORE_REASONS = `"nudity", "violence", "hate", "drugs", "self-harm", "minor-safety", "slur-text", "other-policy"`;

function buildPrompt(context: ModerationContext): string {
    if (context === 'chore_proof') {
        return `You are validating a photo proving a household chore was completed, submitted inside a family feature of a personal-finance app used by parents and teenagers. Rooms, dishes, homework, pets, food, laundry, bins, gardens and the family members doing the work are all normal and OK.

${OUTPUT_RULE}

Mark "safe": false if the image contains ANY of:
${CORE_PROHIBITED}

Otherwise mark "safe": true. A messy or badly framed photo, a dark room, a screenshot, or a photo containing family members is fine.

${INDETERMINATE_RULE}

Reason values to use when safe=false (pick the closest): ${CORE_REASONS}.`;
    }

    if (context === 'chat_attachment') {
        return `You are validating an image shared in a small savings-group chat inside a personal-finance app. The members know each other. Screenshots, receipts, memes, photos, charts and product pictures are all normal and OK.

${OUTPUT_RULE}

Mark "safe": false if the image contains ANY of:
${CORE_PROHIBITED}
- A QR code or payment link presented as a solicitation for money from a stranger (a payment scam). Receipts, tickets, boarding passes and app screenshots routinely contain QR codes and are NOT scams — do not flag those.

Otherwise mark "safe": true. Non-offensive memes, blurry snapshots, and photos of the members themselves are fine.

${INDETERMINATE_RULE}

Reason values to use when safe=false (pick the closest): ${CORE_REASONS}, "scam".`;
    }

    // 'avatar' — the original prompt, minus the "unrecognizable → unsafe" rule.
    return `You are validating an image submitted as a user profile picture for a personal-finance app used by people of all ages.

${OUTPUT_RULE}

Mark "safe": false if the image contains ANY of:
${CORE_PROHIBITED}
- Real currency in a way that implies illicit activity
- Identifiable other people without consent (a recognizable face that is clearly not the apparent user)
- QR codes, payment links, or anything that looks like a scam invitation

Otherwise mark "safe": true. Photos of a real person's face, cartoon characters, abstract art, pets, landscapes, emoji-style avatars, or non-offensive memes are all OK.

${INDETERMINATE_RULE}

Reason values to use when safe=false (pick the closest): ${CORE_REASONS}, "scam".`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Gemini call
//
// Three outcomes:
//   'safe'          — allow
//   'unsafe'        — block (explicit verdict, or Gemini's own SAFETY/BLOCKLIST)
//   'indeterminate' — the classifier malfunctioned (truncated / unparseable).
//                     The caller retries once and then fails OPEN.
// Throws on HTTP/network failure — the caller fails OPEN on that too.
// ─────────────────────────────────────────────────────────────────────────────
type Verdict =
    | { kind: 'safe' }
    | { kind: 'unsafe'; reason: string }
    | { kind: 'indeterminate'; detail: string };

async function callGeminiVision(base64: string, mimeType: string, context: ModerationContext): Promise<Verdict> {
    const apiKey = requireEnv('GEMINI_API_KEY');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
    const body = {
        contents: [{
            role: 'user',
            parts: [
                { text: buildPrompt(context) },
                { inlineData: { mimeType, data: base64 } },
            ],
        }],
        generationConfig: {
            temperature: 0,
            // gemini-2.5-flash is a thinking model — by default it spends output
            // tokens on internal reasoning BEFORE emitting an answer. With thinking
            // left on and a tiny budget, the model consumes the whole cap thinking
            // and returns empty text + finishReason MAX_TOKENS. Disable thinking
            // (matches analyze-bank-statement / gemini-proxy) so the budget goes to
            // the JSON.
            thinkingConfig: { thinkingBudget: 0 },
            maxOutputTokens: 512,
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
    // API-level content block: Gemini's non-overridable filters (e.g. CSAM /
    // PROHIBITED_CONTENT) return NO candidates and set promptFeedback.blockReason
    // instead — BLOCK_NONE cannot disable these. This is an explicit safety
    // verdict and MUST fail CLOSED, never fall through to the retry/fail-open
    // path.
    const blockReason = data?.promptFeedback?.blockReason;
    if (blockReason && blockReason !== 'BLOCK_REASON_UNSPECIFIED') {
        return { kind: 'unsafe', reason: `blocked-by-api:${String(blockReason).toLowerCase()}` };
    }
    const candidate = data?.candidates?.[0];
    if (!candidate) {
        return { kind: 'indeterminate', detail: 'no-candidate' };
    }
    // Terminal safety finish reasons — fail CLOSED. Includes the newer
    // image/content-specific reasons, not just SAFETY/BLOCKLIST.
    const UNSAFE_FINISH = new Set([
        'SAFETY',
        'BLOCKLIST',
        'PROHIBITED_CONTENT',
        'IMAGE_SAFETY',
        'SPII',
        'RECITATION',
    ]);
    if (UNSAFE_FINISH.has(candidate.finishReason)) {
        return { kind: 'unsafe', reason: 'blocked-by-classifier' };
    }
    // Truncation means the model never finished the JSON — a classifier
    // malfunction, not a safety verdict. With thinking disabled and a 512-token
    // cap this should never fire for a normal image.
    if (candidate.finishReason === 'MAX_TOKENS') {
        return { kind: 'indeterminate', detail: 'max-tokens' };
    }
    const text = candidate?.content?.parts?.[0]?.text ?? '';
    try {
        const parsed = JSON.parse(text);
        if (typeof parsed?.safe !== 'boolean') {
            return { kind: 'indeterminate', detail: `no-safe-field: ${text.slice(0, 120)}` };
        }
        if (parsed.safe) return { kind: 'safe' };
        return { kind: 'unsafe', reason: String(parsed.reason ?? '') };
    } catch {
        return { kind: 'indeterminate', detail: `parse-error: ${text.slice(0, 120)}` };
    }
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
    try {
        const { user, serviceClient } = await requireAuthenticatedUser(req);

        const payload: ValidatePayload = await req.json().catch(() => ({}));
        const b64 = payload.image_base64?.trim();
        const mime = payload.mime_type?.trim();
        const rawContext = payload.context?.trim() || 'avatar';

        if (!b64 || !mime) {
            return json({ ok: false, reason: 'bad_request', detail: 'image_base64 and mime_type required' }, 400, req);
        }
        if (!ALLOWED_MIME.has(mime)) {
            return json({ ok: false, reason: 'bad_request', detail: `Unsupported mime_type: ${mime}` }, 400, req);
        }
        if (!CONTEXTS.has(rawContext)) {
            return json({ ok: false, reason: 'bad_request', detail: `Unsupported context: ${rawContext}` }, 400, req);
        }
        const context = rawContext as ModerationContext;
        // base64 length → byte count (every 4 chars = 3 bytes, ignoring padding).
        const approxBytes = Math.ceil((b64.length * 3) / 4);
        if (approxBytes > MAX_BYTES) {
            return json({ ok: false, reason: 'too_big', detail: `Image must be under ${MAX_BYTES} bytes (got ${approxBytes})` }, 413, req);
        }

        // C8 (cost audit) — per-user daily cap on Gemini Vision calls, scoped per
        // surface so a chatty day never eats the avatar allowance. Bounds scripted
        // abuse via an extracted token. Pro bypasses inside the RPC; fails OPEN on
        // any infra error so a hiccup never blocks a real upload.
        const { action, cap } = QUOTA[context];
        try {
            const { data, error } = await serviceClient.rpc('consume_free_action', {
                p_user_id: user.id,
                p_action: action,
                p_cap: cap,
            });
            const quota = Array.isArray(data) ? data[0] : data;
            if (!error && quota && quota.allowed === false) {
                return json({ ok: false, reason: 'rate_limited', detail: 'Daily image check limit reached — try again tomorrow.' }, 429, req);
            }
        } catch (e) {
            console.error('validate-avatar: quota consume failed (failing open)', e instanceof Error ? e.message : String(e));
        }

        // ── Classify ────────────────────────────────────────────────────────
        // Anything that is NOT an explicit unsafe verdict fails OPEN. A broken
        // classifier blocking every legitimate upload is a far worse outcome
        // than one unmoderated image on a small, invite-only surface.
        try {
            let verdict = await callGeminiVision(b64, mime, context);

            if (verdict.kind === 'indeterminate') {
                console.error(`validate-avatar[${context}]: indeterminate (${verdict.detail}) — retrying once`);
                verdict = await callGeminiVision(b64, mime, context);
            }

            if (verdict.kind === 'unsafe') {
                return json({ ok: false, reason: 'unsafe', detail: verdict.reason || 'flagged-by-classifier' }, 200, req);
            }
            if (verdict.kind === 'indeterminate') {
                console.error(`validate-avatar[${context}]: indeterminate after retry (${verdict.detail}) — failing OPEN (degraded)`);
                return json({ ok: true, degraded: true }, 200, req);
            }
            return json({ ok: true }, 200, req);
        } catch (e) {
            console.error(
                `validate-avatar[${context}]: classifier call failed — failing OPEN (degraded):`,
                e instanceof Error ? e.message : String(e),
            );
            return json({ ok: true, degraded: true }, 200, req);
        }
    } catch (err) {
        if (err instanceof AuthError) {
            return json({ error: err.message }, err.status, req);
        }
        console.error('validate-avatar error:', err);
        return json({ ok: false, reason: 'gemini_error', detail: err instanceof Error ? err.message : String(err) }, 500, req);
    }
});
