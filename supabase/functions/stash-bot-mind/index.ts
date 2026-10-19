// supabase/functions/stash-bot-mind/index.ts
//
// Stash Bot's mind (live as v1 since 19 Oct 2026). v2: a bot is born with no personality and
// settles into one from how it is treated (supabase/functions/_shared/stashBotMind.ts soulFor).
//
// POST { action: 'react', events: BotEvent[], lang, hour }
//   → moves the living bot's feelings for what happened, keeps what is worth
//     remembering, and asks the AI for one line in the bot's own voice.
//     { line | fallback_key, move, mood, scene_mood, feelings, memories, source }
// POST { action: 'eulogy', lang }
//   → the gravestone of the bot that just died (written once, then kept).
//     { epitaph, last_words } | { fallback: true }
//
// The phone batches small things (pats, dressing up) and only calls when something
// worth a reaction happened (supabase/functions/_shared/stashBotMind.ts isLoud), so
// a normal day is a handful of calls. Feelings follow fixed rules (the same module),
// never the AI; the AI only writes words and picks a move. If no provider answers,
// the phone shows a translated line of its own (fallback_key) and the feelings and
// memories are still saved.
//
// Providers: Gemini (GEMINI_API_KEY), then OpenAI (OPENAI_API_KEY) if it is set.

import { AuthError, authErrorResponse, requireAuthenticatedUser, requireProUser } from '../_shared/auth.ts';
import { STASH_BOT_PRO_ONLY } from '../../../lib/stashBot/access.ts';
import { DEFAULT_GEMINI_MODEL, FALLBACK_GEMINI_MODEL } from '../_shared/geminiModel.ts';
import { assertUserRateLimit } from '../_shared/userRateLimit.ts';
import {
    addMemories,
    applyEvents,
    autoMemories,
    buildEulogyPrompt,
    buildThoughtPrompt,
    cleanEvents,
    fallbackKey,
    parseEulogy,
    parseFeelings,
    parseMemories,
    parseThought,
    sceneMoodFor,
    soulFor,
    type BotContext,
} from '../_shared/stashBotMind.ts';

const LANGS = new Set(['en', 'ar', 'de', 'fr', 'es', 'it', 'nl', 'tr']);
const CALL_TIMEOUT_MS = 9000;

const cors = {
    'Access-Control-Allow-Origin': 'https://stashai.co.uk',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// ── the AI ──────────────────────────────────────────────────────────────────

async function withTimeout(url: string, init: RequestInit): Promise<Response> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), CALL_TIMEOUT_MS);
    try { return await fetch(url, { ...init, signal: ctrl.signal }); } finally { clearTimeout(timer); }
}

async function askGemini(system: string, user: string, temperature: number): Promise<string | null> {
    const key = Deno.env.get('GEMINI_API_KEY');
    if (!key) return null;
    for (const model of [DEFAULT_GEMINI_MODEL, FALLBACK_GEMINI_MODEL]) {
        try {
            const res = await withTimeout(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    systemInstruction: { parts: [{ text: system }] },
                    contents: [{ role: 'user', parts: [{ text: user }] }],
                    generationConfig: {
                        temperature,
                        maxOutputTokens: 400,
                        responseMimeType: 'application/json',
                        // Thinking off on 2.x so the budget goes to the answer; 3.x takes a level instead.
                        ...(/gemini-2\./.test(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
                    },
                }),
            });
            if (!res.ok) { console.error(`[stash-bot-mind] gemini ${model} http ${res.status}`); continue; }
            const data = await res.json();
            const text = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
            if (text) return text;
        } catch (e) {
            console.error(`[stash-bot-mind] gemini ${model} failed:`, e instanceof Error ? e.message : String(e));
        }
    }
    return null;
}

async function askOpenAI(system: string, user: string, temperature: number): Promise<string | null> {
    const key = Deno.env.get('OPENAI_API_KEY');
    if (!key) return null;
    try {
        const res = await withTimeout('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
            body: JSON.stringify({
                model: Deno.env.get('STASH_BOT_OPENAI_MODEL') || 'gpt-4o-mini',
                temperature,
                max_tokens: 300,
                response_format: { type: 'json_object' },
                messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
            }),
        });
        if (!res.ok) { console.error(`[stash-bot-mind] openai http ${res.status}`); return null; }
        const data = await res.json();
        return data?.choices?.[0]?.message?.content ?? null;
    } catch (e) {
        console.error('[stash-bot-mind] openai failed:', e instanceof Error ? e.message : String(e));
        return null;
    }
}

async function ask(system: string, user: string, temperature: number): Promise<{ text: string; source: 'gemini' | 'openai' } | null> {
    const g = await askGemini(system, user, temperature);
    if (g) return { text: g, source: 'gemini' };
    const o = await askOpenAI(system, user, temperature);
    return o ? { text: o, source: 'openai' } : null;
}

// ── what the bot knows about the user's money, in plain words ────────────────

function habitWords(h: Record<string, unknown> | null | undefined): string {
    if (!h) return '';
    const n = (k: string) => (typeof h[k] === 'number' ? (h[k] as number) : 0);
    const parts: string[] = [];
    if (n('meals_out') >= 6) parts.push('has been eating out a lot');
    if (n('coffees') >= 5) parts.push('buys a lot of coffee');
    if (n('shopping') >= 4) parts.push('has been shopping a lot');
    if (n('saves') >= 2) parts.push('has been saving money');
    if (n('week_budget') > 0) parts.push(n('week_spent') > n('week_budget') ? 'is over budget this week' : 'is within budget this week');
    return parts.join(', ');
}

