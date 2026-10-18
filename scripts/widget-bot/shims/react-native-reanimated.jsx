// Stand-in for react-native-reanimated in the widget art render. The render is
// one server pass, so effects never run: every shared value keeps its first
// value and every animated style is read once. That is the avatar at rest.

import { createElement } from 'react';

import { View } from './react-native';

export const useSharedValue = (value) => ({ value });
export const useDerivedValue = (worklet) => ({ value: worklet() });
export const useAnimatedStyle = (worklet) => worklet();
export const useAnimatedProps = (worklet) => worklet();

export const withTiming = (to) => to;
export const withSpring = (to) => to;
export const withDelay = (_ms, next) => next;
export const withRepeat = (next) => next;
export const withSequence = (...steps) => steps[steps.length - 1];
export const cancelAnimation = () => {};

const curve = (t) => t;
export const Easing = {
    linear: curve,
    sin: curve,
    quad: curve,
    cubic: curve,
    in: () => curve,
    out: () => curve,
    inOut: () => curve,
};

function createAnimatedComponent(Component) {
    return function AnimatedComponent({ animatedProps, ...props }) {
        return createElement(Component, { ...props, ...animatedProps });
    };
}

export default { View, createAnimatedComponent };
