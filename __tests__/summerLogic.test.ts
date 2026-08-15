// Summer Challenge pure logic — the rules these tests defend are the ones a
// participant would dispute with money on the line: the budget spin must be
// deterministic (no re-spin exploit), scoring gates must fail closed, and the
// day/week keys must follow the Europe/London competition clock exactly.

import {
    addDaysToKey,
    hashSeed,
    haversineMeters,
    isWithinSeason,
    londonDayKey,
    londonDayStartIso,
    parseSummerConfig,
    rescalePoints,
    scoreSubmission,
    seasonWeekNumber,
    spinBudgetMinor,
    squadSpecialFor,
    staticFallbackSquadTasks,
    staticFallbackTasks,
    SUMMER_CONFIG_DEFAULTS,
    validateGeneratedTasks,
    weekKeyFor,
    type GeneratedTask,
    type SummerConfig,
    type VisionVerdict,
} from '../supabase/functions/_shared/summerLogic';

const cfg: SummerConfig = { ...SUMMER_CONFIG_DEFAULTS, active: true };

const verdict = (over: Partial<VisionVerdict> = {}): VisionVerdict => ({
    scene_match: 90,
    selfie_present: true,
    screen_recapture: false,
    ai_generated_suspicion: 5,
    people_count: 1,
    ...over,
});

describe('parseSummerConfig', () => {
    it('falls back to defaults on missing/malformed rows', () => {
        expect(parseSummerConfig(null)).toEqual(SUMMER_CONFIG_DEFAULTS);
        expect(parseSummerConfig([{ key: 'daily_max_solo', value: 'not-a-number' }]).dailyMaxSolo)
            .toBe(SUMMER_CONFIG_DEFAULTS.dailyMaxSolo);
    });

    it('reads live values, including the jsonb band object', () => {
        const parsed = parseSummerConfig([
            { key: 'active', value: true },
            { key: 'daily_max_solo', value: 250 },
            { key: 'budget_band', value: { min_pct: 20, max_pct: 60, floor_minor: 500 } },
        ]);
        expect(parsed.active).toBe(true);
        expect(parsed.dailyMaxSolo).toBe(250);
        expect(parsed.budgetBand).toEqual({ min_pct: 20, max_pct: 60, floor_minor: 500 });
    });

    it('treats non-boolean active as OFF (kill switch fails closed)', () => {
        expect(parseSummerConfig([{ key: 'active', value: 'true' }]).active).toBe(false);
    });

    it('reads the M6 referral/bonus tunables and defaults them when absent', () => {
        expect(parseSummerConfig(null)).toMatchObject({
            referralPoints: 8,
            referralWeekCap: 40,
            budgetBonusPoints: 20,
        });
        const parsed = parseSummerConfig([
            { key: 'referral_points', value: 10 },
            { key: 'referral_week_cap', value: 50 },
            { key: 'budget_bonus_points', value: 25 },
        ]);
        expect(parsed.referralPoints).toBe(10);
        expect(parsed.referralWeekCap).toBe(50);
        expect(parsed.budgetBonusPoints).toBe(25);
    });
});

describe('day / week keys (Europe/London)', () => {
    it('weekKeyFor maps any day to its Monday', () => {
        expect(weekKeyFor('2026-09-07')).toBe('2026-09-07'); // a Monday maps to itself
        expect(weekKeyFor('2026-09-13')).toBe('2026-09-07'); // Sunday → its week's Monday
        expect(weekKeyFor('2026-08-15')).toBe('2026-08-10'); // Saturday
    });

    it('addDaysToKey crosses month boundaries without DST drift', () => {
        expect(addDaysToKey('2026-09-30', 1)).toBe('2026-10-01');
        expect(addDaysToKey('2026-10-01', -1)).toBe('2026-09-30');
    });

    it('londonDayStartIso: BST day starts 23:00Z the night before, GMT day at 00:00Z', () => {
        expect(londonDayStartIso('2026-09-07')).toBe('2026-09-06T23:00:00.000Z');
        expect(londonDayStartIso('2026-01-15')).toBe('2026-01-15T00:00:00.000Z');
    });

    it('londonDayKey returns YYYY-MM-DD', () => {
        expect(londonDayKey(new Date('2026-09-07T12:00:00Z'))).toBe('2026-09-07');
        // 23:30Z during BST is already tomorrow in London.
        expect(londonDayKey(new Date('2026-09-06T23:30:00Z'))).toBe('2026-09-07');
    });

    it('season window and week numbers', () => {
        expect(isWithinSeason('2026-09-07', cfg)).toBe(true);
        expect(isWithinSeason('2026-09-06', cfg)).toBe(false);
        expect(isWithinSeason('2026-10-12', cfg)).toBe(false);
        expect(seasonWeekNumber('2026-09-07', cfg)).toBe(1);
        expect(seasonWeekNumber('2026-09-14', cfg)).toBe(2);
        expect(seasonWeekNumber('2026-10-11', cfg)).toBe(5);
    });
});

