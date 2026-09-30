/**
 * __tests__/aiAuditCarousel.test.tsx
 *
 * components/AIAuditCarousel.tsx:
 *   - the score shows its four parts (points/max, a bar, a translated note);
 *   - the grade word and severity labels are translated at render;
 *   - ONE clear action per card: advice that routes somewhere concrete is the
 *     button; advice that does not is plain words, and the only button is a
 *     plainly-labelled "Ask Atlas about this" (a "Cancel Netflix" button that
 *     opened a chat would be a lie).
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

const mockDispatch = jest.fn();
jest.mock('../components/ScoreRing', () => {
    const { Text } = require('react-native');
    return { ScoreRing: ({ score }: { score: number }) => <Text testID="score-ring">{String(score)}</Text> };
});
jest.mock('../hooks/useInsightAction', () => ({ useInsightAction: () => mockDispatch }));

import AIAuditCarousel from '../components/AIAuditCarousel';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import type { AuditBreakdownRow } from '../lib/auditFacts';

const BREAKDOWN: AuditBreakdownRow[] = [
    { key: 'savings', points: 25, max: 35, note: 'You kept 10% of your income', template: 'You kept {pct}% of your income', vars: { '{pct}': '10' } },
    { key: 'budget', points: 10, max: 25, note: 'Set a budget to see this', template: 'Set a budget to see this', vars: {} },
    { key: 'runway', points: 3, max: 20, note: 'Your cash covers about 4 days', template: 'Your cash covers about {days} days', vars: { '{days}': '4' } },
    { key: 'commitments', points: 20, max: 20, note: 'Subscriptions take 5% of your income', template: 'Subscriptions take {pct}% of your income', vars: { '{pct}': '5' } },
];

const audit = (insights: any[], over: Record<string, unknown> = {}) => ({
    score: 41,
    grade: 'Fragile',
    headline: 'Keep an eye on food',
    insights,
    ...over,
});

const card = (over: Record<string, unknown> = {}) => ({
    id: 'i1', icon: 'x', title: 'Subscriptions', metric: '£40', summary: 'You pay for three streaming services.', severity: 'risk', ...over,
});

afterEach(() => {
    act(() => setActiveTranslationLanguage('en'));
    mockDispatch.mockClear();
});

describe('score parts', () => {
    it('shows each part with points/max and its note', () => {
        const { getByText, getByTestId } = render(<AIAuditCarousel audit={audit([])} breakdown={BREAKDOWN} />);
        expect(getByTestId('score-ring').props.children).toBe('41');
        expect(getByText('Fragile')).toBeTruthy();
        for (const [label, pts] of [['Savings', '25/35'], ['Budget', '10/25'], ['Cash runway', '3/20'], ['Subscriptions', '20/20']]) {
            expect(getByText(label)).toBeTruthy();
            expect(getByText(pts)).toBeTruthy();
        }
        expect(getByText('You kept 10% of your income')).toBeTruthy();
        expect(getByText('Set a budget to see this')).toBeTruthy();
        expect(getByText('Your cash covers about 4 days')).toBeTruthy();
    });

    it('the ring alone (no insights yet) still renders, and no parts without a breakdown', () => {
        const { getByTestId, queryByText } = render(<AIAuditCarousel audit={audit([])} />);
        expect(getByTestId('score-ring')).toBeTruthy();
        expect(queryByText('Cash runway')).toBeNull();
    });

    it('translates the grade, the part labels and the notes (German)', () => {
        act(() => setActiveTranslationLanguage('de'));
        const { getByText } = render(<AIAuditCarousel audit={audit([card()])} breakdown={BREAKDOWN} />);
        expect(getByText('Fragil')).toBeTruthy();
        expect(getByText('Geldreichweite')).toBeTruthy();
        expect(getByText('Du hast 10% deines Einkommens behalten')).toBeTruthy();
        expect(getByText('Dein Geld reicht für etwa 4 Tage')).toBeTruthy();
        expect(getByText('Jetzt handeln')).toBeTruthy();
    });

    it('the grade word colours by grade, not by the old 75/50 ramp', () => {
        // 41 is Fragile (amber), 30 At Risk (red), 70 Strong (green)
        for (const [score, grade] of [[41, 'Fragile'], [30, 'At Risk'], [70, 'Strong']] as const) {
            const { getByText, unmount } = render(<AIAuditCarousel audit={audit([], { score, grade })} />);
            const style = getByText(grade).props.style;
            const flat = Array.isArray(style) ? Object.assign({}, ...style.flat()) : style;
            expect(flat.color).toBe(grade === 'Strong' ? '#10B981' : grade === 'At Risk' ? '#EF4444' : '#F59E0B');
            unmount();
        }
    });
});

describe('severity labels', () => {
    it.each([['good', 'On track'], ['watch', 'Heads up'], ['risk', 'Act now']])('%s reads %s', (severity, label) => {
        const { getByText } = render(<AIAuditCarousel audit={audit([card({ severity })])} />);
        expect(getByText(label)).toBeTruthy();
    });
});

describe('one clear action per card', () => {
    it('advice that goes somewhere concrete is the one button', () => {
        const { getAllByRole, getByLabelText, queryByLabelText } = render(
            <AIAuditCarousel audit={audit([card({ action: 'Review your streaming subscriptions' })])} />,
        );
        expect(getAllByRole('button')).toHaveLength(1);
        expect(queryByLabelText('Ask Atlas about this')).toBeNull();
        fireEvent.press(getByLabelText('Review your streaming subscriptions'));
        expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'open_subscriptions' }), 'audit_insight');
    });

    it('advice with nowhere to go is plain words, and the one button says it opens Atlas', () => {
        const { getAllByRole, getByLabelText, getByText, queryByLabelText } = render(
            <AIAuditCarousel audit={audit([card({ title: 'Food', summary: 'Takeaways are the biggest leak.', action: 'Cut one takeaway this week' })])} />,
        );
        expect(getByText('Cut one takeaway this week')).toBeTruthy();
        expect(queryByLabelText('Cut one takeaway this week')).toBeNull(); // not a button
        expect(getAllByRole('button')).toHaveLength(1);
        fireEvent.press(getByLabelText('Ask Atlas about this'));
        expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'ask_atlas' }), 'audit_insight');
    });

    it('a card with no advice at all still has just the one Atlas button', () => {
        const { getAllByRole, getByLabelText } = render(<AIAuditCarousel audit={audit([card({ title: 'Food', summary: 'Takeaways.', action: null })])} />);
        expect(getAllByRole('button')).toHaveLength(1);
        expect(getByLabelText('Ask Atlas about this')).toBeTruthy();
    });

    it('"spot" in the advice does not route to auto-save', () => {
        const { getByLabelText } = render(
            <AIAuditCarousel audit={audit([card({ title: 'Food', summary: 'x', action: 'Spot the pattern in your Friday takeaways' })])} />,
        );
        fireEvent.press(getByLabelText('Ask Atlas about this'));
        expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'ask_atlas' }), 'audit_insight');
    });
});
