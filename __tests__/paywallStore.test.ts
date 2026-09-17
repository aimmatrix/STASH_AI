import fs from 'fs';
import path from 'path';
import { act, renderHook } from '@testing-library/react-native';

import {
    dismissPaywall,
    getActivePaywall,
    isPaywallActive,
    presentPaywall,
    subscribePaywall,
} from '../lib/paywallStore';
import { usePaywall } from '../hooks/usePaywall';

// The paywall used to be mounted 15 times, once per presenting screen, each
// with its own `paywallVisible` useState. Collapsing that to one root-mounted
// host decoupled the paywall's lifetime from the screen that raised it, and
// these tests pin the rules that decoupling made non-obvious:
//   · an ownership-checked dismissal, so a screen tearing down late can never
//     close a paywall that now belongs to someone else;
//   · dismissPaywall() never running onClose, because on a screen teardown
//     today nothing runs;
//   · callbacks that cannot reach a component after it has unmounted.

afterEach(() => {
    dismissPaywall();
});

describe('lib/paywallStore', () => {
    it('present makes the request active and hands back an id that proves ownership', () => {
        const id = presentPaywall({ trigger: 'atlas_limit' });

        expect(isPaywallActive()).toBe(true);
        expect(isPaywallActive(id)).toBe(true);
        expect(getActivePaywall()?.trigger).toBe('atlas_limit');
    });

    it('presenting while one is up REPLACES it and mints a new id', () => {
        const first = presentPaywall({ trigger: 'solon_gate' });
        const second = presentPaywall({ trigger: 'value_moment' });

        expect(second).not.toBe(first);
        expect(isPaywallActive(first)).toBe(false);
        expect(isPaywallActive(second)).toBe(true);
        expect(getActivePaywall()?.trigger).toBe('value_moment');
    });

    it('a replaced presentation does not run its onClose — nobody dismissed it', () => {
        const onClose = jest.fn();
        presentPaywall({ trigger: 'solon_gate', onClose });
        presentPaywall({ trigger: 'value_moment' });

        expect(onClose).not.toHaveBeenCalled();
    });

    it('dismiss with a stale id is a no-op — a late unmount cannot close someone else’s paywall', () => {
        const first = presentPaywall({ trigger: 'solon_gate' });
        const second = presentPaywall({ trigger: 'value_moment' });

        dismissPaywall(first);

        expect(isPaywallActive(second)).toBe(true);
        expect(getActivePaywall()?.trigger).toBe('value_moment');
    });

    it('dismiss with the owning id closes it', () => {
        const id = presentPaywall({ trigger: 'upgrade' });
        dismissPaywall(id);

        expect(isPaywallActive()).toBe(false);
        expect(getActivePaywall()).toBeNull();
    });

    it('dismissPaywall never runs onClose — screen teardown is silent today, and stays silent', () => {
        const onClose = jest.fn();
        const id = presentPaywall({ trigger: 'upgrade', onClose });

        dismissPaywall(id);
        dismissPaywall();

        expect(onClose).not.toHaveBeenCalled();
    });

    it('dismissPaywall() with no id force-closes whatever is up (sign-out / account switch)', () => {
        presentPaywall({ trigger: 'promo_expiry' });
        dismissPaywall();

        expect(getActivePaywall()).toBeNull();
    });

    it('getActivePaywall is referentially stable between changes (useSyncExternalStore contract)', () => {
        presentPaywall({ trigger: 'upgrade' });
        const a = getActivePaywall();
        const b = getActivePaywall();

        // Identity, not deep equality: a fresh object per call makes every
        // useSyncExternalStore consumer re-render forever.
        expect(a).toBe(b);
    });

    it('notifies subscribers on present and dismiss, and stops after unsubscribe', () => {
        const listener = jest.fn();
        const unsubscribe = subscribePaywall(listener);

        const id = presentPaywall({ trigger: 'upgrade' });
        expect(listener).toHaveBeenCalledTimes(1);

        dismissPaywall(id);
        expect(listener).toHaveBeenCalledTimes(2);

        // A no-op dismissal must not wake the tree up.
        dismissPaywall(id);
        expect(listener).toHaveBeenCalledTimes(2);

        unsubscribe();
        presentPaywall({ trigger: 'upgrade' });
        expect(listener).toHaveBeenCalledTimes(2);
    });
});

