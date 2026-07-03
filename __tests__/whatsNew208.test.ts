/**
 * 2.0.8 What's New deck tests (lib/whatsNew208Slides.ts).
 */

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

import { buildWhatsNew208Slides, buildWhatsNewSlides } from '../lib/whatsNew208Slides';

describe('buildWhatsNew208Slides', () => {
    it('always includes the four core 2.0.8 slides', () => {
        const slides = buildWhatsNew208Slides();
        expect(slides.map((s) => s.id)).toEqual([
            'wn208_solon_language',
            'wn208_referral',
            'wn208_atlas_shop',
            'wn208_faster',
        ]);
    });

    it('adds the free-call slide only when eligible', () => {
        const withFree = buildWhatsNew208Slides({ includeFreeCall: true });
        expect(withFree.map((s) => s.id)).toContain('wn208_free_call');

        const withoutFree = buildWhatsNew208Slides({ includeFreeCall: false });
        expect(withoutFree.map((s) => s.id)).not.toContain('wn208_free_call');
    });
});

describe('buildWhatsNewSlides', () => {
    it('prefixes the version intro before the 2.0.8 deck', () => {
        const slides = buildWhatsNewSlides('2.0.8', { includeFreeCall: false });
        expect(slides[0]?.id).toBe('wn_intro');
        expect(slides[1]?.id).toBe('wn208_solon_language');
        expect(slides.length).toBe(5);
    });
});
