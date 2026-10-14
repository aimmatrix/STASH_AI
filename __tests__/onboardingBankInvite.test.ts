/**
 * __tests__/onboardingBankInvite.test.ts
 *
 * The pure rules behind the onboarding bank-link invitation: who may see it,
 * which country is offered, and which calm sentence each failure gets.
 */
import {
    BankLinkTimeoutError,
    TRUELAYER_INVITE_COUNTRIES,
    classifyBankLinkError,
    decideBankInvite,
    resolveInviteCountry,
    withDeadline,
    type BankInviteInputs,
} from '../lib/banking/onboardingBankInvite';

const ELIGIBLE: BankInviteInputs = {
    providerAvailable: true,
    isRealAccount: true,
    planSaved: true,
    isPro: true,
    online: true,
    hasConnection: false,
    country: 'GB',
};

describe('decideBankInvite', () => {
    it('shows for a real, new, Pro, online account with no bank in a covered country', () => {
        expect(decideBankInvite(ELIGIBLE)).toEqual({ show: true, country: 'GB' });
    });

    it.each<[string, Partial<BankInviteInputs>, string]>([
        ['production flags off', { providerAvailable: false }, 'provider_off'],
        ['provider flag unknown', { providerAvailable: null }, 'provider_off'],
        ['anonymous / signed out', { isRealAccount: false }, 'no_account'],
        ['account status unknown', { isRealAccount: undefined }, 'no_account'],
        ['already-onboarded account (plan not just saved)', { planSaved: false }, 'not_new'],
        ['not Pro', { isPro: false }, 'not_pro'],
        ['offline', { online: false }, 'offline'],
        ['a bank is already linked', { hasConnection: true }, 'has_connection'],
        ['no country', { country: null }, 'region'],
        ['a country TrueLayer does not cover', { country: 'US' }, 'region'],
        ['Pro not read yet', { isPro: null }, 'unknown'],
        ['connections not read yet', { hasConnection: undefined }, 'unknown'],
    ])('hides for %s', (_label, over, reason) => {
        expect(decideBankInvite({ ...ELIGIBLE, ...over })).toEqual({ show: false, reason });
    });

    it('with production flags (everything off) is always provider_off', () => {
        expect(decideBankInvite({
            providerAvailable: false, isRealAccount: true, planSaved: true, isPro: true,
            online: true, hasConnection: false, country: 'GB',
        })).toEqual({ show: false, reason: 'provider_off' });
    });

    it('a sync answer wins over an async one (offline before not Pro)', () => {
        expect(decideBankInvite({ ...ELIGIBLE, online: false, isPro: false })).toEqual({ show: false, reason: 'offline' });
    });

    it('treats an all-unknown input as hidden', () => {
        expect(decideBankInvite({} as BankInviteInputs).show).toBe(false);
    });
});

describe('resolveInviteCountry', () => {
    it.each<[string, { deviceRegion?: string | null; currency?: string | null }, string | null]>([
        ['a covered device region', { deviceRegion: 'FR', currency: 'GBP' }, 'FR'],
        ['lower-case region', { deviceRegion: 'de' }, 'DE'],
        ['GBP with an uncovered region', { deviceRegion: 'US', currency: 'GBP' }, 'GB'],
        ['GBP with no region', { currency: 'GBP' }, 'GB'],
        ['EUR alone is ambiguous', { currency: 'EUR' }, null],
        ['EUR with an uncovered region', { deviceRegion: 'US', currency: 'EUR' }, null],
        ['EUR with a covered euro region', { deviceRegion: 'NL', currency: 'EUR' }, 'NL'],
        ['USD', { deviceRegion: 'US', currency: 'USD' }, null],
        ['nothing', {}, null],
    ])('%s', (_label, input, expected) => {
        expect(resolveInviteCountry(input)).toBe(expected);
    });

    it('only ever returns a country the Connected accounts picker offers', () => {
        for (const { code } of TRUELAYER_INVITE_COUNTRIES) {
            expect(resolveInviteCountry({ deviceRegion: code })).toBe(code);
        }
    });
});

describe('classifyBankLinkError', () => {
    const connectError = (code: string, message: string, providerError?: string) =>
        Object.assign(new Error(message), { name: 'BankConnectError', code, providerError });

    it.each<[string, unknown, string]>([
        ['user cancelled', connectError('cancelled', 'Bank link cancelled before completion.'), 'cancelled'],
        ['dismissed browser (same code)', connectError('cancelled', 'dismissed'), 'cancelled'],
        ['access_denied from the provider', connectError('invalid_callback', 'TrueLayer returned an error: access_denied', 'access_denied'), 'denied'],
        ['access_denied only in the message (older throw)', connectError('invalid_callback', 'TrueLayer returned an error: access_denied — User denied'), 'denied'],
        ['state mismatch', connectError('invalid_callback', 'Callback state mismatch — your link request expired or was tampered with.'), 'expired'],
        ['provider says expired', connectError('invalid_callback', 'x', 'request_expired'), 'expired'],
        ['pro required (402)', connectError('pro_required', 'Pro required'), 'pro_required'],
        ['our own deadline', new BankLinkTimeoutError(), 'timeout'],
        ['network failure', connectError('unknown', 'Network request failed'), 'offline'],
        ['fetch failure from supabase-js', connectError('unknown', 'FunctionsFetchError: Failed to send a request'), 'offline'],
        ['5xx from an edge function', connectError('unknown', 'Edge fn truelayer-auth-url failed (status 503)'), 'unavailable'],
        ['provider server_error', connectError('invalid_callback', 'x', 'server_error'), 'unavailable'],
        ['missing code or state', connectError('invalid_callback', 'Callback missing code or state.'), 'unavailable'],
        ['401 auth', connectError('auth', 'Auth failed'), 'unavailable'],
        ['an unknown thing', 'boom', 'unavailable'],
        ['null', null, 'unavailable'],
    ])('%s', (_label, err, expected) => {
        expect(classifyBankLinkError(err)).toBe(expected);
    });
});

describe('withDeadline', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('resolves with the value when the promise wins', async () => {
        await expect(withDeadline(Promise.resolve(7), 1000)).resolves.toBe(7);
    });

    it('passes the promise’s own rejection through', async () => {
        await expect(withDeadline(Promise.reject(new Error('nope')), 1000)).rejects.toThrow('nope');
    });

    it('rejects with the timeout marker when the promise is slow', async () => {
        const slow = new Promise<never>(() => {});
        const result = withDeadline(slow, 1000);
        const caught = result.catch((e) => e);
        jest.advanceTimersByTime(1000);
        const err = await caught;
        expect(err).toBeInstanceOf(BankLinkTimeoutError);
        expect(classifyBankLinkError(err)).toBe('timeout');
    });
});
