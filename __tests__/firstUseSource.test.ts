/**
 * G-c (lib/plan/firstUseSource.ts): "How did you hear about Stash?" is recorded once per account, as one closed word,
 * with one event and one person property, nothing in the profile, and a Skip that is remembered but never sent.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const mockTrack = jest.fn();
const mockSetPersonProps = jest.fn();
jest.mock('../lib/analytics', () => ({
    track: (...a: unknown[]) => mockTrack(...a),
    setPersonProps: (...a: unknown[]) => mockSetPersonProps(...a),
}));

import { ACQUISITION_SOURCES } from '../lib/analyticsCatalogue';
import { ACQUISITION_OPTIONS, readAcquisitionAsked, recordAcquisitionSource, skipAcquisitionSource } from '../lib/plan/firstUseSource';

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
});

describe('the chips', () => {
    it('are the six answers, in order, each with a catalogued code (TikTok, Instagram, A friend, App Store search, AI assistant, Other)', () => {
        expect(ACQUISITION_OPTIONS.map((o) => o.label)).toEqual(['TikTok', 'Instagram', 'A friend', 'App Store search', 'AI assistant', 'Other']);
        expect(ACQUISITION_OPTIONS.map((o) => o.source)).toEqual(['tiktok', 'instagram', 'friend', 'app_store', 'ai_assistant', 'other']);
        expect([...ACQUISITION_SOURCES]).toEqual(ACQUISITION_OPTIONS.map((o) => o.source));
    });
});

describe('recordAcquisitionSource', () => {
    it('stores first, then sends acquisition_source_answered { source } and the person property, once', async () => {
        await expect(readAcquisitionAsked('u1')).resolves.toBeNull();
        await expect(recordAcquisitionSource('u1', 'tiktok')).resolves.toBe(true);
        expect(mockTrack).toHaveBeenCalledTimes(1);
        expect(mockTrack).toHaveBeenCalledWith('acquisition_source_answered', { source: 'tiktok' });
        // Not `acquisition_source`: that is the measured install attribution, and a spoken answer must not overwrite it.
        expect(mockSetPersonProps).toHaveBeenCalledWith({ self_reported_source: 'tiktok' });
        expect(JSON.stringify(mockSetPersonProps.mock.calls)).not.toContain('"acquisition_source"');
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
        expect(mockTrack).toHaveBeenLastCalledWith('acquisition_source_answered', { source: 'ai_assistant' });
    });

    it('only the six codes: anything else is dropped, and an account with no id records nothing', async () => {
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
