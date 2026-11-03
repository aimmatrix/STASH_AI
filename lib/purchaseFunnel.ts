/**
 * lib/purchaseFunnel.ts
 *
 * The step events between "saw the paywall" and "paid", for every surface that starts a store
 * purchase (components/ProPaywallModal.tsx, app/access/index.tsx):
 *
 *   paywall_viewed → paywall_plan_selected → purchase_started →
 *     purchase_succeeded | purchase_cancelled | purchase_failed { error_code } | purchase_pending
 *   restore_started → purchases_restored (its existing outcome event)
 *
 * Before 2 Nov 2026 only paywall_viewed existed, so 17 paywall viewers and 0 payers could not be
 * split into "didn't want it" and "couldn't buy" (docs/audits/user-behaviour-2026-11-02).
 *
 * Every event carries where (surface, trigger), what was on offer (offering, arm, plan, product id,
 * trial / paid intro shown) and, as app properties on every event, the build and the OTA id. Never a
 * price, currency, receipt, transaction id, store account or error message: RevenueCat is the revenue
 * source of truth and the client only says which step a person reached. All emits are best-effort
 * (safeEmit): analytics can never turn a purchase into an error.
 */

import type { track as TrackFn } from './analytics';
import type { PurchaseSurface } from './analyticsCatalogue';
import { ERROR_CODES, safeEmit, type ErrorCode } from './analyticsPolicy';

export type { PurchaseSurface };

// lib/analytics is loaded on the first emit, not at import: the screens that import this
// (app/access/index.tsx, the paywall) must not pull PostHog and expo-constants in with it.
const track: typeof TrackFn = ((...args: Parameters<typeof TrackFn>) =>
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('./analytics') as { track: typeof TrackFn }).track(...args)) as typeof TrackFn;
export type RestoreStartSurface = 'paywall' | 'customer_center' | 'upgrade' | 'access';

export interface PurchaseContext {
    surface: PurchaseSurface;
    /** What opened the paywall ('atlasUnlimited', 'upgrade', 'access_lock'...). */
    trigger?: string | null;
    /** The RevenueCat offering id actually served. */
    offering?: string | null;
    /** The experiment arm: the offering id on the paywall, the pilot arm (A / B / none) on the access screen. */
    arm?: string | null;
    plan?: 'monthly' | 'annual' | 'student_monthly' | 'student_annual' | 'lifetime' | null;
    product_id?: string | null;
    /** A free trial was on screen for this plan. */
    has_trial?: boolean | null;
    /** The paid first month (e.g. £3.99) was on screen for this plan. */
    paid_intro?: boolean | null;
}

/** The parts of lib/subscription.purchasePackage's answer this reads (never its message). */
export interface PurchaseResultLike {
    success: boolean;
    isPro: boolean;
    userCancelled?: boolean;
    errorCode?: string;
    isTrial?: boolean;
    isSandbox?: boolean;
}

export type PurchaseOutcome =
    | { event: 'purchase_succeeded'; props: { pro_active: boolean; is_trial?: boolean; environment?: 'sandbox' | 'production' } }
    | { event: 'purchase_cancelled'; props: Record<string, never> }
    | { event: 'purchase_pending'; props: Record<string, never> }
    | { event: 'purchase_failed'; props: { error_code: ErrorCode } };

function knownErrorCode(code: unknown): ErrorCode {
    return typeof code === 'string' && (ERROR_CODES as readonly string[]).includes(code) ? (code as ErrorCode) : 'unknown';
}

/** Which outcome event a purchase answer is. Pure. */
export function purchaseOutcome(result: PurchaseResultLike): PurchaseOutcome {
    if (result.userCancelled) return { event: 'purchase_cancelled', props: {} };
    if (result.success) {
        return {
            event: 'purchase_succeeded',
            props: {
                pro_active: result.isPro === true,
                ...(typeof result.isTrial === 'boolean' ? { is_trial: result.isTrial } : {}),
                ...(typeof result.isSandbox === 'boolean' ? { environment: result.isSandbox ? 'sandbox' : 'production' } : {}),
            },
        };
    }
    if (result.errorCode === 'store_pending') return { event: 'purchase_pending', props: {} };
    return { event: 'purchase_failed', props: { error_code: knownErrorCode(result.errorCode) } };
}

/** The shared props, with every empty value left out. Pure. */
export function purchaseProps(ctx: PurchaseContext): Record<string, string | boolean> {
    const out: Record<string, string | boolean> = { surface: ctx.surface };
    for (const key of ['trigger', 'offering', 'arm', 'plan', 'product_id'] as const) {
        const value = ctx[key];
        if (typeof value === 'string' && value.trim().length > 0) out[key] = value.trim();
    }
    if (typeof ctx.has_trial === 'boolean') out.has_trial = ctx.has_trial;
    if (typeof ctx.paid_intro === 'boolean') out.paid_intro = ctx.paid_intro;
    return out;
}

/** A plan card was tapped (a change of plan, not the preselection). */
export function emitPlanSelected(ctx: PurchaseContext): void {
    safeEmit(() => track('paywall_plan_selected', purchaseProps(ctx)));
}

/** The store purchase sheet is about to be requested. */
export function emitPurchaseStarted(ctx: PurchaseContext): void {
    safeEmit(() => track('purchase_started', purchaseProps(ctx)));
}

/** The answer to a started purchase. */
export function emitPurchaseOutcome(ctx: PurchaseContext, result: PurchaseResultLike): void {
    safeEmit(() => {
        const outcome = purchaseOutcome(result);
        track(outcome.event, { ...purchaseProps(ctx), ...outcome.props });
    });
}

/** A started purchase threw before it answered (no store answer to read). */
export function emitPurchaseThrew(ctx: PurchaseContext): void {
    safeEmit(() => track('purchase_failed', { ...purchaseProps(ctx), error_code: 'unknown' }));
}

/** Restore purchases was tapped; the outcome is purchases_restored where the surface sends it. */
export function emitRestoreStarted(surface: RestoreStartSurface): void {
    safeEmit(() => track('restore_started', { surface }));
}
