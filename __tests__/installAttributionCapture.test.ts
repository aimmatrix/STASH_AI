/**
 * lib/installAttributionCapture.ts: reads, keeps and sends the install's source record.
 * Everything native (expo-application, Supabase, PostHog) is mocked; the rules themselves are in
 * installAttribution.test.ts.
 */

// Imports run before module-level consts, so the factory builds the object itself; tests flip OS on it.
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
const mockPlatform = (require('react-native') as { Platform: { OS: string } }).Platform;

const mockAttributionRecorded = jest.fn();
const mockSetPersonProps = jest.fn();
jest.mock('../lib/analytics', () => ({
    Analytics: { attributionRecorded: (...args: unknown[]) => mockAttributionRecorded(...args) },
    setPersonProps: (...args: unknown[]) => mockSetPersonProps(...args),
}));

const mockGetSession = jest.fn();
const mockRpc = jest.fn();
jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getSession: () => mockGetSession() },
        rpc: (...args: unknown[]) => mockRpc(...args),
    },
}));

const mockReferrer = jest.fn();
const mockInstalledAt = jest.fn();
const mockApplication: { getInstallReferrerAsync?: () => Promise<string>; getInstallationTimeAsync?: () => Promise<Date> } = {
    getInstallReferrerAsync: () => mockReferrer(),
    getInstallationTimeAsync: () => mockInstalledAt(),
};
jest.mock('expo-application', () => mockApplication);

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    ATTRIBUTION_STORAGE_KEY,
    ATTRIBUTION_SYNCED_KEY,
    REFERRER_READ_KEY,
    __resetInstallAttributionForTests,
    initInstallAttribution,
    recordAttributionTouch,
    recordCodeTouch,
    recordDeepLinkTouch,
    recordSelfReportTouch,
    syncAttributionToProfile,
} from '../lib/installAttributionCapture';
import { touchFromDeepLink, type AttributionTouch } from '../lib/installAttribution';

const REFERRER = 'utm_source=tiktok&utm_medium=creator&utm_campaign=ng_payday_oct26';

function signedInAs(id: string | null, anonymous = false) {
    mockGetSession.mockResolvedValue({ data: { session: id ? { user: { id, is_anonymous: anonymous } } : null }, error: null });
}

/** Let fire-and-forget work (the serialised queue) finish. */
async function settle() {
    for (let i = 0; i < 12; i += 1) await Promise.resolve();
    await new Promise<void>((resolve) => setImmediate(resolve));
}

async function stored() {
    const raw = await AsyncStorage.getItem(ATTRIBUTION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
}

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    __resetInstallAttributionForTests();
    mockPlatform.OS = 'android';
    mockApplication.getInstallReferrerAsync = () => mockReferrer();
    mockApplication.getInstallationTimeAsync = () => mockInstalledAt();
    mockReferrer.mockResolvedValue(REFERRER);
    mockInstalledAt.mockResolvedValue(new Date(Date.now() - 60 * 60 * 1000));
    mockRpc.mockResolvedValue({ data: { applied: true, reason: 'recorded' }, error: null });
    signedInAs(null);
});

