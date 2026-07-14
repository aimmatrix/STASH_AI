import React from 'react';
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';
import { render, waitFor } from '@testing-library/react-native';
import { Skeleton } from '../components/Skeleton';

describe('Skeleton Reduce Motion behavior', () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('uses static opacity and never starts a pulse when Reduce Motion is enabled', async () => {
        const remove = jest.fn();
        jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
        jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(
            (() => ({ remove })) as unknown as typeof AccessibilityInfo.addEventListener,
        );
        const loopSpy = jest.spyOn(Animated, 'loop');

        const view = render(<Skeleton width={80} height={12} />);
        await waitFor(() => {
            expect(AccessibilityInfo.isReduceMotionEnabled).toHaveBeenCalled();
        });

        const tree = view.toJSON();
        expect(tree && !Array.isArray(tree)).toBe(true);
        const style = StyleSheet.flatten(!Array.isArray(tree) && tree ? tree.props.style : undefined);
        expect(style.opacity).toBe(0.5);
        expect(loopSpy).not.toHaveBeenCalled();

        view.unmount();
        expect(remove).toHaveBeenCalledTimes(1);
    });

    it('stops the shared pulse and listener when the last skeleton unmounts', async () => {
        const remove = jest.fn();
        const start = jest.fn();
        const stop = jest.fn();
        jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
        jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(
            (() => ({ remove })) as unknown as typeof AccessibilityInfo.addEventListener,
        );
        jest.spyOn(Animated, 'loop').mockReturnValue({
            start,
            stop,
            reset: jest.fn(),
        });

        const view = render(<Skeleton width={80} height={12} />);
        await waitFor(() => {
            expect(start).toHaveBeenCalledTimes(1);
        });

        view.unmount();
        expect(stop).toHaveBeenCalledTimes(1);
        expect(remove).toHaveBeenCalledTimes(1);
    });
});
