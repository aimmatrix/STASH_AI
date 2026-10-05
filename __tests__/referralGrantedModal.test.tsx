import React from 'react';
import { Alert, Linking, Platform } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { getCurrentOffering } from '../lib/subscription';

import { ReferralGrantedModal } from '../components/referral/ReferralGrantedModal';

jest.mock('lucide-react-native', () => {
    const { View } = require('react-native');
    return { Gift: View, X: View };
});
jest.mock('../lib/supabase', () => ({ supabase: {} }));

jest.mock('react-native-purchases', () => ({
    PACKAGE_TYPE: { MONTHLY: 'MONTHLY', ANNUAL: 'ANNUAL' },
}));
jest.mock('../lib/subscription', () => ({
    getCurrentOffering: jest.fn(), isExpoGo: false,
    isLifetimePackage: (pkg: { packageType: string }) => pkg.packageType === 'LIFETIME',
}));
jest.mock('../lib/studentVerification', () => ({ getStudentStatus: jest.fn().mockResolvedValue(null) }));
jest.mock('../lib/promoOffer', () => ({ loadPromoOffer: jest.fn().mockResolvedValue(null) }));
const offering = getCurrentOffering as jest.Mock;
const pkg = (packageType: string, freeDays: number | null, paidIntro = false) => ({
    identifier: packageType,
    packageType,
    product: {
        identifier: packageType,
        priceString: packageType === 'ANNUAL' ? '£49.99' : '£6.99',
        defaultOption: {
            freePhase: freeDays ? { price: { amountMicros: 0 }, billingPeriod: { iso8601: `P${freeDays}D` } } : null,
            introPhase: paidIntro ? { price: { amountMicros: 3990000 } } : null,
        },
    },
});

const trial = { kind: 'trial' as const, trialDays: 7, userId: 'u1' };
const URL = 'https://apps.apple.com/redeem?ctx=offercodes&id=6760971684&code=STASHFRIENDWEEK';

function setPlatform(os: 'ios' | 'android') {
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
}
const realOS = Platform.OS;
afterAll(() => setPlatform(realOS as 'ios' | 'android'));

describe('ReferralGrantedModal trial primary action', () => {
    let open: jest.SpyInstance;
    beforeEach(() => { offering.mockReset(); offering.mockResolvedValue(null); open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never); });
    afterEach(() => open.mockRestore());

    it('iOS opens the App Store offer-code sheet, not the paywall', async () => {
        setPlatform('ios');
        const onStartTrial = jest.fn();
        const onOfferCodeOpened = jest.fn();
        const { getByText } = render(
            <ReferralGrantedModal visible payload={trial} onDismiss={jest.fn()} onStartTrial={onStartTrial} onOfferCodeOpened={onOfferCodeOpened} />,
        );
        fireEvent.press(getByText('Start my free week'));
        await waitFor(() => expect(open).toHaveBeenCalledWith(URL));
        expect(onOfferCodeOpened).toHaveBeenCalledTimes(1);
        expect(onStartTrial).not.toHaveBeenCalled();
    });

    it('Android advertises the real yearly trial even though monthly is paid immediately', async () => {
        setPlatform('android');
        offering.mockResolvedValue({ availablePackages: [pkg('MONTHLY', null, true), pkg('ANNUAL', 7)] });
        const onStartTrial = jest.fn();
        const screen = render(<ReferralGrantedModal visible payload={trial} onDismiss={jest.fn()} onStartTrial={onStartTrial} />);
        fireEvent.press(await screen.findByText('Try Pro free for 7 days'));
        expect(screen.getByText('Then £49.99 a year. Cancel anytime.')).toBeTruthy();
        expect(screen.queryByText('Start my free week')).toBeNull();
        expect(onStartTrial).toHaveBeenCalledTimes(1);
        expect(open).not.toHaveBeenCalled();
    });

    it.each([
        [pkg('MONTHLY', null, true)],
        [pkg('MONTHLY', 7), pkg('ANNUAL', null)],
        [pkg('ANNUAL', 7, true)],
        [pkg('LIFETIME', null), pkg('ANNUAL', 7)],
    ])('Android makes no promise when the default purchase has no real trial: %j', async (...packages) => {
        setPlatform('android');
        offering.mockResolvedValue({ availablePackages: packages });
        const onStartTrial = jest.fn();
        const screen = render(<ReferralGrantedModal visible payload={trial} onDismiss={jest.fn()} onStartTrial={onStartTrial} />);
        await waitFor(() => expect(offering).toHaveBeenCalled());
        // Flush the async offer read; the safe fallback must stay in place.
        await waitFor(() => expect(screen.getByText('View Pro plans')).toBeTruthy());
        expect(screen.queryByText(/free week|free trial|Try Pro free/)).toBeNull();
        fireEvent.press(screen.getByText('View Pro plans'));
        expect(onStartTrial).toHaveBeenCalledTimes(1);
        expect(open).not.toHaveBeenCalled();
    });

    it('Android uses the actual duration, not the referral payload week', async () => {
        setPlatform('android');
        offering.mockResolvedValue({ availablePackages: [pkg('ANNUAL', 3)] });
        const screen = render(<ReferralGrantedModal visible payload={trial} onDismiss={jest.fn()} />);
        expect(await screen.findByText('Try Pro free for 3 days')).toBeTruthy();
        expect(screen.queryByText(/free week/)).toBeNull();
    });

    it.each(['loading', 'error'])('Android makes no trial promise on %s', async (state) => {
        setPlatform('android');
        if (state === 'loading') offering.mockReturnValue(new Promise(() => {}));
        else offering.mockRejectedValue(new Error('offline'));
        const screen = render(<ReferralGrantedModal visible payload={trial} onDismiss={jest.fn()} />);
        await waitFor(() => expect(offering).toHaveBeenCalled());
        expect(screen.getByText('View Pro plans')).toBeTruthy();
        expect(screen.queryByText(/free week|free trial/)).toBeNull();
    });

    it('iOS explains a failed URL and retries redemption without opening a paid paywall', async () => {
        setPlatform('ios');
        open.mockRejectedValueOnce(new Error('no'));
        const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
        const onStartTrial = jest.fn();
        const onOfferCodeFailed = jest.fn();
        const { getByText } = render(
            <ReferralGrantedModal visible payload={trial} onDismiss={jest.fn()} onStartTrial={onStartTrial} onOfferCodeFailed={onOfferCodeFailed} />,
        );
        fireEvent.press(getByText('Start my free week'));
        await waitFor(() => expect(alert).toHaveBeenCalled());
        expect(onStartTrial).not.toHaveBeenCalled();
        expect(onOfferCodeFailed).toHaveBeenCalledTimes(1);
        expect(alert.mock.calls[0][0]).toBe("Couldn't open the App Store");
        alert.mock.calls[0][2]?.find(button => button.text === 'Try again')?.onPress?.();
        await waitFor(() => expect(open).toHaveBeenCalledTimes(2));
        alert.mockRestore();
    });
});
