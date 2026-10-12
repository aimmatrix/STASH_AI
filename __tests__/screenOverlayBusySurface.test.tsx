/**
 * An open ScreenOverlay registers itself as a busy surface on the analytics bus,
 * so the optional feedback card (components/FeedbackPromptCard.tsx) can never
 * appear over a sheet. Two overlays open at once stay busy until both close.
 */
import React from 'react';
import { render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ScreenOverlay } from '../components/ScreenOverlay';
import {
    __busySurfaceCountForTests,
    __resetAnalyticsBusForTests,
    isAnyBusySurfaceVisible,
} from '../lib/analyticsBus';

const noop = () => {};

function Sheet({ visible, label }: { visible: boolean; label: string }) {
    return (
        <ScreenOverlay visible={visible} onRequestClose={noop}>
            <Text>{label}</Text>
        </ScreenOverlay>
    );
}

beforeEach(() => __resetAnalyticsBusForTests());

describe('ScreenOverlay busy surface', () => {
    it('is not busy while hidden', () => {
        render(<Sheet visible={false} label="a" />);
        expect(isAnyBusySurfaceVisible()).toBe(false);
    });

    it('is busy while visible and clears on hide and on unmount', () => {
        const view = render(<Sheet visible label="a" />);
        expect(isAnyBusySurfaceVisible()).toBe(true);
        view.rerender(<Sheet visible={false} label="a" />);
        expect(isAnyBusySurfaceVisible()).toBe(false);
        view.rerender(<Sheet visible label="a" />);
        expect(isAnyBusySurfaceVisible()).toBe(true);
        view.unmount();
        expect(isAnyBusySurfaceVisible()).toBe(false);
    });

    it('two open overlays stay busy until both close', () => {
        const view = render(
            <>
                <Sheet visible label="a" />
                <Sheet visible label="b" />
            </>,
        );
        view.rerender(
            <>
                <Sheet visible={false} label="a" />
                <Sheet visible label="b" />
            </>,
        );
        expect(isAnyBusySurfaceVisible()).toBe(true);
        view.rerender(
            <>
                <Sheet visible={false} label="a" />
                <Sheet visible={false} label="b" />
            </>,
        );
        expect(isAnyBusySurfaceVisible()).toBe(false);
    });

    it('leaves nothing registered after many mount / show / unmount cycles (each mount has a new id)', () => {
        for (let i = 0; i < 25; i += 1) {
            const view = render(<Sheet visible label={`s${i}`} />);
            expect(__busySurfaceCountForTests()).toBe(1);
            view.unmount();
        }
        expect(__busySurfaceCountForTests()).toBe(0);
        expect(isAnyBusySurfaceVisible()).toBe(false);
    });
});
