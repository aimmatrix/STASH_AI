/**
 * syncAnalyticsTraits: person props for market segmentation and the internal
 * flag (W8). Each input falls back on its own (profile → device), and a failed
 * profile read (before migration 20260923100200) still sends a market but
 * never an is_internal it could not read.
 */

const mockMaybeSingle = jest.fn();
const mockSelect = jest.fn();
const mockEq = jest.fn();
const mockFrom = jest.fn();
const mockGetSession = jest.fn();
jest.mock('../lib/supabase', () => ({
    supabase: {
        from: (...args: unknown[]) => mockFrom(...args),
        auth: { getSession: () => mockGetSession() },
    },
}));

const mockSetPersonProps = jest.fn();
jest.mock('../lib/analytics', () => ({
    setPersonProps: (...args: unknown[]) => mockSetPersonProps(...args),
}));

const mockTimezone = jest.fn<string | null, []>();
jest.mock('../lib/timezoneSync', () => ({
    getDeviceTimezone: () => mockTimezone(),
}));

const mockLocales = jest.fn<{ regionCode?: string | null }[], []>();
jest.mock('expo-localization', () => ({
    getLocales: () => mockLocales(),
}));

const mockRegister = jest.fn();
jest.mock('../lib/posthog', () => ({
    posthog: { register: (...args: unknown[]) => mockRegister(...args) },
}));

import { registerDeviceMarket, syncAnalyticsTraits } from '../lib/analyticsTraits';

function profileReturns(result: { data: unknown; error: unknown }) {
    mockMaybeSingle.mockResolvedValue(result);
}

beforeEach(() => {
    jest.clearAllMocks();
    mockFrom.mockReturnValue({ select: mockSelect });
    mockSelect.mockReturnValue({ eq: mockEq });
    mockEq.mockReturnValue({ maybeSingle: mockMaybeSingle });
    mockTimezone.mockReturnValue('America/New_York');
    mockLocales.mockReturnValue([{ regionCode: 'US' }]);
    signedInAs('user-1');
});

function signedInAs(id: string | null) {
    mockGetSession.mockResolvedValue({ data: { session: id ? { user: { id } } : null }, error: null });
}