describe('budget spin', () => {
    const band = SUMMER_CONFIG_DEFAULTS.budgetBand;

    it('is deterministic for the same user+day', () => {
        const a = spinBudgetMinor('user-1', '2026-09-08', 2000, band);
        const b = spinBudgetMinor('user-1', '2026-09-08', 2000, band);
        expect(a).toBe(b);
    });

    it('varies across users and days', () => {
        const spins = new Set([
            spinBudgetMinor('user-1', '2026-09-08', 2000, band),
            spinBudgetMinor('user-2', '2026-09-08', 2000, band),
            spinBudgetMinor('user-1', '2026-09-09', 2000, band),
        ]);
        expect(spins.size).toBeGreaterThan(1);
    });

    it('stays inside the band (or at the floor)', () => {
        for (let i = 0; i < 50; i++) {
            const spun = spinBudgetMinor(`user-${i}`, '2026-09-08', 10_000, band);
            expect(spun).toBeGreaterThanOrEqual(3_000); // 30% of £100
            expect(spun).toBeLessThanOrEqual(8_000);    // 80%
        }
    });

    it('floors tiny budgets at £3 and free-days non-positive STS', () => {
        // 80% of £3.50 = £2.80 < £3 floor → every spin lands on the floor.
        expect(spinBudgetMinor('u', '2026-09-08', 350, band)).toBe(300);
        expect(spinBudgetMinor('u', '2026-09-08', 0, band)).toBe(0);
        expect(spinBudgetMinor('u', '2026-09-08', -500, band)).toBe(0);
        expect(spinBudgetMinor('u', '2026-09-08', null, band)).toBe(0);
        expect(spinBudgetMinor('u', '2026-09-08', undefined, band)).toBe(0);
    });

    it('hashSeed is stable (regression pin for the deterministic spin)', () => {
        expect(hashSeed('abc')).toBe(hashSeed('abc'));
        expect(hashSeed('abc')).not.toBe(hashSeed('abd'));
    });
});

describe('haversineMeters', () => {
    it('zero for identical points, ~111km per degree of latitude', () => {
        const p = { lat: 51.5074, lng: -0.1278 };
        expect(haversineMeters(p, p)).toBe(0);
        const oneDegNorth = { lat: 52.5074, lng: -0.1278 };
        expect(haversineMeters(p, oneDegNorth)).toBeGreaterThan(110_000);
        expect(haversineMeters(p, oneDegNorth)).toBeLessThan(112_000);
    });
});

