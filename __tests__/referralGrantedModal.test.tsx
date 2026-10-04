import React from 'react';
import { Linking, Platform } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';

jest.mock('lucide-react-native', () => {
    const { View } = require('react-native');
    return { Gift: View, X: View };
});
jest.mock('../lib/supabase', () => ({ supabase: {} }));

import { ReferralGrantedModal } from '../components/referral/ReferralGrantedModal';

const trial = { kind: 'trial' as const, trialDays: 7 };
const URL = 'https://apps.apple.com/redeem?ctx=offercodes&id=6760971684&code=STASHFRIENDWEEK';

function setPlatform(os: 'ios' | 'android') {
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
}
const realOS = Platform.OS;
afterAll(() => setPlatform(realOS as 'ios' | 'android'));

describe('ReferralGrantedModal trial primary action', () => {
    let open: jest.SpyInstance;
    beforeEach(() => { open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never); });
    afterEach(() => open.mockRestore());

    it('iOS opens the App Store offer-code sheet, not the paywall', () => {
        setPlatform('ios');
        const onStartTrial = jest.fn();
        const onOfferCodeOpened = jest.fn();
        const { getByText } = render(
            <ReferralGrantedModal visible payload={trial} onDismiss={jest.fn()} onStartTrial={onStartTrial} onOfferCodeOpened={onOfferCodeOpened} />,
        );
        fireEvent.press(getByText('Start my free week'));
        expect(open).toHaveBeenCalledWith(URL);
        expect(onOfferCodeOpened).toHaveBeenCalledTimes(1);
        expect(onStartTrial).not.toHaveBeenCalled();
    });

    it('Android keeps the paywall', () => {
        setPlatform('android');
        const onStartTrial = jest.fn();
        const { getByText } = render(
            <ReferralGrantedModal visible payload={trial} onDismiss={jest.fn()} onStartTrial={onStartTrial} />,
        );
        fireEvent.press(getByText('Start my free week'));
        expect(onStartTrial).toHaveBeenCalledTimes(1);
        expect(open).not.toHaveBeenCalled();
    });

    it('iOS falls back to the paywall if the URL cannot open', async () => {
        setPlatform('ios');
        open.mockRejectedValue(new Error('no'));
        const onStartTrial = jest.fn();
        const { getByText } = render(
            <ReferralGrantedModal visible payload={trial} onDismiss={jest.fn()} onStartTrial={onStartTrial} />,
        );
        fireEvent.press(getByText('Start my free week'));
        await Promise.resolve(); await Promise.resolve();
        expect(onStartTrial).toHaveBeenCalledTimes(1);
    });
});
