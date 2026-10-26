jest.mock('expo-router', () => ({
    router: {
        canGoBack: jest.fn(),
        back: jest.fn(),
        replace: jest.fn(),
        canDismiss: jest.fn(),
        dismiss: jest.fn(),
        dismissTo: jest.fn(),
        push: jest.fn(),
    },
}));

import { router } from 'expo-router';
import { dismissModal, leaveModalTo, safeGoBack } from '../lib/navigation';

const canGoBack = router.canGoBack as jest.Mock;
const back = router.back as jest.Mock;
const replace = router.replace as jest.Mock;
const canDismiss = router.canDismiss as jest.Mock;
const dismiss = router.dismiss as jest.Mock;
const dismissTo = router.dismissTo as jest.Mock;
const push = router.push as jest.Mock;

beforeEach(() => {
    canGoBack.mockReset();
    back.mockReset();
    replace.mockReset();
    canDismiss.mockReset();
    dismiss.mockReset();
    dismissTo.mockReset();
    push.mockReset();
});

describe('safeGoBack', () => {
    it('calls router.back when navigation history exists', () => {
        canGoBack.mockReturnValue(true);
        safeGoBack('/(tabs)');
        expect(back).toHaveBeenCalledTimes(1);
        expect(replace).not.toHaveBeenCalled();
    });

    it('replaces with the fallback route when there is no history', () => {
        canGoBack.mockReturnValue(false);
        safeGoBack('/(tabs)');
        expect(replace).toHaveBeenCalledWith('/(tabs)');
        expect(back).not.toHaveBeenCalled();
    });

    it('defaults fallback to the tab dashboard route', () => {
        canGoBack.mockReturnValue(false);
        safeGoBack();
        expect(replace).toHaveBeenCalledWith('/(tabs)');
    });
});

// Regression (originally app/challenges/new.tsx, a modal nested in the challenges
// stack; group challenges have since been removed, so the routes below use the
// split-bill hub as the stand-in anchor):
// push/replace issued from inside it mounted the target BEHIND the modal, so the
// back arrow, the runway CTA and the create button all read as dead buttons —
// while the create actually ran and sent its invite pushes.
describe('dismissModal', () => {
    it('pops exactly one screen so the user returns where they opened it from', () => {
        canDismiss.mockReturnValue(true);
        dismissModal('/split-bill');
        expect(dismiss).toHaveBeenCalledTimes(1);
        expect(replace).not.toHaveBeenCalled();
    });

    it('replaces with the fallback when there is nothing to dismiss', () => {
        canDismiss.mockReturnValue(false);
        dismissModal('/split-bill');
        expect(replace).toHaveBeenCalledWith('/split-bill');
        expect(dismiss).not.toHaveBeenCalled();
    });

    it('defaults fallback to the tab dashboard route', () => {
        canDismiss.mockReturnValue(false);
        dismissModal();
        expect(replace).toHaveBeenCalledWith('/(tabs)');
    });
});

describe('leaveModalTo', () => {
    it('dismisses to the anchor BEFORE running the onward navigation', () => {
        canDismiss.mockReturnValue(true);
        const order: string[] = [];
        dismissTo.mockImplementation(() => order.push('dismissTo'));
        push.mockImplementation(() => order.push('push'));

        leaveModalTo('/split-bill', () => router.push('/split-bill/abc'));

        // Order is the whole fix: navigating first leaves the target behind the
        // still-open modal.
        expect(order).toEqual(['dismissTo', 'push']);
        expect(dismissTo).toHaveBeenCalledWith('/split-bill');
        expect(push).toHaveBeenCalledWith('/split-bill/abc');
    });

    it('still runs the onward navigation when there is nothing to dismiss', () => {
        canDismiss.mockReturnValue(false);
        const go = jest.fn();
        leaveModalTo('/split-bill', go);
        expect(replace).toHaveBeenCalledWith('/split-bill');
        expect(go).toHaveBeenCalledTimes(1);
    });

    it('anchors on the hub rather than popping one screen', () => {
        // Reached via hub -> old item -> new, the onward push must land on the
        // hub, not on the old item.
        canDismiss.mockReturnValue(true);
        leaveModalTo('/split-bill', () => {});
        expect(dismissTo).toHaveBeenCalledWith('/split-bill');
        expect(dismiss).not.toHaveBeenCalled();
    });
});
