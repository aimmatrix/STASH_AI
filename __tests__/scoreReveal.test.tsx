/**
 * __tests__/scoreReveal.test.tsx
 *
 * Rendering coverage for the Spending Score reveal components ported from
 * "Onboarding Batch 2 · Part 1" — components/score/ScoreBlock.tsx and
 * components/score/PillarStack.tsx.
 *
 * The band arithmetic is unit-tested in onboardingV3.test.ts. What's pinned
 * here is what only shows up once rendered, and what the design would break if
 * it regressed:
 *   · the grade WORD and the ring COLOUR always come from the same band
 *   · onboarding never renders red; Money Scan does, but only below 45
 *   · a null pillar keeps its row (dimmed, empty track) instead of vanishing
 *   · redistributed weights appear only when a pillar is null
 *   · the no-score state reports progress, not absence
 */

jest.mock('lucide-react-native', () => ({}));

import React from 'react';
import { render } from '@testing-library/react-native';
import { ScoreBlock } from '../components/score/ScoreBlock';
import { PillarStack, type Pillar } from '../components/score/PillarStack';
import { SCORE_BAND_COLORS } from '../lib/scoreBands';
import { pillarsFromScore } from '../lib/scorePillars';
import { computeStatementScore } from '../lib/statementScore';
import { auditFromCategoryAverages } from '../lib/spendingAudit';

const flat = (style: any): any =>
    Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean).map(flat)) : (style ?? {});

describe('ScoreBlock — the reveal hero', () => {
    it('pairs each band with its own word (80/65/45)', () => {
        expect(render(<ScoreBlock score={84} />).getByText('Excellent')).toBeTruthy();
        expect(render(<ScoreBlock score={70} />).getByText('Solid')).toBeTruthy();
        expect(render(<ScoreBlock score={52} />).getByText('Needs attention')).toBeTruthy();
        expect(render(<ScoreBlock score={31} />).getByText('Under pressure')).toBeTruthy();
    });

    it('colours the grade word from the band, not a second scale', () => {
        const word = render(<ScoreBlock score={84} />).getByText('Excellent');
        expect(flat(word.props.style).color).toBe(SCORE_BAND_COLORS.excellent);
    });

    it('never renders red in onboarding — a new user gets amber at the bottom band', () => {
        const word = render(<ScoreBlock score={31} />).getByText('Under pressure');
        expect(flat(word.props.style).color).toBe(SCORE_BAND_COLORS.rebuild);
        expect(flat(word.props.style).color).not.toBe(SCORE_BAND_COLORS.rebuildRed);
    });

    it('renders red in Money Scan, but only below 45', () => {
        const low = render(<ScoreBlock score={31} allowRed />).getByText('Under pressure');
        expect(flat(low.props.style).color).toBe(SCORE_BAND_COLORS.rebuildRed);
        // 45 and up is colour-identical on both surfaces.
        const mid = render(<ScoreBlock score={52} allowRed />).getByText('Needs attention');
        expect(flat(mid.props.style).color).toBe(SCORE_BAND_COLORS.mixed);
    });

    it('shows the reassurance line and delta chip only when given one', () => {
        const plain = render(<ScoreBlock score={31} />);
        expect(plain.queryByText(/starting number/)).toBeNull();

        const guarded = render(
            <ScoreBlock
                score={31}
                allowRed
                reassurance="This is a starting number, not a verdict."
                deltaLabel="No change since your first scan"
            />,
        );
        expect(guarded.getByText('This is a starting number, not a verdict.')).toBeTruthy();
        expect(guarded.getByText('No change since your first scan')).toBeTruthy();
    });

    it('reports progress rather than absence when there is no score', () => {
        const { getByText, queryByText } = render(
            <ScoreBlock
                score={null}
                pillarsReady={2}
                title="One number away from your score"
            />,
        );
        expect(getByText('2 / 3')).toBeTruthy();
        expect(getByText('PILLARS READY')).toBeTruthy();
        expect(getByText('One number away from your score')).toBeTruthy();
        // No band word is invented for a score we don't have.
        expect(queryByText('Under pressure')).toBeNull();
    });
});

