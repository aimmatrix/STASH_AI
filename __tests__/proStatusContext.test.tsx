/* eslint-disable import/first -- imports below must observe the hoisted native-module mocks */
import React from 'react';
import { act, renderHook } from '@testing-library/react-native';

const mockRefresh = jest.fn();
let mockPaywallProps: {
  visible: boolean;
  trigger?: string;
  onClose: () => void;
  onSubscribe?: () => void | Promise<void>;
};

jest.mock('../hooks/useSubscription', () => ({
  useSubscription: () => ({ isPro: false, refresh: mockRefresh }),
}));

jest.mock('../components/ProPaywallModal', () => ({
  ProPaywallModal: (props: typeof mockPaywallProps) => {
    mockPaywallProps = props;
    return null;
  },
}));

import {
  ProStatusProvider,
  useProModalBlocking,
  useProStatus,
} from '../context/ProStatusContext';
import { PAYWALL_BLOCKING_GRACE_MS } from '../lib/paywallTiming';

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <ProStatusProvider>{children}</ProStatusProvider>
);

describe('ProStatusProvider paywall lifecycle', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockRefresh.mockReset();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it('forwards the trigger and subscription callback to the shared host', async () => {
    const onSubscribe = jest.fn().mockResolvedValue(undefined);
    const { result, unmount } = renderHook(
      () => ({ status: useProStatus(), blocking: useProModalBlocking() }),
      { wrapper },
    );

    act(() => result.current.status.openPaywall('solon_gate', onSubscribe));

    expect(result.current.blocking).toBe(true);
    expect(mockPaywallProps.visible).toBe(true);
    expect(mockPaywallProps.trigger).toBe('solon_gate');

    await act(async () => {
      await mockPaywallProps.onSubscribe?.();
    });
    expect(onSubscribe).toHaveBeenCalledTimes(1);

    unmount();
  });

  it('keeps prompts blocked until native dismissal grace completes', () => {
    const { result, unmount } = renderHook(
      () => ({ status: useProStatus(), blocking: useProModalBlocking() }),
      { wrapper },
    );

    act(() => result.current.status.openPaywall('upgrade'));
    act(() => mockPaywallProps.onClose());

    expect(mockPaywallProps.visible).toBe(false);
    expect(result.current.blocking).toBe(true);
    expect(mockRefresh).toHaveBeenCalledTimes(1);

    act(() => jest.advanceTimersByTime(PAYWALL_BLOCKING_GRACE_MS - 1));
    expect(result.current.blocking).toBe(true);

    act(() => jest.advanceTimersByTime(1));
    expect(result.current.blocking).toBe(false);

    unmount();
  });

  it('cancels a pending dismissal when the paywall rapidly reopens', () => {
    const { result, unmount } = renderHook(
      () => ({ status: useProStatus(), blocking: useProModalBlocking() }),
      { wrapper },
    );

    act(() => result.current.status.openPaywall('first'));
    act(() => mockPaywallProps.onClose());
    act(() => jest.advanceTimersByTime(PAYWALL_BLOCKING_GRACE_MS / 2));
    act(() => result.current.status.openPaywall('second'));
    act(() => jest.advanceTimersByTime(PAYWALL_BLOCKING_GRACE_MS));

    expect(result.current.blocking).toBe(true);
    expect(mockPaywallProps.visible).toBe(true);
    expect(mockPaywallProps.trigger).toBe('second');

    unmount();
  });

  it('does not retain a dismissed paywall subscription callback', async () => {
    const staleCallback = jest.fn();
    const { result, unmount } = renderHook(
      () => ({ status: useProStatus(), blocking: useProModalBlocking() }),
      { wrapper },
    );

    act(() => result.current.status.openPaywall('first', staleCallback));
    act(() => mockPaywallProps.onClose());
    act(() => result.current.status.openPaywall('second'));

    await act(async () => {
      await mockPaywallProps.onSubscribe?.();
    });
    expect(staleCallback).not.toHaveBeenCalled();

    unmount();
  });
});
