/**
 * Regression tests for the entitlement-loading window (the viewerIsPro bug
 * class fixed app-wide on 2026-08-11).
 *
 * viewerIsPro from ProStatusContext reads `false` while entitlement is still
 * being read (proStatusLoading=true) — an initial value, not a verdict. Any
 * gate that PUNISHES a false (lock card, paywall, upsell) must hold a neutral
 * state until the read resolves.
 *
 * Coverage:
 *  - ProGate holds a neutral spinner (no lock card, no proGateViewed analytic)
 *    while entitlement is loading, then shows the lock on a resolved false.
 *  - ProGate with an explicit isPro prop ignores the loading window — the
 *    caller owns that decision (e.g. net-worth's server-verdict gate).
 *  - ProBadge is static (no paywall tap target) while entitlement is loading.
 */

import React from 'react';
import { Text } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import { ProGate } from '../components/ProGate';
import { ProBadge } from '../components/ProBadge';

// `mock`-prefixed names are allowed inside hoisted jest.mock factories.
const mockUseProStatus = jest.fn();
jest.mock('../context/ProStatusContext', () => ({
  useProStatus: () => mockUseProStatus(),
}));

const mockProGateViewed = jest.fn();
jest.mock('../lib/analytics', () => ({
  Analytics: { proGateViewed: (...args: unknown[]) => mockProGateViewed(...args) },
}));

// lucide-react-native renders via react-native-svg; stub the one icon used.
jest.mock('lucide-react-native', () => ({ Crown: () => null }));

const loadingStatus = { viewerIsPro: false, proStatusLoading: true, openPaywall: jest.fn() };
const freeStatus = { viewerIsPro: false, proStatusLoading: false, openPaywall: jest.fn() };
const proStatus = { viewerIsPro: true, proStatusLoading: false, openPaywall: jest.fn() };

beforeEach(() => {
  jest.clearAllMocks();
});

describe('ProGate during the entitlement-loading window', () => {
  it('holds a neutral state (no lock card, no analytic) while loading', () => {
    mockUseProStatus.mockReturnValue(loadingStatus);
    const { queryByTestId } = render(<ProGate featureKey="netWorth" />);
    expect(queryByTestId('pro-gate-upgrade')).toBeNull();
    expect(mockProGateViewed).not.toHaveBeenCalled();
  });

  it('withholds Pro-only children while loading (no leak)', () => {
    mockUseProStatus.mockReturnValue(loadingStatus);
    const { queryByText } = render(
      <ProGate featureKey="netWorth"><Text>secret pro content</Text></ProGate>,
    );
    expect(queryByText('secret pro content')).toBeNull();
  });

  it('shows the lock card once entitlement RESOLVES to non-Pro', () => {
    mockUseProStatus.mockReturnValue(freeStatus);
    const { getByTestId } = render(<ProGate featureKey="netWorth" />);
    expect(getByTestId('pro-gate-upgrade')).toBeTruthy();
    expect(mockProGateViewed).toHaveBeenCalledTimes(1);
  });

  it('the upgrade button opens the paywall with the featureKey', () => {
    mockUseProStatus.mockReturnValue(freeStatus);
    const { getByTestId } = render(<ProGate featureKey="netWorth" />);
    fireEvent.press(getByTestId('pro-gate-upgrade'));
    expect(freeStatus.openPaywall).toHaveBeenCalledWith('netWorth');
  });

  it('renders children for a resolved Pro viewer', () => {
    mockUseProStatus.mockReturnValue(proStatus);
    const { getByText } = render(
      <ProGate featureKey="netWorth"><Text>secret pro content</Text></ProGate>,
    );
    expect(getByText('secret pro content')).toBeTruthy();
  });

  it('respects an explicit isPro={false} even while context is loading — the caller owns that verdict', () => {
    mockUseProStatus.mockReturnValue(loadingStatus);
    const { getByTestId } = render(<ProGate featureKey="netWorth" isPro={false} />);
    expect(getByTestId('pro-gate-upgrade')).toBeTruthy();
  });
});

describe('ProBadge during the entitlement-loading window', () => {
  it('renders a static pill (no paywall tap target) while the viewer entitlement loads', () => {
    mockUseProStatus.mockReturnValue(loadingStatus);
    const { getByText, queryByRole } = render(<ProBadge isPro />);
    expect(getByText('PRO')).toBeTruthy();
    expect(queryByRole('button')).toBeNull();
  });

  it('is the interactive upsell only for a RESOLVED non-Pro viewer', () => {
    mockUseProStatus.mockReturnValue(freeStatus);
    const { getByRole } = render(<ProBadge isPro />);
    expect(getByRole('button')).toBeTruthy();
  });
});
