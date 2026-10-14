jest.mock('../lib/languageService', () => ({
    captureLanguageRequest: async () => ({ code: 'en', accountId: null, revision: 0 }),
    assertLanguageRequestCurrent: jest.fn(),
}));
/**
 * __tests__/proGatedAiErrors.test.ts
 *
 * Regression coverage for client-side classification of the PRO_REQUIRED
 * sentinel across the Pro-gated gemini-proxy wrappers. The server returns
 * 402 (requireProUser) for free accounts — an EXPECTED state, not a failure
 * (see lib/functionsErrorInfo.ts), so wrappers must respond quietly with a
 * Pro-specific message instead of console.error / a generic fallback.
 *
 *   - generateAIInsights (ai_insights): 402 → { ok:false, error:'pro_required' },
 *     NO console.error (it RedBoxed every free-account audit load before
 *     this was classified). 402 { error:'free_audit_used' } is told apart
 *     from it (the one free audit is gone for good). No fake insight card is
 *     ever returned: audit.tsx detects the state by `error`, never by
 *     matching card text, and an error can never be cached as an audit.
 *   - generateAIInsights: non-402 failures still console.error and return
 *     { ok:false, error:'failed' } with a user-safe message (never the old
 *     "Thinking…" card).
 *   - getRegionTaxChatResponse: 402 → Pro-specific reply, not the misleading
 *     "check your connection" fallback. This is now the ONLY tax chat client —
 *     the UK used to have a parallel getUkTaxChatResponse/uk_tax_chat path, and
 *     the GB case is covered here through GB_CHAT_MODEL.
 */

jest.mock('../lib/functionAuth', () => ({
    invokeAuthedFunction: jest.fn(),
}));
jest.mock('../lib/banking/trueLayer', () => ({
    formatBalance: (n: number) => `£${n}`,
}));
jest.mock('@supabase/supabase-js', () => ({
    FunctionsHttpError: class FunctionsHttpError extends Error {},
}));
// gemini_v2 now imports financialPersonality (for Atlas personality injection),
// which pulls lib/supabase → expo-secure-store → the expo-modules-core jest load
// crash. Stub it: this suite tests error classification, not personality.
jest.mock('../lib/financialPersonality', () => ({
    getAtlasPersonalityContext: jest.fn().mockResolvedValue(null),
}));
// gemini_v2 also imports goalDeadlines (event pace for the AI context), which
// reaches paydayLogic → expo-calendar and hits the same load crash.
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { FunctionsHttpError } from '@supabase/supabase-js';
import { generateAIInsights, type GenerateAuditInput } from '../lib/gemini_v2';
import { getRegionTaxChatResponse } from '../lib/tax/regions/chat';
import { GB_CHAT_MODEL } from '../lib/tax/regions/data/gb';
import type { RegionTaxModel } from '../lib/tax/regions/types';
import { invokeAuthedFunction } from '../lib/functionAuth';

const invokeMock = invokeAuthedFunction as jest.Mock;

/** FunctionsHttpError-like shape: `context` is the raw Response. */
function httpError(status: number, body?: unknown) {
    return {
        message: 'Edge Function returned a non-2xx status code',
        context: {
            status,
            clone: () => ({ json: () => Promise.resolve(body) }),
        },
    };
}

const pro402 = () =>
    invokeMock.mockResolvedValue({ data: null, error: httpError(402, { error: 'Pro subscription required' }) });

const regionModelStub = {
    code: 'US',
    name: 'United States',
    taxYearLabel: '2026',
    citations: [],
} as unknown as RegionTaxModel;

describe('PRO_REQUIRED classification across Pro-gated AI wrappers', () => {
    let errorSpy: jest.SpyInstance;
    let logSpy: jest.SpyInstance;
    let warnSpy: jest.SpyInstance;

    beforeEach(() => {
        invokeMock.mockReset();
        errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
        warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => {
        errorSpy.mockRestore();
        logSpy.mockRestore();
        warnSpy.mockRestore();
    });

    describe('generateAIInsights (strategic audit)', () => {
        const input = (over: Partial<GenerateAuditInput> = {}): GenerateAuditInput => ({
            facts: { score: { total: 61, grade: 'Steady', components: [] } } as any,
            transactions: [],
            currentBalance: 1000,
            currencyCode: 'GBP',
            ...over,
        });

        it('returns pro_required quietly on 402 — no console.error, no fake card', async () => {
            pro402();

            const result = await generateAIInsights(input());

            expect(errorSpy).not.toHaveBeenCalled();
            expect(result).toEqual({ ok: false, error: 'pro_required', message: 'This feature requires Stash Pro.' });
        });

        it('tells free_audit_used apart from a plain Pro gate (both are 402)', async () => {
            // The real client throws a FunctionsHttpError whose context is the Response.
            const err = Object.assign(new (FunctionsHttpError as any)('non-2xx'), {
                context: {
                    status: 402,
                    clone: () => ({ json: () => Promise.resolve({ error: 'free_audit_used', code: 'pro_required' }) }),
                },
            });
            invokeMock.mockResolvedValue({ data: null, error: err });

            const result = await generateAIInsights(input({ useFreeAudit: true }));

            expect(errorSpy).not.toHaveBeenCalled();
            expect(result).toMatchObject({ ok: false, error: 'free_audit_used' });
        });

        it('still console.errors and returns a failed result on non-402 failures', async () => {
            invokeMock.mockResolvedValue({ data: null, error: httpError(500, { error: 'kaboom' }) });

            const result = await generateAIInsights(input());

            expect(errorSpy).toHaveBeenCalled();
            expect(result).toMatchObject({ ok: false, error: 'failed' });
            // Never the old "Thinking…" card, and never a raw server string.
            expect(JSON.stringify(result)).not.toMatch(/Thinking|kaboom|Atlas is analyzing/);
        });
    });

    describe('tax chat wrappers', () => {
        it('tax_chat (GB): 402 → Pro-specific reply, not the connection fallback', async () => {
            pro402();

            const result = await getRegionTaxChatResponse(
                GB_CHAT_MODEL,
                [],
                'How much is my personal allowance?',
            );

            expect(result.reply).toContain('Stash Pro');
            expect(result.reply).not.toMatch(/connection/i);
            expect(result.refused).toBe(false);
            expect(errorSpy).not.toHaveBeenCalled();
            // Expected state — must not warn either (only genuine failures warn).
            expect(warnSpy).not.toHaveBeenCalled();
        });

        it('tax_chat (regions): 402 → Pro-specific reply, not the connection fallback', async () => {
            pro402();

            const result = await getRegionTaxChatResponse(regionModelStub, [], 'What is my tax bracket?');

            expect(result.reply).toContain('Stash Pro');
            expect(result.reply).not.toMatch(/connection/i);
            expect(result.refused).toBe(false);
            expect(errorSpy).not.toHaveBeenCalled();
            expect(warnSpy).not.toHaveBeenCalled();
        });
    });
});