describe('syncAnalyticsTraits', () => {
    it('reads only the four trait columns for this user', async () => {
        profileReturns({ data: { is_internal: false, timezone: 'Europe/London', region_code: null, currency_code: 'GBP' }, error: null });
        await syncAnalyticsTraits('user-1');
        expect(mockFrom).toHaveBeenCalledWith('profiles');
        expect(mockSelect).toHaveBeenCalledWith('is_internal, timezone, region_code, currency_code');
        expect(mockEq).toHaveBeenCalledWith('id', 'user-1');
    });

    it('sends the profile market and the internal flag', async () => {
        profileReturns({ data: { is_internal: true, timezone: 'Europe/London', region_code: 'US', currency_code: 'USD' }, error: null });
        await syncAnalyticsTraits('user-1');
        expect(mockSetPersonProps).toHaveBeenCalledTimes(1);
        expect(mockSetPersonProps).toHaveBeenCalledWith({ market: 'uk', is_internal: true });
    });

    it('sends is_internal false too, because it is a real answer', async () => {
        profileReturns({ data: { is_internal: false, timezone: 'Asia/Dubai', region_code: null, currency_code: null }, error: null });
        await syncAnalyticsTraits('user-1');
        expect(mockSetPersonProps).toHaveBeenCalledWith({ market: 'other', is_internal: false });
    });

    it('falls back to the device timezone when the profile has none', async () => {
        mockTimezone.mockReturnValue('Europe/Belfast');
        profileReturns({ data: { is_internal: false, timezone: null, region_code: 'US', currency_code: 'USD' }, error: null });
        await syncAnalyticsTraits('user-1');
        expect(mockSetPersonProps).toHaveBeenCalledWith({ market: 'uk', is_internal: false });
    });

    it('treats a blank profile timezone as missing', async () => {
        mockTimezone.mockReturnValue('Europe/London');
        profileReturns({ data: { is_internal: false, timezone: '  ', region_code: null, currency_code: null }, error: null });
        await syncAnalyticsTraits('user-1');
        expect(mockSetPersonProps).toHaveBeenCalledWith({ market: 'uk', is_internal: false });
    });

    it('falls back to the profile region, then the device region, when no timezone is known', async () => {
        mockTimezone.mockReturnValue(null);
        profileReturns({ data: { is_internal: false, timezone: null, region_code: 'gb', currency_code: null }, error: null });
        await syncAnalyticsTraits('user-1');
        expect(mockSetPersonProps).toHaveBeenLastCalledWith({ market: 'uk', is_internal: false });

        mockLocales.mockReturnValue([{ regionCode: 'GB' }]);
        profileReturns({ data: { is_internal: false, timezone: null, region_code: null, currency_code: null }, error: null });
        await syncAnalyticsTraits('user-1');
        expect(mockSetPersonProps).toHaveBeenLastCalledWith({ market: 'uk', is_internal: false });
    });

    it('uses the profile currency only when nothing else is known, and GBP alone is not UK', async () => {
        mockTimezone.mockReturnValue(null);
        mockLocales.mockReturnValue([]);
        profileReturns({ data: { is_internal: false, timezone: null, region_code: null, currency_code: 'EUR' }, error: null });
        await syncAnalyticsTraits('user-1');
        expect(mockSetPersonProps).toHaveBeenLastCalledWith({ market: 'other', is_internal: false });

        profileReturns({ data: { is_internal: false, timezone: null, region_code: null, currency_code: 'GBP' }, error: null });
        await syncAnalyticsTraits('user-1');
        expect(mockSetPersonProps).toHaveBeenLastCalledWith({ market: 'unknown', is_internal: false });
    });

    it('before the migration (select error), uses the device and omits is_internal', async () => {
        mockTimezone.mockReturnValue('Europe/London');
        profileReturns({ data: null, error: { code: '42703', message: 'column profiles.is_internal does not exist' } });
        await syncAnalyticsTraits('user-1');
        expect(mockSetPersonProps).toHaveBeenCalledWith({ market: 'uk' });
    });

    it('omits is_internal when the column is not a boolean', async () => {
        profileReturns({ data: { is_internal: null, timezone: 'Europe/London', region_code: null, currency_code: null }, error: null });
        await syncAnalyticsTraits('user-1');
        expect(mockSetPersonProps).toHaveBeenCalledWith({ market: 'uk' });
    });

    it('never throws when the read or the device lookups throw', async () => {
        mockMaybeSingle.mockRejectedValue(new Error('offline'));
        mockTimezone.mockReturnValue(null);
        mockLocales.mockImplementation(() => { throw new Error('no native module'); });
        await expect(syncAnalyticsTraits('user-1')).resolves.toBeUndefined();
        expect(mockSetPersonProps).toHaveBeenCalledWith({ market: 'unknown' });

        mockSetPersonProps.mockImplementationOnce(() => { throw new Error('posthog'); });
        await expect(syncAnalyticsTraits('user-1')).resolves.toBeUndefined();
    });

    it('does nothing without a user id', async () => {
        await syncAnalyticsTraits('');
        expect(mockFrom).not.toHaveBeenCalled();
        expect(mockSetPersonProps).not.toHaveBeenCalled();
    });

    it('sends states only: never an email, amount or raw profile value', async () => {
        profileReturns({ data: { is_internal: false, timezone: 'Europe/London', region_code: 'GB', currency_code: 'GBP' }, error: null });
        await syncAnalyticsTraits('user-1');
        const [payload] = mockSetPersonProps.mock.calls[0];
        expect(Object.keys(payload).sort()).toEqual(['is_internal', 'market']);
    });
    describe('identity after the read', () => {
        it('sets nothing when the user signed out while the read was in flight', async () => {
            let finishRead: (value: unknown) => void = () => {};
            mockMaybeSingle.mockReturnValue(new Promise((resolve) => { finishRead = resolve; }));
            const pending = syncAnalyticsTraits('user-1');
            // AuthContext's SIGNED_OUT: session gone, PostHog reset to a new anonymous person.
            signedInAs(null);
            finishRead({ data: { is_internal: true, timezone: 'Europe/London', region_code: null, currency_code: null }, error: null });
            await pending;
            expect(mockSetPersonProps).not.toHaveBeenCalled();
        });

        it('sets nothing when another account signed in meanwhile', async () => {
            profileReturns({ data: { is_internal: true, timezone: 'Europe/London', region_code: null, currency_code: null }, error: null });
            signedInAs('user-2');
            await syncAnalyticsTraits('user-1');
            expect(mockSetPersonProps).not.toHaveBeenCalled();
        });

        it('sets nothing when the session cannot be read', async () => {
            profileReturns({ data: { is_internal: false, timezone: 'Europe/London', region_code: null, currency_code: null }, error: null });
            mockGetSession.mockRejectedValue(new Error('storage'));
            await expect(syncAnalyticsTraits('user-1')).resolves.toBeUndefined();
            expect(mockSetPersonProps).not.toHaveBeenCalled();
        });

        it('checks the session after the read, not before it', async () => {
            profileReturns({ data: { is_internal: false, timezone: 'Europe/London', region_code: null, currency_code: null }, error: null });
            await syncAnalyticsTraits('user-1');
            expect(mockGetSession).toHaveBeenCalledTimes(1);
            expect(mockMaybeSingle.mock.invocationCallOrder[0])
                .toBeLessThan(mockGetSession.mock.invocationCallOrder[0]);
            expect(mockSetPersonProps).toHaveBeenCalledWith({ market: 'uk', is_internal: false });
        });
    });
});

