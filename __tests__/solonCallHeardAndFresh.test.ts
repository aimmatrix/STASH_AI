// Audit 28 Oct, finding 7: the call's history assumed the user heard the whole
// generated reply, and its financial snapshot was built once for the whole call.
import fs from 'fs';
import path from 'path';
import {
    CALL_CONTEXT_MAX_AGE_MS, INTERRUPTED_REPLY_NOTE, UNHEARD_REPLY_NOTE,
    markReplyInterrupted, pickCallContext, shouldRefreshCallContext, isDegradedCallContext, CALL_CONTEXT_RETRY_MS, type ChatTurn,
} from '../lib/voiceTurnLogic';
import { buildAtlasRequest, toGeminiRestBody, type AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';

const user = (text: string): ChatTurn => ({ role: 'user', parts: [{ text }] });
const model = (text: string): ChatTurn => ({ role: 'model', parts: [{ text }] });

describe('heard versus generated', () => {
    const history = [user('Can I buy the £180 jacket?'), model('Not yet: it is £110 more than you can spend before payday. If you can spare £20 a week you would have it in 9 weeks.')];

    it('keeps the chunks that finished playing and says the rest was not heard', () => {
        const out = markReplyInterrupted(history, ['Not yet: it is one hundred and ten pounds more than you can spend before payday.']);
        expect(out).toHaveLength(2);
        expect(out[1].parts[0].text).toBe(`Not yet: it is one hundred and ten pounds more than you can spend before payday. ${INTERRUPTED_REPLY_NOTE}`);
        expect(out[1].parts[0].text).not.toContain('9 weeks');
        expect(history[1].parts[0].text).toContain('9 weeks');
    });

    it('a cut-in before any audio leaves only the note', () => {
        expect(markReplyInterrupted(history, [])[1].parts[0].text).toBe(UNHEARD_REPLY_NOTE);
    });

    it('never touches a history that does not end in a reply', () => {
        const userLast = [...history, user('hello?')];
        expect(markReplyInterrupted(userLast, ['x'])).toBe(userLast);
        expect(markReplyInterrupted([], ['x'])).toEqual([]);
    });

    it('the marker reaches the model and the call prompt explains it', () => {
        const input: AtlasTurnInput = {
            persona: 'solon', voiceCall: true, userMessage: 'sorry, what was that?', history: markReplyInterrupted(history, ['Not yet.']),
            contextJSON: JSON.stringify({ currency: 'GBP', safe_to_spend_today: '£10' }), regionCode: 'GB', currencyCode: 'GBP', currencySymbol: '£',
            affordabilityEnabled: false, nearbyMode: 'off', hasLocation: false, halalOnly: false, roastMode: false, shoppingListAttached: false,
            coachIntensity: 'balanced', solonCharacter: 'solon', languageDirective: '', now: Date.parse('2026-10-28T12:00:00Z'),
        };
        const req = buildAtlasRequest(input, { model: 'gemini-3.8-flash' });
        const body = toGeminiRestBody(req) as { contents: { parts: { text: string }[] }[] };
        expect(body.contents.some((c) => c.parts[0].text.includes(INTERRUPTED_REPLY_NOTE))).toBe(true);
        expect(req.systemInstruction).toContain('Never say "as I said" about anything unheard');
    });
});

describe('call context freshness', () => {
    const now = Date.parse('2026-10-28T12:00:00Z');

    it('refreshes an old snapshot between turns, once at a time', () => {
        expect(shouldRefreshCallContext({ builtAtMs: now - CALL_CONTEXT_MAX_AGE_MS, nowMs: now, inFlight: false })).toBe(true);
        expect(shouldRefreshCallContext({ builtAtMs: now - 60_000, nowMs: now, inFlight: false })).toBe(false);
        expect(shouldRefreshCallContext({ builtAtMs: now - CALL_CONTEXT_MAX_AGE_MS, nowMs: now, inFlight: true })).toBe(false);
        expect(shouldRefreshCallContext({ builtAtMs: now - 1000, nowMs: now, inFlight: false, changed: true })).toBe(true);
        // No real snapshot yet (the first build failed, or the anonymous fallback): retry, spaced out (review 29 Oct).
        expect(shouldRefreshCallContext({ builtAtMs: null, nowMs: now, inFlight: false })).toBe(true);
        expect(shouldRefreshCallContext({ builtAtMs: null, nowMs: now, inFlight: false, lastAttemptMs: now - 5_000 })).toBe(false);
        expect(shouldRefreshCallContext({ builtAtMs: null, nowMs: now, inFlight: false, lastAttemptMs: now - CALL_CONTEXT_RETRY_MS })).toBe(true);
    });

    it('a rebuild that keeps failing runs once per interval, not every turn', () => {
        // The snapshot is old and every rebuild is kept out (its clock never resets).
        const builtAtMs = now - 10 * CALL_CONTEXT_MAX_AGE_MS;
        expect(shouldRefreshCallContext({ builtAtMs, nowMs: now, inFlight: false, lastAttemptMs: now - 20_000 })).toBe(false);
        expect(shouldRefreshCallContext({ builtAtMs, nowMs: now, inFlight: false, lastAttemptMs: now - CALL_CONTEXT_MAX_AGE_MS })).toBe(true);
        // A degraded snapshot retries sooner, but still not every turn.
        expect(shouldRefreshCallContext({ builtAtMs: now - 40_000, nowMs: now, inFlight: false, degraded: true, lastAttemptMs: now - 40_000 })).toBe(true);
        expect(shouldRefreshCallContext({ builtAtMs: now - 40_000, nowMs: now, inFlight: false, degraded: true, lastAttemptMs: now - 10_000 })).toBe(false);
    });

    it('simulated call: a persistently failing minor field rebuilds at most once per max age over ten turns', () => {
        type Ctx = { wallet_balance: number; currency_code: string; data_incomplete?: boolean; data_incomplete_fields?: string[] };
        let ctx: Ctx = { wallet_balance: 100, currency_code: 'GBP', data_incomplete: true, data_incomplete_fields: ['net_worth'] };
        let builtAtMs: number | null = now;
        let lastAttemptMs: number | null = null;
        let rebuilds = 0;
        for (let turn = 1; turn <= 10; turn++) {
            const t = now + turn * 30_000; // a turn every 30 s for 5 minutes
            if (shouldRefreshCallContext({ builtAtMs, nowMs: t, inFlight: false, lastAttemptMs, degraded: isDegradedCallContext(ctx) })) {
                rebuilds++;
                lastAttemptMs = t;
                const fresh: Ctx = { wallet_balance: 90, currency_code: 'GBP', data_incomplete: true, data_incomplete_fields: ['net_worth'] };
                const next = pickCallContext(ctx, fresh);
                if (next === fresh) builtAtMs = t;
                ctx = next;
            }
        }
        expect(rebuilds).toBe(1);
        expect(ctx.wallet_balance).toBe(90);
    });

    it('simulated call: rebuilds that keep failing completely are kept out and are not retried every turn', () => {
        type Ctx = { wallet_balance: number; currency_code: string; data_incomplete?: boolean; data_incomplete_fields?: string[] };
        const good: Ctx = { wallet_balance: 100, currency_code: 'GBP' };
        let ctx = good;
        const builtAtMs = now;
        let lastAttemptMs: number | null = null;
        let rebuilds = 0;
        for (let turn = 1; turn <= 10; turn++) {
            const t = now + turn * 30_000;
            if (shouldRefreshCallContext({ builtAtMs, nowMs: t, inFlight: false, lastAttemptMs, degraded: isDegradedCallContext(ctx) })) {
                rebuilds++;
                lastAttemptMs = t;
                ctx = pickCallContext(ctx, { wallet_balance: 0, currency_code: '', data_incomplete: true, data_incomplete_fields: ['profile', 'all'] });
            }
        }
        // Before the fix: every turn from the 3-minute mark (turns 6-10, five rebuilds).
        expect(rebuilds).toBe(1);
        expect(ctx).toBe(good);
    });

    it('a failed rebuild never replaces a complete snapshot', () => {
        type Ctx = { wallet_balance: number; data_incomplete?: boolean };
        const good: Ctx = { wallet_balance: 100 };
        const failed: Ctx = { wallet_balance: 0, data_incomplete: true };
        const fresh: Ctx = { wallet_balance: 88 };
        expect(pickCallContext(good, failed)).toBe(good);
        expect(pickCallContext(good, fresh)).toBe(fresh);
        expect(pickCallContext(failed, failed)).toBe(failed);
        expect(pickCallContext(null, failed)).toBe(failed);
    });

    it('a fully failed rebuild never replaces a MOSTLY complete snapshot, so spoken money keeps its currency', () => {
        type Ctx = { wallet_balance: number; currency_code: string; data_incomplete?: boolean; data_incomplete_fields?: string[] };
        const mostly: Ctx = { wallet_balance: 100, currency_code: 'GBP', data_incomplete: true, data_incomplete_fields: ['net_worth'] };
        // buildAtlasContext's fully-failed shape: minimalContext(..., [...missing, 'all']), currency possibly ''.
        const failedNoCurrency: Ctx = { wallet_balance: 0, currency_code: '', data_incomplete: true, data_incomplete_fields: ['profile', 'all'] };
        const failedWithCurrency: Ctx = { wallet_balance: 0, currency_code: 'GBP', data_incomplete: true, data_incomplete_fields: ['transactions', 'all'] };
        const lostCore: Ctx = { wallet_balance: 95, currency_code: 'GBP', data_incomplete: true, data_incomplete_fields: ['safe_to_spend_today'] };
        const minorOnly: Ctx = { wallet_balance: 88, currency_code: 'GBP', data_incomplete: true, data_incomplete_fields: ['card_alerts'] };
        expect(pickCallContext(mostly, failedNoCurrency)).toBe(mostly);
        expect(pickCallContext(mostly, failedWithCurrency)).toBe(mostly);
        expect(pickCallContext(mostly, lostCore)).toBe(mostly);
        // Newer numbers missing only a minor field win.
        expect(pickCallContext(mostly, minorOnly)).toBe(minorOnly);
        // A fully failed snapshot is replaced by anything.
        expect(pickCallContext(failedNoCurrency, lostCore)).toBe(lostCore);
        expect(isDegradedCallContext(failedNoCurrency)).toBe(true);
        expect(isDegradedCallContext(lostCore)).toBe(true);
        expect(isDegradedCallContext(mostly)).toBe(false);
        expect(isDegradedCallContext(null)).toBe(true);
    });

    it('the call screen spaces retries by the last attempt and retries a degraded snapshot', () => {
        const call = fs.readFileSync(path.join(__dirname, '../app/solon-call.tsx'), 'utf8');
        const refresh = call.slice(call.indexOf('const refreshCallContext = useCallback'), call.indexOf('const processTurn = useCallback'));
        expect(refresh.indexOf('ctxRefreshAttemptAtRef.current = Date.now()')).toBeGreaterThan(refresh.indexOf('ctxRefreshInFlightRef.current = true'));
        expect(call).toContain('lastAttemptMs: ctxRefreshAttemptAtRef.current');
        expect(call).toContain('degraded: isDegradedCallContext(ctxRef.current)');
    });
});

describe('call screen wiring', () => {
    const src = fs.readFileSync(path.join(__dirname, '../app/solon-call.tsx'), 'utf8');

    it('marks the history BEFORE stopping playback on a tap-to-interrupt', () => {
        const handler = src.slice(src.indexOf('const handleTapInterrupt'), src.indexOf('const handleAvatarPoked'));
        expect(handler.indexOf("cutShort(historyRef.current, 'tap')")).toBeGreaterThan(-1);
        expect(handler.indexOf("cutShort(historyRef.current, 'tap')")).toBeLessThan(handler.indexOf('stopVoicePlayback()'));
    });

    it('clears the heard record at playback end, not when the first chunk starts (the TTS promise resolves at chunk 0)', () => {
        const speakTurn = src.slice(src.indexOf('const speakTurn = useCallback'), src.indexOf('const processTurn'));
        expect(speakTurn).not.toMatch(/finally\s*\{[^}]*replyHeardRef\.current\.end\(\)/);
        const onEnd = src.slice(src.indexOf('const onEnd = () => {'), src.indexOf('playbackEndUnsubRef.current = subscribeVoicePlaybackEnd(onEnd)'));
        expect(onEnd).toContain('if (opts.trackHeard) replyHeardRef.current.end();');
    });

    it('records heard chunks only for brain replies, and refreshes context without awaiting it', () => {
        expect(src).toContain("trackHeard: !isGreeting");
        expect(src).toContain('if (opts.trackHeard) replyHeardRef.current.onChunkStart(index, sentence);');
        // A sentence is heard only when it ends; both audio failure paths mark the history.
        expect(src).toContain('if (opts.trackHeard) replyHeardRef.current.onChunkEnd(index);');
        expect(src).toContain('onChunkEnd: onChunkEndTracked,');
        expect(src.match(/cutShort\(historyRef\.current, 'audio_failed'\)/g)).toHaveLength(2);
        const process = src.slice(src.indexOf('const processTurn = useCallback'), src.indexOf('// ── STT phase'));
        expect(process).toContain('refreshCallContext();');
        expect(process).not.toContain('await refreshCallContext');
    });
});

describe('history trim with carried preferences', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { windowHistory } = require('../lib/voiceTurnLogic');
    it('keeps the carried preferences inside maxChars', () => {
        let history: ChatTurn[] = [user("No nicknames, no jokes, and don't call me bestie or babe, please."), model('Understood.')];
        for (let i = 0; i < 30; i++) history = [...history, user(`Question ${i} ${'x'.repeat(40)}`), model(`Answer ${i} ${'y'.repeat(40)}`)];
        const maxChars = 600;
        const out: ChatTurn[] = windowHistory(history, { maxTurns: 24, maxChars });
        const total = out.reduce((n, t) => n + t.parts.map((p) => p.text).join(' ').length, 0);
        expect(total).toBeLessThanOrEqual(maxChars);
        expect(out[0].role).toBe('user');
        expect(out[0].parts[0].text).toContain('No nicknames');
    });
});
