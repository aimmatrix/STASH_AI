/**
 * Daily AI ceiling per account (2026-11-10). The minute / hour / 30-day
 * buckets bound speed and monthly volume; this bounds one day per action
 * group, far above real use (heaviest account per UTC day in 90 days: chat
 * 35, scans 8, other 14). It must block over the limit, allow under it, and
 * fail closed when the limiter cannot answer, like the existing buckets.
 */
import {
    DAILY_AI_CAP_DEFAULTS,
    aiActionGroup,
    assertUserRateLimit,
    dailyAiCapWindow,
    STATEMENT_ACTION,
} from '../supabase/functions/_shared/userRateLimit';

const noEnv = () => undefined;

describe('dailyAiCapWindow', () => {
    it('groups actions into chat, scans and everything else', () => {
        expect(aiActionGroup('atlas_chat')).toBe('chat');
        expect(aiActionGroup('chat')).toBe('chat');
        expect(aiActionGroup('group_chat')).toBe('chat');
        expect(aiActionGroup('tax_chat')).toBe('chat');
        expect(aiActionGroup('scan_transactions')).toBe('vision');
        expect(aiActionGroup('scan_receipt_items')).toBe('vision');
        expect(aiActionGroup('subscription_audit')).toBe('other');
        expect(aiActionGroup('categorize_transactions')).toBe('other');
        expect(aiActionGroup(STATEMENT_ACTION)).toBe('statement');
    });

    it('does not cap an action that never calls a model', () => {
        expect(dailyAiCapWindow('fetch_exchange_rate', noEnv)).toBeNull();
    });

    it('uses one UTC-day bucket per group with the default limits', () => {
        expect(dailyAiCapWindow('atlas_chat', noEnv)).toEqual({ bucket: 'ai:day:chat', limit: DAILY_AI_CAP_DEFAULTS.chat, windowSecs: 86_400 });
        expect(dailyAiCapWindow('scan_transactions', noEnv)).toEqual({ bucket: 'ai:day:vision', limit: DAILY_AI_CAP_DEFAULTS.vision, windowSecs: 86_400 });
        expect(dailyAiCapWindow('find_money', noEnv)).toEqual({ bucket: 'ai:day:other', limit: DAILY_AI_CAP_DEFAULTS.other, windowSecs: 86_400 });
        expect(dailyAiCapWindow(STATEMENT_ACTION, noEnv)).toEqual({ bucket: 'ai:day:statement', limit: DAILY_AI_CAP_DEFAULTS.statement, windowSecs: 86_400 });
    });

    it('defaults sit well above the heaviest real day', () => {
        expect(DAILY_AI_CAP_DEFAULTS.chat).toBeGreaterThanOrEqual(35 * 5);
        expect(DAILY_AI_CAP_DEFAULTS.vision).toBeGreaterThanOrEqual(8 * 5);
        expect(DAILY_AI_CAP_DEFAULTS.other).toBeGreaterThanOrEqual(14 * 5);
        expect(DAILY_AI_CAP_DEFAULTS.statement).toBeGreaterThanOrEqual(10 * 5);
    });

    it('reads AI_DAILY_CAP_* overrides; 0 turns a group off; junk keeps the default', () => {
        const env = (vals: Record<string, string>) => (n: string) => vals[n];
        expect(dailyAiCapWindow('atlas_chat', env({ AI_DAILY_CAP_CHAT: '50' }))?.limit).toBe(50);
        expect(dailyAiCapWindow('scan_transactions', env({ AI_DAILY_CAP_VISION: '0' }))).toBeNull();
        expect(dailyAiCapWindow('find_money', env({ AI_DAILY_CAP_OTHER: 'lots' }))?.limit).toBe(DAILY_AI_CAP_DEFAULTS.other);
    });
});

describe('assertUserRateLimit with the daily window', () => {
    const windowFor = () => dailyAiCapWindow('atlas_chat', noEnv)!;
    let warn: jest.SpyInstance;
    let err: jest.SpyInstance;
    beforeEach(() => {
        warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        err = jest.spyOn(console, 'error').mockImplementation(() => {});
    });
    afterEach(() => {
        warn.mockRestore();
        err.mockRestore();
    });

    it('allows a call under the limit and sends the day window to rate_limit_hit', async () => {
        const rpc = jest.fn(async () => ({ data: true, error: null }));
        expect(await assertUserRateLimit({ rpc }, 'u1', [windowFor()])).toBeNull();
        expect(rpc).toHaveBeenCalledWith('rate_limit_hit', { p_bucket: 'ai:day:chat', p_ip: 'u1', p_limit: DAILY_AI_CAP_DEFAULTS.chat, p_window_secs: 86_400 });
    });

    it('blocks over the limit with the 429 shape the app already treats as a rate limit', async () => {
        const rpc = jest.fn(async () => ({ data: false, error: null }));
        const res = await assertUserRateLimit({ rpc }, 'u1', [windowFor()]);
        expect(res?.status).toBe(429);
        expect(await res!.json()).toMatchObject({ code: 'rate_limited' });
        expect(res!.headers.get('Retry-After')).toBe('60');
    });

    it('fails closed (503) when the limiter errors or throws', async () => {
        const errors = { rpc: jest.fn(async () => ({ data: null, error: { message: 'db' } })) };
        const throws = { rpc: jest.fn(async () => { throw new Error('boom'); }) };
        expect((await assertUserRateLimit(errors, 'u1', [windowFor()]))?.status).toBe(503);
        expect((await assertUserRateLimit(throws, 'u1', [windowFor()]))?.status).toBe(503);
    });
});
