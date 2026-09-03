/**
 * CoachStylePrompt — the one-time "Set your accountability" card for accounts
 * that onboarded before the coaching-style step. Renders nothing while hidden,
 * offers exactly the three levels, reports the tapped level, and locks the
 * buttons while a choice is being written.
 */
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
    COACH_INTENSITY_ONBOARDING_OPTION,
    COACH_PROMPT_FOOTNOTE,
    COACH_PROMPT_TITLE,
} from '../lib/coachIntensity';

describe('CoachStylePrompt', () => {
    it('renders nothing while hidden', () => {
        const { queryByText } = render(
            <CoachStylePrompt visible={false} saving={null} onChoose={jest.fn()} onDismiss={jest.fn()} />,
        );
        expect(queryByText(COACH_PROMPT_TITLE)).toBeNull();
    });

    it('shows the three levels, the settings footnote, and reports the tapped level', () => {
        const onChoose = jest.fn();
        const onDismiss = jest.fn();
        const { getByText } = render(
            <CoachStylePrompt visible saving={null} onChoose={onChoose} onDismiss={onDismiss} />,
        );
        expect(getByText(COACH_PROMPT_TITLE)).toBeTruthy();
        expect(getByText(COACH_PROMPT_FOOTNOTE)).toBeTruthy();
        for (const level of ['gentle', 'balanced', 'direct'] as const) {
            expect(getByText(COACH_INTENSITY_ONBOARDING_OPTION[level])).toBeTruthy();
        }
        fireEvent.press(getByText(COACH_INTENSITY_ONBOARDING_OPTION.direct));
        expect(onChoose).toHaveBeenCalledWith('direct');
        fireEvent.press(getByText('Not now'));
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it('locks every option while a choice is saving', () => {
        const onChoose = jest.fn();
        const { getByText } = render(
            <CoachStylePrompt visible saving="gentle" onChoose={onChoose} onDismiss={jest.fn()} />,
        );
        fireEvent.press(getByText(COACH_INTENSITY_ONBOARDING_OPTION.direct));
        fireEvent.press(getByText(COACH_INTENSITY_ONBOARDING_OPTION.gentle));
        expect(onChoose).not.toHaveBeenCalled();
    });
});
