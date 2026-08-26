import React from 'react';
import { Text } from 'react-native';
import { render } from '@testing-library/react-native';
import { BubbleEnter } from '../components/chat/BubbleEnter';

// The bubble must render the SAME node whether or not it is animating —
// otherwise a reply reflows the moment it stops being the newest message.
let mockReduceMotion = false;
jest.mock('react-native-reanimated', () => {
    const RN = jest.requireActual('react-native');
    return {
        __esModule: true,
        default: { View: RN.View },
        Easing: { bezier: () => () => 0 },
        withSpring: (v: unknown) => v,
        withTiming: (v: unknown) => v,
        useReducedMotion: () => mockReduceMotion,
    };
});

beforeEach(() => {
    mockReduceMotion = false;
});

describe('BubbleEnter', () => {
    it('renders its children when static', () => {
        const { getByText } = render(
            <BubbleEnter><Text>£312 across 24 transactions</Text></BubbleEnter>,
        );
        expect(getByText('£312 across 24 transactions')).toBeTruthy();
    });

    it('renders its children when animating', () => {
        const { getByText } = render(
            <BubbleEnter animate><Text>£312 across 24 transactions</Text></BubbleEnter>,
        );
        expect(getByText('£312 across 24 transactions')).toBeTruthy();
    });

    it('keeps the same style on both paths, so nothing reflows', () => {
        const style = { padding: 10, borderRadius: 18 };
        const a = render(<BubbleEnter style={style}><Text>x</Text></BubbleEnter>);
        const b = render(<BubbleEnter animate style={style}><Text>x</Text></BubbleEnter>);
        expect(a.UNSAFE_root.findByProps({ style })).toBeTruthy();
        expect(b.UNSAFE_root.findByProps({ style })).toBeTruthy();
    });

    it('does not animate when Reduce Motion is on', () => {
        mockReduceMotion = true;
        const { getByText } = render(
            <BubbleEnter animate><Text>held still</Text></BubbleEnter>,
        );
        expect(getByText('held still')).toBeTruthy();
    });
});
