// __tests__/capturedImageReaders.test.ts
//
// The in-app camera (components/StashCamera.tsx) hands back file URIs and
// nothing else — every byte the scanners send to gemini-proxy is read by these
// two functions. They are the only thing standing between a 12MP frame and a
// 413 from the proxy, and a silently-truncated multi-page run would drop pages
// off a receipt without anyone noticing, so both the ceiling and the ordering
// are pinned here.

jest.mock('expo-file-system/legacy', () => ({
    readAsStringAsync: jest.fn(),
    EncodingType: { Base64: 'base64' },
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
// lib/scanTransactions → lib/offlineQueue pulls in two native modules.
jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn(),
}));
jest.mock('@react-native-community/netinfo', () => ({
    __esModule: true,
    default: { addEventListener: jest.fn(), fetch: jest.fn() },
}));
jest.mock('../lib/gemini_v2', () => ({ invokeGeminiProxy: jest.fn() }));
// scanTransactions pulls the analytics chain (posthog → expo-constants →
// expo-modules-core), which explodes on load under jest. Mock the nearest lib
// rather than the native module.
jest.mock('../lib/analytics', () => ({
    Analytics: new Proxy({}, { get: () => jest.fn() }),
    markActivatedOnce: jest.fn(),
    track: jest.fn(),
}));
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: jest.fn() }));
jest.mock('../lib/referral', () => ({ claimReferrerRewardOnce: jest.fn() }));
jest.mock('../lib/cache/persistentCache', () => ({ buildKey: jest.fn(), invalidate: jest.fn() }));
jest.mock('../lib/subscriptionBilling', () => ({ advanceSubscriptionIfMatch: jest.fn() }));
jest.mock('../lib/roundupSweep', () => ({ maybeSweepRoundupBatch: jest.fn() }));
jest.mock('../lib/wallet', () => ({ getManualWalletBalance: jest.fn() }));

import * as FileSystem from 'expo-file-system/legacy';

import { readCapturedReceiptImages } from '../lib/receiptScan';
import { MAX_SCAN_SCREENSHOTS, readCapturedScreenshots } from '../lib/scanTransactions';

const readAsStringAsync = FileSystem.readAsStringAsync as jest.MockedFunction<
    typeof FileSystem.readAsStringAsync
>;

beforeEach(() => {
    readAsStringAsync.mockReset();
});

describe('readCapturedReceiptImages', () => {
    it('reads every page, in the order they were shot', async () => {
        readAsStringAsync.mockImplementation(async (uri) => `b64:${uri}`);

        const images = await readCapturedReceiptImages([
            { uri: 'file:///page-1.jpg' },
            { uri: 'file:///page-2.jpg' },
            { uri: 'file:///page-3.jpg' },
        ]);

        expect(images.map((i) => i.uri)).toEqual([
            'file:///page-1.jpg',
            'file:///page-2.jpg',
            'file:///page-3.jpg',
        ]);
        expect(images.map((i) => i.base64)).toEqual([
            'b64:file:///page-1.jpg',
            'b64:file:///page-2.jpg',
            'b64:file:///page-3.jpg',
        ]);
    });

    it('labels camera frames as JPEG, which is what takePictureAsync writes', async () => {
        readAsStringAsync.mockResolvedValue('b64');
        const [image] = await readCapturedReceiptImages([{ uri: 'file:///shot.jpg' }]);
        expect(image.mimeType).toBe('image/jpeg');
    });

    it('throws rather than sending a frame the proxy would reject', async () => {
        // One char over gemini-proxy's ~5MB binary ceiling.
        readAsStringAsync.mockResolvedValue('x'.repeat(7_000_001));
        await expect(readCapturedReceiptImages([{ uri: 'file:///huge.jpg' }])).rejects.toThrow(
            /too large/i,
        );
    });

    it('throws on an unreadable frame instead of posting an empty image', async () => {
        readAsStringAsync.mockResolvedValue('');
        await expect(readCapturedReceiptImages([{ uri: 'file:///gone.jpg' }])).rejects.toThrow(
            /could not read/i,
        );
    });

    it('returns nothing when the run was cancelled', async () => {
        await expect(readCapturedReceiptImages([])).resolves.toEqual([]);
        expect(readAsStringAsync).not.toHaveBeenCalled();
    });
});

describe('readCapturedScreenshots', () => {
    it('reads every captured page in order', async () => {
        readAsStringAsync.mockImplementation(async (uri) => `b64:${uri}`);

        const picked = await readCapturedScreenshots([
            { uri: 'file:///a.jpg' },
            { uri: 'file:///b.jpg' },
        ]);

        expect(picked.map((p) => p.uri)).toEqual(['file:///a.jpg', 'file:///b.jpg']);
        expect(picked.every((p) => p.mimeType === 'image/jpeg')).toBe(true);
    });

    it('caps a run at the scan limit the picker path enforces', async () => {
        readAsStringAsync.mockResolvedValue('b64');
        const shots = Array.from({ length: MAX_SCAN_SCREENSHOTS + 3 }, (_, i) => ({
            uri: `file:///${i}.jpg`,
        }));

        const picked = await readCapturedScreenshots(shots);

        expect(picked).toHaveLength(MAX_SCAN_SCREENSHOTS);
        expect(readAsStringAsync).toHaveBeenCalledTimes(MAX_SCAN_SCREENSHOTS);
    });

    it('throws on an oversized frame', async () => {
        readAsStringAsync.mockResolvedValue('x'.repeat(7_000_001));
        await expect(readCapturedScreenshots([{ uri: 'file:///huge.jpg' }])).rejects.toThrow(
            /too large/i,
        );
    });
});
