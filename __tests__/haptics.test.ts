/**
 * lib/haptics: the three haptics the onboarding and access journey is allowed
 * (BUILD-SPEC Wave 0, item 5). They are fire-and-forget and can never throw or
 * leave an unhandled rejection, whatever expo-haptics (or a partial test mock
 * of it) does.
 */

import { hapticSelection, hapticSuccess, hapticWarning, resetHapticSuccessGate, SUCCESS_QUIET_MS } from '../lib/haptics';

// The factory only touches these inside the mocked functions, so the (hoisted)
// mock can be built before the consts below exist.
const mockNotification = jest.fn();
const mockSelection = jest.fn();
jest.mock('expo-haptics', () => ({
    notificationAsync: (...args: unknown[]) => mockNotification(...args),
    selectionAsync: (...args: unknown[]) => mockSelection(...args),
    NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

beforeEach(() => {
    mockNotification.mockReset().mockResolvedValue(undefined);
    mockSelection.mockReset().mockResolvedValue(undefined);
    resetHapticSuccessGate();
});

describe('lib/haptics', () => {
    it('hapticSuccess is the success notification', () => {
        hapticSuccess();
        expect(mockNotification).toHaveBeenCalledTimes(1);
        expect(mockNotification).toHaveBeenCalledWith('success');
        expect(mockSelection).not.toHaveBeenCalled();
    });

    it('hapticWarning is the warning notification', () => {
        hapticWarning();
        expect(mockNotification).toHaveBeenCalledTimes(1);
        expect(mockNotification).toHaveBeenCalledWith('warning');
    });

    it('hapticSelection is the selection tick', () => {
        hapticSelection();
        expect(mockSelection).toHaveBeenCalledTimes(1);
        expect(mockNotification).not.toHaveBeenCalled();
    });

    // F17: the plan saving and the free Pro starting are two successes ~2 s apart in one flow.
    describe('one success per moment', () => {
        afterEach(() => { jest.restoreAllMocks(); });

        it('ignores a second success within five seconds of the first', () => {
            const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
            hapticSuccess();
            now.mockReturnValue(1_000_000 + 2000); // the Save screen, then the start notice
            hapticSuccess();
            expect(mockNotification).toHaveBeenCalledTimes(1);
            now.mockReturnValue(1_000_000 + SUCCESS_QUIET_MS - 1);
            hapticSuccess();
            expect(mockNotification).toHaveBeenCalledTimes(1);
        });

        it('fires again once the quiet window has passed, and the window restarts from that one', () => {
            const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
            hapticSuccess();
            now.mockReturnValue(1_000_000 + SUCCESS_QUIET_MS);
            hapticSuccess();
            expect(mockNotification).toHaveBeenCalledTimes(2);
            now.mockReturnValue(1_000_000 + SUCCESS_QUIET_MS + 1000);
            hapticSuccess();
            expect(mockNotification).toHaveBeenCalledTimes(2);
        });

        it('only successes are gated: a warning or a selection right after one still fires', () => {
            const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
            hapticSuccess();
            now.mockReturnValue(1_000_100);
            hapticWarning();
            hapticSelection();
            expect(mockNotification).toHaveBeenCalledTimes(2);
            expect(mockNotification).toHaveBeenLastCalledWith('warning');
            expect(mockSelection).toHaveBeenCalledTimes(1);
        });

        it('a device clock moved back never silences a success', () => {
            const now = jest.spyOn(Date, 'now').mockReturnValue(5_000_000);
            hapticSuccess();
            now.mockReturnValue(1_000_000);
            hapticSuccess();
            expect(mockNotification).toHaveBeenCalledTimes(2);
        });

        it('the reset lets the next success through at once', () => {
            jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
            hapticSuccess();
            resetHapticSuccessGate();
            hapticSuccess();
            expect(mockNotification).toHaveBeenCalledTimes(2);
        });
    });

    it('returns nothing: callers cannot await or chain on it', () => {
        expect(hapticSuccess()).toBeUndefined();
        expect(hapticSelection()).toBeUndefined();
        expect(hapticWarning()).toBeUndefined();
    });

    it('swallows a rejected haptic (no unhandled rejection)', async () => {
        const unhandled = jest.fn();
        process.on('unhandledRejection', unhandled);
        try {
            mockNotification.mockRejectedValue(new Error('no haptic engine'));
            mockSelection.mockRejectedValue(new Error('no haptic engine'));
            hapticSuccess();
            hapticWarning();
            hapticSelection();
            await new Promise((resolve) => setImmediate(resolve));
            await new Promise((resolve) => setImmediate(resolve));
            expect(unhandled).not.toHaveBeenCalled();
        } finally {
            process.off('unhandledRejection', unhandled);
        }
    });

    it('swallows a synchronous throw', () => {
        mockNotification.mockImplementation(() => { throw new Error('native module missing'); });
        mockSelection.mockImplementation(() => { throw new Error('native module missing'); });
        expect(() => { hapticSuccess(); hapticWarning(); hapticSelection(); }).not.toThrow();
    });

    it('tolerates a call that returns nothing instead of a promise', () => {
        mockNotification.mockReturnValue(undefined);
        mockSelection.mockReturnValue(undefined);
        expect(() => { hapticSuccess(); hapticWarning(); hapticSelection(); }).not.toThrow();
    });
});

describe('lib/haptics against a partial expo-haptics mock', () => {
    // Other suites mock expo-haptics with only the members they use; calling a
    // helper there must still be a no-op rather than a TypeError.
    it('does not throw when selectionAsync or the feedback-type enum is missing', () => {
        jest.isolateModules(() => {
            jest.doMock('expo-haptics', () => ({ impactAsync: jest.fn(() => Promise.resolve()) }));
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const partial = require('../lib/haptics') as typeof import('../lib/haptics');
            expect(() => { partial.hapticSuccess(); partial.hapticWarning(); partial.hapticSelection(); }).not.toThrow();
        });
    });
});