describe('PillarStack — the free "what went into it" layer', () => {
    const full: Pillar[] = [
        { label: 'Savings rate', detail: '22% kept · target 20%', score: 88, weightPct: 40 },
        { label: 'Spending balance', detail: 'wants 31% of spend', score: 81, weightPct: 35 },
        { label: 'Subscriptions', detail: '4 · no duplicates', score: 84, weightPct: 25 },
    ];

    it('renders every pillar with its detail', () => {
        const { getByText } = render(<PillarStack pillars={full} showFreeBadge />);
        expect(getByText('WHAT WENT INTO IT')).toBeTruthy();
        expect(getByText('FREE')).toBeTruthy();
        expect(getByText('22% kept · target 20%')).toBeTruthy();
        expect(getByText('4 · no duplicates')).toBeTruthy();
    });

    it('hides the FREE badge where everything is already paid for', () => {
        expect(render(<PillarStack pillars={full} />).queryByText('FREE')).toBeNull();
    });

    it('keeps a null pillar visible and dimmed instead of dropping the row', () => {
        const withNull: Pillar[] = [
            { label: 'Savings rate', detail: 'needs income', score: null, weightPct: 0 },
            ...full.slice(1),
        ];
        const { getByText } = render(<PillarStack pillars={withNull} />);
        // The missing input stays on screen — the score stays explainable.
        expect(getByText('needs income')).toBeTruthy();
    });

    it('shows redistributed weights only when a pillar is null', () => {
        expect(render(<PillarStack pillars={full} />).queryByText(/weight/)).toBeNull();

        const withNull: Pillar[] = [
            { label: 'Savings rate', detail: 'needs income', score: null, weightPct: 0 },
            { label: 'Spending balance', detail: 'wants 38% of spend', score: 71, weightPct: 58 },
            { label: 'Subscriptions', detail: '7 · 2 duplicates', score: 58, weightPct: 42 },
        ];
        const { getByText } = render(<PillarStack pillars={withNull} />);
        expect(getByText('wants 38% of spend · weight 58%')).toBeTruthy();
    });
});

describe('pillarsFromScore — one mapping for both surfaces', () => {
    const score = computeStatementScore({
        audit: auditFromCategoryAverages(
            [
                { category: 'Housing', monthly_average: 1000 },
                { category: 'Food', monthly_average: 400 },
                { category: 'Entertainment', monthly_average: 300 },
                { category: 'Savings', monthly_average: 240 },
            ],
            { income: 3000 },
        ),
        subscriptionsMonthly: 131,
        subscriptionCount: 7,
        duplicateGroupCount: 2,
        currencySymbol: '£',
    });

    it('builds the three rows the design names, in order', () => {
        const rows = pillarsFromScore(score);
        expect(rows.map((r) => r.label)).toEqual([
            'Savings rate',
            'Spending balance',
            'Subscriptions',
        ]);
    });

    it('carries the real figures, not placeholders', () => {
        const rows = pillarsFromScore(score);
        expect(rows[0].detail).toMatch(/target 20%$/);
        expect(rows[1].detail).toMatch(/^wants \d+% of spend$/);
        expect(rows[2].detail).toBe('7 · 2 duplicates');
    });

    it('falls back to "needs income" — and a null pillar — when income is unknown', () => {
        const noIncome = computeStatementScore({
            audit: auditFromCategoryAverages(
                [{ category: 'Food', monthly_average: 400 }],
                { income: 0 },
            ),
            subscriptionsMonthly: 48,
            subscriptionCount: 4,
            duplicateGroupCount: 0,
            currencySymbol: '£',
        });
        const rows = pillarsFromScore(noIncome);
        expect(rows[0].score).toBeNull();
        expect(rows[0].detail).toBe('needs income');
        expect(rows[2].detail).toBe('4 · no duplicates');
        // The other two absorb the savings weight.
        expect(rows.reduce((sum, r) => sum + (r.weightPct ?? 0), 0)).toBe(100);
    });
});
