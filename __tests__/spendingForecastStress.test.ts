import { forecastMonthlySpending } from '../supabase/functions/_shared/spendingForecast';

/** Synthetic, deterministic histories. Every forecast sees only earlier months. */
const monthAt = (index: number) => `${2022 + Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, '0')}`;
const observations = (amounts: number[], start = 0) => amounts.map((amount, index) => ({ month: monthAt(start + index), amount }));
const predict = (amounts: number[]) => forecastMonthlySpending(observations(amounts), monthAt(amounts.length));
const annual = [600, 550, 650, 600, 650, 700, 850, 700, 650, 700, 800, 1400];
// Fixed-seed noise does not repeat annually: a stable noisy household should
// not accidentally become a perfectly learnable seasonal benchmark.
let noiseState = 20260920;
const noise = Array.from({ length: 48 }, () => {
    noiseState = (Math.imul(noiseState, 1664525) + 1013904223) >>> 0;
    return Math.round(noiseState / 0x100000000 * 70) - 35;
});

const households = [
    { name: 'stable household', amounts: Array.from({ length: 36 }, () => 600), warmup: 12 },
    { name: 'noisy stable household', amounts: Array.from({ length: 36 }, (_, i) => 600 + noise[i % noise.length]), warmup: 12 },
    { name: 'gradually rising spending', amounts: Array.from({ length: 36 }, (_, i) => 300 + 15 * i), warmup: 12 },
    { name: 'gradually falling spending', amounts: Array.from({ length: 36 }, (_, i) => 1000 - 20 * i), warmup: 12 },
    { name: 'sustained higher living costs', amounts: Array.from({ length: 36 }, (_, i) => i < 18 ? 350 : 650), warmup: 12 },
    { name: 'unmarked occasional expenses', amounts: Array.from({ length: 36 }, (_, i) => [14, 27].includes(i) ? 2400 : 600), warmup: 12 },
    { name: 'annual seasonal household', amounts: Array.from({ length: 48 }, (_, i) => annual[i % 12]), warmup: 24 },
    { name: 'annual seasonality with inflation', amounts: Array.from({ length: 48 }, (_, i) => annual[i % 12] + 10 * i), warmup: 24 },
    { name: 'noisy annual seasonality with inflation', amounts: Array.from({ length: 48 }, (_, i) => annual[i % 12] + 10 * i + noise[i] * 2), warmup: 24 },
];

function backtest(household: typeof households[number]) {
    let modelError = 0;
    let baselineError = 0;
    let intervalHits = 0;
    let count = 0;
    for (let target = household.warmup; target < household.amounts.length; target++) {
        const past = household.amounts.slice(0, target);
        const forecast = predict(past);
        expect(forecast).not.toBeNull();
        const actual = household.amounts[target];
        const rollingThree = past.slice(-3).reduce((sum, amount) => sum + amount, 0) / 3;
        modelError += Math.abs(forecast!.expected_amount - actual);
        baselineError += Math.abs(rollingThree - actual);
        intervalHits += Number(forecast!.lower_amount <= actual && actual <= forecast!.upper_amount);
        expect(forecast!.lower_amount).toBeGreaterThanOrEqual(0);
        expect(forecast!.lower_amount).toBeLessThanOrEqual(forecast!.expected_amount);
        expect(forecast!.upper_amount).toBeGreaterThanOrEqual(forecast!.expected_amount);
        count++;
    }
    return { household: household.name, forecasts: count, model_mae: Number((modelError / count).toFixed(2)),
        rolling_three_mae: Number((baselineError / count).toFixed(2)), interval_coverage: Number((intervalHits / count).toFixed(3)) };
}

