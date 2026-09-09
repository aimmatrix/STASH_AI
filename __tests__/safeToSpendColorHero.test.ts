/**
 * __tests__/safeToSpendColorHero.test.ts
 *
 * The user-picked hero colour may replace ONLY the healthy emerald. Amber
 * (at the line / running low) and red (overspent) are warnings; a pink hero
 * must still go amber and red. Pins the totalTextColor ramp in
 * components/BalanceHeader.tsx against a custom `okText`.
 */

import { accountIdentityColor, totalTextColor } from '../components/BalanceHeader';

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

describe('accountIdentityColor', () => {
    it('keeps the type colour when no custom colour is set', () => {
        expect(accountIdentityColor(null, 'CREDIT_CARD')).toBe('#A78BFA');
        expect(accountIdentityColor(null, 'TRANSACTION')).toBe('#38BDF8');
        expect(accountIdentityColor(null, 'SAVINGS')).toBe('#2DD4BF');
        expect(accountIdentityColor(null, undefined)).toBe('#38BDF8');
    });

    it('uses the custom colour for every account kind once set', () => {
        expect(accountIdentityColor(CUSTOM, 'CREDIT_CARD')).toBe(CUSTOM);
        expect(accountIdentityColor(CUSTOM, 'TRANSACTION')).toBe(CUSTOM);
        expect(accountIdentityColor(CUSTOM, 'SAVINGS')).toBe(CUSTOM);
        expect(accountIdentityColor(CUSTOM, undefined)).toBe(CUSTOM);
    });
});
