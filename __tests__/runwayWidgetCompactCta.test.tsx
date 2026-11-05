/**
 * RunwayWidget on the Home dashboard (compact): the empty-state CTA and the
 * error Retry are outlined secondary buttons, so the dashboard's "Add expense"
 * stays the one primary action. Outside compact they stay the green primary
 * button they always were.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';
import RunwayWidget from '../components/RunwayWidget';

const mockFetchActiveRunway = jest.fn();

jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
    impactAsync: jest.fn(() => Promise.resolve()),
    ImpactFeedbackStyle: { Light: 'light' },
}));
jest.mock('expo-router', () => ({
    useRouter: () => ({ push: jest.fn() }),
    useFocusEffect: (cb: () => void) => {
        const ReactLocal = require('react');
        ReactLocal.useEffect(() => cb(), [cb]);
    },
}));
jest.mock('../lib/runwayStore', () => ({
    fetchActiveRunway: (...args: unknown[]) => mockFetchActiveRunway(...args),
    addRunwayTopup: jest.fn(),
    closeRunway: jest.fn(),
    createRunway: jest.fn(),
    getDeclinedTopupIds: jest.fn(),
    markTopupDeclined: jest.fn(),
    resolveExpiredRunway: jest.fn(),
    fetchUnseenEndedRunway: jest.fn(() => Promise.resolve(null)),
    markFinaleSeen: jest.fn(),
    recordEndedOutcome: jest.fn(),
    updateRunwayEndDate: jest.fn(),
}));
jest.mock('../lib/billScheduleStore', () => ({ fetchBillSchedule: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn() } }));
jest.mock('../lib/withDeadline', () => ({ withDeadline: (p: Promise<unknown>) => p }));
jest.mock('../lib/analytics', () => ({
    Analytics: {
        runwayWidgetViewed: jest.fn(),
        runwayCreated: jest.fn(),
        runwayCompleted: jest.fn(),
        runwayTopup: jest.fn(),
        runwayAbandoned: jest.fn(),
    },
}));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
jest.mock('../context/CurrencyContext', () => ({
    useCurrency: () => ({ currencyCode: 'GBP', conversionVersion: 0 }),
}));
jest.mock('../context/LanguageContext', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('../hooks/useIncomeMode', () => ({ useIncomeMode: () => ({ incomeMode: 'student' }) }));
jest.mock('../components/RunwaySetupSheet', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/RunwayFinaleModal', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/Pressable', () => ({
    Pressable: jest.requireActual('react-native').Pressable,
}));
jest.mock('../components/Text', () => ({
    Text: jest.requireActual('react-native').Text,
}));


const OUTLINE = { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#374151' };

let warnSpy: jest.SpyInstance;
beforeEach(() => {
    mockFetchActiveRunway.mockReset();
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => { });
});
afterEach(() => warnSpy.mockRestore());

const styleOf = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;

describe('RunwayWidget buttons', () => {
    it.each([
        ['empty-state CTA', 'runway-empty-cta', () => mockFetchActiveRunway.mockResolvedValue(null)],
        ['error Retry', 'runway-error-retry', () => mockFetchActiveRunway.mockRejectedValue(new Error('offline'))],
    ])('the %s is an outlined secondary button when compact', async (_label, testID, arrange) => {
        arrange();
        const { findByTestId, getByText } = render(<RunwayWidget userId="u1" compact />);
        const button = await findByTestId(testID);
        expect(styleOf(button)).toEqual(expect.objectContaining(OUTLINE));
        const label = getByText(testID === 'runway-empty-cta' ? 'runway_empty_cta' : 'runway_error_retry');
        expect(styleOf(label)).toEqual(expect.objectContaining({ color: '#D1D5DB' }));
    });

    it.each([
        ['empty-state CTA', 'runway-empty-cta', () => mockFetchActiveRunway.mockResolvedValue(null)],
        ['error Retry', 'runway-error-retry', () => mockFetchActiveRunway.mockRejectedValue(new Error('offline'))],
    ])('the %s stays the filled primary button outside compact', async (_label, testID, arrange) => {
        arrange();
        const { findByTestId } = render(<RunwayWidget userId="u1" />);
        const button = await findByTestId(testID);
        expect(styleOf(button).backgroundColor).not.toBe('transparent');
        expect(styleOf(button).borderWidth).toBeUndefined();
    });
});