describe('independent spending forecast stress cases', () => {
    it('extrapolates an established rise rather than repeating the previous average', () => {
        const forecast = predict([300, 450, 600]);
        expect(forecast).toMatchObject({ target_month: '2022-04', method: 'trend', sample_months: 3 });
        expect(forecast!.expected_amount).toBeGreaterThanOrEqual(735);
        expect(forecast!.expected_amount).toBeLessThanOrEqual(765);
    });

    it('recognizes stable spending without manufacturing a trend', () => {
        const forecast = predict(Array(18).fill(600));
        expect(forecast).toMatchObject({ expected_amount: 600, method: 'level', sample_months: 18 });
        expect(forecast!.lower_amount).toBeLessThanOrEqual(600);
        expect(forecast!.upper_amount).toBeGreaterThanOrEqual(600);
        expect(forecast!.backtest_mae).toBe(0);
    });

    it('adapts to a sustained step change after several months of evidence', () => {
        const forecast = predict([...Array(12).fill(300), ...Array(6).fill(600)]);
        expect(forecast!.expected_amount).toBeGreaterThanOrEqual(550);
        expect(forecast!.expected_amount).toBeLessThanOrEqual(660);
    });

    it('recognizes a coherent new rise after a long stable history', () => {
        const forecast = predict([...Array(12).fill(300), 450, 600]);
        expect(forecast!.expected_amount).toBeGreaterThanOrEqual(650);
        expect(forecast!.expected_amount).toBeLessThanOrEqual(850);
    });

    it('recognizes a coherent new decline after a long stable history', () => {
        const forecast = predict([...Array(12).fill(900), 750, 600]);
        expect(forecast!.expected_amount).toBeGreaterThanOrEqual(350);
        expect(forecast!.expected_amount).toBeLessThanOrEqual(550);
    });

    it('does not treat a single unmarked exceptional expense as the new normal', () => {
        const forecast = predict([...Array(17).fill(600), 3500]);
        expect(forecast!.expected_amount).toBeGreaterThanOrEqual(500);
        expect(forecast!.expected_amount).toBeLessThanOrEqual(1200);
    });

    it('keeps a noisy stable household near its established level', () => {
        const forecast = predict(Array.from({ length: 24 }, (_, i) => 600 + noise[i % noise.length]));
        expect(forecast!.expected_amount).toBeGreaterThanOrEqual(550);
        expect(forecast!.expected_amount).toBeLessThanOrEqual(650);
    });

    it('never extrapolates falling spending into a negative budget', () => {
        const forecast = predict([450, 300, 150]);
        expect(forecast!.expected_amount).toBeGreaterThanOrEqual(0);
        expect(forecast!.expected_amount).toBeLessThanOrEqual(50);
        expect(forecast!.lower_amount).toBeGreaterThanOrEqual(0);
    });

    it('returns no estimate without observations and a low-confidence estimate with only one', () => {
        expect(predict([])).toBeNull();
        expect(predict([600])).toMatchObject({ expected_amount: 600, sample_months: 1, confidence: 'low', backtest_mae: null });
    });

    it('treats an observed zero as real evidence and never fills missing months with zeros', () => {
        expect(predict(Array(12).fill(0))).toMatchObject({ expected_amount: 0, sample_months: 12 });
        const sparse = forecastMonthlySpending([{ month: '2022-01', amount: 600 }, { month: '2022-07', amount: 600 }], '2022-08');
        expect(sparse).toMatchObject({ expected_amount: 600, sample_months: 2, confidence: 'low' });
    });

    it('measures a sparse trend using calendar months rather than observation positions', () => {
        const forecast = forecastMonthlySpending([
            { month: '2022-01', amount: 100 }, { month: '2022-04', amount: 400 }, { month: '2022-07', amount: 700 },
        ], '2022-08');
        expect(forecast!.expected_amount).toBeGreaterThanOrEqual(750);
        expect(forecast!.expected_amount).toBeLessThanOrEqual(850);
        expect(forecast!.sample_months).toBe(3);
    });

    it('keeps stale history low-confidence instead of projecting an old trend indefinitely', () => {
        const forecast = forecastMonthlySpending(observations([300, 450, 600]), '2022-10');
        expect(forecast).toMatchObject({ method: 'level', confidence: 'low', sample_months: 3 });
        expect(forecast!.expected_amount).toBeGreaterThanOrEqual(300);
        expect(forecast!.expected_amount).toBeLessThanOrEqual(600);
    });

    it('learns an annual pattern from two complete years', () => {
        const forecast = predict([...annual, ...annual]);
        expect(forecast!.method).toBe('seasonal');
        expect(forecast!.expected_amount).toBeGreaterThanOrEqual(570);
        expect(forecast!.expected_amount).toBeLessThanOrEqual(630);
    });

    it('keeps annual seasonality while allowing the seasonal level to rise', () => {
        const forecast = predict(Array.from({ length: 36 }, (_, i) => annual[i % 12] + 10 * i));
        expect(forecast!.method).toBe('seasonal');
        expect(forecast!.expected_amount).toBeGreaterThanOrEqual(920);
        expect(forecast!.expected_amount).toBeLessThanOrEqual(1000);
    });

    it('does not consume the held-out target or future observations', () => {
        const past = observations([300, 450, 600]);
        const clean = forecastMonthlySpending(past, '2022-04');
        const withFuture = forecastMonthlySpending([...past, { month: '2022-04', amount: 50000 }, { month: '2022-05', amount: 80000 }], '2022-04');
        expect(withFuture).toEqual(clean);
    });

    it('orders observation months without mutating its input', () => {
        const input = observations([300, 450, 600]).reverse();
        const original = input.map(point => ({ ...point }));
        expect(forecastMonthlySpending(input, '2022-04')).toEqual(predict([300, 450, 600]));
        expect(input).toEqual(original);
    });

    it('stays finite and internally ordered across varied deterministic histories', () => {
        for (let household = 0; household < 60; household++) {
            const amounts = Array.from({ length: 36 }, (_, i) => Math.max(0,
                200 + household * 20 + noise[(i + household) % noise.length] * (household % 5)
                + (household % 3 - 1) * i * 8 + (i === household % 36 ? 2000 : 0)));
            const forecast = predict(amounts)!;
            expect(forecast).not.toBeNull();
            expect(Number.isFinite(forecast.expected_amount)).toBe(true);
            expect(Number.isFinite(forecast.upper_amount)).toBe(true);
            expect(forecast.lower_amount).toBeGreaterThanOrEqual(0);
            expect(forecast.lower_amount).toBeLessThanOrEqual(forecast.expected_amount);
            expect(forecast.upper_amount).toBeGreaterThanOrEqual(forecast.expected_amount);
        }
    });
});

describe('held-out walk-forward household backtest', () => {
    it('improves aggregate error against a rolling three-month average on these synthetic cases', () => {
        const results = households.map(backtest);
        if (process.env.FORECAST_BACKTEST_REPORT === '1') console.info('FORECAST_BACKTEST_REPORT', JSON.stringify(results));
        const modelError = results.reduce((sum, row) => sum + row.model_mae * row.forecasts, 0);
        const oldError = results.reduce((sum, row) => sum + row.rolling_three_mae * row.forecasts, 0);
        expect(modelError).toBeLessThan(oldError * 0.8);
        for (const row of results.filter(row => ['stable household', 'gradually rising spending', 'gradually falling spending', 'annual seasonal household', 'annual seasonality with inflation'].includes(row.household))) {
            expect(row.model_mae).toBeLessThanOrEqual(row.rolling_three_mae);
        }
    });
});
