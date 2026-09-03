/**
 * __tests__/proGatedAiErrors.test.ts
 *
 * Regression coverage for client-side classification of the PRO_REQUIRED
 * sentinel across the Pro-gated gemini-proxy wrappers. The server returns
 * 402 (requireProUser) for free accounts — an EXPECTED state, not a failure
 * (see lib/functionsErrorInfo.ts), so wrappers must respond quietly with a
 * Pro-specific message instead of console.error / a generic fallback.
 *
 *   - generateAIInsights (ai_insights): 402 → "Stash Pro required" card,
 *     NO console.error (it RedBoxed every free-account audit load before
 *     this was classified), summary mentions "Pro" so audit.tsx's
 *     stale-entitlement retry detection works, id stays 'error' so
 *     audit.tsx never caches the card.
 *   - generateAIInsights: non-402 failures still console.error + return
 *     the generic "Thinking…" fallback.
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

import { generateAIInsights } from '../lib/gemini_v2';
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
        it('returns a Pro card quietly on 402 — no console.error', async () => {
            pro402();

            const audit = await generateAIInsights([], 1000, 'GBP');

            expect(errorSpy).not.toHaveBeenCalled();
            expect(audit.score).toBeNull();
            expect(audit.insights).toHaveLength(1);
            // id 'error' → audit.tsx excludes the card from the AsyncStorage cache
            expect(audit.insights[0].id).toBe('error');
            expect(audit.insights[0].title).toBe('Stash Pro required');
            // audit.tsx detects the paywalled state via summary.includes('pro')
            expect(audit.insights[0].summary.toLowerCase()).toContain('pro');
        });

        it('still console.errors + returns the generic fallback on non-402 failures', async () => {
            invokeMock.mockResolvedValue({ data: null, error: httpError(500, { error: 'kaboom' }) });

            const audit = await generateAIInsights([], 1000, 'GBP');

            expect(errorSpy).toHaveBeenCalled();
            expect(audit.insights[0].id).toBe('error');
            expect(audit.insights[0].title).toBe('Thinking…');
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