describe('initInstallAttribution', () => {
    it('Android first run: reads the Play referrer once and records ONE high-confidence touch', async () => {
        await initInstallAttribution();

        expect(await stored()).toMatchObject({
            source: 'tiktok', medium: 'creator', campaign: 'ng_payday_oct26', method: 'play_install_referrer', confidence: 'high',
        });
        expect(mockAttributionRecorded).toHaveBeenCalledTimes(1);
        expect(mockAttributionRecorded).toHaveBeenCalledWith({
            source: 'tiktok', medium: 'creator', campaign: 'ng_payday_oct26', method: 'play_install_referrer',
            confidence: 'high', replaced_method: null, capture_lag_days: 0, anonymous: true,
        });
        expect(mockSetPersonProps).toHaveBeenCalledWith({
            acquisition_source: 'tiktok', acquisition_medium: 'creator', acquisition_campaign: 'ng_payday_oct26',
            acquisition_method: 'play_install_referrer', acquisition_confidence: 'high',
        });
        expect(await AsyncStorage.getItem(REFERRER_READ_KEY)).toBe('1');
        // The raw referrer string is never stored or sent.
        expect(JSON.stringify([mockAttributionRecorded.mock.calls, mockSetPersonProps.mock.calls, await stored()])).not.toContain('utm_source');
    });

    it('a later launch does not read the referrer again or repeat the event', async () => {
        await initInstallAttribution();
        mockReferrer.mockClear();
        mockAttributionRecorded.mockClear();
        await initInstallAttribution();
        expect(mockReferrer).not.toHaveBeenCalled();
        expect(mockAttributionRecorded).not.toHaveBeenCalled();
    });

    it('records an honest unknown when the install carried nothing, so every install has a record', async () => {
        mockReferrer.mockResolvedValue('');
        await initInstallAttribution();
        expect(await stored()).toMatchObject({ source: 'unknown', method: 'unknown', confidence: 'unknown' });
        expect(mockAttributionRecorded).toHaveBeenCalledWith(expect.objectContaining({ source: 'unknown', method: 'unknown', confidence: 'unknown' }));
        // "Nothing" was an answer: the referrer is not read again.
        expect(await AsyncStorage.getItem(REFERRER_READ_KEY)).toBe('1');
    });

    it('keeps low-confidence store-organic from beating anything later', async () => {
        mockReferrer.mockResolvedValue('utm_source=google-play&utm_medium=organic');
        await initInstallAttribution();
        expect(await stored()).toMatchObject({ source: 'google_play', confidence: 'low' });
        recordDeepLinkTouch({ utm_source: 'tiktok', utm_medium: null, utm_campaign: null });
        await settle();
        expect((await stored()).method).toBe('deep_link');
    });

    it('iOS never reads the Play referrer and starts from unknown', async () => {
        mockPlatform.OS = 'ios';
        await initInstallAttribution();
        expect(mockReferrer).not.toHaveBeenCalled();
        expect(await stored()).toMatchObject({ method: 'unknown' });
    });

    it('a binary without the native module stays unknown and never throws', async () => {
        mockApplication.getInstallReferrerAsync = undefined;
        mockApplication.getInstallationTimeAsync = undefined;
        await expect(initInstallAttribution()).resolves.toBeUndefined();
        expect(await stored()).toMatchObject({ method: 'unknown' });
        // No capture lag can be computed without an install time.
        expect(mockAttributionRecorded).toHaveBeenCalledWith(expect.objectContaining({ capture_lag_days: null }));
    });

    it('a referrer read that throws is retried next launch', async () => {
        mockReferrer.mockRejectedValueOnce(new Error('service unavailable'));
        await initInstallAttribution();
        expect(await AsyncStorage.getItem(REFERRER_READ_KEY)).toBeNull();
        mockReferrer.mockResolvedValue(REFERRER);
        await initInstallAttribution();
        expect((await stored()).method).toBe('play_install_referrer');
    });

    it('a referrer read that hangs times out and is retried next launch', async () => {
        jest.useFakeTimers();
        try {
            mockReferrer.mockReturnValue(new Promise(() => {}));
            const pending = initInstallAttribution();
            await jest.advanceTimersByTimeAsync(5000);
            await pending;
            expect(await AsyncStorage.getItem(REFERRER_READ_KEY)).toBeNull();
            expect(await stored()).toMatchObject({ method: 'unknown' });
        } finally {
            jest.useRealTimers();
        }
    });

    it('reports the capture lag when the code reaches an install that is already old (an update)', async () => {
        mockInstalledAt.mockResolvedValue(new Date(Date.now() - 20 * 24 * 60 * 60 * 1000));
        await initInstallAttribution();
        expect(mockAttributionRecorded).toHaveBeenCalledWith(expect.objectContaining({ capture_lag_days: 20 }));
    });
});

