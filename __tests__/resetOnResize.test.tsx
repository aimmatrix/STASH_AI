/**
 * components/ResetOnResize.tsx: an always-mounted closed bottom sheet is rebuilt when the
 * window's width changes (rotation, iPad resize, a foldable opening), so it cannot keep a stale
 * closed position and sit half open. A height-only change keeps it, so an open sheet keeps what
 * was typed. The child's own ref still reaches it.
 */
import React from 'react';
import { render } from '@testing-library/react-native';
import { View } from 'react-native';
import { ResetOnResize } from '../components/ResetOnResize';

const mounts = jest.fn();
function Sheet() {
    React.useEffect(() => { mounts(); }, []);
    return <View testID="sheet" />;
}
const ProbeWithRef = React.forwardRef<View>((_props, ref) => <View ref={ref} testID="probe" />);

let mockWindow = { width: 744, height: 1133, scale: 2, fontScale: 1 };
jest.spyOn(jest.requireActual('react-native'), 'useWindowDimensions').mockImplementation(() => mockWindow);

beforeEach(() => { mounts.mockClear(); mockWindow = { width: 744, height: 1133, scale: 2, fontScale: 1 }; });

test('rebuilds the sheet when the width changes, not when only the height does', () => {
    const ui = render(<ResetOnResize><Sheet /></ResetOnResize>);
    expect(mounts).toHaveBeenCalledTimes(1);
    mockWindow = { ...mockWindow, height: 900 };
    ui.rerender(<ResetOnResize><Sheet /></ResetOnResize>);
    expect(mounts).toHaveBeenCalledTimes(1);
    mockWindow = { ...mockWindow, width: 1133, height: 744 };
    ui.rerender(<ResetOnResize><Sheet /></ResetOnResize>);
    expect(mounts).toHaveBeenCalledTimes(2);
});

test('the child keeps its ref', () => {
    const ref = React.createRef<View>();
    render(<ResetOnResize><ProbeWithRef ref={ref} /></ResetOnResize>);
    expect(ref.current).toBeTruthy();
});
