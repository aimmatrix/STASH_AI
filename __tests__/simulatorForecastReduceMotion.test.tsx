import React from 'react';
import { render } from '@testing-library/react-native';

// The what-if simulator's loader loops forever. With Reduce Motion it must
// render a still frame and never start the repeat.
const mockReduced = { value: false };
const mockWithRepeat = jest.fn((animation: unknown) => animation);

jest.mock('react-native-reanimated', () => {
    const actual = jest.requireActual('react-native-reanimated/mock');
    return {
        ...actual,
        useReducedMotion: () => mockReduced.value,
        withRepeat: (...args: unknown[]) => mockWithRepeat(...(args as [unknown])),
    };
});

import { SimulatorForecast } from '../components/animations/SimulatorForecast';

describe('SimulatorForecast Reduce Motion', () => {
    beforeEach(() => mockWithRepeat.mockClear());

    it('never starts the loop when Reduce Motion is on', () => {
        mockReduced.value = true;
        const view = render(<SimulatorForecast />);
        expect(mockWithRepeat).not.toHaveBeenCalled();
        view.unmount();
    });

    it('loops when Reduce Motion is off', () => {
        mockReduced.value = false;
        const view = render(<SimulatorForecast />);
        expect(mockWithRepeat).toHaveBeenCalledTimes(1);
        view.unmount();
    });
});
