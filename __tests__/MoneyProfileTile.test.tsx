import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { MoneyProfileTile } from '../components/MoneyProfileTile';
import { useProStatus } from '../context/ProStatusContext';
import {
    fetchFinancialPersonality,
    fetchMoneyFormScorePreview,
} from '../lib/financialPersonality';

jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/functionsErrorInfo', () => ({ isProRequiredError: jest.fn() }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: jest.fn() }));
jest.mock('../lib/financialPersonality', () => {
    const actual = jest.requireActual('../lib/financialPersonality');
    return {
        ...actual,
        fetchFinancialPersonality: jest.fn(),
        fetchMoneyFormScorePreview: jest.fn(),
    };
});
jest.mock('@react-navigation/native', () => {
    const ReactModule = jest.requireActual('react');
    return {
        useFocusEffect: (callback: () => void | (() => void)) => ReactModule.useEffect(callback, [callback]),
    };
});
jest.mock('../components/Pressable', () => ({
    Pressable: jest.requireActual('react-native').Pressable,
}));

const useProStatusMock = useProStatus as jest.Mock;
const fetchProfileMock = fetchFinancialPersonality as jest.Mock;
const fetchScorePreviewMock = fetchMoneyFormScorePreview as jest.Mock;
const openPaywallMock = jest.fn();

const personality = {
    archetype: 'balanced_builder',
    archetype_confidence: 0.85,
    money_form_score: 78,
    money_form_components: { savings: 70, stability: 82, control: 84 },
    summary: 'A balanced read.',
    top_category: 'Food',
    top_category_monthly: 500,
    savings_rate: 0.12,
    savings_discipline: 'building',
    income_volatility: 'steady',
    overspend_triggers: [],
    traits: {},
    data_points: 42,
    months_observed: 3,
    currency_symbol: '£',
    computed_at: '2026-07-18T12:00:00Z',
};

describe('MoneyProfileTile', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        useProStatusMock.mockReturnValue({ viewerIsPro: true, openPaywall: openPaywallMock });
    });

    it('renders the score, band, and archetype for a scored Pro profile', async () => {
        fetchProfileMock.mockResolvedValue({ personality, baselines: [] });
        const screen = render(<MoneyProfileTile onPress={jest.fn()} />);

        await waitFor(() => expect(screen.getByText('78')).toBeTruthy());
        expect(screen.getByText('Solid')).toBeTruthy();
        expect(screen.getByText(/Balanced Builder/)).toBeTruthy();
    });

    it('keeps the learned archetype visible while a legacy score is being computed', async () => {
        fetchProfileMock.mockResolvedValue({
            personality: { ...personality, money_form_score: null, money_form_components: {} },
            baselines: [],
        });
        const screen = render(<MoneyProfileTile onPress={jest.fn()} />);

        await waitFor(() => expect(screen.getByText(/Balanced Builder/)).toBeTruthy());
        expect(screen.getByText('Learning your Money Form')).toBeTruthy();
    });

    it('shows a free score preview but gates the breakdown behind Pro', async () => {
        const onPress = jest.fn();
        useProStatusMock.mockReturnValue({ viewerIsPro: false, openPaywall: openPaywallMock });
        fetchScorePreviewMock.mockResolvedValue({ score: 78 });
        const screen = render(<MoneyProfileTile onPress={onPress} />);

        await waitFor(() => expect(screen.getByText('78')).toBeTruthy());
        expect(screen.getByText('Solid')).toBeTruthy();
        expect(screen.getByText('Money Form score')).toBeTruthy();
        expect(screen.getByText('Unlock with Pro')).toBeTruthy();
        expect(fetchProfileMock).not.toHaveBeenCalled();

        fireEvent.press(screen.getByRole('button'));
        expect(openPaywallMock).toHaveBeenCalledWith('moneyPersonality');
        expect(onPress).not.toHaveBeenCalled();
    });
});
