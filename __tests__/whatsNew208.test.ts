/**
 * "What Stash can do" deck tests (lib/whatsNew208Slides.ts).
 */

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

import { buildWhatsNew208Slides, buildWhatsNewSlides } from '../lib/whatsNew208Slides';

describe('buildWhatsNew208Slides', () => {
    it('includes the core capability slides in order', () => {
        const slides = buildWhatsNew208Slides();
        expect(slides.map((s) => s.id)).toEqual([
            'wn_pro_trial',
            'wn_invite',
            'wn_dashboard',
            'wn_scan',
            'wn_split',
            'wn_atlas',
            'wn_money_profile',
        ]);
    });

    it('frames the deck as What Stash can do capabilities', () => {
        const slides = buildWhatsNewSlides('2.0.8');
        expect(slides[0]?.title).toBe('What Stash can do');
        expect(slides.some((s) => s.title.includes('Stash Pro'))).toBe(true);
        expect(slides.some((s) => s.id === 'wn_invite')).toBe(true);
        expect(slides.some((s) => s.id === 'wn_scan')).toBe(true);
        expect(slides.some((s) => s.id === 'wn_money_profile')).toBe(true);
    });
});

describe('buildWhatsNewSlides', () => {
    it('prefixes the intro before the capability deck', () => {
        const slides = buildWhatsNewSlides('2.0.8');
        expect(slides[0]?.id).toBe('wn_intro');
        expect(slides[1]?.id).toBe('wn_pro_trial');
        expect(slides.length).toBe(8);
    });
});
