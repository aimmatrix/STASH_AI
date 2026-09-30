/**
 * CoachStylePrompt — "How should Solon talk to you?", the one picker for
 * Solon's style (Gentle / Balanced / Roast me). Renders nothing while hidden,
 * shows exactly three radio rows with the current value checked, reports the
 * tapped level, locks every row while a choice is being written, and offers
 * "Not now" only in the one-time dashboard prompt (never in the Profile picker).
 * A legacy stored 'direct' (old builds) ticks no row, and every tap reports
 * its own choice.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../components/ScreenOverlay', () => ({
    ScreenOverlay: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
        visible ? <>{children}</> : null,
}));

import { CoachStylePrompt } from '../components/CoachStylePrompt';
import {
    COACH_INTENSITY_LABEL,
    COACH_INTENSITY_META,
    COACH_INTENSITY_ORDER,
    COACH_PROMPT_BODY,
    COACH_PROMPT_FOOTNOTE,
    COACH_PROMPT_TITLE,
    type CoachIntensityChoice,
} from '../lib/coachIntensity';

type Props = React.ComponentProps<typeof CoachStylePrompt>;

function renderCard(overrides: Partial<Props> = {}) {
    const props: Props = {
        visible: true,
        value: 'balanced',
        saving: null,
        onChoose: jest.fn(),
        onDismiss: jest.fn(),
        mode: 'prompt',
        ...overrides,
    };
    return { props, ...render(<CoachStylePrompt {...props} />) };
}

describe('CoachStylePrompt', () => {
    it('renders nothing while hidden', () => {
        const { queryByText } = renderCard({ visible: false });
        expect(queryByText(COACH_PROMPT_TITLE)).toBeNull();
    });

    it('shows the title, body, footnote, and three rows with emoji, name and one line', () => {
        const { getByText } = renderCard();
        expect(getByText(COACH_PROMPT_TITLE)).toBeTruthy();
        expect(getByText(COACH_PROMPT_BODY)).toBeTruthy();
        expect(getByText(COACH_PROMPT_FOOTNOTE)).toBeTruthy();
        expect(COACH_INTENSITY_ORDER).toHaveLength(3);
        for (const level of COACH_INTENSITY_ORDER) {
            expect(getByText(COACH_INTENSITY_META[level].emoji)).toBeTruthy();
            expect(getByText(COACH_INTENSITY_META[level].name)).toBeTruthy();
            expect(getByText(COACH_INTENSITY_META[level].line)).toBeTruthy();
        }
    });

    it('offers Gentle, Balanced and Roast me (stored gentle / balanced / roast), never "Direct"', () => {
        const { getByText, queryByText, getByTestId } = renderCard();
        expect(COACH_INTENSITY_ORDER).toEqual(['gentle', 'balanced', 'roast']);
        expect(COACH_INTENSITY_LABEL.roast).toBe('Roast me');
        expect(getByText('Roast me')).toBeTruthy();
        expect(getByTestId('coach-style-row-roast')).toBeTruthy();
        expect(queryByText('Direct')).toBeNull();
        expect(queryByText(COACH_INTENSITY_META.roast.emoji)).toBeTruthy();
        // Not "Only Solon roasts": Atlas has its own, separate Roast Me feature.
        expect(COACH_PROMPT_FOOTNOTE).toBe("Only Solon insults you. Change it any time in Profile or in Solon's chat.");
        expect(COACH_PROMPT_FOOTNOTE).not.toContain('Atlas');
    });

    it.each(COACH_INTENSITY_ORDER)('checks only the current value (%s)', (current: CoachIntensityChoice) => {
        const { getByTestId } = renderCard({ value: current });
        for (const level of COACH_INTENSITY_ORDER) {
            expect(getByTestId(`coach-style-row-${level}`).props.accessibilityRole).toBe('radio');
            expect(getByTestId(`coach-style-row-${level}`).props.accessibilityState)
                .toMatchObject({ selected: level === current });
        }
    });

    it("a legacy stored 'direct' ticks no row: it is none of the three choices", () => {
        const { getByTestId } = renderCard({ value: 'direct' });
        for (const level of COACH_INTENSITY_ORDER) {
            expect(getByTestId(`coach-style-row-${level}`).props.accessibilityState)
                .toMatchObject({ selected: false });
        }
    });

    it("with a legacy stored 'direct', a tap on Balanced reports 'balanced' (not a no-op) and Roast me reports 'roast'", () => {
        const { props, getByTestId } = renderCard({ value: 'direct' });
        fireEvent.press(getByTestId('coach-style-row-balanced'));
        expect(props.onChoose).toHaveBeenLastCalledWith('balanced');
        fireEvent.press(getByTestId('coach-style-row-roast'));
        expect(props.onChoose).toHaveBeenLastCalledWith('roast');
        expect(props.onChoose).not.toHaveBeenCalledWith('direct');
    });

    it("ticks Roast me only for a stored 'roast'", () => {
        const { getByTestId } = renderCard({ value: 'roast' });
        expect(getByTestId('coach-style-row-roast').props.accessibilityState).toMatchObject({ selected: true });
        expect(getByTestId('coach-style-row-balanced').props.accessibilityState).toMatchObject({ selected: false });
    });

    it.each(COACH_INTENSITY_ORDER)('tapping the %s row reports exactly that level', (level: CoachIntensityChoice) => {
        const { props, getByTestId } = renderCard();
        fireEvent.press(getByTestId(`coach-style-row-${level}`));
        expect(props.onChoose).toHaveBeenCalledTimes(1);
        expect(props.onChoose).toHaveBeenCalledWith(level);
    });

    it('locks every row and "Not now" while a choice is saving', () => {
        const { props, getByTestId, getByText } = renderCard({ saving: 'gentle', value: 'gentle' });
        for (const level of COACH_INTENSITY_ORDER) {
            fireEvent.press(getByTestId(`coach-style-row-${level}`));
            expect(getByTestId(`coach-style-row-${level}`).props.accessibilityState)
                .toMatchObject({ disabled: true, busy: level === 'gentle' });
        }
        fireEvent.press(getByText('Not now'));
        expect(props.onChoose).not.toHaveBeenCalled();
        expect(props.onDismiss).not.toHaveBeenCalled();
    });

    describe('prompt mode (dashboard)', () => {
        it('offers "Not now" and a close X that both dismiss', () => {
            const { props, getByText, getByTestId } = renderCard({ mode: 'prompt' });
            fireEvent.press(getByText('Not now'));
            expect(props.onDismiss).toHaveBeenCalledTimes(1);
            fireEvent.press(getByTestId('coach-style-close'));
            expect(props.onDismiss).toHaveBeenCalledTimes(2);
        });
    });

    describe('picker mode (Profile)', () => {
        it('has the close X only: no "Not now"', () => {
            const { props, queryByText, getByTestId } = renderCard({ mode: 'picker' });
            expect(queryByText('Not now')).toBeNull();
            fireEvent.press(getByTestId('coach-style-close'));
            expect(props.onDismiss).toHaveBeenCalledTimes(1);
        });
    });

    it('is a tree overlay, scrollable, with no TextInput and no flex:1 content container', () => {
        // Source guards for the bug classes the codebase has hit before: a
        // transparent native Modal (dashboard freeze), `flex: 1` on a
        // ScrollView contentContainer (kills scrolling), and a TextInput under
        // an ancestor shadow toggle (drops the iOS keyboard).
        const src = readFileSync(join(__dirname, '..', 'components', 'CoachStylePrompt.tsx'), 'utf8');
        expect(src).not.toMatch(/<Modal\b/);
        expect(src).toMatch(/<ScrollView\b/);
        expect(src).not.toMatch(/<TextInput\b/);
        expect(src).not.toMatch(/shadow(Opacity|Color|Radius|Offset)/);
        const content = src.match(/scrollContent: \{[^}]*\}/)?.[0] ?? '';
        expect(content).not.toMatch(/flex: 1/);
    });
});
