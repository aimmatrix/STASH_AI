/**
 * The statement score breakdown is Pro. BreakdownUnlocked gates itself so
 * every caller (onboarding, bank import) is covered: a RESOLVED non-Pro viewer
 * gets the locked card with one free row and a paywall CTA; loading, Pro and
 * promo viewers see the full breakdown exactly as before.
 */
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

const mockOpenPaywall = jest.fn();
const mockProGateViewed = jest.fn();
let mockPro: { viewerIsPro: boolean; proStatusLoading: boolean } = { viewerIsPro: false, proStatusLoading: false };

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: jest.requireActual('react-native').View }));
jest.mock('../components/ProBadge', () => ({ ProBadge: () => null }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../lib/i18n/translationStore', () => ({
    ...jest.requireActual('../lib/i18n/translationStore'),
    translateUiString: (s: string) => s,
}));
jest.mock('../lib/analytics', () => ({ Analytics: { proGateViewed: (p: unknown) => mockProGateViewed(p) } }));
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ ...mockPro, openPaywall: mockOpenPaywall }),
}));

import { BreakdownUnlocked, type BreakdownGroup } from '../components/score/BreakdownLocked';

const GROUPS: BreakdownGroup[] = [
    { key: 'well', label: 'Doing well', rows: ['Rent is 28% of income — healthy.'] },
    { key: 'watch', label: 'Watch out', rows: ['£212 on takeaways last month.', 'Three subscriptions overlap.'] },
    { key: 'steps', label: 'Next steps', rows: ['Cap takeaways at £120.', 'Cancel one streaming plan.'] },
];

beforeEach(() => {
    jest.clearAllMocks();
    mockPro = { viewerIsPro: false, proStatusLoading: false };
});

it('locks the breakdown for a resolved non-Pro viewer: one free watch row, the rest veiled, CTA opens the paywall', () => {
    const screen = render(<BreakdownUnlocked groups={GROUPS} />);
    expect(screen.getByText('£212 on takeaways last month.')).toBeTruthy();
    expect(screen.queryByText('Three subscriptions overlap.')).toBeNull();
    expect(screen.queryByText('Cap takeaways at £120.')).toBeNull();
    expect(screen.getByText('5 insights · 1 free')).toBeTruthy();
    expect(screen.getByText('4 more insights, in these three groups')).toBeTruthy();
    expect(mockProGateViewed).toHaveBeenCalledWith({ gated_feature: 'scoreBreakdown' });
    fireEvent.press(screen.getByText('See the full breakdown'));
    expect(mockOpenPaywall).toHaveBeenCalledWith('scoreBreakdown');
});

it('gives away the first "doing well" row when there is nothing to watch', () => {
    const groups: BreakdownGroup[] = [
        { key: 'well', label: 'Doing well', rows: ['No overdraft use.', 'Savings every month.'] },
        { key: 'steps', label: 'Next steps', rows: ['Automate the savings.'] },
    ];
    const screen = render(<BreakdownUnlocked groups={groups} />);
    expect(screen.getByText('No overdraft use.')).toBeTruthy();
    expect(screen.getByText("Something you're already getting right")).toBeTruthy();
    expect(screen.queryByText('Savings every month.')).toBeNull();
});

it('does not lock a single finding — there is nothing to withhold', () => {
    const screen = render(<BreakdownUnlocked groups={[{ key: 'watch', label: 'Watch out', rows: ['£212 on takeaways last month.'] }]} />);
    expect(screen.getByText('£212 on takeaways last month.')).toBeTruthy();
    expect(screen.queryByText('See the full breakdown')).toBeNull();
    expect(mockProGateViewed).not.toHaveBeenCalled();
});

it('drops the "three groups" clause when fewer groups are withheld', () => {
    const groups: BreakdownGroup[] = [
        { key: 'watch', label: 'Watch out', rows: ['£212 on takeaways last month.', 'Three subscriptions overlap.'] },
    ];
    const screen = render(<BreakdownUnlocked groups={groups} />);
    expect(screen.getByText('1 more insights')).toBeTruthy();
    expect(screen.getByText('2 insights · 1 free')).toBeTruthy();
});

it('renders the full breakdown while Pro status is still loading', () => {
    mockPro = { viewerIsPro: false, proStatusLoading: true };
    const screen = render(<BreakdownUnlocked groups={GROUPS} />);
    expect(screen.getByText('Three subscriptions overlap.')).toBeTruthy();
    expect(screen.queryByText('See the full breakdown')).toBeNull();
    expect(mockProGateViewed).not.toHaveBeenCalled();
});

it('renders the full breakdown for Pro (and promo) viewers', () => {
    mockPro = { viewerIsPro: true, proStatusLoading: false };
    const screen = render(<BreakdownUnlocked groups={GROUPS} />);
    expect(screen.getByText('Cancel one streaming plan.')).toBeTruthy();
    expect(screen.queryByText('See the full breakdown')).toBeNull();
});

it('renders nothing when there are no rows at all', () => {
    const screen = render(<BreakdownUnlocked groups={[{ key: 'well', label: 'Doing well', rows: [] }]} />);
    expect(screen.toJSON()).toBeNull();
    expect(mockProGateViewed).not.toHaveBeenCalled();
});
