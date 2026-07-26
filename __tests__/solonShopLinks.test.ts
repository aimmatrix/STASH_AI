// __tests__/solonShopLinks.test.ts
// Regression cover for the Solon call shop-check links.
//
// The reported bug: tapping a suggested product during a call didn't take the
// user to the product. Two halves — the server no longer emits model-invented
// URLs (see gemini-proxy solon_shop_check), and the client, covered here, must
// (a) never hand a non-http scheme to the OS and (b) never no-op a tap.

import { isOpenableShopUrl, openShopSuggestion, shopSearchUrl } from '../lib/solon/shopLinks';

// (jest.mock is hoisted above this import by babel-jest, so the mock is in
// place before shopLinks resolves react-native.)
const mockOpenURL = jest.fn();
const mockCanOpenURL = jest.fn();

jest.mock('react-native', () => ({
    Linking: {
        openURL: (...args: unknown[]) => mockOpenURL(...args),
        canOpenURL: (...args: unknown[]) => mockCanOpenURL(...args),
    },
}));

beforeEach(() => {
    mockOpenURL.mockReset();
    mockCanOpenURL.mockReset();
    mockOpenURL.mockResolvedValue(true);
});

describe('isOpenableShopUrl', () => {
    it('accepts http(s) only', () => {
        expect(isOpenableShopUrl('https://www.currys.co.uk/product/123')).toBe(true);
        expect(isOpenableShopUrl('http://example.com')).toBe(true);
    });

    it('rejects other schemes and junk — these URLs are model output', () => {
        for (const bad of ['tel:+441234567890', 'mailto:a@b.com', 'stashai://profile', 'javascript:alert(1)', 'www.amazon.co.uk', '', null, undefined]) {
            expect(isOpenableShopUrl(bad as unknown)).toBe(false);
        }
    });
});

describe('openShopSuggestion', () => {
    it('opens a valid product link', async () => {
        const outcome = await openShopSuggestion({
            title: 'Sony WH-CH720N',
            url: 'https://www.currys.co.uk/products/sony-wh-ch720n.html',
            source: 'Currys',
        });
        expect(outcome).toBe('opened');
        expect(mockOpenURL).toHaveBeenCalledWith('https://www.currys.co.uk/products/sony-wh-ch720n.html');
    });

    it('falls back to a shopping search when the row link is dead — a tap is never a no-op', async () => {
        mockOpenURL.mockRejectedValueOnce(new Error('no handler'));
        const outcome = await openShopSuggestion({
            title: 'Sony WH-CH720N',
            url: 'https://retailer.example/dead',
            source: 'Currys',
        }, 'GB');
        expect(outcome).toBe('fallback');
        expect(mockOpenURL).toHaveBeenLastCalledWith(shopSearchUrl('Sony WH-CH720N Currys', 'GB'));
    });

    it('goes straight to search for a non-http url without ever calling the OS with it', async () => {
        const outcome = await openShopSuggestion({
            title: 'Sony WH-CH720N',
            url: 'tel:+441234567890',
            source: 'Currys',
        });
        expect(outcome).toBe('fallback');
        expect(mockOpenURL).toHaveBeenCalledTimes(1);
        expect(mockOpenURL.mock.calls[0][0]).toMatch(/^https:\/\/www\.google\.com\/search\?tbm=shop/);
    });

    it('reports failure rather than throwing when nothing opens', async () => {
        mockOpenURL.mockRejectedValue(new Error('nope'));
        await expect(openShopSuggestion({ title: 'X', url: 'https://a.example', source: '' }))
            .resolves.toBe('failed');
    });
});

describe('shopSearchUrl', () => {
    it('encodes the query and scopes to the region when known', () => {
        expect(shopSearchUrl('Sony WH-CH720N', 'GB'))
            .toBe('https://www.google.com/search?tbm=shop&q=Sony%20WH-CH720N&gl=gb');
        expect(shopSearchUrl('Sony', null)).toBe('https://www.google.com/search?tbm=shop&q=Sony');
        expect(shopSearchUrl('Sony', 'not-a-region')).toBe('https://www.google.com/search?tbm=shop&q=Sony');
    });
});
