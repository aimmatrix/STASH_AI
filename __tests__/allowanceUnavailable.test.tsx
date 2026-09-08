import React from 'react';
import { act, render } from '@testing-library/react-native';
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: jest.fn().mockResolvedValue(null), setItem: jest.fn() } }));
jest.mock('../lib/widgetSnapshot', () => ({ refreshWidgetSnapshot: jest.fn() }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s, fillTokens: (s: string) => s }));
jest.mock('../components/Pressable', () => ({ Pressable: require('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: require('react-native').Text }));
import { BalanceHeader } from '../components/BalanceHeader';
it('distinguishes a failed allowance estimate from a real zero', async () => {
    const props = { safeToSpend: 0, walletBalance: 100, currencyCode: 'GBP', onEditWallet: jest.fn() };
    const screen = render(<BalanceHeader {...props} allowanceUnavailable />);
    await act(async () => {});
    expect(screen.getByText('Allowance unavailable')).toBeTruthy();
    expect(screen.queryByText('£0.00')).toBeNull();
    screen.rerender(<BalanceHeader {...props} allowanceUnavailable={false} />);
    expect(screen.queryByText('Allowance unavailable')).toBeNull();
    expect(screen.getByText('£0.00')).toBeTruthy();
});
