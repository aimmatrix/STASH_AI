/**
 * lib/plan/firstUseSource.ts: "How did you hear about Stash?" is recorded once per account (first-use card) or once
 * per device (account step), as one closed word, with one event, one person property and a low-confidence
 * attribution touch (never for "Prefer not to say"), and a Skip that is remembered but never sent.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const mockTrack = jest.fn();
const mockSetPersonProps = jest.fn();
jest.mock('../lib/analytics', () => ({
    track: (...a: unknown[]) => mockTrack(...a),
    setPersonProps: (...a: unknown[]) => mockSetPersonProps(...a),
}));

const mockSelfReport = jest.fn((_answer: string) => Promise.resolve(undefined));
jest.mock('../lib/installAttributionCapture', () => ({
    recordSelfReportTouch: (answer: string) => mockSelfReport(answer),
}));

import { ACQUISITION_SOURCES } from '../lib/analyticsCatalogue';
import {
    ACQUISITION_OPTIONS,
    DEVICE_SOURCE_KEY,
    PREFER_NOT_TO_SAY_OPTION,
    readAcquisitionAsked,
    recordAccountStepSource,
    recordAcquisitionSource,
    skipAcquisitionSource,
} from '../lib/plan/firstUseSource';

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
});

describe('the chips', () => {
    it('are the organic channels in order, then (account step only) Prefer not to say, each a catalogued code', () => {
        expect(ACQUISITION_OPTIONS.map((o) => o.label)).toEqual([
            'TikTok', 'Instagram', 'YouTube', 'Reddit', 'X', 'A friend', 'Creator code', 'App Store search', 'Other',
        ]);
        expect(ACQUISITION_OPTIONS.map((o) => o.source)).toEqual([
            'tiktok', 'instagram', 'youtube', 'reddit', 'x', 'friend', 'creator_code', 'app_store', 'other',
        ]);
        expect(PREFER_NOT_TO_SAY_OPTION).toEqual({ source: 'prefer_not_to_say', label: 'Prefer not to say' });
        for (const o of [...ACQUISITION_OPTIONS, PREFER_NOT_TO_SAY_OPTION]) expect(ACQUISITION_SOURCES).toContain(o.source);
        // Earlier builds offered "AI assistant": still a valid answer, no longer drawn.
        expect(ACQUISITION_SOURCES).toContain('ai_assistant');
    });
});

describe('recordAcquisitionSource', () => {
    it('stores first, then sends acquisition_source_answered { source, placement }, the person property and the touch, once', async () => {
        await expect(readAcquisitionAsked('u1')).resolves.toBeNull();
        await expect(recordAcquisitionSource('u1', 'tiktok')).resolves.toBe(true);
        expect(mockTrack).toHaveBeenCalledTimes(1);
        expect(mockTrack).toHaveBeenCalledWith('acquisition_source_answered', { source: 'tiktok', placement: 'first_use' });
        // Not `acquisition_source` directly: the attribution record decides whether a self-report may fill it.
        expect(mockSetPersonProps).toHaveBeenCalledWith({ self_reported_source: 'tiktok' });
        expect(JSON.stringify(mockSetPersonProps.mock.calls)).not.toContain('"acquisition_source"');
        expect(mockSelfReport).toHaveBeenCalledWith('tiktok');
        await expect(readAcquisitionAsked('u1')).resolves.toBe('answered');
    });

    it('never records a second time: not the same chip, not another, not after a Skip', async () => {
        await recordAcquisitionSource('u1', 'friend');
        await expect(recordAcquisitionSource('u1', 'friend')).resolves.toBe(false);
        await expect(recordAcquisitionSource('u1', 'other')).resolves.toBe(false);
        await expect(skipAcquisitionSource('u1')).resolves.toBe(false);
        expect(mockTrack).toHaveBeenCalledTimes(1);
        expect(mockSetPersonProps).toHaveBeenCalledTimes(1);
    });

    it('two taps in the same tick record one answer', async () => {
        const results = await Promise.all([recordAcquisitionSource('u1', 'instagram'), recordAcquisitionSource('u1', 'tiktok')]);
        expect(results.filter(Boolean)).toHaveLength(1);
        expect(mockTrack).toHaveBeenCalledTimes(1);
    });

    it('is per account: a second account on the same phone is asked for itself', async () => {
        await recordAcquisitionSource('u1', 'friend');
        await expect(readAcquisitionAsked('u2')).resolves.toBeNull();
        await expect(recordAcquisitionSource('u2', 'ai_assistant')).resolves.toBe(true);
        expect(mockTrack).toHaveBeenLastCalledWith('acquisition_source_answered', { source: 'ai_assistant', placement: 'first_use' });
    });

    it('only catalogued codes: anything else is dropped, and an account with no id records nothing', async () => {
        await expect(recordAcquisitionSource('u1', 'a rival app' as never)).resolves.toBe(false);
        await expect(recordAcquisitionSource('', 'tiktok')).resolves.toBe(false);
        expect(mockTrack).not.toHaveBeenCalled();
        await expect(readAcquisitionAsked('u1')).resolves.toBeNull();
    });

    it('a failed store sends nothing (so a retry next time cannot count one answer twice)', async () => {
        (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
        await expect(recordAcquisitionSource('u1', 'tiktok')).resolves.toBe(false);
        expect(mockTrack).not.toHaveBeenCalled();
        expect(mockSetPersonProps).not.toHaveBeenCalled();
        await expect(readAcquisitionAsked('u1')).resolves.toBeNull();
        await expect(recordAcquisitionSource('u1', 'tiktok')).resolves.toBe(true);
        expect(mockTrack).toHaveBeenCalledTimes(1);
    });

    it('an analytics failure never breaks the answer', async () => {
        mockTrack.mockImplementationOnce(() => { throw new Error('sdk down'); });
        await expect(recordAcquisitionSource('u1', 'tiktok')).resolves.toBe(true);
        expect(mockSetPersonProps).toHaveBeenCalledTimes(1);
    });
});

describe('skipAcquisitionSource', () => {
    it('is remembered, sends nothing, and the question never comes back', async () => {
        await expect(skipAcquisitionSource('u1')).resolves.toBe(true);
        expect(mockTrack).not.toHaveBeenCalled();
        expect(mockSetPersonProps).not.toHaveBeenCalled();
        await expect(readAcquisitionAsked('u1')).resolves.toBe('skipped');
        await expect(recordAcquisitionSource('u1', 'tiktok')).resolves.toBe(false);
    });
});

describe('readAcquisitionAsked', () => {
    it('reads an unreadable or foreign record as "not asked", never as a crash', async () => {
        await AsyncStorage.setItem('acquisition_source_v1:u1', 'not json');
        await expect(readAcquisitionAsked('u1')).resolves.toBeNull();
        await AsyncStorage.setItem('acquisition_source_v1:u1', JSON.stringify({ outcome: 'maybe' }));
        await expect(readAcquisitionAsked('u1')).resolves.toBeNull();
        await expect(readAcquisitionAsked('')).resolves.toBeNull();
    });
});

describe('recordAccountStepSource (the account step, per device)', () => {
    it('records the chip once per device, with placement account_step, and fills the attribution record', async () => {
        await expect(recordAccountStepSource('reddit')).resolves.toBe(true);
        expect(mockTrack).toHaveBeenCalledWith('acquisition_source_answered', { source: 'reddit', placement: 'account_step' });
        expect(mockSetPersonProps).toHaveBeenCalledWith({ self_reported_source: 'reddit' });
        expect(mockSelfReport).toHaveBeenCalledWith('reddit');
        // A second sign-up attempt (Apple cancelled, then email) sends nothing more.
        await expect(recordAccountStepSource('x')).resolves.toBe(false);
        expect(mockTrack).toHaveBeenCalledTimes(1);
        expect(JSON.parse((await AsyncStorage.getItem(DEVICE_SOURCE_KEY)) ?? '{}')).toMatchObject({ outcome: 'answered', source: 'reddit' });
    });

    it('an account-step answer means the first-use card never asks any account on this device', async () => {
        await recordAccountStepSource('friend');
        await expect(readAcquisitionAsked('u1')).resolves.toBe('answered');
        await expect(recordAcquisitionSource('u1', 'tiktok')).resolves.toBe(false);
        expect(mockTrack).toHaveBeenCalledTimes(1);
    });

    it('Prefer not to say is sent as an answer, stored as skipped, and sets nothing else', async () => {
        await expect(recordAccountStepSource('prefer_not_to_say')).resolves.toBe(true);
        expect(mockTrack).toHaveBeenCalledWith('acquisition_source_answered', { source: 'prefer_not_to_say', placement: 'account_step' });
        expect(mockSetPersonProps).not.toHaveBeenCalled();
        expect(mockSelfReport).not.toHaveBeenCalled();
        await expect(readAcquisitionAsked('u1')).resolves.toBe('skipped');
    });

    it('no chip, or a value that is not one, records nothing', async () => {
        await expect(recordAccountStepSource(null)).resolves.toBe(false);
        await expect(recordAccountStepSource('my mate dave' as never)).resolves.toBe(false);
        expect(mockTrack).not.toHaveBeenCalled();
        await expect(AsyncStorage.getItem(DEVICE_SOURCE_KEY)).resolves.toBeNull();
    });

    it('a failed store sends nothing', async () => {
        (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
        await expect(recordAccountStepSource('tiktok')).resolves.toBe(false);
        expect(mockTrack).not.toHaveBeenCalled();
        expect(mockSelfReport).not.toHaveBeenCalled();
    });
});
