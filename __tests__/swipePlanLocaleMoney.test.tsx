/**
 * __tests__/swipePlanLocaleMoney.test.tsx
 *
 * Found natively on 14 Oct (session 09, nl/EUR): the swipe plan screen showed
 * "€25.99" and a daily "€27.41" in Dutch. Amounts on that screen now use the
 * plan's UI language decimal mark (nl/de/fr/es/it/tr comma; en/ar dot), and the
 * payday calendar caps its day numbers' font scaling so "10" never wraps to "1/0"
 * at the largest accessibility size.
 */
import React from 'react';
import { render } from '@testing-library/react-native';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('react-native-gesture-handler', () => {
    const builder: object = new Proxy({}, { get: () => () => builder });
    return { Gesture: { Pan: () => builder }, GestureDetector: ({ children }: { children: React.ReactNode }) => children };
});
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(() => Promise.resolve()), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('../components/onboarding/plan/ui/useReducedMotion', () => ({ __esModule: true, useReducedMotion: () => true, default: () => true }));

import { SwipePaydayScreen, SwipePlanScreen } from '../components/onboarding/plan/screens/SwipeV3Screens';
import { formatMoney } from '../components/onboarding/plan/ui/format';
import { emptyDraft } from '../lib/plan/planDraft';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';

const TODAY = '2026-10-14';
const strip = (text: string) => text.replace(/[⁦-⁩‎]/g, '');

function draftFor(languageCode: string, currencyCode: string, currencySymbol: string) {
    return {
        ...emptyDraft({ currencyCode, currencySymbol, languageCode, today: TODAY }),
        endDate: '2026-10-30',
        dateMode: 'date' as const,
        swipeStartDate: TODAY,
        swipeAnswers: { subscriptions: { yes: true, amount: 25.99 } },
    } as any;
}
const result = { kind: 'ok', daily: 27.41 } as any;

function allText(tree: ReturnType<typeof render>): string {
    return strip(JSON.stringify(tree.toJSON()));
}

afterEach(() => setActiveTranslationLanguage('en'));

describe('formatMoney with a UI language', () => {
    it.each([['nl', '€25,99'], ['de', '€25,99'], ['fr', '€25,99'], ['es', '€25,99'], ['it', '€25,99'], ['tr', '€25,99'], ['en', '€25.99'], ['ar', '€25.99']])('%s → %s', (language, expected) => {
        expect(strip(formatMoney(25.99, '€', language))).toBe(expected);
    });
    it('groups thousands with the language mark and keeps whole numbers whole', () => {
        expect(strip(formatMoney(1234.5, '€', 'nl'))).toBe('€1.234,50');
        expect(strip(formatMoney(1234.5, '£', 'en'))).toBe('£1,234.50');
        expect(strip(formatMoney(1200, '€', 'de'))).toBe('€1.200');
        expect(strip(formatMoney(-12.5, '€', 'nl'))).toBe('−€12,50');
    });
    it('is unchanged for callers that pass no language', () => {
        expect(strip(formatMoney(25.99, '£'))).toBe(strip(formatMoney(25.99, '£', undefined)));
    });
});

describe('SwipePlanScreen money', () => {
    it('shows Dutch amounts with a decimal comma', () => {
        setActiveTranslationLanguage('nl');
        const text = allText(render(<SwipePlanScreen draft={draftFor('nl', 'EUR', '€')} today={TODAY} result={result} onTune={jest.fn()} onBack={jest.fn()} onSave={jest.fn()} />));
        expect(text).toContain('€27,41');
        expect(text).toContain('€25,99');
        expect(text).not.toContain('€27.41');
        expect(text).not.toContain('€25.99');
    });
    it('keeps English amounts with a decimal point', () => {
        const text = allText(render(<SwipePlanScreen draft={draftFor('en', 'GBP', '£')} today={TODAY} result={result} onTune={jest.fn()} onBack={jest.fn()} onSave={jest.fn()} />));
        expect(text).toContain('£27.41');
        expect(text).toContain('£25.99');
    });
});

describe('SwipePaydayScreen day numbers', () => {
    it('caps font scaling so two-digit dates stay on one line', () => {
        const screen = render(<SwipePaydayScreen today={TODAY} draft={draftFor('en', 'GBP', '£')} onPick={jest.fn()} onBack={jest.fn()} onMake={jest.fn()} />);
        const ten = screen.getAllByText('20')[0];
        expect(ten.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(1);
        expect(ten.props.maxFontSizeMultiplier).toBeLessThanOrEqual(1.4);
        expect(ten.props.numberOfLines).toBe(1);
    });
    it('caps the month labels and weekday letters in the same grid (AX5 showed "no/v")', () => {
        const screen = render(<SwipePaydayScreen today={TODAY} draft={draftFor('en', 'GBP', '£')} onPick={jest.fn()} onBack={jest.fn()} onMake={jest.fn()} />);
        const month = screen.getAllByText(/^Nov/)[0];
        expect(month.props.maxFontSizeMultiplier).toBe(1.3);
        expect(month.props.numberOfLines).toBe(1);
        const weekday = screen.getAllByText('M')[0];
        expect(weekday.props.maxFontSizeMultiplier).toBe(1.3);
    });
});
