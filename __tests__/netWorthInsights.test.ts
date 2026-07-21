/**
 * Regression: lib/netWorthInsights selector — priority order, pay-down math,
 * legacy responses without coverage/comparison, and concentration.
 */

import {
    CASH_CONCENTRATION_THRESHOLD,
    HIGH_UTILIZATION_THRESHOLD,
    TARGET_UTILIZATION_THRESHOLD,
    reduceBelowUtilizationMinor,
    selectNetWorthInsights,
    selectPrimaryNetWorthInsight,
} from '../lib/netWorthInsights';
import type { NetWorthResponse } from '../hooks/useNetWorth';
import { isNetWorthAvailable } from '../lib/netWorthAvailability';

function baseResponse(overrides: Partial<NetWorthResponse> = {}): NetWorthResponse {
    return {
        window: '30d',
        asOfDate: '2026-07-21',
        netWorthMinor: 1_500_000,
        liquidMinor: 2_000_000,
        debtMinor: 500_000,
        currency: 'GBP',
        history: [
            { date: '2026-06-21', netWorthMinor: 1_400_000, liquidMinor: 1_900_000, debtMinor: 500_000 },
            { date: '2026-07-21', netWorthMinor: 1_500_000, liquidMinor: 2_000_000, debtMinor: 500_000 },
        ],
        change: {
            change7d: null,
            change30d: { fromMinor: 1_400_000, toMinor: 1_500_000, deltaMinor: 100_000, deltaPct: 7.1 },
            change90d: null,
        },
        breakdown: {
            liquid: [
                {
                    accountId: 'liq-1',
                    accountType: 'TRANSACTION',
                    institutionName: 'Monzo',
                    accountName: 'Current',
                    balanceMinor: 1_200_000,
                    currency: 'GBP',
                },
                {
                    accountId: 'liq-2',
                    accountType: 'SAVINGS',
                    institutionName: 'Starling',
                    accountName: 'Saver',
                    balanceMinor: 800_000,
                    currency: 'GBP',
                },
            ],
            debt: [
                {
                    accountId: 'card-1',
                    accountType: 'CREDIT_CARD',
                    institutionName: 'Amex',
                    accountName: 'Gold',
                    balanceMinor: 500_000,
                    currency: 'GBP',
                    limitMinor: 1_000_000,
                    utilization: 0.5,
                },
            ],
        },
        historyAvailable: true,
        fx_converted: true,
        coverage: {
            accountCount: 3,
            includedAccountCount: 3,
            excludedAccountCount: 0,
            latestSyncedAt: '2026-07-21T10:00:00.000Z',
            historyComplete: true,
        },
        ...overrides,
    };
}

describe('isNetWorthAvailable', () => {
    it('treats zero-account coverage as unavailable while preserving legacy responses', () => {
        expect(
            isNetWorthAvailable(
                baseResponse({
                    netWorthMinor: 0,
                    liquidMinor: 0,
                    debtMinor: 0,
                    coverage: {
                        accountCount: 0,
                        includedAccountCount: 0,
                        excludedAccountCount: 0,
                        latestSyncedAt: null,
                        historyComplete: false,
                    },
                }),
            ),
        ).toBe(false);

        // Legacy: no coverage metadata — still available when amounts exist.
        const legacy = baseResponse();
        delete legacy.coverage;
        expect(isNetWorthAvailable(legacy)).toBe(true);

        expect(isNetWorthAvailable(baseResponse({ fx_converted: false }))).toBe(false);
    });
});

describe('reduceBelowUtilizationMinor', () => {
    it('computes the pay-down to the 30% target for 2dp and 3dp currencies', () => {
        // £5,000 on a £5,000 limit (100%) → need to reach £1,500 (30%) → pay £3,500
        expect(reduceBelowUtilizationMinor(500_000, 500_000, 0.3)).toBe(350_000);

        // Already under target
        expect(reduceBelowUtilizationMinor(100_000, 500_000, 0.3)).toBe(0);

        // OMR 3dp: 1.500 OMR balance on 2.000 limit, target 30% → max 0.600 → pay 0.900
        expect(reduceBelowUtilizationMinor(1_500, 2_000, 0.3)).toBe(900);
    });
});

