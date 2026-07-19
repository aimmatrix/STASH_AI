/**
 * __tests__/moneyMetricInsight.test.ts
 *
 * lib/moneyMetricInsight.ts builds everything the Money Profile ring explainer
 * sheet shows (components/MoneyMetricSheet.tsx): the "what this measures" /
 * "what your score means" copy, the supporting figures, and the pre-filled
 * Ask-Atlas question behind the "Analyse with Atlas" CTA.
 *
 * Two failure modes matter most and are asserted throughout:
 *   1. a leftover `{token}` leaking into user-visible copy or an Atlas message;
 *   2. the sheet claiming a verdict when there is nothing to judge against
 *      (no allowance + no typical day → no score, no status pill).
 */

jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/functionsErrorInfo', () => ({ isProRequiredError: jest.fn() }));

import {
    buildFormInsight,
    buildGoalsInsight,
    buildTodayInsight,
    fillTemplate,
    type MetricInsight,
} from '../lib/moneyMetricInsight';
import { computeDayPulse, computeGoalsMomentum } from '../lib/moneyFormPulse';

const TOKEN_RE = /\{[a-zA-Z]+\}/;

function expectTokenFree(insight: MetricInsight) {
    expect(insight.whatItMeans).not.toMatch(TOKEN_RE);
    expect(insight.scoreMeaning).not.toMatch(TOKEN_RE);
    expect(insight.footnote).not.toMatch(TOKEN_RE);
    expect(insight.atlasSeed).not.toMatch(TOKEN_RE);
    insight.rows.forEach((r) => {
        expect(r.label).not.toMatch(TOKEN_RE);
        expect(r.value).not.toMatch(TOKEN_RE);
    });
}

describe('fillTemplate', () => {
    it('replaces every occurrence of each token', () => {
        expect(fillTemplate('{a} and {a} then {b}', { '{a}': 'x', '{b}': 'y' }))
            .toBe('x and x then y');
    });
});

describe('buildFormInsight', () => {
    const components = { savings: 70, stability: 82, control: 64 };

    it('describes a scored profile with its band and pillar rows', () => {
        const i = buildFormInsight({ score: 74, components, confidenceLabel: 'Solid read' });
        expect(i.key).toBe('form');
        expect(i.score).toBe(74);
        expect(i.statusLabel).toBe('Solid');
        expect(i.scoreMeaning).toContain('74');
        expect(i.rows.map((r) => r.value)).toEqual(['70', '82', '64']);
        expect(i.footnote).toContain('Solid read');
        expect(i.atlasSeed).toContain('74');
        expect(i.atlasSeed).toContain('70');
        expectTokenFree(i);
    });

    it.each([
        [92, 'Peak'],
        [74, 'Solid'],
        [55, 'Building'],
        [35, 'Strained'],
        [10, 'Reset'],
    ])('picks band-specific copy for a score of %i', (score, band) => {
        const i = buildFormInsight({ score, components, confidenceLabel: 'Early read' });
        expect(i.statusLabel).toBe(band);
        expect(i.scoreMeaning).toContain(String(score));
        expectTokenFree(i);
    });

    it('gives distinct copy per band rather than one generic sentence', () => {
        const meanings = [92, 74, 55, 35, 10].map(
            (score) => buildFormInsight({ score, components, confidenceLabel: 'Early read' }).scoreMeaning,
        );
        expect(new Set(meanings).size).toBe(5);
    });

    it('explains an unscored ring instead of showing a verdict', () => {
        const i = buildFormInsight({
            score: null,
            components: { savings: null, stability: null, control: null },
            confidenceLabel: 'Early read',
        });
        expect(i.score).toBeNull();
        expect(i.statusLabel).toBeNull();
        expect(i.color).toBeUndefined();
        expect(i.rows.every((r) => r.muted)).toBe(true);
        // The CTA must still work — the "why is this empty" question is the
        // most useful one a user can ask at this point.
        expect(i.atlasSeed.length).toBeGreaterThan(0);
        expectTokenFree(i);
    });

    it('does not leak a raw null into the seed when one pillar is missing', () => {
        const i = buildFormInsight({
            score: 61,
            components: { savings: null, stability: 80, control: 55 },
            confidenceLabel: 'Settling in',
        });
        expect(i.atlasSeed).not.toContain('null');
        expect(i.rows[0].muted).toBe(true);
        expectTokenFree(i);
    });
});

