/**
 * __tests__/safeToSpendColorHero.test.ts
 *
 * The user-picked hero colour may replace ONLY the healthy emerald. Amber
 * (at the line / running low) and red (overspent) are warnings; a pink hero
 * must still go amber and red. Pins the totalTextColor ramp in
 * components/BalanceHeader.tsx against a custom `okText`.
 */

import { heroRingColor, totalTextColor } from '../components/BalanceHeader';
import { DEFAULT_SAFE_TO_SPEND_COLOR } from '../lib/safeToSpendColor';

// Same isolation as balanceHeaderAccounts.test.tsx — the widget snapshot
// module drags native Expo modules into the node test env.
jest.mock('../lib/widgetSnapshot', () => ({ refreshWidgetSnapshot: jest.fn() }));

const CUSTOM = '#F472B6';

describe('totalTextColor with a custom healthy colour', () => {
    it('uses the custom colour only when comfortably within the allowance', () => {
        expect(totalTextColor(80, 100, CUSTOM)).toBe(CUSTOM);
        expect(totalTextColor(40, 100, CUSTOM)).toBe(CUSTOM);
    });

    it('keeps amber for at-the-line and running-low', () => {
        expect(totalTextColor(0, 100, CUSTOM)).toBe('#FBBF24');
        expect(totalTextColor(30, 100, CUSTOM)).toBe('#FBBF24');
    });

    it('keeps red for overspent and nearly-out', () => {
        expect(totalTextColor(-1, 100, CUSTOM)).toBe('#EF4444');
        expect(totalTextColor(5, 100, CUSTOM)).toBe('#EF4444');
    });

    it('defaults to emerald when no custom colour is given', () => {
        expect(totalTextColor(80, 100)).toBe('#10B981');
    });

    it('treats a missing daily budget as healthy (no denominator = no gauge)', () => {
        expect(totalTextColor(12, 0, CUSTOM)).toBe(CUSTOM);
    });
});

// Regression: the ticked swatch must be the colour on the ring. Account
// rings used to fall back to a per-type identity colour (sky/violet/teal)
// when nothing was picked, so on a single-account dashboard the default
// swatch showed green while the ring stayed sky-blue.
describe('heroRingColor — the ticked swatch is the colour on the ring', () => {
    it('renders the default swatch as emerald on an account ring, not the old type colour', () => {
        expect(heroRingColor(null)).toBe(DEFAULT_SAFE_TO_SPEND_COLOR);
        expect(heroRingColor(null)).toBe('#10B981');
        expect(heroRingColor(null)).not.toBe('#38BDF8');
    });

    it('renders a picked swatch as itself', () => {
        expect(heroRingColor(CUSTOM)).toBe(CUSTOM);
    });

    it('keeps the picker default identical to the Total gauge healthy tone', () => {
        expect(totalTextColor(80, 100)).toBe(DEFAULT_SAFE_TO_SPEND_COLOR);
    });
});
