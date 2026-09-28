/**
 * The dashboard stack's quiet cards (components/dashboard/QuietCard.tsx) and
 * the three that moved onto them: Review transactions, Shopping lists and the
 * habit-change alert.
 *
 * Pins what the redesign decided, so a later tweak cannot quietly bring back
 * the old noise: one number in the habit alert instead of four, a count that is
 * news rather than a red alarm, a second line only for a problem, VoiceOver
 * reading what the card shows, and no card in the stack inset further than the
 * runway card it sits under.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import ReviewTransactionsBtn from '../components/ReviewTransactionsBtn';
import { ShoppingListsCard } from '../components/ShoppingListsCard';
import { HabitChangeCard } from '../components/HabitChangeCard';
import { getAutoTranslations } from '../constants/i18n/autoStrings';

const mockPush = jest.fn();
const mockShoppingCount = jest.fn();
const mockFetchDrift = jest.fn();
const mockSetDriftStatus = jest.fn();
// English by default; a test swaps in a few German keys to prove the category
// name goes through translation too.
let mockDictionary: Record<string, string> = {};

jest.mock('expo-router', () => ({
    router: { push: (...args: unknown[]) => mockPush(...args) },
    useRouter: () => ({ push: mockPush }),
    useFocusEffect: (cb: () => void | (() => void)) => {
        const ReactLocal = require('react');
        ReactLocal.useEffect(() => cb(), [cb]);
    },
}));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ viewerIsPro: true }) }));
jest.mock('../hooks/useShoppingLists', () => ({
    useActiveShoppingListCount: () => mockShoppingCount(),
}));
jest.mock('../lib/financialPersonality', () => ({
    fetchPersonalityDrift: () => mockFetchDrift(),
    setDriftStatus: (...args: unknown[]) => mockSetDriftStatus(...args),
}));
jest.mock('../lib/analytics', () => ({
    Analytics: {
        habitChangeShown: jest.fn(),
        habitChangeExplored: jest.fn(),
        habitChangeDismissed: jest.fn(),
    },
}));
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => mockDictionary[s] ?? s,
    fillTokens: (s: string, vars: Record<string, string>) =>
        Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), s),
}));
jest.mock('../components/Pressable', () => ({
    Pressable: jest.requireActual('react-native').Pressable,
}));
jest.mock('../components/Text', () => ({
    Text: jest.requireActual('react-native').Text,
}));

const drift = (over: Record<string, unknown> = {}) => ({
    id: 'd1',
    category: 'Other',
    period_key: '2026-09',
    direction: 'up',
    severity: 'high',
    baseline_monthly: 168,
    // 1693.6 extra: rounds to the engine's £1,694 (truncating would say £1,693).
    projected_monthly: 1861.6,
    current_to_date: 1200,
    pct_change: 1010,
    message: 'Other is about 1010% over usual — £1,694 extra if this pace holds (typical £168). 8 days left.',
    status: 'new',
    created_at: '2026-09-20T00:00:00Z',
    ...over,
});

/** Horizontal margin on a card's outermost view, which would inset it. */
function sideMargin(style: StyleProp<ViewStyle>): unknown[] {
    const flat: ViewStyle = StyleSheet.flatten(style) ?? {};
    return [flat.marginHorizontal, flat.marginLeft, flat.marginRight, flat.marginStart, flat.marginEnd]
        .filter((v) => v !== undefined && v !== 0);
}

beforeEach(() => {
    jest.clearAllMocks();
    mockDictionary = {};
    mockSetDriftStatus.mockResolvedValue(undefined);
});

