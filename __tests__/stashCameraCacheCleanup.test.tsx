/**
 * components/StashCamera.tsx: the scan screens promise a photo is read and
 * never kept. Every frame the camera captures lands in the app's cache, so a
 * frame that is removed, retaken, cancelled or left behind when the camera
 * closes is deleted. A frame handed to the caller is the caller's to delete.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

const mockDelete = jest.fn(async (_uri: string, _opts?: unknown) => undefined);
let mockShotCount = 0;

jest.mock('expo-file-system/legacy', () => ({
    cacheDirectory: 'file:///cache/',
    deleteAsync: (uri: string, opts?: unknown) => mockDelete(uri, opts),
}));
jest.mock('expo-camera', () => {
    const ReactLib = jest.requireActual('react');
    const { View } = jest.requireActual('react-native');
    const CameraView = ReactLib.forwardRef((_props: unknown, ref: unknown) => {
        ReactLib.useImperativeHandle(ref, () => ({
            takePictureAsync: async () => {
                mockShotCount += 1;
                return { uri: `file:///cache/Camera/shot-${mockShotCount}.jpg`, width: 10, height: 10 };
            },
        }));
        return ReactLib.createElement(View, null);
    });
    return {
        CameraView,
        useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
    };
});
jest.mock('expo-image-picker', () => { throw new Error('not in this test'); });
jest.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));

import { StashCamera } from '../components/StashCamera';

const deleted = () => mockDelete.mock.calls.map((c) => c[0]);

async function press(ui: ReturnType<typeof render>, testID: string) {
    await act(async () => {
        fireEvent.press(ui.getByTestId(testID));
        await Promise.resolve();
    });
}

beforeEach(() => {
    mockDelete.mockClear();
    mockShotCount = 0;
});

describe('StashCamera deletes the frames it never hands over', () => {
    it('a removed page and a cancelled run are deleted', async () => {
        const onDone = jest.fn();
        const onCancel = jest.fn();
        const ui = render(<StashCamera mode="statement" subject="Statement" maxShots={3} onDone={onDone} onCancel={onCancel} />);
        await press(ui, 'stash-camera-shutter');
        await press(ui, 'stash-camera-shutter');
        await press(ui, 'stash-camera-remove-0');
        expect(deleted()).toEqual(['file:///cache/Camera/shot-1.jpg']);

        await press(ui, 'stash-camera-close');
        expect(onCancel).toHaveBeenCalledTimes(1);
        expect(deleted()).toEqual(['file:///cache/Camera/shot-1.jpg', 'file:///cache/Camera/shot-2.jpg']);
        expect(onDone).not.toHaveBeenCalled();
    });

    it('a retake deletes the first photo; the used one is handed over, not deleted', async () => {
        const onDone = jest.fn();
        const ui = render(<StashCamera mode="receipt" subject="Receipt" onDone={onDone} onCancel={jest.fn()} />);
        await press(ui, 'stash-camera-shutter');
        await press(ui, 'stash-camera-retake');
        expect(deleted()).toEqual(['file:///cache/Camera/shot-1.jpg']);

        await press(ui, 'stash-camera-shutter');
        await press(ui, 'stash-camera-use');
        expect(onDone).toHaveBeenCalledWith([{ uri: 'file:///cache/Camera/shot-2.jpg', width: 10, height: 10 }]);
        ui.unmount();
        expect(deleted()).not.toContain('file:///cache/Camera/shot-2.jpg');
    });

    it('closing any other way (unmount) deletes what was captured', async () => {
        const ui = render(<StashCamera mode="statement" subject="Statement" maxShots={3} onDone={jest.fn()} onCancel={jest.fn()} />);
        await press(ui, 'stash-camera-shutter');
        ui.unmount();
        expect(deleted()).toEqual(['file:///cache/Camera/shot-1.jpg']);
    });

    it('a finished multi-page run hands every page over and deletes none', async () => {
        const onDone = jest.fn();
        const ui = render(<StashCamera mode="statement" subject="Statement" maxShots={3} onDone={onDone} onCancel={jest.fn()} />);
        await press(ui, 'stash-camera-shutter');
        await press(ui, 'stash-camera-shutter');
        await press(ui, 'stash-camera-done');
        expect(onDone.mock.calls[0][0]).toHaveLength(2);
        ui.unmount();
        expect(deleted()).toEqual([]);
    });
});
