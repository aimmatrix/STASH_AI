/**
 * __tests__/scoreReveal.test.tsx
 *
 * Rendering coverage for the Spending Score reveal — components/score/
 * ScoreBlock.tsx, PillarStack.tsx and BreakdownLocked.tsx, as ported from
 * "Spending Score - Part 1 Locked".
 *
 * The band arithmetic is unit-tested in onboardingV3.test.ts. What's pinned
 * here is what only shows up once rendered, and what the design would break if
 * it regressed:
 *   · the grade WORD comes from the band, but its COLOUR does not — onboarding
 *     is one emerald in every band, and only Money Scan opts into the ramp
 *   · a null pillar becomes a dashed slot with a way forward, never a dead row
 *   · pillar weights are always visible (the redistribution has to be legible)
 *   · the locked breakdown veils rows without ever rendering their text
 *   · exactly one row is given away, and which one depends on the band
 */

// lucide exports one component per icon; a Proxy keeps every named import valid
// without listing them (and without loading the real SVG module under jest).
jest.mock('lucide-react-native', () =>
    new Proxy({}, { get: () => () => null }),
);
// expo-linear-gradient pulls in expo-modules-core's native proxy, which throws
// on load under jest. The fade is a visual, so a plain View stands in for it.
jest.mock('expo-linear-gradient', () => {
    const { View } = jest.requireActual('react-native');
    return { LinearGradient: View };
});
// ProBadge reaches ProStatusContext → RevenueCat, which cannot load under jest.
jest.mock('../components/ProBadge', () => ({ ProBadge: () => null }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ viewerIsPro: false, proStatusLoading: false, openPaywall: jest.fn() }) }));
jest.mock('../lib/analytics', () => ({ Analytics: { proGateViewed: jest.fn() } }));

import React from 'react';
import { render } from '@testing-library/react-native';
import { ScoreBlock } from '../components/score/ScoreBlock';
import { PillarStack, type Pillar } from '../components/score/PillarStack';
import { BreakdownLocked } from '../components/score/BreakdownLocked';
import { SCORE_BAND_COLORS } from '../lib/scoreBands';
import { pillarsFromScore, pillarsFromScoreV2 } from '../lib/scorePillars';
import { buildScoreV2View, parseScoreV2 } from '../lib/scoreV2';
import { buildScoreBreakdown, confidenceLine, isProvisionalScan } from '../lib/scoreBreakdown';
import { computeStatementScore } from '../lib/statementScore';
import { observedSpendingFromAnalysis, statementScoreFromAnalysis } from '../lib/statementAnalysis';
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

    it('runs green → amber → red as the score falls', () => {
        const wordColor = (score: number, word: string) =>
            flat(render(<ScoreBlock score={score} colorMode="band" allowRed />).getByText(word).props.style).color;

        expect(wordColor(84, 'Excellent')).toBe(SCORE_BAND_COLORS.excellent);
        expect(wordColor(70, 'Solid')).toBe(SCORE_BAND_COLORS.solid);
        expect(wordColor(52, 'Needs attention')).toBe(SCORE_BAND_COLORS.mixed);
        expect(wordColor(31, 'Under pressure')).toBe(SCORE_BAND_COLORS.rebuildRed);
    });

    it('holds red to the bottom band — 45 is still amber', () => {
        const at45 = render(<ScoreBlock score={45} colorMode="band" allowRed />).getByText('Needs attention');
        expect(flat(at45.props.style).color).toBe(SCORE_BAND_COLORS.mixed);
        const at44 = render(<ScoreBlock score={44} colorMode="band" allowRed />).getByText('Under pressure');
        expect(flat(at44.props.style).color).toBe(SCORE_BAND_COLORS.rebuildRed);
    });

    it('softens to amber where a surface opts out of red', () => {
        const low = render(<ScoreBlock score={31} colorMode="band" />).getByText('Under pressure');
        expect(flat(low.props.style).color).toBe(SCORE_BAND_COLORS.rebuild);
    });

    it('still supports the mono variant the design specified', () => {
        const high = render(<ScoreBlock score={84} />).getByText('Excellent');
        const low = render(<ScoreBlock score={31} />).getByText('Under pressure');
        expect(flat(high.props.style).color).toBe(flat(low.props.style).color);
    });

    it('shows the reassurance line, confidence chip and delta chip only when given one', () => {
        const plain = render(<ScoreBlock score={31} />);
        expect(plain.queryByText(/starting line/)).toBeNull();
        expect(plain.queryByText(/Based on/)).toBeNull();

        const guarded = render(
            <ScoreBlock
                score={31}
                colorMode="band"
                allowRed
                reassurance="A starting line, not a verdict."
                confidence="Based on 2 months · 486 transactions"
                deltaLabel="No change since your first scan"
            />,
        );
        expect(guarded.getByText('A starting line, not a verdict.')).toBeTruthy();
        expect(guarded.getByText('Based on 2 months · 486 transactions')).toBeTruthy();
        expect(guarded.getByText('No change since your first scan')).toBeTruthy();
    });

    it('qualifies a thin-data score rather than hiding it', () => {
        const view = render(<ScoreBlock score={90} variant="provisional" gradeWord="Provisional" />);
        // The number we computed is still on screen — qualified by the pill
        // and the words around it, never prefixed (the "~" went on
        // 2026-09-01: the numeral itself reads clean).
        expect(view.getByText('Provisional')).toBeTruthy();
        expect(JSON.stringify(view.toJSON())).not.toContain('~');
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

    it('always shows the weights — the redistribution has to be legible', () => {
        const { getByText } = render(<PillarStack pillars={full} />);
        expect(getByText('40%')).toBeTruthy();
        expect(getByText('35%')).toBeTruthy();
        expect(getByText('25%')).toBeTruthy();
    });

    it('turns a null pillar into a dashed slot with a way forward', () => {
        const withNull: Pillar[] = [
            { label: 'Savings rate', detail: 'needs income', score: null, weightPct: 0 },
            { label: 'Spending balance', detail: 'wants 38% of spend', score: 71, weightPct: 58 },
            { label: 'Subscriptions', detail: '7 · 2 duplicates', score: 58, weightPct: 42 },
        ];
        const { getByText } = render(
            <PillarStack
                pillars={withNull}
                nullNote="No regular income in this statement."
                nullCtaLabel="Add your monthly income"
                onNullCtaPress={() => undefined}
            />,
        );
        expect(getByText('no income found')).toBeTruthy();
        expect(getByText('Add your monthly income')).toBeTruthy();
        // And the two survivors show where the missing weight went.
        expect(getByText('58%')).toBeTruthy();
        expect(getByText('42%')).toBeTruthy();
    });
});