describe('ReviewTransactionsBtn', () => {
    it('renders nothing with nothing to review', () => {
        const { queryByTestId } = render(<ReviewTransactionsBtn count={0} onPress={jest.fn()} />);
        expect(queryByTestId('review-transactions-row')).toBeNull();
    });

    it('is one quiet row: sentence-case label and the count, and it opens the queue', () => {
        const onPress = jest.fn();
        const { getByTestId, getByText } = render(<ReviewTransactionsBtn count={5} onPress={onPress} />);
        expect(getByText('Review transactions')).toBeTruthy();
        expect(getByText('5')).toBeTruthy();
        const row = getByTestId('review-transactions-row');
        expect(row.props.accessibilityLabel).toBe('Review transactions, 5');
        expect(sideMargin(row.props.style)).toEqual([]);
        fireEvent.press(row);
        expect(onPress).toHaveBeenCalledTimes(1);
    });
});

describe('ShoppingListsCard', () => {
    it.each([
        [{ count: 1, error: false }, '1 active list'],
        [{ count: 3, error: false }, '3 active lists'],
    ])('puts the active-list count on the right (%j)', (state, text) => {
        mockShoppingCount.mockReturnValue(state);
        const { getByTestId, getByText } = render(<ShoppingListsCard />);
        expect(getByText('Shopping lists')).toBeTruthy();
        expect(getByText(text)).toBeTruthy();
        // VoiceOver hears the count, not a bare "Open shopping lists".
        expect(getByTestId('shopping-lists-row').props.accessibilityLabel).toBe(`Shopping lists, ${text}`);
    });

    it.each([
        [{ count: 0, error: false }],
        [{ count: null, error: false }],
    ])('is just the row and its chevron with no lists or while loading (%j)', (state) => {
        mockShoppingCount.mockReturnValue(state);
        const { getByTestId, queryByText } = render(<ShoppingListsCard />);
        const row = getByTestId('shopping-lists-row');
        expect(row.props.accessibilityLabel).toBe('Shopping lists');
        expect(queryByText(/active list/)).toBeNull();
        expect(queryByText(/What do you need/)).toBeNull();
        expect(queryByText(/Groceries/)).toBeNull();
        expect(sideMargin(row.props.style)).toEqual([]);
    });

    it.each([
        [{ count: null, error: true }, 'Open your lists or try again.'],
        [{ count: null, error: false, unavailable: true }, 'Shopping lists are not available yet.'],
    ])('gives a problem its own second line (%j)', (state, text) => {
        mockShoppingCount.mockReturnValue(state);
        const { getByText } = render(<ShoppingListsCard />);
        expect(getByText(text)).toBeTruthy();
    });

    it('opens the lists', () => {
        mockShoppingCount.mockReturnValue({ count: 2, error: false });
        const { getByTestId } = render(<ShoppingListsCard />);
        fireEvent.press(getByTestId('shopping-lists-row'));
        expect(mockPush).toHaveBeenCalledWith('/shopping-lists');
    });
});