const DAY = 86400000;

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    try {
        const { user, userClient, serviceClient } = await (STASH_BOT_PRO_ONLY ? requireProUser(req) : requireAuthenticatedUser(req));
        const limited = await assertUserRateLimit(serviceClient, user.id, [
            { bucket: 'stash_bot:min', limit: 8, windowSecs: 60 },
            { bucket: 'stash_bot:day', limit: 80, windowSecs: 86400 },
        ], cors);
        if (limited) return limited;

        const body = await req.json().catch(() => ({})) as Record<string, unknown>;
        const action = body.action === 'eulogy' ? 'eulogy' : 'react';
        const lang = typeof body.lang === 'string' && LANGS.has(body.lang) ? body.lang : 'en';
        const now = Date.now();

        const { data: soulRow, error: soulErr } = await userClient.rpc('stash_bot_soul');
        if (soulErr) {
            const missing = ['PGRST202', '42883', 'PGRST205', '42P01'].includes(String(soulErr.code));
            return json({ error: missing ? 'Stash Bot is not live yet' : 'Could not load Stash Bot', code: missing ? 'unavailable' : 'soul_failed' }, missing ? 503 : 500);
        }
        if (!soulRow?.ok) return json({ error: 'No Stash Bot yet', code: 'no_pet' }, 409);

        // ── the gravestone ──
        if (action === 'eulogy') {
            const grave = soulRow.grave;
            if (!grave) return json({ error: 'Stash Bot is alive', code: 'alive' }, 409);
            if (grave.epitaph && grave.last_words) return json({ epitaph: grave.epitaph, last_words: grave.last_words, source: 'kept' });
            const f = parseFeelings(grave.feelings, now);
            const soul = soulFor(Number(grave.seed), f);
            const stats = grave.final_stats ?? {};
            const prompt = buildEulogyPrompt(soul, f, parseMemories(grave.memories), {
                daysAlive: Number(stats.days) || 1, stage: String(stats.stage ?? 'baby'), lifeNo: Number(grave.life_no) || 1,
            }, lang);
            const answer = await ask(prompt.system, prompt.user, 0.95);
            const words = answer ? parseEulogy(answer.text) : null;
            if (!words) return json({ fallback: true, voice: soul.voice });
            await serviceClient.from('stash_bot_lives')
                .update({ epitaph: words.epitaph, last_words: words.lastWords, updated_at: new Date().toISOString() })
                .eq('user_id', user.id).eq('life_no', grave.life_no).is('epitaph', null);
            return json({ epitaph: words.epitaph, last_words: words.lastWords, source: answer!.source });
        }

        // ── a reaction ──
        const life = soulRow.life;
        if (!life) return json({ error: 'Stash Bot has died', code: 'dead' }, 409);
        const events = cleanEvents(body.events, now);
        const prev = parseFeelings(life.feelings, Date.parse(life.born_at) || now);
        const feelings = applyEvents(prev, soulFor(Number(life.seed), prev), events, now);
        const soul = soulFor(Number(life.seed), feelings); // who it is now (it may have just become someone)
        let memories = addMemories(parseMemories(life.memories), autoMemories(events, feelings), now);

        const { data: pet } = await serviceClient.rpc('stash_pet_state', { p_user: user.id });
        const hour = typeof body.hour === 'number' && body.hour >= 0 && body.hour < 24 ? Math.floor(body.hour) : new Date().getUTCHours();
        const ctx: BotContext = {
            stage: String(pet?.stage ?? 'baby'),
            life: pet?.dead ? 'dead' : Number(pet?.days_since_log ?? 0) >= 6 ? 'critical' : Number(pet?.days_since_log ?? 0) >= 4 ? 'glitching' : Number(pet?.days_since_log ?? 0) >= 2 ? 'low' : 'full',
            daysSinceLog: Number(pet?.days_since_log ?? 0),
            points: Number(pet?.balance ?? 0),
            habits: habitWords(pet?.habits),
            localHour: hour,
            language: lang,
            lifeNo: Number(life.life_no) || 1,
            daysAlive: Math.max(1, Math.round((now - (Date.parse(life.born_at) || now)) / DAY) + 1),
        };

        const prompt = buildThoughtPrompt(soul, feelings, memories, events, ctx);
        const answer = await ask(prompt.system, prompt.user, 1.0);
        const thought = answer ? parseThought(answer.text) : null;
        if (thought?.remember) memories = addMemories(memories, [{ at: now, w: 2, t: thought.remember }], now);

        await serviceClient.from('stash_bot_lives').update({
            feelings,
            memories,
            ...(thought ? { last_line: thought.line, last_line_at: new Date(now).toISOString() } : {}),
            updated_at: new Date(now).toISOString(),
        }).eq('user_id', user.id).eq('life_no', life.life_no).is('died_at', null);

        return json({
            ...(thought ? { line: thought.line } : { fallback_key: fallbackKey(events, feelings) }),
            move: thought?.move ?? 'none',
            mood: feelings.mood,
            scene_mood: sceneMoodFor(feelings.mood),
            feelings,
            memories: memories.slice(-8),
            source: answer?.source ?? 'fallback',
        });
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        console.error('[stash-bot-mind] failed:', err instanceof Error ? err.message : String(err));
        return json({ error: 'Stash Bot is thinking too hard. Try again.', code: 'internal' }, 500);
    }
});
