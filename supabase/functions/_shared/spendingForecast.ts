/** Deterministic, calendar-aware monthly forecasts shared by the app and edge runtime.
 * Missing observations are never silently treated as zero. Historical averages
 * remain separate: this module predicts the month AFTER the completed history.
 */
export interface MonthlySpendingObservation { month: string; amount: number }
export interface SpendingForecast {
    target_month: string;
    expected_amount: number;
    lower_amount: number;
    upper_amount: number;
    method: 'level' | 'trend' | 'seasonal';
    confidence: 'low' | 'medium' | 'high';
    sample_months: number;
    /** Walk-forward absolute error in currency units; not in-sample fit error. */
    backtest_mae: number | null;
}
type Point = { x: number; y: number };
type Method = SpendingForecast['method'];
const mean = (values: number[]) => values.reduce((s, n) => s + n, 0) / Math.max(1, values.length);
const median = (values: number[]) => {
    const sorted = [...values].sort((a, b) => a - b);
    const m = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
};
const money = (value: number) => Math.round(Math.max(0, value) * 1000) / 1000;
function monthIndex(month: string): number | null {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
    return Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1;
}
function tailContiguous(points: Point[]): Point[] {
    let start = points.length - 1;
    while (start > 0 && points[start].x - points[start - 1].x === 1) start--;
    return points.slice(Math.max(0, start));
}
function level(points: Point[]): number {
    return median(points.slice(-3).map(p => p.y));
}

/** Robust line over recent observations. A single jump is not a sustained trend. */
function trend(points: Point[], target: number): number | null {
    const continuous = tailContiguous(points);
    const recent = (continuous.length >= 3 ? continuous : points).slice(-6);
    if (recent.length < 3 || recent[recent.length - 1].x !== target - 1
        || recent[recent.length - 1].x - recent[0].x > 12) return null;
    return fitTrend(recent, target) ?? (recent.length > 3 ? fitTrend(recent.slice(-3), target) : null);
}

function fitTrend(recent: Point[], target: number): number | null {
    const y = recent.map(p => p.y);
    const last = y.slice(-3);
    // Slopes use calendar distance, so Jan/Apr/Jul are not three adjacent months.
    const lastPoints = recent.slice(-3);
    const differences = last.slice(1).map((v, i) => (v - last[i]) / (lastPoints[i + 1].x - lastPoints[i].x));
    if (Math.max(...last) - Math.min(...last) <= Math.max(0.001, median(last) * 0.01)) return null;
    if (recent.length === 3) {
        if (differences[0] * differences[1] <= 0) return null;
        if (Math.max(...differences.map(Math.abs)) > Math.min(...differences.map(Math.abs)) * 4) return null;
    }
    const slopes: number[] = [];
    for (let i = 0; i < recent.length; i++) {
        for (let j = i + 1; j < recent.length; j++) slopes.push((recent[j].y - recent[i].y) / (recent[j].x - recent[i].x));
    }
    const slope = median(slopes);
    const intercept = median(recent.map(p => p.y - slope * (p.x - recent[0].x)));
    const average = mean(y);
    const variance = y.reduce((s, v) => s + (v - average) ** 2, 0);
    const residual = recent.reduce((s, p) => s + (p.y - (intercept + slope * (p.x - recent[0].x))) ** 2, 0);
    if (!variance || 1 - residual / variance < 0.75) return null;
    const directionMatches = y.slice(1).filter((v, i) => (v - y[i]) * slope > 0).length;
    if (directionMatches / (y.length - 1) < 0.6) return null;
    // Bound a one-month extrapolation; never compound spending growth forever.
    return Math.min(Math.max(...y) * 1.5, Math.max(0, intercept + slope * (target - recent[0].x)));
}

/** Same calendar month last year, adjusted by robust year-over-year level change. */
function seasonal(points: Point[], target: number): number | null {
    const history = new Map(points.map(p => [p.x, p.y]));
    const previous = history.get(target - 12);
    if (previous === undefined) return null;
    const changes: number[] = [];
    for (const p of points.slice(-12)) {
        const prior = history.get(p.x - 12);
        if (prior !== undefined) changes.push(p.y - prior);
    }
    return Math.max(0, previous + (changes.length >= 3 ? median(changes) : 0));
}

