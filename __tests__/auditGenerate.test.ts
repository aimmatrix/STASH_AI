/**
 * __tests__/auditGenerate.test.ts
 *
 * The client half of the ai_insights contract (lib/gemini_v2.ts generateAIInsights):
 *   - the request carries the facts, the FILTERED wire transactions and, only for
 *     a free audit, use_free_audit:true;
 *   - the score and grade that come back are ALWAYS the facts' own, whatever the
 *     server said (the deployed server still invents one with the model);
 *   - a bad reply, an empty reply, a timeout and every HTTP failure is an
 *     { ok:false } result, never a fake insight card;
 * and Atlas's days-to-goal follows the engine's per-goal hold (goal_hold_per_day).
 */
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: jest.fn() }));
jest.mock('../lib/financialPersonality', () => ({ getAtlasPersonalityContext: jest.fn(async () => null) }));
jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn(), maybeCompleteAuthSession: jest.fn() }));
jest.mock('../lib/supabase', () => ({
    supabase: { functions: { invoke: jest.fn() }, from: jest.fn(), auth: { getUser: jest.fn(), getSession: jest.fn() }, rpc: jest.fn() },
}));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '2.3.0', nativeBuildVersion: '140' }));
jest.mock('@supabase/supabase-js', () => ({ FunctionsHttpError: class FunctionsHttpError extends Error {} }));

import { FunctionsHttpError } from '@supabase/supabase-js';
import { invokeAuthedFunction } from '../lib/functionAuth';
import { fetchStoredFreeAudit, generateAIInsights, getAtlasResponse, type AtlasFinancialContext, type GenerateAuditInput } from '../lib/gemini_v2';

const invokeMock = invokeAuthedFunction as jest.Mock;

const FACTS = {
    version: 1,
    currency: 'GBP',
    score: { total: 61, grade: 'Steady', components: [] },
} as any;

function input(over: Partial<GenerateAuditInput> = {}): GenerateAuditInput {
    return {
        facts: FACTS,
        transactions: [{ merchant: 'Tesco', amount: -12.5, category: 'Food', date: '2026-09-28' }],
        currentBalance: 640.25,
        currencyCode: 'GBP',
        ...over,
    };
}

const INSIGHT = { id: 'insight_1', icon: '🍔', severity: 'watch', title: 'Food', metric: '£240', summary: 'Food is big.', action: 'Cut one takeaway' };
/** A replayed stored audit: the reply carries free_audit_replayed:true, as the server sets it. */
const replay = (body: unknown, extra: Record<string, unknown> = {}) =>
    invokeMock.mockResolvedValue({ data: { result: typeof body === 'string' ? body : JSON.stringify(body), free_audit_replayed: true, ...extra }, error: null });
const reply = (body: unknown) => invokeMock.mockResolvedValue({ data: { result: typeof body === 'string' ? body : JSON.stringify(body) }, error: null });

function httpError(status: number, body: unknown) {
    return Object.assign(new (FunctionsHttpError as any)('non-2xx'), {
        context: { status, clone: () => ({ json: () => Promise.resolve(body) }) },
    });
}

let errorSpy: jest.SpyInstance;
beforeEach(() => {
    invokeMock.mockReset();
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
});

describe('the request', () => {
    it('sends the facts, the filtered transactions and liquid cash to ai_insights', async () => {
        reply({ score: 99, grade: 'Excellent', headline: 'h', insights: [INSIGHT] });
        await generateAIInsights(input());
        const [name, opts] = invokeMock.mock.calls[0];
        expect(name).toBe('gemini-proxy');
        expect(opts.body.action).toBe('ai_insights');
        expect(opts.body.payload).toEqual({
            language: 'en',
            transactions: [{ merchant: 'Tesco', amount: -12.5, category: 'Food', date: '2026-09-28' }],
            currentBalance: 640.25,
            currencyCode: 'GBP',
            facts: FACTS,
        });
        expect('use_free_audit' in opts.body.payload).toBe(false);
    });

    it('a free audit adds use_free_audit:true', async () => {
        reply({ headline: 'h', insights: [INSIGHT] });
        await generateAIInsights(input({ useFreeAudit: true }));
        expect(invokeMock.mock.calls[0][1].body.payload.use_free_audit).toBe(true);
    });
});