describe('buildTodayInsight', () => {
    const cs = '£';

    it('scores the day against a daily allowance', () => {
        const pulse = computeDayPulse({ todaySpending: 12, dailyAllowance: 40, typicalDailySpend: 0 });
        const i = buildTodayInsight({ pulse, currencySymbol: cs, dailyAllowance: 40, typicalDaily: 0 });
        expect(i.score).toBe(pulse.score);
        expect(i.statusLabel).toBe('On track');
        expect(i.whatItMeans).toContain('daily allowance');
        expect(i.scoreMeaning).toContain('£12');
        expect(i.scoreMeaning).toContain('£40');
        expect(i.rows).toEqual([
            { label: 'Spent today', value: '£12' },
            { label: 'Daily allowance', value: '£40' },
            { label: 'Left for today', value: '£28' },
            { label: 'Used so far', value: '30%' },
        ]);
        expectTokenFree(i);
    });

    it('labels the reference as the typical day when there is no allowance', () => {
        const pulse = computeDayPulse({ todaySpending: 10, dailyAllowance: 0, typicalDailySpend: 20 });
        const i = buildTodayInsight({ pulse, currencySymbol: cs, dailyAllowance: 0, typicalDaily: 20 });
        expect(i.rows[1]).toEqual({ label: 'Your typical day', value: '£20' });
        expect(i.scoreMeaning).toContain('typical day');
        // deriveSafeToSpend floors the allowance at 0, so a budgeted user who
        // has spent the whole cycle also lands here — telling them to set a
        // budget they already have would be wrong.
        expect(i.whatItMeans).not.toContain('Set a budget');
        expectTokenFree(i);
    });

    it.each([
        [0, 'Fresh start'],
        [12, 'On track'],
        [50, 'Stretched'],
        [120, 'Over the line'],
    ])('reflects the day status at %i spent', (spent, status) => {
        const pulse = computeDayPulse({ todaySpending: spent, dailyAllowance: 40, typicalDailySpend: 0 });
        const i = buildTodayInsight({ pulse, currencySymbol: cs, dailyAllowance: 40, typicalDaily: 0 });
        expect(i.statusLabel).toBe(status);
        expectTokenFree(i);
    });

    it('withholds a verdict when there is nothing to score against', () => {
        const pulse = computeDayPulse({ todaySpending: 12, dailyAllowance: 0, typicalDailySpend: 0 });
        const i = buildTodayInsight({ pulse, currencySymbol: cs, dailyAllowance: 0, typicalDaily: 0 });
        expect(i.score).toBeNull();
        expect(i.statusLabel).toBeNull();
        expect(i.rows).toEqual([{ label: 'Spent today', value: '£12' }]);
        expect(i.scoreMeaning).toContain('£12');
        expectTokenFree(i);
    });

    it('handles a pulse that has not loaded yet', () => {
        const i = buildTodayInsight({ pulse: null, currencySymbol: cs, dailyAllowance: 0, typicalDaily: 0 });
        expect(i.score).toBeNull();
        expect(i.statusLabel).toBeNull();
        expect(i.rows).toEqual([]);
        expectTokenFree(i);
    });
});

describe('buildGoalsInsight', () => {
    const cs = '£';
    const goal = (over: Partial<Parameters<typeof computeGoalsMomentum>[0][number]> = {}) => ({
        name: 'Japan trip',
        emoji: '✈️',
        target_amount: 2000,
        current_amount: 500,
        is_top_goal: true,
        completed_at: null,
        currency_code: 'GBP',
        ...over,
    });

    it('summarises progress across active goals', () => {
        const momentum = computeGoalsMomentum([goal()], 'GBP');
        const i = buildGoalsInsight({ momentum, currencySymbol: cs });
        expect(i.score).toBe(25);
        expect(i.scoreMeaning).toContain('25%');
        expect(i.scoreMeaning).toContain('£500');
        expect(i.scoreMeaning).toContain('£2,000');
        expect(i.rows[0]).toEqual({ label: 'Saved so far', value: '£500' });
        expect(i.rows[3]).toEqual({ label: '✈️ Japan trip', value: '25%' });
        expect(i.atlasSeed).toContain('£500');
        expectTokenFree(i);
    });

    it.each([
        [1900, '75'],
        [1200, '50'],
        [500, '15'],
        [50, '2'],
    ])('varies the copy with progress (%i saved)', (current) => {
        const momentum = computeGoalsMomentum([goal({ current_amount: current })], 'GBP');
        const i = buildGoalsInsight({ momentum, currencySymbol: cs });
        expectTokenFree(i);
        expect(i.scoreMeaning).toContain(`${Math.round((current / 2000) * 100)}%`);
    });

    it('gives four distinct bands of progress copy', () => {
        const meanings = [1900, 1200, 500, 50].map((current) => buildGoalsInsight({
            momentum: computeGoalsMomentum([goal({ current_amount: current })], 'GBP'),
            currencySymbol: cs,
        }).scoreMeaning);
        expect(new Set(meanings).size).toBe(4);
    });

    it('reads grammatically with a single goal — never "across 1 goals"', () => {
        const momentum = computeGoalsMomentum([goal()], 'GBP');
        const i = buildGoalsInsight({ momentum, currencySymbol: cs });
        expect(i.scoreMeaning).toContain('1 goal');
        expect(i.scoreMeaning).not.toContain('1 goals');
        expect(i.atlasSeed).toContain('1 goal');
        expect(i.atlasSeed).not.toContain('1 goals');
        expectTokenFree(i);
    });

    it('flags a single foreign-currency goal without an "(s)" placeholder', () => {
        const momentum = computeGoalsMomentum(
            [goal(), goal({ name: 'Euro fund', currency_code: 'EUR', is_top_goal: false })],
            'GBP',
        );
        const i = buildGoalsInsight({ momentum, currencySymbol: cs });
        expect(i.footnote).toContain('different currency');
        expect(i.footnote).not.toContain('(s)');
        // The two sentences must be joined by exactly one space.
        expect(i.footnote).toContain('totals. Another');
        expectTokenFree(i);
    });

    it('pluralises the foreign-currency footnote for more than one', () => {
        const momentum = computeGoalsMomentum(
            [
                goal(),
                goal({ name: 'Euro fund', currency_code: 'EUR', is_top_goal: false }),
                goal({ name: 'Dollar fund', currency_code: 'USD', is_top_goal: false }),
            ],
            'GBP',
        );
        const i = buildGoalsInsight({ momentum, currencySymbol: cs });
        expect(i.footnote).toContain('Another 2 active goals');
        expectTokenFree(i);
    });

    it('prompts the user to create a goal when there are none', () => {
        const i = buildGoalsInsight({ momentum: null, currencySymbol: cs });
        expect(i.score).toBeNull();
        expect(i.rows).toEqual([]);
        expect(i.atlasSeed.length).toBeGreaterThan(0);
        expectTokenFree(i);
    });
});