describe('scoreSubmission', () => {
    const base = { kind: 'photo' as const, maxPoints: 40, gps: { lat: 51.5, lng: -0.12 }, target: null };

    it('approves and scores round(scene_match% × max)', () => {
        const r = scoreSubmission({ ...base, verdict: verdict({ scene_match: 87 }) }, cfg);
        expect(r.status).toBe('approved');
        expect(r.points).toBe(35); // round(0.87 × 40)
        expect(r.forcedRedo).toBe(false);
    });

    it('forces a redo (0 pts, rejected) below the confidence floor', () => {
        const r = scoreSubmission({ ...base, verdict: verdict({ scene_match: 49 }) }, cfg);
        expect(r.status).toBe('rejected');
        expect(r.points).toBe(0);
        expect(r.forcedRedo).toBe(true);
    });

    it('flags screen recaptures at 0 points regardless of scene match', () => {
        const r = scoreSubmission({ ...base, verdict: verdict({ scene_match: 99, screen_recapture: true }) }, cfg);
        expect(r.status).toBe('flagged');
        expect(r.points).toBe(0);
    });

    it('flags AI suspicion above the threshold, allows at the threshold', () => {
        expect(scoreSubmission({ ...base, verdict: verdict({ ai_generated_suspicion: 61 }) }, cfg).status).toBe('flagged');
        expect(scoreSubmission({ ...base, verdict: verdict({ ai_generated_suspicion: 60 }) }, cfg).status).toBe('approved');
    });

    it('selfie tasks demand a live person in frame', () => {
        const selfie = { ...base, kind: 'selfie' as const };
        expect(scoreSubmission({ ...selfie, verdict: verdict({ selfie_present: false }) }, cfg).status).toBe('flagged');
        expect(scoreSubmission({ ...selfie, verdict: verdict({ people_count: 0 }) }, cfg).status).toBe('flagged');
        expect(scoreSubmission({ ...selfie, verdict: verdict() }, cfg).status).toBe('approved');
        // photo tasks don't care about people
        expect(scoreSubmission({ ...base, verdict: verdict({ selfie_present: false, people_count: 0 }) }, cfg).status).toBe('approved');
    });

    it('GPS: outside a pinned target radius flags; inside passes; missing GPS with a target flags', () => {
        const target = { lat: 51.5, lng: -0.12, radius_m: 150 };
        const near = { lat: 51.5005, lng: -0.12 };   // ~55m away
        const far = { lat: 51.52, lng: -0.12 };      // ~2.2km away
        expect(scoreSubmission({ ...base, gps: near, target, verdict: verdict() }, cfg).status).toBe('approved');
        expect(scoreSubmission({ ...base, gps: far, target, verdict: verdict() }, cfg).status).toBe('flagged');
        expect(scoreSubmission({ ...base, gps: null, target, verdict: verdict() }, cfg).status).toBe('flagged');
        // no target on the task → GPS presence handled upstream, no gate here
        expect(scoreSubmission({ ...base, gps: null, target: null, verdict: verdict() }, cfg).status).toBe('approved');
        expect(scoreSubmission({ ...base, gps: null, target: null, verdict: verdict() }, cfg).checks.gps).toBe('no_target');
    });

    it('clamps out-of-range model numbers instead of trusting them', () => {
        const r = scoreSubmission({ ...base, verdict: verdict({ scene_match: 250 }) }, cfg);
        expect(r.points).toBe(40); // clamped to 100%
        const r2 = scoreSubmission({ ...base, verdict: verdict({ scene_match: -10 }) }, cfg);
        expect(r2.forcedRedo).toBe(true); // clamped to 0 → below floor
    });
});

describe('generated-task validation', () => {
    const geminiTask = (over: Record<string, unknown> = {}) => ({
        title: 'Snap a sunset',
        emoji: '🌇',
        kind: 'photo',
        difficulty: 2,
        max_points: 40,
        area_hint: 'anywhere',
        band_lo_minor: null,
        band_hi_minor: null,
        rule: null,
        ...over,
    });

    it('accepts a well-formed set and rescales points to exactly the daily max', () => {
        const tasks = validateGeneratedTasks(
            [geminiTask(), geminiTask(), geminiTask(), geminiTask({ kind: 'selfie' }), geminiTask({ kind: 'action' })],
            cfg, 200, 1500,
        );
        expect(tasks).not.toBeNull();
        expect(tasks!.reduce((s, t) => s + t.max_points, 0)).toBe(200);
        // action tasks always get a rule
        expect(tasks![4].rule).toEqual({ type: 'txn_count', min: 1 });
    });

    it('rejects wrong length, bad kind, or squad_special from the solo generator', () => {
        expect(validateGeneratedTasks([geminiTask()], cfg, 200, 1500)).toBeNull();
        expect(validateGeneratedTasks(
            [geminiTask(), geminiTask(), geminiTask(), geminiTask(), geminiTask({ kind: 'squad_special' })],
            cfg, 200, 1500,
        )).toBeNull();
        expect(validateGeneratedTasks('nonsense', cfg, 200, 1500)).toBeNull();
    });

    it('clamps spend bands to the day budget and strips them on free days', () => {
        const withBand = [
            geminiTask({ band_lo_minor: 100, band_hi_minor: 99_999 }),
            geminiTask(), geminiTask(), geminiTask(), geminiTask(),
        ];
        const tasks = validateGeneratedTasks(withBand, cfg, 200, 1500);
        expect(tasks![0].band_hi_minor).toBe(1500);
        const freeDay = validateGeneratedTasks(withBand, cfg, 200, 0);
        expect(freeDay![0].band_lo_minor).toBeNull();
        expect(freeDay![0].band_hi_minor).toBeNull();
    });
});

describe('rescalePoints', () => {
    const t = (pts: number): GeneratedTask => ({
        title: 't', emoji: '☀️', kind: 'photo', difficulty: 1, max_points: pts,
        area_hint: null, band_lo_minor: null, band_hi_minor: null, rule: null,
    });

    it('always sums to exactly the daily max', () => {
        for (const input of [[10, 10, 10], [1, 99, 33], [7, 7, 7, 7, 7]]) {
            const out = rescalePoints(input.map(t), 200);
            expect(out.reduce((s, x) => s + x.max_points, 0)).toBe(200);
        }
    });

    it('splits evenly when the model returned zero-weight garbage', () => {
        const out = rescalePoints([t(0), t(0), t(0), t(0), t(0)], 200);
        expect(out.reduce((s, x) => s + x.max_points, 0)).toBe(200);
        expect(out.every((x) => x.max_points > 0)).toBe(true);
    });
});