describe('selectNetWorthInsights priority', () => {
    it('prioritises no_linked_accounts over everything else', () => {
        const primary = selectPrimaryNetWorthInsight(
            baseResponse({
                netWorthMinor: 0,
                coverage: {
                    accountCount: 0,
                    includedAccountCount: 0,
                    excludedAccountCount: 0,
                    latestSyncedAt: null,
                    historyComplete: false,
                },
            }),
        );
        expect(primary?.kind).toBe('no_linked_accounts');
    });

    it('prioritises fx_unconverted over utilization / change', () => {
        const kinds = selectNetWorthInsights(
            baseResponse({
                fx_converted: false,
                breakdown: {
                    liquid: baseResponse().breakdown.liquid,
                    debt: [
                        {
                            accountId: 'card-1',
                            accountType: 'CREDIT_CARD',
                            institutionName: 'Amex',
                            accountName: 'Gold',
                            balanceMinor: 900_000,
                            currency: 'GBP',
                            limitMinor: 1_000_000,
                            utilization: 0.9,
                        },
                    ],
                },
            }),
        ).map((i) => i.kind);

        expect(kinds[0]).toBe('fx_unconverted');
        expect(kinds).not.toContain('high_utilization');
        expect(kinds).not.toContain('period_change');
    });

    it('orders coverage → utilization → period change → concentration', () => {
        const kinds = selectNetWorthInsights(
            baseResponse({
                coverage: {
                    accountCount: 4,
                    includedAccountCount: 3,
                    excludedAccountCount: 1,
                    latestSyncedAt: '2026-07-21T10:00:00.000Z',
                    historyComplete: true,
                },
                breakdown: {
                    liquid: [
                        {
                            accountId: 'liq-1',
                            accountType: 'TRANSACTION',
                            institutionName: 'Monzo',
                            accountName: 'Current',
                            balanceMinor: 1_900_000,
                            currency: 'GBP',
                        },
                        {
                            accountId: 'liq-2',
                            accountType: 'SAVINGS',
                            institutionName: 'Starling',
                            accountName: 'Saver',
                            balanceMinor: 100_000,
                            currency: 'GBP',
                        },
                    ],
                    debt: [
                        {
                            accountId: 'card-1',
                            accountType: 'CREDIT_CARD',
                            institutionName: 'Amex',
                            accountName: 'Gold',
                            balanceMinor: 800_000,
                            currency: 'GBP',
                            limitMinor: 1_000_000,
                            utilization: 0.8,
                        },
                    ],
                },
                comparison: {
                    days: 30,
                    fromDate: '2026-06-21',
                    toDate: '2026-07-21',
                    netWorthDeltaMinor: 100_000,
                    liquidDeltaMinor: 50_000,
                    debtDeltaMinor: -50_000,
                    topDrivers: [],
                },
            }),
        ).map((i) => i.kind);

        expect(kinds).toEqual([
            'excluded_accounts',
            'high_utilization',
            'period_change',
            'cash_concentration',
        ]);
        expect(HIGH_UTILIZATION_THRESHOLD).toBe(0.7);
        expect(TARGET_UTILIZATION_THRESHOLD).toBe(0.3);
        expect(CASH_CONCENTRATION_THRESHOLD).toBe(0.6);
    });

    it('surfaces high_utilization with reduceBelowMinor math', () => {
        const insight = selectNetWorthInsights(
            baseResponse({
                breakdown: {
                    liquid: baseResponse().breakdown.liquid,
                    debt: [
                        {
                            accountId: 'card-1',
                            accountType: 'CREDIT_CARD',
                            institutionName: 'Amex',
                            accountName: 'Gold',
                            balanceMinor: 900_000,
                            currency: 'GBP',
                            limitMinor: 1_000_000,
                            utilization: 0.9,
                        },
                        {
                            accountId: 'loan-1',
                            accountType: 'LOAN',
                            institutionName: 'Nationwide',
                            accountName: 'Loan',
                            balanceMinor: 200_000,
                            currency: 'GBP',
                            limitMinor: null,
                            utilization: null,
                        },
                    ],
                },
            }),
        ).find((i) => i.kind === 'high_utilization');

        expect(insight).toBeDefined();
        if (insight?.kind !== 'high_utilization') throw new Error('expected high_utilization');
        expect(insight.accountId).toBe('card-1');
        expect(insight.reduceBelowMinor).toBe(600_000); // 900k − 300k
        expect(insight.targetUtilization).toBe(0.3);
    });

    it('handles legacy responses without coverage or comparison', () => {
        const legacy = baseResponse({
            breakdown: {
                liquid: [
                    {
                        institutionName: 'Monzo',
                        accountName: 'Current',
                        balanceMinor: 2_000_000,
                        currency: 'GBP',
                    },
                    {
                        institutionName: 'Starling',
                        accountName: 'Saver',
                        balanceMinor: 100_000,
                        currency: 'GBP',
                    },
                ],
                debt: [],
            },
        });
        delete legacy.coverage;
        delete legacy.comparison;

        const kinds = selectNetWorthInsights(legacy).map((i) => i.kind);
        expect(kinds).not.toContain('no_linked_accounts');
        expect(kinds).not.toContain('period_change');
        expect(kinds).toContain('cash_concentration');
    });

    it('emits incomplete_history when history is thin', () => {
        const primary = selectPrimaryNetWorthInsight(
            baseResponse({
                historyAvailable: false,
                history: [],
                comparison: undefined,
            }),
        );
        expect(primary?.kind).toBe('incomplete_history');
    });

    it('never mixes GBP/EUR native minors for cash concentration', () => {
        // One GBP account + one EUR account: each currency group has only one
        // positive-balance account, so there is no same-currency concentration
        // to report — even though a naive GBP+EUR sum would look concentrated.
        const mixed = baseResponse({
            currency: 'GBP',
            liquidMinor: 2_100_000, // FX-converted total line (not used for share)
            breakdown: {
                liquid: [
                    {
                        accountId: 'gbp-1',
                        accountType: 'TRANSACTION',
                        institutionName: 'Monzo',
                        accountName: 'Current',
                        balanceMinor: 2_000_000, // £20,000
                        currency: 'GBP',
                    },
                    {
                        accountId: 'eur-1',
                        accountType: 'SAVINGS',
                        institutionName: 'N26',
                        accountName: 'Euro',
                        balanceMinor: 100_000, // €1,000 — must NOT be added to GBP
                        currency: 'EUR',
                    },
                ],
                debt: [],
            },
        });

        const concentration = selectNetWorthInsights(mixed).find(
            (i) => i.kind === 'cash_concentration',
        );
        expect(concentration).toBeUndefined();
    });

    it('evaluates concentration only within same-currency groups of ≥2 accounts', () => {
        // EUR pair is concentrated (90%); GBP pair is not (50/50). Must pick EUR
        // and never blend the GBP minors into the EUR poolTotal.
        const mixed = baseResponse({
            currency: 'GBP',
            breakdown: {
                liquid: [
                    {
                        accountId: 'gbp-1',
                        accountType: 'TRANSACTION',
                        institutionName: 'Monzo',
                        accountName: 'Current',
                        balanceMinor: 500_000,
                        currency: 'GBP',
                    },
                    {
                        accountId: 'gbp-2',
                        accountType: 'SAVINGS',
                        institutionName: 'Starling',
                        accountName: 'Saver',
                        balanceMinor: 500_000,
                        currency: 'GBP',
                    },
                    {
                        accountId: 'eur-big',
                        accountType: 'TRANSACTION',
                        institutionName: 'N26',
                        accountName: 'Main',
                        balanceMinor: 900_000,
                        currency: 'EUR',
                    },
                    {
                        accountId: 'eur-small',
                        accountType: 'SAVINGS',
                        institutionName: 'N26',
                        accountName: 'Pot',
                        balanceMinor: 100_000,
                        currency: 'EUR',
                    },
                ],
                debt: [],
            },
        });

        const concentration = selectNetWorthInsights(mixed).find(
            (i) => i.kind === 'cash_concentration',
        );
        expect(concentration).toBeDefined();
        if (concentration?.kind !== 'cash_concentration') {
            throw new Error('expected cash_concentration');
        }
        expect(concentration.currency).toBe('EUR');
        expect(concentration.accountId).toBe('eur-big');
        expect(concentration.balanceMinor).toBe(900_000);
        expect(concentration.liquidTotalMinor).toBe(1_000_000);
        expect(concentration.share).toBe(0.9);
        // Prove GBP minors were not folded into the EUR total.
        expect(concentration.liquidTotalMinor).not.toBe(2_000_000);
        expect(concentration.liquidTotalMinor).not.toBe(1_500_000);
    });
});
