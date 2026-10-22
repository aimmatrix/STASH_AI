import { forecastMonthlySpending } from '../supabase/functions/_shared/spendingForecast';

const observations = (amounts: number[]) => amounts.map((amount, index) => ({ month: `2026-${String(index + 1).padStart(2, '0')}`, amount }));

describe('forecast input and confidence boundaries', () => {
    it('rejects monetary overflow rather than returning an infinite budget', () => {
        expect(forecastMonthlySpending(observations([Number.MAX_VALUE / 2]), '2026-02')).toBeNull();
    });
    it('does not use invalid, negative or nonfinite observations', () => {
        const valid = observations([300, 450, 600]);
        expect(forecastMonthlySpending([...valid,
            { month: '2025-13', amount: 99999 }, { month: '2025-12', amount: Infinity },
            { month: '2025-11', amount: -100 }, { month: 'bad', amount: 100 },
        ], '2026-04')).toEqual(forecastMonthlySpending(valid, '2026-04'));
        expect(forecastMonthlySpending(valid, '2026-13')).toBeNull();
    });

    it('does not count duplicated months as extra evidence', () => {
        const valid = observations([300, 450, 600]);
        expect(forecastMonthlySpending([...valid, valid[2]], '2026-04')).toEqual(forecastMonthlySpending(valid, '2026-04'));
        expect(forecastMonthlySpending([...valid, { ...valid[2], amount: 800 }], '2026-04')).toBeNull();
    });

    it('increases confidence only after successful held-out forecasts accumulate', () => {
        const short = forecastMonthlySpending(observations([300, 450, 600]), '2026-04')!;
        const long = forecastMonthlySpending(observations(Array.from({ length: 9 }, (_, i) => 300 + 150 * i)), '2026-10')!;
        expect(short.confidence).toBe('medium');
        expect(short.backtest_mae).toBeNull();
        expect(long.confidence).toBe('high');
        expect(long.backtest_mae).toBe(0);
        expect(short.upper_amount - short.lower_amount).toBeGreaterThan(short.expected_amount * 0.4);
    });

    it('rates a level or trend forecast that misses by more than it predicts as low', () => {
        // An on/off subscription: the model forecasts £0 but misses by £68 a month.
        expect(forecastMonthlySpending(observations([136, 136, 0, 136, 0]), '2026-06'))
            .toMatchObject({ method: 'level', expected_amount: 0, backtest_mae: 68, confidence: 'low' });
        // A big early month then small ones: forecasts £20, missed by £250 on average.
        expect(forecastMonthlySpending(observations([500, 0, 500, 10, 20]), '2026-06'))
            .toMatchObject({ expected_amount: 20, backtest_mae: 250, confidence: 'low' });
    });

    it('keeps a clean fall to zero at medium: a £0 forecast with no miss has learned the category', () => {
        expect(forecastMonthlySpending(observations([300, 200, 100, 0]), '2026-05'))
            .toMatchObject({ method: 'trend', expected_amount: 0, backtest_mae: 0, confidence: 'medium' });
    });

    it('rates a trend clamped to zero while last month was still spent as low, even with no held-out months', () => {
        // £40 last month; the line crosses zero, and there is no backtest to catch it.
        expect(forecastMonthlySpending(observations([150, 100, 40]), '2026-04'))
            .toMatchObject({ method: 'trend', expected_amount: 0, backtest_mae: null, confidence: 'low' });
        // The trend still beats level on a real decline, so it remains the forecast.
        expect(forecastMonthlySpending(observations([200, 150, 90, 40]), '2026-05'))
            .toMatchObject({ method: 'trend', expected_amount: 0, confidence: 'low' });
    });

    it('does not turn a lone spike into a rising trend', () => {
        expect(forecastMonthlySpending(observations([300, 301, 900]), '2026-04')).toMatchObject({ method: 'level', expected_amount: 301 });
    });

    it('does not invent annual seasonality from a single cycle', () => {
        const oneYear = Array.from({ length: 12 }, (_, index) => ({ month: `2025-${String(index + 1).padStart(2, '0')}`, amount: index === 11 ? 1500 : 300 }));
        expect(forecastMonthlySpending(oneYear, '2026-01')?.method).not.toBe('seasonal');
    });
});