describe('later touches', () => {
    it('a creator code replaces the install touch and says what it replaced', async () => {
        await initInstallAttribution();
        mockAttributionRecorded.mockClear();
        mockSetPersonProps.mockClear();
        recordCodeTouch('creator', 'JSMCC');
        await settle();

        expect(await stored()).toMatchObject({ source: 'creator', method: 'creator_code', campaign: 'JSMCC', confidence: 'high' });
        expect(mockAttributionRecorded).toHaveBeenCalledWith(expect.objectContaining({ method: 'creator_code', replaced_method: 'play_install_referrer' }));
        expect(mockSetPersonProps).toHaveBeenCalledWith(expect.objectContaining({ acquisition_source: 'creator', acquisition_ref: 'JSMCC' }));
    });

    it('a weaker touch changes nothing and sends nothing', async () => {
        recordCodeTouch('referral');
        await settle();
        mockAttributionRecorded.mockClear();
        mockSetPersonProps.mockClear();
        recordDeepLinkTouch({ utm_source: 'tiktok', utm_medium: null, utm_campaign: null });
        await settle();
        expect((await stored()).method).toBe('referral_code');
        expect(mockAttributionRecorded).not.toHaveBeenCalled();
        expect(mockSetPersonProps).not.toHaveBeenCalled();
    });

    it('a deep link on an install older than 7 days is re-engagement, not acquisition', async () => {
        mockInstalledAt.mockResolvedValue(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000));
        recordDeepLinkTouch({ utm_source: 'tiktok', utm_medium: null, utm_campaign: null });
        await settle();
        expect(await stored()).toBeNull();
        expect(mockAttributionRecorded).not.toHaveBeenCalled();
        // A person's own action still counts whenever it happens.
        recordCodeTouch('creator', 'JSMCC');
        await settle();
        expect((await stored()).method).toBe('creator_code');
    });

    it('email and push links never claim acquisition', async () => {
        recordDeepLinkTouch({ utm_source: 'email', utm_medium: 'email', utm_campaign: 'email_d3_no_log' });
        await settle();
        expect(await stored()).toBeNull();
    });

    it('two touches arriving together keep the stronger one, whichever lands first', async () => {
        const weak = touchFromDeepLink({ utm_source: 'tiktok', utm_medium: null, utm_campaign: null }) as AttributionTouch;
        void recordAttributionTouch(weak);
        recordCodeTouch('referral');
        void recordAttributionTouch(weak);
        await settle();
        expect((await stored()).method).toBe('referral_code');
        expect(mockAttributionRecorded.mock.calls.map((c) => c[0].method)).toEqual(['deep_link', 'referral_code']);
    });

    it('never throws into a caller when storage or analytics fail', async () => {
        const touch: AttributionTouch = { source: 'tiktok', medium: null, campaign: null, method: 'deep_link', confidence: 'medium' };
        (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
        await expect(recordAttributionTouch(touch)).resolves.toBeNull();
        expect(mockAttributionRecorded).not.toHaveBeenCalled();
        mockAttributionRecorded.mockImplementationOnce(() => { throw new Error('posthog down'); });
        await expect(recordAttributionTouch(touch)).resolves.toMatchObject({ source: 'tiktok' });
        // Storage worked, so the record is kept even though PostHog threw.
        expect((await stored()).source).toBe('tiktok');
    });
});

describe('recordSelfReportTouch ("How did you hear about Stash?")', () => {
    it('fills an iOS install that saw nothing, as self_reported / low, and tells PostHog', async () => {
        mockPlatform.OS = 'ios';
        await initInstallAttribution();
        expect((await stored()).method).toBe('unknown');
        mockSetPersonProps.mockClear();
        await recordSelfReportTouch('creator_code');
        expect(await stored()).toMatchObject({ source: 'creator', medium: null, campaign: null, method: 'self_reported', confidence: 'low' });
        expect(mockAttributionRecorded).toHaveBeenCalledWith(expect.objectContaining({ method: 'self_reported', replaced_method: 'unknown' }));
        expect(mockSetPersonProps).toHaveBeenCalledWith(expect.objectContaining({ acquisition_source: 'creator', acquisition_method: 'self_reported' }));
    });

    it('never replaces a Play campaign, and Prefer not to say records nothing', async () => {
        await initInstallAttribution();
        mockAttributionRecorded.mockClear();
        await recordSelfReportTouch('tiktok');
        await recordSelfReportTouch('prefer_not_to_say');
        expect((await stored()).method).toBe('play_install_referrer');
        expect(mockAttributionRecorded).not.toHaveBeenCalled();
    });
});

