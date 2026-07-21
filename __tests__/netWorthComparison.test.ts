/**
 * Regression: net-worth comparison / top-driver sign conventions.
 */

import {
    buildComparisonMeta,
    buildTopDrivers,
    effectMinorForDelta,
} from '../supabase/functions/net-worth/comparison';

describe('effectMinorForDelta', () => {
    it('liquid increases improve net worth; liquid decreases worsen it', () => {
        expect(effectMinorForDelta('liquid', 5_000)).toBe(5_000);
        expect(effectMinorForDelta('liquid', -5_000)).toBe(-5_000);
    });

    it('debt increases worsen net worth; debt decreases improve it', () => {
        expect(effectMinorForDelta('liability', 5_000)).toBe(-5_000);
        expect(effectMinorForDelta('liability', -5_000)).toBe(5_000);
    });
});

describe('buildTopDrivers', () => {
    it('ranks by absolute NW effect and keeps loan debt signs correct', () => {
        const drivers = buildTopDrivers([
            {
                accountId: 'loan-1',
                accountType: 'LOAN',
                institutionName: 'Nationwide',
                accountName: 'Personal loan',
                kind: 'liability',
                fromMinor: 100_000,
                toMinor: 80_000, // paid down £200 → +NW
            },
            {
                accountId: 'txn-1',
                accountType: 'TRANSACTION',
                institutionName: 'Monzo',
                accountName: 'Current',
                kind: 'liquid',
                fromMinor: 50_000,
                toMinor: 40_000, // spent £100 → −NW
            },
            {
                accountId: 'card-1',
                accountType: 'CREDIT_CARD',
                institutionName: 'Amex',
                accountName: 'Gold',
                kind: 'liability',
                fromMinor: 10_000,
                toMinor: 40_000, // +£300 debt → −NW (largest |effect|)
            },
        ]);

        expect(drivers).toHaveLength(3);
        expect(drivers[0]!.accountId).toBe('card-1');
        expect(drivers[0]!.deltaMinor).toBe(30_000);
        expect(drivers[0]!.effectMinor).toBe(-30_000);

        expect(drivers[1]!.accountId).toBe('loan-1');
        expect(drivers[1]!.deltaMinor).toBe(-20_000);
        expect(drivers[1]!.effectMinor).toBe(20_000);

        expect(drivers[2]!.accountId).toBe('txn-1');
        expect(drivers[2]!.effectMinor).toBe(-10_000);
    });

    it('drops zero-delta accounts', () => {
        const drivers = buildTopDrivers([
            {
                accountId: 'a',
                accountType: 'TRANSACTION',
                institutionName: 'X',
                accountName: 'Y',
                kind: 'liquid',
                fromMinor: 100,
                toMinor: 100,
            },
        ]);
        expect(drivers).toEqual([]);
    });
});

describe('buildComparisonMeta', () => {
    it('returns null when start-of-period coverage is incomplete (no drivers)', () => {
        expect(
            buildComparisonMeta({
                days: 30,
                fromDate: '2026-06-21',
                toDate: '2026-07-21',
                netWorthFromMinor: 100,
                netWorthToMinor: 200,
                liquidFromMinor: 100,
                liquidToMinor: 200,
                debtFromMinor: 0,
                debtToMinor: 0,
                accounts: [],
                startCoverageComplete: false,
            }),
        ).toBeNull();
    });

    it('emits selected-window deltas when coverage is complete', () => {
        const meta = buildComparisonMeta({
            days: 90,
            fromDate: '2026-04-22',
            toDate: '2026-07-21',
            netWorthFromMinor: 1_000_000,
            netWorthToMinor: 1_150_000,
            liquidFromMinor: 1_200_000,
            liquidToMinor: 1_300_000,
            debtFromMinor: 200_000,
            debtToMinor: 150_000,
            accounts: [
                {
                    accountId: 's',
                    accountType: 'SAVINGS',
                    institutionName: 'Starling',
                    accountName: 'Saver',
                    kind: 'liquid',
                    fromMinor: 1_200_000,
                    toMinor: 1_300_000,
                },
            ],
            startCoverageComplete: true,
        });

        expect(meta).not.toBeNull();
        expect(meta!.days).toBe(90);
        expect(meta!.netWorthDeltaMinor).toBe(150_000);
        expect(meta!.liquidDeltaMinor).toBe(100_000);
        expect(meta!.debtDeltaMinor).toBe(-50_000);
        expect(meta!.topDrivers[0]!.effectMinor).toBe(100_000);
    });
});
