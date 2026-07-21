/* eslint-disable import/first */
/**
 * __tests__/netWorthPresentation.test.ts
 *
 * Presentation-layer selectors and copy for the linked net worth hub.
 * Does not cover Grok-owned hook/edge-function tests.
 */
jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({
    openAuthSessionAsync: jest.fn(),
    maybeCompleteAuthSession: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({
    supabase: { functions: { invoke: jest.fn() }, from: jest.fn() },
}));

import {
    buildNetWorthAtlasSeed,
    getEmptyNetWorthState,
    hasNoLinkedAccounts,
    isNetWorthTileVisible,
    resolveTrustBanners,
    selectNetWorthChangeAttribution,
    selectNetWorthNextStep,
} from '../components/net-worth/insightSelectors';
import type { NetWorthHubResponse } from '../components/net-worth/types';
import { buildChartA11ySummary, minorToMajor } from '../components/net-worth/formatters';

function baseResponse(overrides: Partial<NetWorthHubResponse> = {}): NetWorthHubResponse {
    return {
        window: '30d',
        asOfDate: '2026-07-20',
        netWorthMinor: 100_000,
        liquidMinor: 150_000,
        debtMinor: 50_000,
        currency: 'GBP',
        history: [
            { date: '2026-07-01', netWorthMinor: 90_000, liquidMinor: 140_000, debtMinor: 50_000 },
            { date: '2026-07-20', netWorthMinor: 100_000, liquidMinor: 150_000, debtMinor: 50_000 },
        ],
        change: {
            change7d: null,
            change30d: { fromMinor: 90_000, toMinor: 100_000, deltaMinor: 10_000, deltaPct: 11.1 },
            change90d: null,
        },
        breakdown: {
            liquid: [
                {
                    institutionName: 'Monzo',
                    accountName: 'Current',
                    balanceMinor: 150_000,
                    currency: 'GBP',
                },
            ],
            debt: [
                {
                    institutionName: 'Amex',
                    accountName: 'Gold',
                    balanceMinor: 50_000,
                    currency: 'GBP',
                    limitMinor: 100_000,
                    utilization: 0.5,
                    accountId: 'card-1',
                    accountType: 'CREDIT_CARD',
                },
            ],
        },
        historyAvailable: true,
        fx_converted: true,
        ...overrides,
    };
}

describe('hasNoLinkedAccounts', () => {
    it('returns true when coverage.accountCount is 0', () => {
        expect(hasNoLinkedAccounts(baseResponse({
            coverage: {
                accountCount: 0,
                includedAccountCount: 0,
                excludedAccountCount: 0,
                latestSyncedAt: null,
                historyComplete: false,
            },
            netWorthMinor: 0,
        }))).toBe(true);
    });

    it('returns true when coverage.includedAccountCount is 0', () => {
        expect(hasNoLinkedAccounts(baseResponse({
            coverage: {
                accountCount: 2,
                includedAccountCount: 0,
                excludedAccountCount: 2,
                latestSyncedAt: null,
                historyComplete: false,
            },
            netWorthMinor: 0,
        }))).toBe(true);
    });

    it('falls back to empty breakdown on legacy responses', () => {
        expect(hasNoLinkedAccounts(baseResponse({
            breakdown: { liquid: [], debt: [] },
            netWorthMinor: 0,
        }))).toBe(true);
    });
});

describe('getEmptyNetWorthState', () => {
    it('distinguishes all-excluded from no accounts', () => {
        expect(getEmptyNetWorthState(baseResponse({
            coverage: {
                accountCount: 2,
                includedAccountCount: 0,
                excludedAccountCount: 2,
                latestSyncedAt: null,
                historyComplete: false,
            },
        }))).toBe('no_included');
    });
});

describe('isNetWorthTileVisible', () => {
    it('hides the tile when includedAccountCount is 0', () => {
        expect(isNetWorthTileVisible(baseResponse({
            coverage: {
                accountCount: 1,
                includedAccountCount: 0,
                excludedAccountCount: 1,
                latestSyncedAt: null,
                historyComplete: false,
            },
        }))).toBe(false);
    });
});

describe('resolveTrustBanners', () => {
    it('flags fx when fx_converted is explicitly false', () => {
        const banners = resolveTrustBanners(baseResponse({ fx_converted: false }));
        expect(banners).toContain('fx_unconverted');
    });

    it('flags stale sync from coverage.latestSyncedAt', () => {
        const stale = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();
        const banners = resolveTrustBanners(baseResponse({
            coverage: {
                accountCount: 2,
                includedAccountCount: 2,
                excludedAccountCount: 0,
                latestSyncedAt: stale,
                historyComplete: true,
            },
        }));
        expect(banners).toContain('stale_sync');
    });
});

describe('selectNetWorthChangeAttribution', () => {
    it('prefers canonical comparison when present', () => {
        const data = baseResponse({
            comparison: {
                days: 30,
                fromDate: '2026-06-20',
                toDate: '2026-07-20',
                netWorthDeltaMinor: 12_000,
                liquidDeltaMinor: 10_000,
                debtDeltaMinor: -2_000,
                topDrivers: [
                    {
                        accountId: 'card-1',
                        accountType: 'CREDIT_CARD',
                        institutionName: 'Amex',
                        accountName: 'Gold',
                        deltaMinor: -2_000,
                        effectMinor: 2_000,
                    },
                ],
            },
        });
        const attr = selectNetWorthChangeAttribution(data, '30d');
        expect(attr?.source).toBe('comparison');
        expect(attr?.netDeltaMinor).toBe(12_000);
        expect(attr?.drivers).toHaveLength(1);
    });

    it('falls back to legacy change30d without comparison', () => {
        const attr = selectNetWorthChangeAttribution(baseResponse({ comparison: undefined }), '30d');
        expect(attr?.source).toBe('legacy_change');
        expect(attr?.netDeltaMinor).toBe(10_000);
    });

    it('withholds change attribution when FX conversion failed', () => {
        const attr = selectNetWorthChangeAttribution(baseResponse({
            fx_converted: false,
            comparison: {
                days: 30,
                fromDate: '2026-06-20',
                toDate: '2026-07-20',
                netWorthDeltaMinor: 12_000,
                liquidDeltaMinor: 10_000,
                debtDeltaMinor: -2_000,
                topDrivers: [],
            },
        }), '30d');

        expect(attr).toBeNull();
    });
});

describe('selectNetWorthNextStep', () => {
    it('prompts connect when no linked accounts', () => {
        const step = selectNetWorthNextStep(baseResponse({
            coverage: {
                accountCount: 0,
                includedAccountCount: 0,
                excludedAccountCount: 0,
                latestSyncedAt: null,
                historyComplete: false,
            },
            breakdown: { liquid: [], debt: [] },
        }), '30d');
        expect(step?.kind).toBe('connect_account');
    });

    it('prompts review when all linked accounts are excluded', () => {
        const step = selectNetWorthNextStep(baseResponse({
            coverage: {
                accountCount: 2,
                includedAccountCount: 0,
                excludedAccountCount: 2,
                latestSyncedAt: null,
                historyComplete: false,
            },
            breakdown: { liquid: [], debt: [] },
        }), '30d');
        expect(step?.kind).toBe('connect_account');
        expect(step?.title).toBe('Review your linked accounts');
        expect(step?.ctaLabel).toBe('Review connections');
    });

    it('deep-links high utilisation cards when accountId is present', () => {
        const step = selectNetWorthNextStep(baseResponse({
            breakdown: {
                liquid: baseResponse().breakdown.liquid,
                debt: [{
                    institutionName: 'Amex',
                    accountName: 'Gold',
                    balanceMinor: 92_000,
                    currency: 'GBP',
                    limitMinor: 100_000,
                    utilization: 0.92,
                    accountId: 'card-99',
                    accountType: 'CREDIT_CARD',
                }],
            },
        }), '30d');
        expect(step?.kind).toBe('open_card');
        expect(step?.accountId).toBe('card-99');
    });

    it('still surfaces card action when incomplete history is the primary banner insight', () => {
        const step = selectNetWorthNextStep(baseResponse({
            historyAvailable: false,
            history: [{ date: '2026-07-20', netWorthMinor: 100_000, liquidMinor: 150_000, debtMinor: 50_000 }],
            coverage: {
                accountCount: 2,
                includedAccountCount: 2,
                excludedAccountCount: 0,
                latestSyncedAt: null,
                historyComplete: false,
            },
            breakdown: {
                liquid: baseResponse().breakdown.liquid,
                debt: [{
                    institutionName: 'Amex',
                    accountName: 'Gold',
                    balanceMinor: 92_000,
                    currency: 'GBP',
                    limitMinor: 100_000,
                    utilization: 0.92,
                    accountId: 'card-99',
                    accountType: 'CREDIT_CARD',
                }],
            },
        }), '30d');
        expect(step?.kind).toBe('open_card');
        expect(step?.accountId).toBe('card-99');
    });

    it('omits card CTA when accountId is missing on legacy debt rows', () => {
        const step = selectNetWorthNextStep(baseResponse({
            breakdown: {
                liquid: baseResponse().breakdown.liquid,
                debt: [{
                    institutionName: 'Amex',
                    accountName: 'Gold',
                    balanceMinor: 90_000,
                    currency: 'GBP',
                    limitMinor: 100_000,
                    utilization: 0.9,
                    accountType: 'CREDIT_CARD',
                }],
            },
        }), '30d');
        expect(step?.kind).toBe('guidance');
        expect(step?.ctaLabel).toBeUndefined();
    });
});

describe('buildNetWorthAtlasSeed', () => {
    it('includes window context and stays concise', () => {
        const seed = buildNetWorthAtlasSeed(baseResponse(), {
            netDeltaMinor: 10_000,
            liquidDeltaMinor: null,
            debtDeltaMinor: null,
            drivers: [],
            fromDate: null,
            toDate: '2026-07-20',
            source: 'legacy_change',
        });
        expect(seed).toContain('linked net worth');
        expect(seed.length).toBeLessThan(400);
    });
});

describe('formatters', () => {
    it('converts minor units using ISO currency factor (OMR /1000)', () => {
        expect(minorToMajor(1500, 'OMR')).toBeCloseTo(1.5, 6);
        expect(minorToMajor(10_000, 'GBP')).toBeCloseTo(100, 6);
    });

    it('builds chart accessibility summary with start, end, and change', () => {
        const summary = buildChartA11ySummary(baseResponse().history, 'GBP');
        expect(summary).toMatch(/£/);
        expect(summary.toLowerCase()).toContain('linked net worth');
    });
});
