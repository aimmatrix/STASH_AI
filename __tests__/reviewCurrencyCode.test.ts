// The monthly review row ("Money in / Expenses / Net") used to pin to GBP for
// every UK-region user, so a UK user who switched their wallet to NGN saw £
// against NGN-converted numbers. The pin now only holds when the wallet is
// itself GBP.

import { getReviewCurrencyCode } from '../constants/Currencies';

describe('getReviewCurrencyCode', () => {
    it('keeps the GBP pin for a UK user whose wallet is GBP', () => {
        expect(getReviewCurrencyCode('GBP', true)).toBe('GBP');
    });

    it('follows the wallet when a UK user has selected another currency', () => {
        expect(getReviewCurrencyCode('NGN', true)).toBe('NGN');
        expect(getReviewCurrencyCode('EUR', true)).toBe('EUR');
    });

    it('follows the wallet outside the UK', () => {
        expect(getReviewCurrencyCode('USD', false)).toBe('USD');
        expect(getReviewCurrencyCode('GBP', false)).toBe('GBP');
    });
});
