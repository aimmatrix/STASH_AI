/**
 * Evergreen "what can Stash do" capability deck tests (lib/whatsStashDoesSlides.ts).
 */

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

jest.mock('../lib/featureGates', () => ({
    isFeatureAvailable: () => true,
    isFeatureInNav: () => true,
    shouldShowEntryPoint: () => true,
}));
import { buildWhatsStashDoesDeck, buildWhatsStashDoesSlides } from '../lib/whatsStashDoesSlides';

describe('buildWhatsStashDoesSlides', () => {
    it('returns slides with unique ids', () => {
        const slides = buildWhatsStashDoesSlides();
        const ids = slides.map((s) => s.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids.length).toBeGreaterThan(0);
    });

    it('gives every capability slide a route starting with "/" and a ctaLabel', () => {
        const slides = buildWhatsStashDoesSlides();
        for (const slide of slides) {
            expect(typeof slide.route).toBe('string');
            expect(slide.route).toBeTruthy();
            expect(slide.route?.startsWith('/')).toBe(true);
            expect(typeof slide.ctaLabel).toBe('string');
            expect(slide.ctaLabel).toBeTruthy();
        }
    });

    it('does not include the evergreen intro slide', () => {
        const slides = buildWhatsStashDoesSlides();
        expect(slides.map((s) => s.id)).not.toContain('wsd_intro');
    });

    it('toggles the Solon free-call content with includeFreeCall', () => {
        const withFree = buildWhatsStashDoesSlides({ includeFreeCall: true });
        const withoutFree = buildWhatsStashDoesSlides({ includeFreeCall: false });

        const solonWithFree = withFree.find((s) => s.id === 'wsd_solon');
        const solonWithoutFree = withoutFree.find((s) => s.id === 'wsd_solon');

        expect(solonWithFree).toBeDefined();
        expect(solonWithoutFree).toBeDefined();
        expect(solonWithFree?.body).not.toBe(solonWithoutFree?.body);
        expect(solonWithFree?.body.toLowerCase()).toContain('free');
        expect(solonWithoutFree?.body.toLowerCase()).not.toContain('free');
    });

    it('teaches users that Solon calls have selectable personalities', () => {
        const solon = buildWhatsStashDoesSlides().find((s) => s.id === 'wsd_solon');
        expect(solon?.body).toContain("Tap Solon's name at the top of the call");
        expect(solon?.body.toLowerCase()).toContain('choose a personality');
    });

    it('marks the nearby/places slide as Pro', () => {
        const slides = buildWhatsStashDoesSlides();
        const nearby = slides.find((s) => s.id === 'wsd_nearby');
        expect(nearby?.pro).toBe(true);
    });

    it('includes a free credit-health slide', () => {
        const slides = buildWhatsStashDoesSlides();
        const slide = slides.find((s) => s.id === 'wsd_credit_health');
        expect(slide?.route).toBe('/credit-health');
        expect(slide?.ctaLabel).toBe('See my plan');
        expect(slide?.pro).toBeUndefined();
    });
});

describe('buildWhatsStashDoesDeck', () => {
    afterEach(() => {
        jest.useRealTimers();
    });

    it('prepends an intro slide before the capability slides', () => {
        const deck = buildWhatsStashDoesDeck();
        const slides = buildWhatsStashDoesSlides();

        expect(deck[0]?.id).toMatch(/^wsd_intro/);
        expect(deck.length).toBe(slides.length + 2);
        expect(deck.slice(1, -1).map((s) => s.id)).toEqual(slides.map((s) => s.id));
    });

    it('ends on the log-a-spend slide, whose action is the form rather than a route', () => {
        const last = buildWhatsStashDoesDeck().at(-1);
        expect(last?.id).toBe('wsd_log');
        expect(last?.action).toBe('log');
        expect(last?.route).toBeUndefined();
        expect(last?.ctaLabel).toBe("Log today's spend");
    });

    it('draws artwork for the lead slides and tags the free Solon call', () => {
        const deck = buildWhatsStashDoesDeck({ includeFreeCall: true });
        expect(deck.map((s) => s.art).slice(0, 5)).toEqual(['hero', 'roast', 'solon', 'nearby', 'afford']);
        expect(deck.find((s) => s.id === 'wsd_solon')?.tag).toBe('First call free');
        expect(buildWhatsStashDoesDeck().find((s) => s.id === 'wsd_solon')?.tag).toBeUndefined();
    });

    it('opens on the all-Pro promo slide while the promo window is active', () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-09-15T12:00:00Z'));
        const deck = buildWhatsStashDoesDeck();
        expect(deck[0]?.id).toBe('wsd_intro_promo');
        expect(deck[0]?.title).toBe('Everything is free until the end of September!');
    });

    it('reverts to the evergreen intro slide once the promo window closes', () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-10-01T00:00:01Z'));
        const deck = buildWhatsStashDoesDeck();
        expect(deck[0]?.id).toBe('wsd_intro');
        expect(deck[0]?.title).toBe('What can Stash do?');
    });

    it('the intro slide has no route or ctaLabel', () => {
        const deck = buildWhatsStashDoesDeck();
        expect(deck[0]?.route).toBeUndefined();
        expect(deck[0]?.ctaLabel).toBeUndefined();
    });

    it('forwards includeFreeCall through to the capability slides', () => {
        const deck = buildWhatsStashDoesDeck({ includeFreeCall: true });
        const solon = deck.find((s) => s.id === 'wsd_solon');
        expect(solon?.body.toLowerCase()).toContain('free');
    });
});
