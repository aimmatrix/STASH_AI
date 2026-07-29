import { stripLinks } from '../lib/wishlistSanitize';

// The guarantee this suite exists for: a model-typed URL can never reach the
// UI. Gemini receives no real hrefs, so anything URL-shaped in its output is
// fabricated — and a fabricated link to a product at a fabricated price is
// exactly the kind of thing a user would act on.
describe('stripLinks', () => {
    it('removes full URLs', () => {
        expect(stripLinks('Try https://example.com/watch for this')).toBe('Try for this');
        expect(stripLinks('See http://shop.example.co.uk/a/b?q=1 today')).toBe('See today');
    });

    it('removes www. and bare-domain forms', () => {
        // The shape a model reaches for once told "no links".
        expect(stripLinks('Look at www.chrono24.com listings')).toBe('Look at listings');
        expect(stripLinks('Check chrono24.com for prices')).toBe('Check for prices');
        expect(stripLinks('Available at johnlewis.co.uk/watches')).toBe('Available at');
    });

    it('removes markdown links entirely, text included', () => {
        // Keeping the label would leave "see this listing" pointing nowhere,
        // which reads as a broken link rather than as absent.
        expect(stripLinks('[this listing](https://example.com/x) is good')).toBe('is good');
    });

    it('tidies the punctuation the removal leaves behind', () => {
        expect(stripLinks('Try example.com , it is fine')).toBe('Try, it is fine');
        expect(stripLinks('Good value (see example.com)')).toBe('Good value');
    });

    it('leaves ordinary guidance untouched', () => {
        const prose = 'At this budget, look at Seiko 5 or Orient Bambino families. '
            + 'Check the movement is automatic, not quartz. You give up sapphire crystal.';
        expect(stripLinks(prose)).toBe(prose);
    });

    it('does not eat decimals, versions or ordinary sentences', () => {
        expect(stripLinks('Around 2.5x the entry price.')).toBe('Around 2.5x the entry price.');
        expect(stripLinks('Budget 300.00 to 450.00 here.')).toBe('Budget 300.00 to 450.00 here.');
    });

    it('handles non-strings without throwing', () => {
        expect(stripLinks(null)).toBe('');
        expect(stripLinks(undefined)).toBe('');
        expect(stripLinks(42)).toBe('');
        expect(stripLinks({ url: 'https://example.com' })).toBe('');
    });

    it('strips multiple links in one string', () => {
        expect(stripLinks('Compare example.com and https://other.org/x now'))
            .toBe('Compare and now');
    });
});