describe('BreakdownLocked — the veil', () => {
    const groups = [
        { key: 'well' as const, label: 'Doing well', rows: ['You keep 22% of your income — genuinely strong.'] },
        { key: 'watch' as const, label: 'Watch out', rows: ["You're spending everything that comes in — there's no buffer yet."] },
        { key: 'steps' as const, label: 'Next steps', rows: ['Cancel the duplicate subscriptions below — instant monthly saving.'] },
    ];

    const renderLocked = () =>
        render(
            <BreakdownLocked
                freeLabel="Your first insight"
                freeText="7 subscriptions cost £131/mo — 14% of your income."
                freeFootnote="Counted from your statement, not estimated."
                boundaryCaption="3 more insights, in these three groups"
                groups={groups}
                hook="Pro names them and shows what cancelling saves."
                ctaLabel="Unlock 3 insights"
                ctaPrice="£3.99/mo"
                onUnlock={() => undefined}
            />,
        );

    it('never renders a withheld row as text', () => {
        const { queryByText } = renderLocked();
        for (const group of groups) {
            for (const row of group.rows) expect(queryByText(row)).toBeNull();
        }
    });

    it('gives away one row in full, and keeps the group headers legible', () => {
        const { getByText } = renderLocked();
        expect(getByText('7 subscriptions cost £131/mo — 14% of your income.')).toBeTruthy();
        // Telling someone WHAT is hidden sells better than hiding that too.
        expect(getByText('Doing well')).toBeTruthy();
        expect(getByText('Watch out')).toBeTruthy();
        expect(getByText('Next steps')).toBeTruthy();
        expect(getByText('Unlock 3 insights')).toBeTruthy();
    });
});

describe('buildScoreBreakdown — grouping and the give-away', () => {
    const scoreFor = (income: number, savings: number) =>
        computeStatementScore({
            audit: auditFromCategoryAverages(
                [
                    { category: 'Housing', monthly_average: 1000 },
                    { category: 'Food', monthly_average: 400 },
                    { category: 'Entertainment', monthly_average: 300 },
                    { category: 'Savings', monthly_average: savings },
                ],
                { income },
            ),
            subscriptionsMonthly: 131,
            subscriptionCount: 7,
            duplicateGroupCount: 2,
            currencySymbol: '£',
        });

    it('keeps the three groups instead of flattening them', () => {
        const view = buildScoreBreakdown(scoreFor(3000, 600));
        expect(view.allGroups.map((g) => g.key)).toEqual(['well', 'watch', 'steps']);
        expect(view.total).toBeGreaterThan(0);
    });

    it('gives away an actionable next step', () => {
        const view = buildScoreBreakdown(scoreFor(3000, 600));
        expect(view.free?.label).toBe('Your next step');
        expect(view.free?.text).toMatch(/duplicate/i);
        // The free row is no longer among the locked ones, and counts stay honest.
        const locked = view.lockedGroups.flatMap((g) => g.rows);
        expect(locked).not.toContain(view.free?.text);
        expect(view.lockedCount).toBe(view.total - 1);
    });

    it('keeps a practical action free at the bottom band', () => {
        // Built directly: this is a rule about the BAND, not about the scoring
        // arithmetic that happens to produce it.
        const low = {
            ...scoreFor(3000, 600),
            band: 'rebuild' as const,
            doingWell: [{ text: 'Transport is well inside a healthy range at £90/mo.' }],
            watchOut: [{ text: '2 duplicate subscriptions detected.' }],
        };
        const view = buildScoreBreakdown(low);
        // The action remains available regardless of score band.
        expect(view.free?.kind).toBe('well');
        expect(view.free?.text).toBe(low.steps[0]);
    });
});

