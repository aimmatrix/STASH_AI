/**
 * lib/purchaseFunnel.ts: the step events between paywall_viewed and a payer. Every answer the store can
 * give maps to exactly one outcome event, every event passes its canonical spec untouched (no policy
 * edit), and nothing that identifies a payment (price, currency, receipt, message) is ever sent.
 */

const mockTrack = jest.fn();
jest.mock('../lib/analytics', () => ({ track: (...a: unknown[]) => mockTrack(...a) }));

import { validateCanonical } from '../lib/analyticsCatalogue';
import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';
import {
    emitPlanSelected,
    emitPurchaseOutcome,
    emitPurchaseStarted,
    emitPurchaseThrew,
    emitRestoreStarted,
    purchaseOutcome,
    purchaseProps,
    type PurchaseContext,
} from '../lib/purchaseFunnel';

const PAYWALL: PurchaseContext = {
    surface: 'paywall',
    trigger: 'atlasUnlimited',
    offering: 'default',
    arm: 'default',
    plan: 'monthly',
    product_id: 'stash_pro_monthly',
    has_trial: false,
    paid_intro: true,
};

beforeEach(() => {
    jest.clearAllMocks();
    resetPolicyViolations();
});

/** Every call so far, checked against its canonical spec: nothing dropped, nothing missing. */
function expectAllCanonical() {
    expect(mockTrack).toHaveBeenCalled();
    for (const [event, props] of mockTrack.mock.calls as [string, Record<string, unknown>][]) {
        const checked = validateCanonical(event, props);
        expect({ event, edits: checked.edits }).toEqual({ event, edits: 0 });
        expect(checked.props).toEqual(props);
    }
    expect(getPolicyViolations()).toEqual([]);
}

describe('purchaseOutcome', () => {
    it('maps every store answer to exactly one outcome', () => {
        expect(purchaseOutcome({ success: true, isPro: true, isTrial: false, isSandbox: false })).toEqual({
            event: 'purchase_succeeded', props: { pro_active: true, is_trial: false, environment: 'production' },
        });
        expect(purchaseOutcome({ success: true, isPro: false })).toEqual({ event: 'purchase_succeeded', props: { pro_active: false } });
        expect(purchaseOutcome({ success: false, isPro: false, userCancelled: true, errorCode: 'cancelled' }).event).toBe('purchase_cancelled');
        expect(purchaseOutcome({ success: false, isPro: false, errorCode: 'store_pending' }).event).toBe('purchase_pending');
        expect(purchaseOutcome({ success: false, isPro: false, errorCode: 'network' })).toEqual({ event: 'purchase_failed', props: { error_code: 'network' } });
        expect(purchaseOutcome({ success: false, isPro: false, errorCode: 'store_already_owned' }).props).toEqual({ error_code: 'store_already_owned' });
    });

    it('an uncatalogued or missing error code is unknown, never the raw value', () => {
        expect(purchaseOutcome({ success: false, isPro: false, errorCode: 'Card declined for jane@x.com' }).props).toEqual({ error_code: 'unknown' });
        expect(purchaseOutcome({ success: false, isPro: false }).props).toEqual({ error_code: 'unknown' });
    });
});

describe('purchaseProps', () => {
    it('keeps the shared context and drops empty values', () => {
        expect(purchaseProps({ surface: 'access', trigger: ' ', offering: null, arm: 'A', plan: 'monthly', has_trial: null })).toEqual({
            surface: 'access', arm: 'A', plan: 'monthly',
        });
    });
});

describe('the events', () => {
    it('plan selected, started, then each outcome: canonical, with offering, arm, trigger and plan', () => {
        emitPlanSelected({ ...PAYWALL, plan: 'annual', product_id: 'stash_pro_annual' });
        emitPurchaseStarted(PAYWALL);
        emitPurchaseOutcome(PAYWALL, { success: true, isPro: true, isTrial: true, isSandbox: true });
        emitPurchaseOutcome(PAYWALL, { success: false, isPro: false, userCancelled: true, errorCode: 'cancelled' });
        emitPurchaseOutcome(PAYWALL, { success: false, isPro: false, errorCode: 'store_problem' });
        emitPurchaseOutcome(PAYWALL, { success: false, isPro: false, errorCode: 'store_pending' });
        emitPurchaseThrew(PAYWALL);
        emitRestoreStarted('paywall');
        expect(mockTrack.mock.calls.map((c) => c[0])).toEqual([
            'paywall_plan_selected',
            'purchase_started',
            'purchase_succeeded',
            'purchase_cancelled',
            'purchase_failed',
            'purchase_pending',
            'purchase_failed',
            'restore_started',
        ]);
        expect(mockTrack).toHaveBeenNthCalledWith(2, 'purchase_started', {
            surface: 'paywall', trigger: 'atlasUnlimited', offering: 'default', arm: 'default', plan: 'monthly',
            product_id: 'stash_pro_monthly', has_trial: false, paid_intro: true,
        });
        expect(mockTrack).toHaveBeenNthCalledWith(3, 'purchase_succeeded', expect.objectContaining({ pro_active: true, is_trial: true, environment: 'sandbox' }));
        expect(mockTrack).toHaveBeenNthCalledWith(5, 'purchase_failed', expect.objectContaining({ error_code: 'store_problem' }));
        expect(mockTrack).toHaveBeenNthCalledWith(8, 'restore_started', { surface: 'paywall' });
        expectAllCanonical();
    });

    it('the pilot screen sends the same funnel with its own arm', () => {
        const access: PurchaseContext = { surface: 'access', trigger: 'access', offering: 'default', arm: 'B', plan: 'monthly', product_id: 'stash_pro_monthly', has_trial: false, paid_intro: true };
        emitPurchaseStarted(access);
        emitPurchaseOutcome(access, { success: true, isPro: true });
        emitRestoreStarted('access');
        expectAllCanonical();
    });

    it('never carries a price, currency, receipt or message', () => {
        emitPurchaseStarted(PAYWALL);
        emitPurchaseOutcome(PAYWALL, { success: false, isPro: false, errorCode: 'network' });
        const sent = JSON.stringify(mockTrack.mock.calls);
        for (const banned of ['price', 'currency', 'receipt', 'transaction', 'message', '£']) expect(sent).not.toContain(banned);
    });

    it('a throwing analytics SDK never reaches the purchase', () => {
        mockTrack.mockImplementation(() => { throw new Error('sdk down'); });
        expect(() => {
            emitPlanSelected(PAYWALL);
            emitPurchaseStarted(PAYWALL);
            emitPurchaseOutcome(PAYWALL, { success: true, isPro: true });
            emitPurchaseThrew(PAYWALL);
            emitRestoreStarted('upgrade');
        }).not.toThrow();
    });
});