describe('the result', () => {
    it('always carries the facts score and grade, not the server\'s', async () => {
        reply({ score: 97, grade: 'Excellent', headline: 'All good', insights: [INSIGHT] });
        const r = await generateAIInsights(input());
        expect(r).toMatchObject({ ok: true, audit: { score: 61, grade: 'Steady', headline: 'All good' } });
    });

    it('a server that returns no score (the new one echoes) or a bare array still gets the facts score', async () => {
        reply({ headline: 'h', insights: [INSIGHT] });
        expect(await generateAIInsights(input())).toMatchObject({ ok: true, audit: { score: 61, grade: 'Steady' } });
        reply([INSIGHT]);
        expect(await generateAIInsights(input())).toMatchObject({ ok: true, audit: { score: 61, grade: 'Steady', headline: null } });
    });

    it('strips code fences and coerces the insights', async () => {
        reply('```json\n{"headline":"h","insights":[{"title":"T","summary":"S","severity":"nonsense"}]}\n```');
        const r = await generateAIInsights(input());
        expect(r.ok).toBe(true);
        if (r.ok) {
            expect(r.audit.insights[0]).toMatchObject({ id: 'insight_1', title: 'T', summary: 'S', severity: undefined });
        }
    });
});

describe('failures are results, never fake cards', () => {
    const NEVER = /Thinking|Atlas is analyzing|Stash Pro required|kaboom/;

    it('bad JSON', async () => {
        reply('this is not json');
        const r = await generateAIInsights(input());
        expect(r).toMatchObject({ ok: false, error: 'failed', message: 'Something went wrong. Please try again.' });
        expect(JSON.stringify(r)).not.toMatch(NEVER);
    });

    it('an empty audit', async () => {
        reply({ headline: 'h', insights: [] });
        expect(await generateAIInsights(input())).toMatchObject({ ok: false, error: 'failed' });
        reply({ headline: 'h', insights: [{}] });
        expect(await generateAIInsights(input())).toMatchObject({ ok: false, error: 'failed' });
    });

    it('429 rate limit, 503 unavailable, 401 session', async () => {
        invokeMock.mockResolvedValue({ data: null, error: httpError(429, { error: 'rate limited' }) });
        expect(await generateAIInsights(input())).toMatchObject({ ok: false, error: 'failed', message: 'Too many requests — please wait a moment and try again.' });
        invokeMock.mockResolvedValue({ data: null, error: httpError(503, { error: 'quota_check_unavailable' }) });
        expect(await generateAIInsights(input())).toMatchObject({ ok: false, error: 'failed', message: 'This feature is temporarily unavailable. Try again in a moment.' });
        invokeMock.mockResolvedValue({ data: null, error: httpError(401, { error: 'no' }) });
        expect(await generateAIInsights(input())).toMatchObject({ ok: false, error: 'failed', message: 'Your session has expired. Please sign in again.' });
    });

    it('a dropped connection', async () => {
        invokeMock.mockRejectedValue(new Error('Network request failed'));
        expect(await generateAIInsights(input())).toMatchObject({ ok: false, error: 'failed', message: "We couldn't reach Stash AI. Check your internet and try again." });
    });

    it('a call that never answers times out into an error, not an endless spinner', async () => {
        jest.useFakeTimers();
        invokeMock.mockReturnValue(new Promise(() => {}));
        const pending = generateAIInsights(input());
        await jest.advanceTimersByTimeAsync(80_000);
        expect(await pending).toMatchObject({ ok: false, error: 'failed', message: "We couldn't reach Stash AI. Check your internet and try again." });
    });

    it('402 pro_required and 402 free_audit_used are different results and neither is reported as a defect', async () => {
        invokeMock.mockResolvedValue({ data: null, error: httpError(402, { error: 'Pro subscription required' }) });
        expect(await generateAIInsights(input())).toMatchObject({ ok: false, error: 'pro_required' });
        invokeMock.mockResolvedValue({ data: null, error: httpError(402, { error: 'free_audit_used', code: 'pro_required' }) });
        expect(await generateAIInsights(input({ useFreeAudit: true }))).toMatchObject({ ok: false, error: 'free_audit_used' });
        expect(errorSpy).not.toHaveBeenCalled();
    });
});

