/**
 * One financial-health score, one vocabulary (2026-07-24).
 *
 * The Strategic Audit used to render its own Gemini-generated 0–100 score with
 * an Excellent…At Risk ladder, while the Money Profile screen rendered
 * `money_form_score` banded Peak…Reset. Same user, same day, up to 40 points
 * apart — and the AI one re-rolled between generations without the user's money
 * moving.
 *
 * The audit now renders Money Form. These tests pin that: the band vocabulary
 * is shared, and the model's rival score can never reach the screen again.
 */
import React from 'react';
import { render } from '@testing-library/react-native';

jest.mock('../components/ScoreRing', () => {
    const { Text } = require('react-native');
    return {
        ScoreRing: ({ score }: { score: number | null }) => <Text>{`ring:${score ?? 'none'}`}</Text>,
        defaultScoreColor: () => '#10B981',
    };
});
jest.mock('../hooks/useInsightAction', () => ({ useInsightAction: () => () => {} }));

import AIAuditCarousel from '../components/AIAuditCarousel';
import { MONEY_FORM_BAND_META, moneyFormBand } from '../lib/financialHealth';
import type { AIAudit } from '../lib/gemini_v2';

/** An audit whose own score/grade are wildly out of step with Money Form. */
const RIVAL_AUDIT: AIAudit = {
    score: 82,
    grade: 'Strong',
    headline: 'Subscriptions are eating your margin.',
    insights: [{
        id: 'insight_1',
        icon: '💸',
        title: 'Subs bloat',
        metric: '£64',
        summary: 'Four overlapping subscriptions.',
        action: 'Cancel two',
        severity: 'risk',
    }],
};

describe('financial health score', () => {
    it('renders the Money Form score, not the AI audit score', () => {
        const { queryByText } = render(
            <AIAuditCarousel audit={RIVAL_AUDIT} healthScore={41} healthReady />,
        );

        expect(queryByText('ring:41')).not.toBeNull();
        expect(queryByText('ring:82')).toBeNull();
    });

    it('uses the shared band vocabulary, not the old Excellent…At Risk ladder', () => {
        const { queryByText } = render(
            <AIAuditCarousel audit={RIVAL_AUDIT} healthScore={41} healthReady />,
        );

        // 41 → 'strained' in the shared ladder; the AI called the same user 'Strong'.
        expect(moneyFormBand(41)).toBe('strained');
        expect(queryByText(MONEY_FORM_BAND_META.strained.label)).not.toBeNull();
        expect(queryByText('Strong')).toBeNull();
    });

    it('keeps the AI headline — the model writes language, not arithmetic', () => {
        const { queryByText } = render(
            <AIAuditCarousel audit={RIVAL_AUDIT} healthScore={41} healthReady />,
        );

        expect(queryByText('Subscriptions are eating your margin.')).not.toBeNull();
    });

    it('shows the learning state instead of inventing a number', () => {
        const { queryByText } = render(
            <AIAuditCarousel audit={RIVAL_AUDIT} healthScore={null} healthReady />,
        );

        expect(queryByText('ring:none')).not.toBeNull();
        expect(queryByText(MONEY_FORM_BAND_META.learning.label)).not.toBeNull();
    });

    it('draws no hero at all until the personality read settles', () => {
        const { queryByText } = render(
            <AIAuditCarousel audit={RIVAL_AUDIT} healthScore={41} healthReady={false} />,
        );

        expect(queryByText('ring:41')).toBeNull();
        // The insight deck still renders — only the score hero waits.
        expect(queryByText('Subs bloat')).not.toBeNull();
    });

    it('bands agree with the Money Profile screen across the whole range', () => {
        expect(moneyFormBand(90)).toBe('peak');
        expect(moneyFormBand(75)).toBe('solid');
        expect(moneyFormBand(55)).toBe('building');
        expect(moneyFormBand(35)).toBe('strained');
        expect(moneyFormBand(10)).toBe('reset');
        expect(moneyFormBand(null)).toBe('learning');
    });
});