function candidate(points: Point[], target: number, method: Method): number | null {
    if (method === 'trend') return trend(points, target);
    if (method === 'seasonal') return seasonal(points, target);
    return level(points);
}
function backtest(points: Point[], method: Method, seasonalComparison = false): number[] {
    const errors: number[] = [];
    // All seasonal candidates are compared on the SAME held-out months.
    const start = Math.max(seasonalComparison ? 12 : 3, points.length - 12);
    for (let i = start; i < points.length; i++) {
        if (points[i].x !== points[i - 1].x + 1) continue;
        const before = points.slice(0, i);
        if (seasonalComparison && seasonal(before, points[i].x) === null) continue;
        const predicted = candidate(before, points[i].x, method) ?? level(before);
        errors.push(Math.abs(predicted - points[i].y));
    }
    return errors;
}

export function forecastMonthlySpending(observations: MonthlySpendingObservation[], targetMonth: string): SpendingForecast | null {
    const target = monthIndex(targetMonth);
    if (target === null) return null;
    const monthly = new Map<number, number>();
    for (const observation of observations) {
        const x = monthIndex(observation.month);
        if (x === null || x >= target || x < target - 36 || !Number.isFinite(observation.amount) || observation.amount < 0) continue;
        // Monthly totals must be unique. Conflicting duplicate months are not evidence.
        if (monthly.has(x) && monthly.get(x) !== observation.amount) return null;
        monthly.set(x, observation.amount);
    }
    const points = [...monthly].sort(([a], [b]) => a - b).map(([x, y]) => ({ x, y }));
    if (!points.length) return null;
    const contiguous = tailContiguous(points);
    const fresh = points[points.length - 1].x === target - 1;
    let method: Method = 'level';
    let expected = level(points);
    let errors = backtest(points, 'level');
    const trending = trend(points, target);
    const trendErrors = backtest(points, 'trend');
    // Three coherent months can establish an early trend. With more history,
    // require it to beat the level model on unseen months (or a fresh regime).
    if (trending !== null && (trendErrors.length < 2 || mean(trendErrors) < mean(errors) * 0.95
        || Math.abs(mean(trendErrors) - mean(errors)) < 0.001)) {
        method = 'trend'; expected = trending; errors = trendErrors;
    }
    if (fresh && contiguous.length >= 24) {
        const seasonalExpected = seasonal(points, target);
        const seasonalErrors = backtest(points, 'seasonal', true);
        const comparisonErrors = backtest(points, method, true);
        // At least two full cycles and six held-out comparisons are required.
        // A repeated calendar effect must earn its place over recent trends.
        if (seasonalExpected !== null && seasonalErrors.length >= 6
            && mean(seasonalErrors) + 0.001 < mean(comparisonErrors) * 0.85) {
            method = 'seasonal'; expected = seasonalExpected; errors = seasonalErrors;
        }
    }
    const error = errors.length ? mean(errors) : null;
    const dispersion = median(points.slice(-6).map(p => Math.abs(p.y - level(points))));
    // A practical uncertainty band, not a calibrated statistical guarantee.
    const width = Math.max(expected * (points.length < 6 ? 0.25 : 0.1), (error ?? dispersion) * 2, 0.001);
    // A level or trend model that misses by more than it predicts has not
    // learned the category (a falling trend clamped to £0 with a £68 average
    // miss read as "medium"). Seasonal models are exempt, as in the client's
    // expectedAmount: outside the peak their average miss includes the spikes.
    const missesMoreThanItSays = method !== 'seasonal' && error !== null && error > expected;
    // A falling line clamped to £0 while last month was still spent has
    // extrapolated past the data. It stays the forecast (level overshoots a real
    // decline) but is unproven, even before any held-out month can show a miss.
    const trendRanOutOfData = method === 'trend' && expected <= 0 && points[points.length - 1].y > 0;
    const confidence: SpendingForecast['confidence'] = !fresh || contiguous.length < 3 || missesMoreThanItSays
        || trendRanOutOfData ? 'low'
        : errors.length >= 6 && (error ?? Infinity) <= Math.max(expected * 0.15, 0.001) ? 'high' : 'medium';
    if (!Number.isFinite(expected) || !Number.isFinite(width)) return null;
    const [expectedAmount, lowerAmount, upperAmount] = [expected, expected - width, expected + width].map(money);
    const backtestMae = error === null ? null : money(error);
    if (![expectedAmount, lowerAmount, upperAmount].every(Number.isFinite)
        || (backtestMae !== null && !Number.isFinite(backtestMae))) return null;
    return { target_month: targetMonth, expected_amount: expectedAmount, lower_amount: lowerAmount,
        upper_amount: upperAmount, method, confidence, sample_months: points.length, backtest_mae: backtestMae };
}