describe('HabitChangeCard', () => {
    it('says one number, in whole units, instead of the engine message', async () => {
        mockFetchDrift.mockResolvedValue([drift()]);
        const { findByText, findByTestId, queryByText } = render(<HabitChangeCard currencyCode="GBP" />);
        expect(await findByText('Other is up')).toBeTruthy();
        expect(await findByText('On pace to spend £1,694 more than usual this month.')).toBeTruthy();
        expect(queryByText(/1010%/)).toBeNull();
        expect(await findByText('Review my budget')).toBeTruthy();
        // VoiceOver reads the amount, not a shorter stand-in.
        expect((await findByTestId('habit-change-open')).props.accessibilityLabel)
            .toBe('Other is up, On pace to spend £1,694 more than usual this month., Review my budget');
        expect(sideMargin((await findByTestId('habit-change-card')).props.style)).toEqual([]);
    });

    it('translates the category name along with the sentence around it', async () => {
        mockDictionary = {
            Other: 'Sonstige',
            '{category} is up': '{category} ist gestiegen',
            'Your {category} spending is running above your usual this month.':
                'Deine Ausgaben für {category} liegen diesen Monat über dem Üblichen.',
        };
        mockFetchDrift.mockResolvedValue([drift({ projected_monthly: null })]);
        const { findByText } = render(<HabitChangeCard currencyCode="GBP" />);
        expect(await findByText('Sonstige ist gestiegen')).toBeTruthy();
        expect(await findByText('Deine Ausgaben für Sonstige liegen diesen Monat über dem Üblichen.')).toBeTruthy();
    });

    it('falls back to a plain sentence when the projection is missing', async () => {
        mockFetchDrift.mockResolvedValue([drift({ projected_monthly: null, baseline_monthly: null })]);
        const { findByText } = render(<HabitChangeCard currencyCode="GBP" />);
        expect(await findByText('Your Other spending is running above your usual this month.')).toBeTruthy();
    });

    it('opens the detail from the card and dismisses from the X', async () => {
        const onOpenDetail = jest.fn();
        mockFetchDrift.mockResolvedValue([drift()]);
        const { findByTestId, getByTestId, queryByTestId } = render(
            <HabitChangeCard currencyCode="GBP" onOpenDetail={onOpenDetail} />,
        );
        fireEvent.press(await findByTestId('habit-change-open'));
        expect(onOpenDetail).toHaveBeenCalledTimes(1);
        expect(mockSetDriftStatus).toHaveBeenCalledWith('d1', 'seen');

        fireEvent.press(getByTestId('habit-change-dismiss'));
        expect(mockSetDriftStatus).toHaveBeenCalledWith('d1', 'dismissed');
        await waitFor(() => expect(queryByTestId('habit-change-card')).toBeNull());
    });
});

describe('dashboard stack alignment', () => {
    // The dashboard's scroll content already pads by 20. A card that adds its
    // own side margin sits narrower than the runway card above it: the
    // misalignment this pass removed. The widget tip, the habit alert, Review
    // transactions and Shopping lists are covered through QuietCard (and by
    // the rendered side-margin checks above); these define their own card.
    const OWN_CARD_STYLES = [
        'components/dashboard/QuietCard.tsx',
        'components/CategoryBudgetProgress.tsx',
        'components/SolonCallCard.tsx',
        'components/FirstWinsCard.tsx',
        'components/IncomeModeCatchUpCard.tsx',
        'components/GetMoneyCard.tsx',
        'components/PromoBanner.tsx',
    ];

    it.each(OWN_CARD_STYLES)('%s adds no side inset of its own', (file) => {
        const src = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
        expect(src).not.toMatch(/margin(Horizontal|Left|Right|Start|End):\s*\d/);
    });

    it('CategoryBudgetProgress keeps its header on the card edge', () => {
        const src = fs.readFileSync(path.join(__dirname, '..', 'components/CategoryBudgetProgress.tsx'), 'utf8');
        const header = src.match(/headerRow:\s*\{[^}]*\}/)?.[0] ?? '';
        expect(header).not.toBe('');
        expect(header).not.toMatch(/padding(Horizontal|Left|Right):/);
    });
});

describe('quiet card strings', () => {
    const KEYS = [
        'Show me how',
        '{category} is up',
        'On pace to spend {amount} more than usual this month.',
        'Review my budget',
        'Your {category} spending is running above your usual this month.',
        'Review transactions',
        'Shopping lists',
        '1 active list',
        '{count} active lists',
        'Open your lists or try again.',
        'Shopping lists are not available yet.',
        'Rebalance your budget',
        'Your budget is ready',
        '1 change',
        '{count} changes',
        'Arrange your dashboard',
        'Hide or reorder your cards.',
        'Edit dashboard',
    ];
    const LANGS = ['ar', 'de', 'fr', 'es', 'it', 'nl', 'tr'] as const;

    // The table the app really reads, with every module's overrides applied.
    it.each(LANGS)('%s translates every string, tokens intact', (lang) => {
        const table = getAutoTranslations(lang);
        for (const key of KEYS) {
            expect(typeof table[key]).toBe('string');
            expect(table[key]).not.toBe(key);
            for (const token of key.match(/\{\w+\}/g) ?? []) expect(table[key]).toContain(token);
        }
    });
});
