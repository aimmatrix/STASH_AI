// supabase/functions/summer-submit/index.ts
//
// Summer Challenge — photo submission + verification + award.
//
// POST { task_id, photo_path, lat, lng, captured_at }
//
// The anti-abuse contract (spec §anti-abuse) is enforced HERE, server-side,
// none of it client-trusted:
//   • task must belong to the caller (or their squad) and be today's
//   • ban check on every call
//   • photo must live in the caller's OWN folder of the private bucket
//   • captured_at must be within the capture window of server time
//   • attempt 1 free, attempts 2+ consume the shared redo pool (checked
//     transactionally in the RPC)
//   • GPS distance computed in code — the model is never asked about location
//   • Gemini verdict → scoreSubmission (pure, _shared/summerLogic.ts): hard
//     gates flag at 0 points; low confidence forces a redo
//   • points land via summer_submit_award (one transaction: attempt row,
//     redo consumption, best-of-attempts delta, daily cap)
//
// Gemini/network failure surfaces as 502 WITHOUT recording an attempt or
// consuming a redo — infra trouble must never cost the participant anything.

import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';
import {
    londonDayKey,
    parseSummerConfig,
    scoreSubmission,
    weekKeyFor,
    type LatLng,
    type SummerConfig,
    type SummerTaskKind,
    type VisionVerdict,
} from '../_shared/summerLogic.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    // Legacy host — kept so links already shared keep resolving.
    'https://stash.astraai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

// Pinned Gemini models retire silently — always the -latest alias.
const GEMINI_MODEL = 'gemini-flash-latest';
const PROOF_BUCKET = 'summer-proofs';
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

const EXT_TO_MIME: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    heic: 'image/heic',
};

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

interface RequestBody {
    task_id?: string;
    photo_path?: string;
    lat?: number;
    lng?: number;
    captured_at?: string;
}

function bytesToBase64(bytes: Uint8Array): string {
    let binary = '';
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) {
        binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
    }
    return btoa(binary);
}

// ── Gemini vision verdict ────────────────────────────────────────────────────

function buildVerdictPrompt(taskTitle: string, kind: SummerTaskKind): string {
    return [
        'You verify photo submissions for a summer challenge in a personal-finance app.',
        `The task the participant claims to have completed: "${taskTitle}" (type: ${kind}).`,
        'Assess the photo and return STRICT JSON only:',
        '{"scene_match": 0-100 (how convincingly the photo shows this task being done),',
        ' "selfie_present": bool (a real, live person is visibly in frame),',
        ' "screen_recapture": bool (the photo is of a screen/print/photo rather than a live scene),',
        ' "ai_generated_suspicion": 0-100 (likelihood the image is AI-generated or heavily manipulated),',
        ' "people_count": int, "notes": short string}.',
        'Judge only what is visible. Do NOT assess location — that is handled elsewhere.',
        'JSON only. No markdown.',
    ].join('\n');
}

type VerdictOutcome =
    | { kind: 'ok'; verdict: VisionVerdict }
    | { kind: 'unavailable'; detail: string };

async function callGeminiVerdict(
    base64: string,
    mimeType: string,
    taskTitle: string,
    taskKind: SummerTaskKind,
): Promise<VerdictOutcome> {
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) return { kind: 'unavailable', detail: 'no-api-key' };
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
    let res: Response;
    try {
        res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{
                    role: 'user',
                    parts: [
                        { text: buildVerdictPrompt(taskTitle, taskKind) },
                        { inlineData: { mimeType, data: base64 } },
                    ],
                }],
                generationConfig: {
                    temperature: 0,
                    // flash JSON gotcha: thinking off + generous cap.
                    thinkingConfig: { thinkingBudget: 0 },
                    maxOutputTokens: 512,
                    responseMimeType: 'application/json',
                },
            }),
        });
    } catch (err) {
        return { kind: 'unavailable', detail: err instanceof Error ? err.message : 'fetch-failed' };
    }
    if (!res.ok) return { kind: 'unavailable', detail: `http-${res.status}` };

    const data = await res.json();
    // Non-overridable API safety block: treat as a real verdict (recapture-level
    // suspicion), NOT as infra failure — fail closed, flag for review.
    const blockReason = data?.promptFeedback?.blockReason;
    if (blockReason && blockReason !== 'BLOCK_REASON_UNSPECIFIED') {
        return {
            kind: 'ok',
            verdict: {
                scene_match: 0,
                selfie_present: false,
                screen_recapture: true,
                ai_generated_suspicion: 100,
                people_count: 0,
                notes: `blocked-by-api:${String(blockReason).toLowerCase()}`,
            },
        };
    }
    const candidate = data?.candidates?.[0];
    const text = candidate?.content?.parts?.[0]?.text ?? '';
    try {
        const parsed = JSON.parse(text);
        if (typeof parsed?.scene_match !== 'number') {
            return { kind: 'unavailable', detail: 'malformed-verdict' };
        }
        return {
            kind: 'ok',
            verdict: {
                scene_match: parsed.scene_match,
                selfie_present: parsed.selfie_present === true,
                screen_recapture: parsed.screen_recapture === true,
                ai_generated_suspicion: typeof parsed.ai_generated_suspicion === 'number'
                    ? parsed.ai_generated_suspicion
                    : 0,
                people_count: typeof parsed.people_count === 'number' ? parsed.people_count : 0,
                notes: typeof parsed.notes === 'string' ? parsed.notes : undefined,
            },
        };
    } catch {
        return { kind: 'unavailable', detail: 'unparseable-verdict' };
    }
}

