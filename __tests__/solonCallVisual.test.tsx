import React from 'react';
import { act, render } from '@testing-library/react-native';
import { SolonCallVisual } from '../components/SolonCallVisual';

jest.mock('../components/SolonOrb', () => ({
    SolonOrb: (props: { state: string }) => {
        // Load within the Jest factory so the native orb can be isolated.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { View } = require('react-native');
        return <View testID={`fallback-orb-${props.state}`}/>;
    },
}));
const hidden = { includeHiddenElements: true };
describe('native call visual integration', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());
    it('replaces the orb with the selected character, follows turn states, and keeps speaking through mute', () => {
        const q = render(<SolonCallVisual character="gen_z_bestie" state="listening" energy={0}/>);
        expect(q.getByTestId('solon-avatar-gen_z_bestie-listening', hidden)).toBeTruthy();
        q.rerender(<SolonCallVisual character="gen_z_bestie" state="speaking" muted energy={0.8}/>);
        expect(q.getByTestId('solon-avatar-gen_z_bestie-talking', hidden)).toBeTruthy();
        q.rerender(<SolonCallVisual character="gen_z_bestie" state="processing"/>);
        expect(q.getByTestId('solon-avatar-gen_z_bestie-thinking', hidden)).toBeTruthy();
    });
    it('holds the lookup across filler speech and processing, then clears it on listening or error', () => {
        const q = render(<SolonCallVisual character="wise_shifu" state="speaking" checkingFinances/>);
        act(() => jest.advanceTimersByTime(600));
        expect(q.getByTestId('solon-finance-wise_shifu', hidden)).toBeTruthy();
        q.rerender(<SolonCallVisual character="wise_shifu" state="processing" checkingFinances/>);
        expect(q.getByTestId('solon-finance-wise_shifu', hidden)).toBeTruthy();
        q.rerender(<SolonCallVisual character="wise_shifu" state="listening" checkingFinances/>);
        expect(q.queryByTestId('solon-finance-wise_shifu', hidden)).toBeNull();
        q.rerender(<SolonCallVisual character="wise_shifu" state="error" checkingFinances/>);
        expect(q.queryByTestId('solon-finance-wise_shifu', hidden)).toBeNull();
        expect(q.getByTestId('solon-avatar-wise_shifu-offline', hidden)).toBeTruthy();
    });
    it('supports a static lookup under Reduce Motion', () => {
        const q = render(<SolonCallVisual character="desi_aunty" state="processing" checkingFinances reduceMotion/>);
        expect(q.getByTestId('solon-finance-desi_aunty', hidden)).toBeTruthy();
    });
    it('keeps Recap’s existing orb and mute behavior', () => {
        const q = render(<SolonCallVisual character="recap" state="speaking" muted/>);
        expect(q.getByTestId('fallback-orb-speaking')).toBeTruthy();
        q.rerender(<SolonCallVisual character="recap" state="listening" muted/>);
        expect(q.getByTestId('fallback-orb-idle')).toBeTruthy();
    });
});
