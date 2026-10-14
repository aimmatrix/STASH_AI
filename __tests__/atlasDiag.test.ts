const mockAddBreadcrumb = jest.fn();
jest.mock('@sentry/react-native', () => ({ addBreadcrumb: (...a: unknown[]) => mockAddBreadcrumb(...a) }));

import { ATLAS_DIAG_BUFFER_MAX, atlasDiag, clearAtlasDiag, getAtlasDiag } from '../lib/atlasDiag';

beforeEach(() => { clearAtlasDiag(); mockAddBreadcrumb.mockClear(); });

describe('atlasDiag', () => {
    it('records allow-listed fields', () => {
        atlasDiag('send.settle', { route: 'assistant/atlas', convId: 'c-1', requestKey: 'starter:3', intentId: 'atlas.spend_today', outcome: 'busy', ms: 12.5, gen: 2 });
        const [e] = getAtlasDiag();
        expect(e.event).toBe('send.settle');
        expect(e.fields).toEqual({ route: 'assistant/atlas', convId: 'c-1', requestKey: 'starter:3', intentId: 'atlas.spend_today', outcome: 'busy', ms: 12.5, gen: 2 });
        expect(mockAddBreadcrumb).toHaveBeenCalledTimes(1);
    });
    it('strips non-allow-listed fields such as text', () => {
        atlasDiag('x', { outcome: 'ok', text: 'How much did I spend at Tesco?', message: 'hi', content: 'c' } as never);
        const [e] = getAtlasDiag();
        expect(Object.keys(e.fields)).toEqual(['outcome']);
        expect(JSON.stringify(getAtlasDiag())).not.toMatch(/Tesco|hi|content/);
    });
    it('redacts sentence-like values in allowed string fields', () => {
        atlasDiag('x', { outcome: 'How much did I spend at Tesco?', intentId: 'a b' });
        const [e] = getAtlasDiag();
        expect(e.fields.outcome).toBe('[redacted]');
        expect(e.fields.intentId).toBe('[redacted]');
        expect(JSON.stringify(mockAddBreadcrumb.mock.calls)).not.toMatch(/Tesco/);
    });
    it('drops events whose name is not an identifier, and non-finite numbers', () => {
        atlasDiag('what is my balance?', {});
        expect(getAtlasDiag()).toHaveLength(0);
        atlasDiag('ok', { ms: NaN, gen: Infinity });
        expect(getAtlasDiag()[0].fields).toEqual({});
    });
    it('keeps a bounded ring buffer (oldest dropped)', () => {
        for (let i = 0; i < ATLAS_DIAG_BUFFER_MAX + 50; i++) atlasDiag('e', { gen: i });
        const b = getAtlasDiag();
        expect(b).toHaveLength(ATLAS_DIAG_BUFFER_MAX);
        expect(b[0].fields.gen).toBe(50);
        expect(b[b.length - 1].fields.gen).toBe(ATLAS_DIAG_BUFFER_MAX + 49);
    });
    it('never throws, even if Sentry does or fields are garbage', () => {
        mockAddBreadcrumb.mockImplementationOnce(() => { throw new Error('boom'); });
        expect(() => atlasDiag('e', { outcome: 'x' })).not.toThrow();
        expect(() => atlasDiag('e', null as never)).not.toThrow();
    });
    it('type-level: text is not an accepted field', () => {
        // @ts-expect-error text is not part of AtlasDiagFields
        atlasDiag('e', { text: 'nope' });
    });
});