describe('squad mode', () => {
    const geminiTask = (over: Record<string, unknown> = {}) => ({
        title: 'Squad sunset shot', emoji: '🌇', kind: 'photo', difficulty: 2,
        max_points: 25, area_hint: null, band_lo_minor: null, band_hi_minor: null, rule: null,
        ...over,
    });

    it('squad validation rejects action tasks and strips any spend band', () => {
        expect(validateGeneratedTasks(
            [geminiTask(), geminiTask(), geminiTask(), geminiTask(), geminiTask({ kind: 'action' })],
            cfg, 100, 5000, 'squad',
        )).toBeNull();
        const withBand = validateGeneratedTasks(
            [geminiTask({ band_lo_minor: 100, band_hi_minor: 900 }), geminiTask(), geminiTask(), geminiTask(), geminiTask({ kind: 'selfie' })],
            cfg, 100, 5000, 'squad',
        );
        expect(withBand![0].band_lo_minor).toBeNull();
        expect(withBand![0].band_hi_minor).toBeNull();
        expect(withBand!.reduce((s, t) => s + t.max_points, 0)).toBe(100);
    });

    it('squad_special demands the whole squad in frame', () => {
        const base = {
            kind: 'squad_special' as const, maxPoints: 120,
            gps: { lat: 51.5, lng: -0.12 }, target: null, minPeople: 3,
        };
        expect(scoreSubmission({ ...base, verdict: verdict({ people_count: 2 }) }, cfg).status).toBe('flagged');
        const ok = scoreSubmission({ ...base, verdict: verdict({ scene_match: 90, people_count: 3 }) }, cfg);
        expect(ok.status).toBe('approved');
        expect(ok.points).toBe(108); // 90% × 120
        expect(ok.checks.people_needed).toBe(3);
    });

    it('squad fallback set is deterministic, budget-free, photo/selfie only, sums to the cap', () => {
        const a = staticFallbackSquadTasks('squad-1', '2026-09-08', cfg, 100);
        const b = staticFallbackSquadTasks('squad-1', '2026-09-08', cfg, 100);
        expect(a).toEqual(b);
        expect(a).toHaveLength(cfg.tasksPerDay);
        expect(a.reduce((s, t) => s + t.max_points, 0)).toBe(100);
        expect(a.every((t) => t.kind === 'photo' || t.kind === 'selfie')).toBe(true);
        expect(a.every((t) => t.band_lo_minor === null && t.band_hi_minor === null)).toBe(true);
    });

    it('squadSpecialFor is stable per squad+week and varies across weeks', () => {
        const w1 = squadSpecialFor('squad-1', '2026-09-07');
        expect(squadSpecialFor('squad-1', '2026-09-07')).toEqual(w1);
        const titles = new Set(
            ['2026-09-07', '2026-09-14', '2026-09-21', '2026-09-28', '2026-10-05']
                .map((w) => squadSpecialFor('squad-1', w).title),
        );
        expect(titles.size).toBeGreaterThan(1);
    });
});

describe('staticFallbackTasks', () => {
    it('produces a full, deterministic day summing to the daily max', () => {
        const a = staticFallbackTasks('user-1', '2026-09-08', 1500, cfg, 200);
        const b = staticFallbackTasks('user-1', '2026-09-08', 1500, cfg, 200);
        expect(a).toEqual(b);
        expect(a).toHaveLength(cfg.tasksPerDay);
        expect(a.reduce((s, t) => s + t.max_points, 0)).toBe(200);
        expect(a.some((t) => t.kind === 'action')).toBe(true);
        expect(a.some((t) => t.band_hi_minor !== null)).toBe(true); // budget day → spend task present
    });

    it('never offers spend tasks on a free day', () => {
        const tasks = staticFallbackTasks('user-1', '2026-09-08', 0, cfg, 200);
        expect(tasks.every((t) => t.band_lo_minor === null && t.band_hi_minor === null)).toBe(true);
        expect(tasks.reduce((s, t) => s + t.max_points, 0)).toBe(200);
    });

    it('spend bands never exceed the day budget', () => {
        const tasks = staticFallbackTasks('user-2', '2026-09-09', 700, cfg, 200);
        for (const t of tasks) {
            if (t.band_hi_minor !== null) expect(t.band_hi_minor).toBeLessThanOrEqual(700);
        }
    });
});
