import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Pressable } from '../components/Pressable';

jest.mock('../lib/i18n/translationStore', () => ({
    ...jest.requireActual('../lib/i18n/translationStore'), translateUiString: (s: string) => s }));

it('resolves hover and press state while forwarding the caller’s handlers', () => {
    const onHoverIn = jest.fn();
    const onHoverOut = jest.fn();
    const ui = render(<Pressable testID="button" onHoverIn={onHoverIn} onHoverOut={onHoverOut}>
        {({ pressed, hovered }) => <Text>{`${pressed}:${hovered}`}</Text>}
    </Pressable>);
    expect(ui.getByText('false:false')).toBeTruthy();
    fireEvent(ui.getByTestId('button'), 'hoverIn', {});
    expect(ui.getByText('false:true')).toBeTruthy();
    fireEvent(ui.getByTestId('button'), 'pressIn', {});
    expect(ui.getByText('true:true')).toBeTruthy();
    fireEvent(ui.getByTestId('button'), 'pressOut', {});
    fireEvent(ui.getByTestId('button'), 'hoverOut', {});
    expect(ui.getByText('false:false')).toBeTruthy();
    expect(onHoverIn).toHaveBeenCalledTimes(1);
    expect(onHoverOut).toHaveBeenCalledTimes(1);
});