// ── Handler ──────────────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    try {
        const ctx = await requireAuthenticatedUser(req);
        const { user, serviceClient } = ctx;

        const { data: cfgRows } = await serviceClient.from('summer_config').select('key, value');
        const cfg: SummerConfig = parseSummerConfig(cfgRows);
        if (!cfg.active) return json({ error: 'The challenge is not active' }, 409, req);

        const dayKey = londonDayKey();
        const weekKey = weekKeyFor(dayKey);

        const { data: participant } = await serviceClient
            .from('summer_participants')
            .select('user_id, mode, squad_id, banned_until')
            .eq('user_id', user.id)
            .maybeSingle();
        if (!participant) return json({ error: 'Join the challenge first' }, 403, req);
        if (participant.banned_until && Date.parse(participant.banned_until) > Date.now()) {
            return json({ error: 'Submissions are paused on this account', banned_until: participant.banned_until }, 403, req);
        }

        let body: RequestBody = {};
        try { body = await req.json(); } catch { /* fall through to validation */ }
        const taskId = body.task_id?.trim();
        const photoPath = body.photo_path?.trim();
        if (!taskId || !photoPath) return json({ error: 'Missing task_id or photo_path' }, 400, req);

        // GPS is mandatory at shutter for photo verification.
        const gps: LatLng | null =
            typeof body.lat === 'number' && Number.isFinite(body.lat) &&
            typeof body.lng === 'number' && Number.isFinite(body.lng)
                ? { lat: body.lat, lng: body.lng }
                : null;
        if (!gps) return json({ error: 'Missing GPS — retake the photo with location on' }, 400, req);

        const capturedAtMs = body.captured_at ? Date.parse(body.captured_at) : NaN;
        if (!Number.isFinite(capturedAtMs)) return json({ error: 'Missing captured_at' }, 400, req);
        const windowMs = cfg.captureWindowMinutes * 60_000;
        if (Math.abs(Date.now() - capturedAtMs) > windowMs) {
            return json({ error: 'Photo is too old — submit right after taking it' }, 409, req);
        }

        // Task ownership: solo tasks are the caller's own; squad tasks require
        // accepted membership.
        const { data: task } = await serviceClient
            .from('summer_tasks')
            .select('id, owner_user_id, squad_id, day_key, title, kind, max_points, meta')
            .eq('id', taskId)
            .maybeSingle();
        if (!task) return json({ error: 'Task not found' }, 404, req);
        let squadAcceptedCount = 0;
        if (task.owner_user_id) {
            if (task.owner_user_id !== user.id) return json({ error: 'Task not found' }, 404, req);
        } else if (task.squad_id) {
            const { data: members } = await serviceClient
                .from('summer_squad_members')
                .select('user_id')
                .eq('squad_id', task.squad_id)
                .eq('status', 'accepted');
            const accepted = (members ?? []).map((m: { user_id: string }) => m.user_id);
            if (!accepted.includes(user.id)) return json({ error: 'Task not found' }, 404, req);
            squadAcceptedCount = accepted.length;
        }
        // The weekly squad special stays open all week; everything else is
        // today-only.
        if (task.kind === 'squad_special') {
            const weekEnd = new Date(Date.parse(`${weekKey}T12:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10);
            if (task.day_key < weekKey || task.day_key > weekEnd) {
                return json({ error: 'That squad special has expired' }, 409, req);
            }
        } else if (task.day_key !== dayKey) {
            return json({ error: 'Task is not from today' }, 409, req);
        }
        if (task.kind === 'action') return json({ error: 'Action tasks are claimed in-app, not photographed' }, 400, req);

        // The photo must be the caller's own upload for THIS task.
        if (!photoPath.startsWith(`${user.id}/${task.id}/`)) {
            return json({ error: 'photo_path must be your own upload for this task' }, 403, req);
        }

        // Attempt accounting — attempt 1 free, 2+ consume the shared pool.
        const { count: priorAttempts } = await serviceClient
            .from('summer_submissions')
            .select('id', { count: 'exact', head: true })
            .eq('task_id', task.id)
            .eq('user_id', user.id);
        const attemptNo = (priorAttempts ?? 0) + 1;
        const isRedo = attemptNo > 1;
        if (attemptNo > 1 + cfg.redoPool) {
            return json({ error: 'No attempts left on this task today' }, 429, req);
        }

        const { data: day } = await serviceClient
            .from('summer_days')
            .select('redos_used')
            .eq('user_id', user.id)
            .eq('day_key', dayKey)
            .maybeSingle();
        if (!day) return json({ error: 'Load today first' }, 409, req);
        if (isRedo && day.redos_used >= cfg.redoPool) {
            return json({ error: 'Redo pool used up for today', redos_left: 0 }, 429, req);
        }

        // Download the proof from the caller's folder in the private bucket.
        const { data: file, error: dlErr } = await serviceClient.storage
            .from(PROOF_BUCKET)
            .download(photoPath);
        if (dlErr || !file) return json({ error: 'Photo not found in storage — upload first' }, 404, req);
        const buf = new Uint8Array(await file.arrayBuffer());
        if (buf.length === 0 || buf.length > MAX_PHOTO_BYTES) {
            return json({ error: 'Photo must be under 8MB' }, 413, req);
        }
        const ext = photoPath.split('.').pop()?.toLowerCase() ?? '';
        const mime = EXT_TO_MIME[ext];
        if (!mime) return json({ error: 'Unsupported image format' }, 415, req);

        // Verdict. Infra failure = 502, nothing recorded, no redo consumed.
        const outcome = await callGeminiVerdict(bytesToBase64(buf), mime, task.title, task.kind);
        if (outcome.kind === 'unavailable') {
            console.error(`[summer-submit] verdict unavailable: ${outcome.detail}`);
            return json({ error: 'Verification is briefly unavailable — try again in a minute' }, 502, req);
        }

        const target = task.meta?.target &&
            typeof task.meta.target.lat === 'number' && typeof task.meta.target.lng === 'number'
            ? task.meta.target
            : null;
        const isSpecial = task.kind === 'squad_special';
        const score = scoreSubmission(
            {
                kind: task.kind,
                maxPoints: task.max_points,
                verdict: outcome.verdict,
                gps,
                target,
                // "All members in one photo" is arithmetic, not model judgement.
                minPeople: isSpecial ? Math.max(2, squadAcceptedCount) : undefined,
            },
            cfg,
        );

        // Scoring context is derived from the TASK (+ verified membership), not
        // the participant row: a squad task submitted by an accepted member is
        // always scored as squad play, even if that member's participant row
        // ever desynced to solo — otherwise squad play could bank on the solo
        // board at the 200/day cap.
        const isSquadTask = !task.owner_user_id && !!task.squad_id;
        const effectiveMode = isSquadTask ? 'squad' : participant.mode;
        const effectiveSquadId = isSquadTask
            ? task.squad_id
            : (participant.mode === 'squad' ? participant.squad_id : null);
        const memberMax = effectiveMode === 'squad' ? cfg.dailyMaxSquadMember : cfg.dailyMaxSolo;
        // The special is its OWN daily bucket in the award RPC (weekly-scoped),
        // so its cap is the special's points, not memberMax + special.
        const dailyCap = isSpecial ? cfg.squadSpecialPoints : memberMax;
        const { data: award, error: rpcErr } = await serviceClient.rpc('summer_submit_award', {
            p_user_id: user.id,
            p_task_id: task.id,
            p_attempt_no: attemptNo,
            p_photo_path: photoPath,
            p_lat: gps.lat,
            p_lng: gps.lng,
            p_captured_at: new Date(capturedAtMs).toISOString(),
            p_confidence: score.confidence,
            p_checks: score.checks,
            p_points: score.points,
            p_status: score.status,
            p_day_key: dayKey,
            p_week_key: weekKey,
            p_squad_id: effectiveSquadId,
            p_is_redo: isRedo,
            p_daily_cap: dailyCap,
            p_source: isSpecial ? 'squad_special' : 'task',
            // Squad specials are best-of-SQUAD, not best-of-member: a second
            // member's attempt only awards its improvement over the squad's
            // standing best, so the squad total can never double-count.
            p_squad_best: isSpecial,
        });
        if (rpcErr) {
            console.error('[summer-submit] award rpc failed:', rpcErr.message);
            return json({ error: 'Could not record the submission — try again' }, 500, req);
        }
        if (award?.error === 'redo_pool_exhausted') {
            return json({ error: 'Redo pool used up for today', redos_left: 0 }, 429, req);
        }
        if (award?.error === 'duplicate_attempt') {
            return json({ error: 'That attempt was already recorded' }, 409, req);
        }
        if (award?.error) return json({ error: award.error }, 409, req);

        return json({
            status: score.status,
            confidence: score.confidence,
            checks: score.checks,
            forced_redo: score.forcedRedo,
            points: score.points,
            points_awarded: award?.awarded ?? 0,
            points_today: award?.day_total ?? null,
            redos_left: award?.redos_left ?? null,
        }, 200, req);
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, getCorsHeaders(req));
        console.error('[summer-submit] error:', err);
        return json({ error: 'Internal server error' }, 500, req);
    }
});
