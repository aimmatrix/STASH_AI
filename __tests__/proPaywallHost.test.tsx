import React from 'react';
import { act, render } from '@testing-library/react-native';

// ProPaywallModal is 1000+ lines of RevenueCat, gradients and icons; this suite
// is about the HOST's dismissal bookkeeping, so stand in a probe that just
// records the props it was handed and lets the test fire them.
type HostProps = {
    trigger?: string;
    variant?: string;
    onSubscribe?: () => void | Promise<void>;
    onClose?: () => void;
};
const renders: HostProps[] = [];
/** Bumped once per MOUNT, so the test can tell a remount from a re-render. */
const mounts = { count: 0 };
jest.mock('../components/ProPaywallModal', () => {
    const ReactModule = require('react');
    return {
        ProPaywallModal: (props: HostProps) => {
            renders.push(props);
            ReactModule.useEffect(() => { mounts.count += 1; }, []);
            return null;
        },
    };
});

const mockRefreshProStatus = jest.fn();
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ refreshProStatus: mockRefreshProStatus }),
}));

let mockUserId: string | null = 'user-1';
jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: mockUserId ? { id: mockUserId } : null }),
}));

const mockEnsureStashProSync = jest.fn().mockResolvedValue(undefined);
jest.mock('../lib/subscription', () => ({
    ensureStashProSync: () => mockEnsureStashProSync(),
}));

import { ProPaywallHost } from '../components/ProPaywallHost';
import { dismissPaywall, getActivePaywall, isPaywallActive, presentPaywall } from '../lib/paywallStore';

beforeEach(() => {
    renders.length = 0;
    mounts.count = 0;
    mockUserId = 'user-1';
    mockRefreshProStatus.mockClear();
    mockEnsureStashProSync.mockClear();
});

afterEach(() => {
    dismissPaywall();
});

/** The props of the most recent render of the probe. */
const last = () => renders[renders.length - 1];

describe('ProPaywallHost', () => {
    it('renders nothing until something presents', () => {
        const { toJSON } = render(<ProPaywallHost />);
        expect(toJSON()).toBeNull();
        expect(renders).toHaveLength(0);
    });

    it('derives variant="warm" from the value-moment trigger, not from a caller prop', () => {
        render(<ProPaywallHost />);

        act(() => { presentPaywall({ trigger: 'value_moment' }); });
        expect(last().variant).toBe('warm');

        act(() => { presentPaywall({ trigger: 'atlas_limit' }); });
        expect(last().variant).toBe('default');
    });

    it('owns ensureStashProSync() and runs it BEFORE the screen’s onSubscribe', async () => {
        const order: string[] = [];
        mockEnsureStashProSync.mockImplementation(async () => { order.push('sync'); });
        render(<ProPaywallHost />);

        act(() => { presentPaywall({ trigger: 'upgrade', onSubscribe: () => { order.push('screen'); } }); });
        await act(async () => { await last().onSubscribe?.(); });

        expect(order).toEqual(['sync', 'screen']);
    });

    it('still runs the screen’s onSubscribe when ensureStashProSync rejects', async () => {
        mockEnsureStashProSync.mockRejectedValue(new Error('offline'));
        const onSubscribe = jest.fn();
        render(<ProPaywallHost />);

        act(() => { presentPaywall({ trigger: 'upgrade', onSubscribe }); });
        await act(async () => { await last().onSubscribe?.(); });

        expect(onSubscribe).toHaveBeenCalledTimes(1);
    });

    it('onClose dismisses FIRST, then runs the side effect, then refreshes entitlement', () => {
        const seen: boolean[] = [];
        render(<ProPaywallHost />);

        act(() => {
            presentPaywall({
                trigger: 'upgrade',
                // Every navigating call site did `setPaywallVisible(false);
                // router.back()` — the paywall must already be gone here.
                onClose: () => { seen.push(isPaywallActive()); },
            });
        });
        act(() => { last().onClose?.(); });

        expect(seen).toEqual([false]);
        expect(mockRefreshProStatus).toHaveBeenCalledTimes(1);
    });

    /**
     * The solon-call sequence: the gate paywall's onSubscribe calls
     * exitCallAfterRecovery(), which presents the value-moment paywall. The gate
     * modal's own onClose() arrives AFTER that, and must not tear down its
     * replacement or fire the replacement's onClose.
     */
    it('a stale modal’s onClose cannot close the paywall that replaced it', () => {
        render(<ProPaywallHost />);

        act(() => { presentPaywall({ trigger: 'solon_gate' }); });
        const gate = last();

        let valueMomentId = 0;
        const valueMomentOnClose = jest.fn();
        act(() => {
            valueMomentId = presentPaywall({ trigger: 'value_moment', onClose: valueMomentOnClose });
        });

        act(() => { gate.onClose?.(); });

        expect(isPaywallActive(valueMomentId)).toBe(true);
        expect(getActivePaywall()?.trigger).toBe('value_moment');
        expect(valueMomentOnClose).not.toHaveBeenCalled();
        expect(mockRefreshProStatus).not.toHaveBeenCalled();
    });

    it('gives each presentation a fresh modal instance, so paywall_viewed fires per open', () => {
        render(<ProPaywallHost />);

        act(() => { presentPaywall({ trigger: 'atlas_limit' }); });
        expect(mounts.count).toBe(1);

        // Same trigger, so nothing but key={active.id} distinguishes the two.
        act(() => { presentPaywall({ trigger: 'atlas_limit' }); });

        // Without the key React reuses the instance and ProPaywallModal's
        // viewedRef swallows the second paywall_viewed, corrupting the A/B arm.
        expect(mounts.count).toBe(2);
    });

    it('clears the paywall on account switch — never leave a purchase surface up for the next user', () => {
        const { rerender } = render(<ProPaywallHost />);
        act(() => { presentPaywall({ trigger: 'upgrade' }); });
        expect(isPaywallActive()).toBe(true);

        mockUserId = 'user-2';
        act(() => { rerender(<ProPaywallHost />); });

        expect(isPaywallActive()).toBe(false);
    });

    it('does not clear a paywall raised before the first user resolves', () => {
        // The user?.id effect runs on mount too; a cold-start push tap can have
        // presented already, and that must survive auth bootstrap.
        presentPaywall({ trigger: 'promo_expiry' });
        render(<ProPaywallHost />);

        expect(isPaywallActive()).toBe(true);
    });
});