describe('free audit: the durable-record outcomes (review findings A and C)', () => {
    it('409 free_audit_in_progress is "still being written", not a failure, not a spent try, not reported', async () => {
        invokeMock.mockResolvedValue({ data: null, error: httpError(409, { error: 'free_audit_in_progress' }) });
        const r = await generateAIInsights(input({ useFreeAudit: true }));
        expect(r).toEqual({
            ok: false,
            error: 'in_progress',
            message: 'Your audit is still being written. Try again in a moment.',
        });
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it('a 409 with any other body stays a plain failure (the sentinel is exact)', async () => {
        invokeMock.mockResolvedValue({ data: null, error: httpError(409, { error: 'conflict' }) });
        expect(await generateAIInsights(input({ useFreeAudit: true }))).toMatchObject({ ok: false, error: 'failed' });
    });

    it('502 audit_generation_failed (nothing usable from the model; the server refunded) is a plain "try again" failure', async () => {
        invokeMock.mockResolvedValue({ data: null, error: httpError(502, { error: 'audit_generation_failed' }) });
        const r = await generateAIInsights(input({ useFreeAudit: true }));
        expect(r).toEqual({ ok: false, error: 'failed', message: 'Something went wrong. Please try again.' });
        expect(JSON.stringify(r)).not.toMatch(/audit_generation_failed|AUDIT_GENERATION_FAILED/);
    });

    it('audit review: 503 free_audit_not_saved (written but never stored; the server refunded) is a not_saved "try again", never a raw slug', async () => {
        invokeMock.mockResolvedValue({ data: null, error: httpError(503, { error: 'free_audit_not_saved' }) });
        const r = await generateAIInsights(input({ useFreeAudit: true }));
        expect(r).toEqual({ ok: false, error: 'not_saved', message: "We couldn't save your audit. Try again." });
        expect(JSON.stringify(r)).not.toMatch(/free_audit_not_saved|FREE_AUDIT_NOT_SAVED/);
    });

    it('a replayed audit (200 with the stored reply) is an ordinary success', async () => {
        invokeMock.mockResolvedValue({
            data: { result: JSON.stringify({ score: 61, grade: 'Steady', headline: 'Stored', insights: [INSIGHT] }), free_audit_replayed: true },
            error: null,
        });
        const r = await generateAIInsights(input({ useFreeAudit: true }));
        expect(r).toMatchObject({ ok: true, audit: { score: 61, grade: 'Steady', headline: 'Stored' } });
    });

    it('a replay carries the ORIGINAL write time (free_audit_saved_at); a fresh audit and a bad value carry none; the future is clamped to now', async () => {
        const stored = JSON.stringify({ score: 61, grade: 'Steady', headline: 'Stored', insights: [INSIGHT] });
        invokeMock.mockResolvedValue({ data: { result: stored, free_audit_replayed: true, free_audit_saved_at: '2026-08-14T09:30:00.000Z' }, error: null });
        const r = await generateAIInsights(input({ useFreeAudit: true }));
        expect(r).toMatchObject({ ok: true, savedAt: '2026-08-14T09:30:00.000Z' });

        invokeMock.mockResolvedValue({ data: { result: stored }, error: null });
        expect(await generateAIInsights(input({ useFreeAudit: true }))).not.toHaveProperty('savedAt');
        invokeMock.mockResolvedValue({ data: { result: stored, free_audit_replayed: true, free_audit_saved_at: 'garbage' }, error: null });
        expect(await generateAIInsights(input({ useFreeAudit: true }))).not.toHaveProperty('savedAt');
        invokeMock.mockResolvedValue({ data: { result: stored, free_audit_replayed: true }, error: null });
        expect(await generateAIInsights(input({ useFreeAudit: true }))).not.toHaveProperty('savedAt');

        const before = Date.now();
        invokeMock.mockResolvedValue({ data: { result: stored, free_audit_replayed: true, free_audit_saved_at: '2999-01-01T00:00:00.000Z' }, error: null });
        const clamped = await generateAIInsights(input({ useFreeAudit: true }));
        expect(clamped.ok && Date.parse(clamped.savedAt as string)).toBeLessThanOrEqual(Date.now());
        expect(clamped.ok && Date.parse(clamped.savedAt as string)).toBeGreaterThanOrEqual(before);
    });
});

describe('fetchStoredFreeAudit (restore after a reinstall)', () => {
    it('asks the server for the stored audit with replay_free_audit only: no facts, no free-try flag', async () => {
        replay({ score: 61, grade: 'Steady', headline: 'Stored', insights: [INSIGHT] });
        const r = await fetchStoredFreeAudit();
        expect(r).toMatchObject({ status: 'done', audit: { headline: 'Stored', insights: [{ id: 'insight_1', title: 'Food' }] } });
        const payload = invokeMock.mock.calls[0][1].body.payload;
        expect(invokeMock.mock.calls[0][1].body.action).toBe('ai_insights');
        expect(payload).toEqual({ replay_free_audit: true, language: 'en' });
    });

    it('returns the original write time when the server sends it, and none otherwise', async () => {
        invokeMock.mockResolvedValue({
            data: { result: JSON.stringify({ headline: 'Stored', insights: [INSIGHT] }), free_audit_replayed: true, free_audit_saved_at: '2026-08-14T09:30:00.000Z' },
            error: null,
        });
        expect(await fetchStoredFreeAudit()).toMatchObject({ status: 'done', savedAt: '2026-08-14T09:30:00.000Z' });
        replay({ headline: 'Stored', insights: [INSIGHT] });
        expect(await fetchStoredFreeAudit()).toMatchObject({ status: 'done' });
        expect(await fetchStoredFreeAudit()).not.toHaveProperty('savedAt');
    });

    it('reports nothing stored (404) and an unreadable stored reply as none: the upgrade path, not an endless retry', async () => {
        invokeMock.mockResolvedValue({ data: null, error: httpError(404, { error: 'free_audit_not_found' }) });
        expect(await fetchStoredFreeAudit()).toEqual({ status: 'none' });
        replay('not json');
        expect(await fetchStoredFreeAudit()).toEqual({ status: 'none' });
        replay({ headline: 'h', insights: [] });
        expect(await fetchStoredFreeAudit()).toEqual({ status: 'none' });
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it('audit review: a reservation that never finished is PENDING (stale or fresh), distinct from nothing stored', async () => {
        invokeMock.mockResolvedValue({ data: null, error: httpError(409, { error: 'free_audit_pending', stale: true }) });
        expect(await fetchStoredFreeAudit()).toEqual({ status: 'pending', stale: true });
        invokeMock.mockResolvedValue({ data: null, error: httpError(409, { error: 'free_audit_pending', stale: false }) });
        expect(await fetchStoredFreeAudit()).toEqual({ status: 'pending', stale: false });
        invokeMock.mockResolvedValue({ data: null, error: httpError(409, { error: 'free_audit_pending' }) });
        expect(await fetchStoredFreeAudit()).toEqual({ status: 'pending', stale: false });
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it('an outage or a dropped connection is an ERROR (keep a retry), never "none", and never throws or reports', async () => {
        invokeMock.mockResolvedValue({ data: null, error: httpError(503, { error: 'quota_check_unavailable' }) });
        expect(await fetchStoredFreeAudit()).toEqual({ status: 'error' });
        invokeMock.mockRejectedValue(new Error('Network request failed'));
        expect(await fetchStoredFreeAudit()).toEqual({ status: 'error' });
        expect(errorSpy).not.toHaveBeenCalled();
    });
});

describe('P1-3: only a stored audit the server says it replayed is one', () => {
    it('a 200 WITHOUT free_audit_replayed (a server that generated one instead) is nothing to restore, never a "done" audit', async () => {
        reply({ score: 61, grade: 'Steady', headline: 'Invented', insights: [INSIGHT] });
        expect(await fetchStoredFreeAudit()).toEqual({ status: 'none' });
        invokeMock.mockResolvedValue({ data: { result: JSON.stringify({ headline: 'h', insights: [INSIGHT] }), free_audit_replayed: false }, error: null });
        expect(await fetchStoredFreeAudit()).toEqual({ status: 'none' });
        invokeMock.mockResolvedValue({ data: { result: JSON.stringify({ headline: 'h', insights: [INSIGHT] }), free_audit_replayed: 'true' }, error: null });
        expect(await fetchStoredFreeAudit()).toEqual({ status: 'none' });
    });

    it('with free_audit_replayed: true it is the stored audit', async () => {
        replay({ headline: 'Stored', insights: [INSIGHT] });
        expect(await fetchStoredFreeAudit()).toMatchObject({ status: 'done', audit: { headline: 'Stored' } });
    });
});

describe('P2f: a server that predates the free audit is the normal state, not a failed check', () => {
    it('the old proxy answers a replay with its plain Pro gate (402): none, so the upgrade card, not an error card', async () => {
        invokeMock.mockResolvedValue({ data: null, error: httpError(402, { error: 'Pro subscription required', code: 'pro_required' }) });
        expect(await fetchStoredFreeAudit()).toEqual({ status: 'none' });
        invokeMock.mockResolvedValue({ data: null, error: httpError(402, { error: 'free_audit_used', code: 'pro_required' }) });
        expect(await fetchStoredFreeAudit()).toEqual({ status: 'none' });
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it('a real outage is still an error (keep a retry)', async () => {
        invokeMock.mockResolvedValue({ data: null, error: httpError(500, { error: 'Internal server error' }) });
        expect(await fetchStoredFreeAudit()).toEqual({ status: 'error' });
    });
});

describe('P1-2: 429 free_audit_rate_limited (refused before anything was spent)', () => {
    it('is its own result: not the generic rate limit, not free_audit_used, not pro_required, and not reported', async () => {
        invokeMock.mockResolvedValue({ data: null, error: httpError(429, { error: 'free_audit_rate_limited' }) });
        const r = await generateAIInsights(input({ useFreeAudit: true }));
        expect(r).toEqual({ ok: false, error: 'rate_limited', message: 'Too many attempts. Try again later.' });
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it('any other 429 is still the ordinary rate-limit failure', async () => {
        invokeMock.mockResolvedValue({ data: null, error: httpError(429, { error: 'Too many requests', code: 'rate_limited' }) });
        expect(await generateAIInsights(input({ useFreeAudit: true }))).toMatchObject({ ok: false, error: 'failed', message: 'Too many requests — please wait a moment and try again.' });
    });
});

describe('P3: raw server errors never reach the screen', () => {
    it.each([
        [400, { error: 'invalid_audit_facts' }],
        [500, { error: 'Internal server error' }],
        [500, { error: 'TypeError: Cannot read properties of undefined' }],
        [404, { error: 'free_audit_not_found' }],
        [400, { error: 'Unknown action: ai_insight' }],
    ])('HTTP %s %j is the generic error string', async (status, body) => {
        invokeMock.mockResolvedValue({ data: null, error: httpError(status as number, body) });
        const r = await generateAIInsights(input());
        expect(r).toEqual({ ok: false, error: 'failed', message: 'Something went wrong. Please try again.' });
    });

    it('a thrown raw error is generic too, while offline / outage / session keep their own copy', async () => {
        invokeMock.mockRejectedValue(new Error('invalid_audit_facts'));
        expect(await generateAIInsights(input())).toMatchObject({ message: 'Something went wrong. Please try again.' });
        invokeMock.mockRejectedValue(new Error('Network request failed'));
        expect(await generateAIInsights(input())).toMatchObject({ message: "We couldn't reach Stash AI. Check your internet and try again." });
    });
});

describe('Atlas days-to-goal follows the engine hold', () => {
    const BASE = {
        user_name: 'Amina', wallet_balance: 1200, monthly_income: 3000, currency_symbol: '£', currency_code: 'GBP', region: 'GB',
        safe_to_spend_today: 42, true_safe_to_spend: 42, spent_this_month: 800, total_locked_in_pots: 0, upcoming_obligations_total: 0,
        pots: [], upcoming_obligations: [], all_obligations: [], financial_personality: null,
    };

    function goalsFromContext(): any[] {
        const call = invokeMock.mock.calls.find((c) => (c[1] as any).body.action === 'atlas_chat')!;
        return JSON.parse((call[1] as any).body.payload.contextJSON).goals;
    }

    const inThirtyDays = new Date(Date.now() + 30 * 86400000).toISOString();
    const goal = { id: 'g1', name: 'Holiday', target_amount: 1000, current_amount: 400, target_date: inThirtyDays, priority: 'high' };

    beforeEach(() => {
        invokeMock.mockResolvedValue({ data: { result: JSON.stringify({ reply: 'ok' }) }, error: null });
    });

    it('uses the per-day pace the engine holds for that goal', async () => {
        const ctx = { ...BASE, goals: [goal], goal_hold_per_day: { g1: 12 } } as unknown as AtlasFinancialContext;
        await getAtlasResponse([], ctx, 'how am I doing');
        expect(goalsFromContext()[0].days_to_goal_at_current_pace).toBe(Math.ceil(600 / 12));
    });

    it('a goal the engine holds nothing for has no pace (not the legacy line)', async () => {
        const ctx = { ...BASE, goals: [goal], goal_hold_per_day: {} } as unknown as AtlasFinancialContext;
        await getAtlasResponse([], ctx, 'how am I doing');
        expect(goalsFromContext()[0].days_to_goal_at_current_pace).toBeNull();
    });

    it('without the engine figure it falls back to the legacy per-day line', async () => {
        const ctx = { ...BASE, goals: [goal] } as unknown as AtlasFinancialContext;
        await getAtlasResponse([], ctx, 'how am I doing');
        const days = goalsFromContext()[0].days_to_goal_at_current_pace;
        expect(typeof days === 'number' || days === null).toBe(true);
    });

    it('the goal id never reaches the model', async () => {
        const ctx = { ...BASE, goals: [goal], goal_hold_per_day: { g1: 12 } } as unknown as AtlasFinancialContext;
        await getAtlasResponse([], ctx, 'how am I doing');
        const call = invokeMock.mock.calls.find((c) => (c[1] as any).body.action === 'atlas_chat')!;
        expect((call[1] as any).body.payload.contextJSON).not.toContain('g1');
        expect((call[1] as any).body.payload.contextJSON).not.toContain('goal_hold_per_day');
    });
});