describe('a score is never computed from nothing', () => {
    // The exact payload that came back live on 2026-07-26: bucket totals
    // against a £2,200 income, every category zero, no observed_spending.
    const zeroedCategories = {
        subscriptions: [{ name: 'Streaming Subs', amount: 89.99, frequency: 'monthly' }],
        suggested_budget: {
            needs: { total: 1100, categories: { Housing: 0, Bills: 0, Food: 0, Transport: 0 } },
            wants: { total: 660, categories: { Food: 0, Entertainment: 0, Shopping: 0 } },
            savings: { total: 440, categories: { Savings: 0 } },
        },
        monthly_income_estimate: 2200,
        monthly_spend_estimate: 2199.96,
    };

    it('refuses to score a statement whose every category is zero', () => {
        // Scoring this produced a confident 98 with "100% kept · wants 0% of
        // spend" — a perfect-looking score built from an empty object.
        expect(observedSpendingFromAnalysis(zeroedCategories as any, 'GBP')).toEqual([]);
        expect(
            statementScoreFromAnalysis(zeroedCategories as any, { income: 2200, currencySymbol: '£', currencyCode: 'GBP' }),
        ).toBeNull();
    });

    it('scores it once the server repairs the split', () => {
        const repaired = {
            ...zeroedCategories,
            observed_spending: [
                { category: 'Housing', monthly_average: 950 },
                { category: 'Food', monthly_average: 412.3 },
                { category: 'Entertainment', monthly_average: 300 },
            ],
        };
        const score = statementScoreFromAnalysis(repaired as any, {
            income: 2200, currencySymbol: '£', currencyCode: 'GBP',
        });
        expect(score).not.toBeNull();
        // And it is no longer the flattering "kept everything" reading.
        expect(score!.pillars.savings.keptPct).toBeLessThan(100);
    });
});

describe('confidence — say how much we actually read', () => {
    it('drops every clause it cannot prove', () => {
        expect(confidenceLine({ monthsCovered: 2, transactionCount: 486 }))
            .toBe('Based on 2 months · 486 transactions');
        expect(confidenceLine({ monthsCovered: 1 })).toBe('Based on 1 month');
        expect(confidenceLine({})).toBeNull();
    });

    it('only calls a scan provisional on evidence, never on ignorance', () => {
        expect(isProvisionalScan({ transactionCount: 41 })).toBe(true);
        expect(isProvisionalScan({ transactionCount: 486 })).toBe(false);
        // An unknown count is not evidence of thinness.
        expect(isProvisionalScan({})).toBe(false);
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
        // Income is known in this fixture, so the wants share is measured
        // against income and the label must say so ("of spend" is the
        // no-income denominator — see the fallback test below).
        expect(rows[1].detail).toMatch(/^wants \d+% of income$/);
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

describe('PillarStack — score v2 rows', () => {
    const v2 = buildScoreV2View(
        parseScoreV2({
            version: 'stash-score-v2',
            eligible: true,
            daysCovered: 31,
            score: 44,
            band: 'rebuild',
            pillars: [
                { key: 'means', points: 10, max: 35, evidence: [{ kind: 'kept_of_income', amount: 312, amount2: 1980, pct: 16 }] },
                { key: 'risk', points: 0, max: 20, evidence: [{ kind: 'gambling_spend', amount: 420, merchant: 'bet365', pct: 18 }] },
            ],
            caps: [{ kind: 'gambling', cap: 44, evidence: { kind: 'gambling_spend', amount: 420, merchant: 'bet365', pct: 18 } }],
        })!,
        '£',
    );

    it('renders points / max, the evidence under each bar, and the caps first', () => {
        const { getByText, queryAllByText, toJSON } = render(
            <PillarStack
                pillars={pillarsFromScoreV2(v2)}
                colorMode="band"
                capsTitle={v2.capsTitle}
                capLines={v2.capLines}
            />,
        );
        expect(getByText('Living within your means')).toBeTruthy();
        expect(getByText(/10\/35/)).toBeTruthy();
        expect(getByText(/0\/20/)).toBeTruthy();
        expect(getByText(/Kept .*312.* of .*1,980.* coming in \(16%\) · target 20%/)).toBeTruthy();
        // The cap sentence appears once (in the caps block), not again under Risky money.
        expect(queryAllByText(/on gambling/)).toHaveLength(1);
        const tree = JSON.stringify(toJSON());
        expect(tree.indexOf(`Why it can't go higher`)).toBeGreaterThan(-1);
        expect(tree.indexOf(`Why it can't go higher`)).toBeLessThan(tree.indexOf('Living within your means'));
    });

    it('leaves v1 rows alone: no caps block and no evidence lines when none are passed', () => {
        const { queryByText } = render(
            <PillarStack pillars={[{ label: 'Savings rate', detail: '8% kept · target 20%', score: 40, weightPct: 40 }]} />,
        );
        expect(queryByText(`Why it can't go higher`)).toBeNull();
        expect(queryByText('Savings rate')).toBeTruthy();
    });
});