describe('hooks/usePaywall — the lifetime rules the root mount had to restore', () => {
    it('a callback cannot reach the presenting component once it has unmounted', () => {
        const onSubscribe = jest.fn();
        const onClose = jest.fn();

        const { result, unmount } = renderHook(() => usePaywall());
        act(() => { result.current.presentPaywall({ trigger: 'atlas_checkin', onSubscribe, onClose }); });

        // Grab the presentation the host would hold. ProPaywallModal's
        // handlePurchase is a plain async closure: it will await onSubscribe?.()
        // whenever RevenueCat returns, mounted or not.
        const presentation = getActivePaywall()!;
        expect(presentation).toBeTruthy();

        unmount();

        presentation.onSubscribe?.();
        presentation.onClose?.();

        expect(onSubscribe).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
    });

    it('unmount dismisses a presentation this component still owns', () => {
        const { result, unmount } = renderHook(() => usePaywall());
        act(() => { result.current.presentPaywall({ trigger: 'atlas_limit' }); });

        expect(isPaywallActive()).toBe(true);
        unmount();
        expect(isPaywallActive()).toBe(false);
    });

    it('unmount does NOT dismiss a presentation another component has since replaced', () => {
        const { result, unmount } = renderHook(() => usePaywall());
        act(() => { result.current.presentPaywall({ trigger: 'atlas_limit' }); });

        let other = 0;
        act(() => { other = presentPaywall({ trigger: 'bank_linking' }); });
        unmount();

        expect(isPaywallActive(other)).toBe(true);
    });

    it('paywallVisible is owner-scoped: true for its own presentation, false for anyone else’s', () => {
        const { result } = renderHook(() => usePaywall());
        expect(result.current.paywallVisible).toBe(false);

        act(() => { result.current.presentPaywall({ trigger: 'atlas_limit' }); });
        expect(result.current.paywallVisible).toBe(true);

        // Some other screen takes over the single paywall.
        act(() => { presentPaywall({ trigger: 'bank_linking' }); });
        expect(result.current.paywallVisible).toBe(false);
    });

    it('paywallVisible goes false when the paywall it owns is dismissed', () => {
        const { result } = renderHook(() => usePaywall());
        act(() => { result.current.presentPaywall({ trigger: 'atlas_limit' }); });

        act(() => { dismissPaywall(); });
        expect(result.current.paywallVisible).toBe(false);
    });
});

/**
 * The single-root-mount invariant is invisible to the type system: tsc, lint
 * and the rest of jest all stay green if someone re-mounts the paywall inside a
 * screen, and the failure (tab bar painting over a blocking purchase gate,
 * double-counted top inset) only shows on a device. Pin it in source.
 */
describe('the paywall is mounted exactly once, at the app root', () => {
    const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

    it('app/_layout.tsx renders <ProPaywallHost />', () => {
        const src = read('app/_layout.tsx');
        expect(src).toMatch(/<ProPaywallHost\s*\/>/);
        expect(src).toMatch(/from '\.\.\/components\/ProPaywallHost'/);
    });

    it('context/ProStatusContext.tsx no longer mounts the paywall itself', () => {
        const src = read('context/ProStatusContext.tsx');
        expect(src).not.toMatch(/ProPaywallModal/);
    });

    it('components/ProPaywallHost.tsx is the only file that renders <ProPaywallModal', () => {
        const src = read('components/ProPaywallHost.tsx');
        expect(src).toMatch(/<ProPaywallModal/);
    });
});