describe('registerDeviceMarket (market_device super property)', () => {
    it('registers the device market so pre-sign-up onboarding events carry it', () => {
        mockTimezone.mockReturnValue('Europe/London');
        registerDeviceMarket();
        expect(mockRegister).toHaveBeenCalledWith({ market_device: 'uk' });
    });

    it('falls back to the locale region, then unknown', () => {
        mockTimezone.mockReturnValue(null);
        mockLocales.mockReturnValue([{ regionCode: 'GB' }]);
        registerDeviceMarket();
        expect(mockRegister).toHaveBeenLastCalledWith({ market_device: 'uk' });
        mockLocales.mockReturnValue([]);
        registerDeviceMarket();
        expect(mockRegister).toHaveBeenLastCalledWith({ market_device: 'unknown' });
    });

    it('never throws', () => {
        mockRegister.mockImplementationOnce(() => { throw new Error('storage'); });
        expect(() => registerDeviceMarket()).not.toThrow();
        mockRegister.mockReturnValueOnce(Promise.reject(new Error('async')));
        expect(() => registerDeviceMarket()).not.toThrow();
    });

    it('is registered before any screen mounts and again after a sign-out reset', () => {
        const fs = jest.requireActual('fs') as typeof import('fs');
        const path = jest.requireActual('path') as typeof import('path');
        const layout = fs.readFileSync(path.join(__dirname, '..', 'app', '_layout.tsx'), 'utf8');
        expect(layout).toMatch(/\nregisterDeviceMarket\(\);\n\nexport default function RootLayout\(\)/);
        const auth = fs.readFileSync(path.join(__dirname, '..', 'context', 'AuthContext.tsx'), 'utf8');
        expect(auth).toMatch(/posthog\.reset\(\);[\s\S]{0,400}registerDeviceMarket\(\);/);
    });
});
