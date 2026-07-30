import { stripLinks, toBand } from '../lib/wishlistSanitize';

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

// ── Band clamping ────────────────────────────────────────────────────────────
//
// The other half of distrusting the model. The server prompt asks for bands at
// or below what the user will realistically have, but a prompt is a request —
// so a band above that figure must not survive to the screen. Rendering one
// would restore, one card lower, exactly the flattery the reality check exists
// to remove.

const BAND = {
    label: 'Mid',
    from: 100,
    to: 200,
    what_you_get: 'Solid mid-range options.',
    look_for: 'Check the movement.',
    compromise: 'No sapphire crystal.',
};

describe('toBand', () => {
    it('keeps a band entirely under the realistic figure', () => {
        const b = toBand(BAND, 300);
        expect(b).not.toBeNull();
        expect(b!.from).toBe(100);
        expect(b!.to).toBe(200);
        expect(b!.whatYouGet).toBe('Solid mid-range options.');
    });

    it('DROPS a band that starts above the realistic figure', () => {
        // £2,000 band for someone who will have £300.
        expect(toBand({ ...BAND, from: 2000, to: 3000 }, 300)).toBeNull();
    });

    it('trims a band that straddles the figure rather than dropping it', () => {
        // Still useful — the bottom of the range is affordable.
        const b = toBand({ ...BAND, from: 300, to: 600 }, 350);
        expect(b).not.toBeNull();
        expect(b!.from).toBe(300);
        expect(b!.to).toBe(350);
    });

    it('allows the 5% tolerance, since bands are approximate by construction', () => {
        expect(toBand({ ...BAND, from: 510, to: 520 }, 500)).not.toBeNull();  // within 5%
        expect(toBand({ ...BAND, from: 600, to: 700 }, 500)).toBeNull();      // beyond it
    });

    it('does not clamp when the realistic figure is unknown (ceiling 0)', () => {
        const b = toBand({ ...BAND, from: 5000, to: 9000 }, 0);
        expect(b).not.toBeNull();
        expect(b!.to).toBe(9000);
    });

    it('strips links inside band prose', () => {
        const b = toBand({ ...BAND, what_you_get: 'Great value at chrono24.com today' }, 300);
        expect(b!.whatYouGet).toBe('Great value at today');
    });

    it('rejects bands with unusable numbers or no prose', () => {
        expect(toBand({ ...BAND, from: 'abc', to: 'def' }, 300)).toBeNull();
        expect(toBand({ ...BAND, what_you_get: '' }, 300)).toBeNull();
        expect(toBand(null, 300)).toBeNull();
    });

    it('never emits a negative or inverted band', () => {
        const b = toBand({ ...BAND, from: -50, to: 100 }, 300);
        expect(b!.from).toBe(0);
        expect(toBand({ ...BAND, from: 200, to: 50 }, 300)).toBeNull();
    });
});
