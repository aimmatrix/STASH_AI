import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ZoomableImage } from '../components/ZoomableImage';

// Reanimated stubbed to plain values: this suite checks what the viewer
// renders and hands back to its parent, not its motion.
jest.mock('react-native-reanimated', () => {
    const { View } = jest.requireActual('react-native');
    const identity = <T,>(v: T): T => v;
    return {
        __esModule: true,
        default: { View },
        Easing: { out: () => identity, cubic: identity },
        useAnimatedStyle: () => ({}),
        useSharedValue: <T,>(v: T) => ({ value: v }),
        withTiming: identity,
    };
});

// Gestures only run natively. Every builder call returns the same chainable
// stub, and the detector renders its child as-is.
jest.mock('react-native-gesture-handler', () => {
    const builder: object = new Proxy({}, { get: () => () => builder });
    const make = () => builder;
    return {
        Gesture: { Pan: make, Pinch: make, Tap: make, Race: make, Simultaneous: make },
        GestureDetector: ({ children }: { children: React.ReactNode }) => children,
    };
});

const URI = 'https://example.supabase.co/storage/v1/object/sign/split-proofs/p1.jpg?token=abc';
const LABEL = 'Payment screenshot from Sam';

describe('ZoomableImage', () => {
    it('shows the whole remote image, labelled for screen readers', () => {
        render(<ZoomableImage uri={URI} accessibilityLabel={LABEL} />);

        const image = screen.getByRole('image', { name: LABEL });
        expect(image.props.source).toEqual({ uri: URI });
        expect(image.props.resizeMode).toBe('contain');
    });

    it('tells the parent when the image loads or fails', () => {
        const onLoad = jest.fn();
        const onError = jest.fn();
        render(
            <ZoomableImage uri={URI} accessibilityLabel={LABEL} onLoad={onLoad} onError={onError} />,
        );
        const image = screen.getByLabelText(LABEL);

        fireEvent(image, 'load');
        expect(onLoad).toHaveBeenCalledTimes(1);
        expect(onError).not.toHaveBeenCalled();

        fireEvent(image, 'error');
        expect(onError).toHaveBeenCalledTimes(1);
    });
});