describe('syncAttributionToProfile', () => {
    it('sends the record to record_acquisition once for a real signed-in account', async () => {
        await initInstallAttribution();
        signedInAs('user-1');
        await syncAttributionToProfile();
        expect(mockRpc).toHaveBeenCalledTimes(1);
        expect(mockRpc).toHaveBeenCalledWith('record_acquisition', {
            p_source: 'tiktok', p_medium: 'creator', p_campaign: 'ng_payday_oct26',
            p_method: 'play_install_referrer', p_confidence: 'high', p_captured_at: expect.any(String),
        });
        await syncAttributionToProfile();
        expect(mockRpc).toHaveBeenCalledTimes(1);
        expect(await AsyncStorage.getItem(ATTRIBUTION_SYNCED_KEY)).toMatch(/^user-1\|/);
    });

    it('never sends for an anonymous session or when signed out (its id is left behind at sign-up)', async () => {
        await initInstallAttribution();
        signedInAs('anon-1', true);
        await syncAttributionToProfile();
        signedInAs(null);
        await syncAttributionToProfile();
        expect(mockRpc).not.toHaveBeenCalled();
    });

    it('sends again when a stronger touch arrives, and again for a different account on the same device', async () => {
        await initInstallAttribution();
        signedInAs('user-1');
        await syncAttributionToProfile();
        recordCodeTouch('creator', 'JSMCC');
        await settle();
        expect(mockRpc).toHaveBeenCalledTimes(2);
        expect(mockRpc).toHaveBeenLastCalledWith('record_acquisition', expect.objectContaining({ p_method: 'creator_code', p_campaign: 'JSMCC' }));
        signedInAs('user-2');
        await syncAttributionToProfile();
        expect(mockRpc).toHaveBeenCalledTimes(3);
    });

    it('retries on a failed call (offline, migration not applied) and when the profile row is not there yet', async () => {
        await initInstallAttribution();
        signedInAs('user-1');
        mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'function record_acquisition does not exist' } });
        await syncAttributionToProfile();
        mockRpc.mockResolvedValueOnce({ data: { applied: false, reason: 'no_profile' }, error: null });
        await syncAttributionToProfile();
        expect(mockRpc).toHaveBeenCalledTimes(2);
        expect(await AsyncStorage.getItem(ATTRIBUTION_SYNCED_KEY)).toBeNull();
        await syncAttributionToProfile();
        expect(mockRpc).toHaveBeenCalledTimes(3);
        expect(await AsyncStorage.getItem(ATTRIBUTION_SYNCED_KEY)).toMatch(/^user-1\|/);
    });

    it('retries "invalid": the server is behind the app (self_reported before its migration), so the record waits', async () => {
        mockPlatform.OS = 'ios';
        await initInstallAttribution();
        await recordSelfReportTouch('reddit');
        // Recording a touch starts its own fire-and-forget sync (signed out here): let it finish
        // first, or it takes the 'invalid' answer meant for the sync below.
        await settle();
        signedInAs('user-1');
        mockRpc.mockResolvedValueOnce({ data: { applied: false, reason: 'invalid' }, error: null });
        await syncAttributionToProfile();
        expect(mockRpc).toHaveBeenLastCalledWith('record_acquisition', expect.objectContaining({ p_source: 'reddit', p_method: 'self_reported', p_confidence: 'low' }));
        expect(await AsyncStorage.getItem(ATTRIBUTION_SYNCED_KEY)).toBeNull();
        await syncAttributionToProfile();
        expect(mockRpc).toHaveBeenCalledTimes(2);
        expect(await AsyncStorage.getItem(ATTRIBUTION_SYNCED_KEY)).toMatch(/^user-1\|self_reported\|low\|reddit/);
    });

    it('does not retry an answer the server gave on purpose (not stronger)', async () => {
        await initInstallAttribution();
        signedInAs('user-1');
        mockRpc.mockResolvedValue({ data: { applied: false, reason: 'not_stronger' }, error: null });
        await syncAttributionToProfile();
        await syncAttributionToProfile();
        expect(mockRpc).toHaveBeenCalledTimes(1);
    });

    it('does nothing before a record exists, and never throws', async () => {
        signedInAs('user-1');
        await expect(syncAttributionToProfile()).resolves.toBeUndefined();
        expect(mockRpc).not.toHaveBeenCalled();
        mockGetSession.mockRejectedValue(new Error('storage unavailable'));
        await initInstallAttribution();
        await expect(syncAttributionToProfile()).resolves.toBeUndefined();
    });
});
