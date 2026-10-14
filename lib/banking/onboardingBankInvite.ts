// lib/banking/onboardingBankInvite.ts
//
// The pure rules behind the onboarding "Link your bank?" step
// (components/onboarding/BankLinkStep.tsx): who may see it, which country the
// bank is in, and which calm sentence each way a link can fail gets. No React,
// no network, so every case is enumerable in a test.
//
// TrueLayer is the only provider here. Enable Banking, Plaid and Salt Edge are
// beta/dev only and never part of eligibility.

/**
 * Countries the TrueLayer connect flow offers. One list, shared with the
 * Connected accounts country picker (app/connected-accounts.tsx), so the
 * invitation can never promise a country that screen cannot link. Presentation
 * only (label + ISO code); the server owns the provider-token mapping.
 */
export const TRUELAYER_INVITE_COUNTRIES: readonly { code: string; label: string }[] = [
    { code: 'GB', label: 'United Kingdom' },
    { code: 'IE', label: 'Ireland' },
    { code: 'FR', label: 'France' },
    { code: 'DE', label: 'Germany' },
    { code: 'ES', label: 'Spain' },
    { code: 'IT', label: 'Italy' },
    { code: 'NL', label: 'Netherlands' },
    { code: 'PT', label: 'Portugal' },
    { code: 'PL', label: 'Poland' },
    { code: 'BE', label: 'Belgium' },
    { code: 'AT', label: 'Austria' },
    { code: 'FI', label: 'Finland' },
    { code: 'LT', label: 'Lithuania' },
];

function isSupportedCountry(code: string): boolean {
    return TRUELAYER_INVITE_COUNTRIES.some((c) => c.code === code);
}

/**
 * The bank country to offer: the device region when TrueLayer covers it, else
 * GBP means the UK. A euro wallet alone says nothing about which country's
 * banks the person uses, so it never picks one. null = do not guess.
 */
export function resolveInviteCountry(input: {
    deviceRegion?: string | null;
    currency?: string | null;
}): string | null {
    const region = typeof input.deviceRegion === 'string' ? input.deviceRegion.trim().toUpperCase() : '';
    if (region && isSupportedCountry(region)) return region;
    const currency = typeof input.currency === 'string' ? input.currency.trim().toUpperCase() : '';
    if (currency === 'GBP') return 'GB';
    return null;
}

export type BankInviteHideReason =
    | 'provider_off'
    | 'no_account'
    | 'not_new'
    | 'not_pro'
    | 'offline'
    | 'has_connection'
    | 'region'
    | 'unknown';

export type BankInviteDecision =
    | { show: true; country: string }
    | { show: false; reason: BankInviteHideReason };

export interface BankInviteInputs {
    /** isBankLinkingEnabled(): the master switch AND the bank-linking switch. */
    providerAvailable: boolean | null | undefined;
    /** A signed-in, non-anonymous account. */
    isRealAccount: boolean | null | undefined;
    /** savePlan's answer: true = this sign-up just saved its plan. */
    planSaved: boolean | null | undefined;
    /** Pro right now (a trial started in the offer step counts). null = not read yet. */
    isPro: boolean | null | undefined;
    online: boolean | null | undefined;
    /** A non-revoked bank connection already exists. null = not read yet. */
    hasConnection: boolean | null | undefined;
    country: string | null | undefined;
}

/**
 * Show the invitation only when every condition is a definite yes. Anything
 * not yet known (null/undefined) hides it: the step is an extra, never a gate,
 * so a missing answer must not become a screen. The order is the order the
 * conditions can be read, cheapest first, so a sync check wins over an async one.
 */
export function decideBankInvite(input: BankInviteInputs): BankInviteDecision {
    if (input.providerAvailable !== true) return { show: false, reason: 'provider_off' };
    if (input.isRealAccount !== true) return { show: false, reason: 'no_account' };
    if (input.planSaved !== true) return { show: false, reason: 'not_new' };
    if (input.online !== true) return { show: false, reason: 'offline' };
    const country = typeof input.country === 'string' && isSupportedCountry(input.country) ? input.country : null;
    if (!country) return { show: false, reason: 'region' };
    if (typeof input.isPro !== 'boolean' || typeof input.hasConnection !== 'boolean') {
        return { show: false, reason: 'unknown' };
    }
    if (!input.isPro) return { show: false, reason: 'not_pro' };
    if (input.hasConnection) return { show: false, reason: 'has_connection' };
    return { show: true, country };
}

export type BankLinkFailure =
    | 'cancelled'
    | 'denied'
    | 'expired'
    | 'pro_required'
    | 'timeout'
    | 'offline'
    | 'unavailable';

/** Thrown by withDeadline when the promise did not settle in time. */
export class BankLinkTimeoutError extends Error {
    constructor(message = 'Timed out') {
        super(message);
        this.name = 'BankLinkTimeoutError';
    }
}

/** Rejects with BankLinkTimeoutError if `promise` has not settled within `ms`. */
export function withDeadline<T>(promise: PromiseLike<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new BankLinkTimeoutError()), ms);
        Promise.resolve(promise).then(
            (value) => { clearTimeout(timer); resolve(value); },
            (error) => { clearTimeout(timer); reject(error); },
        );
    });
}

const NETWORK_FAILURE = /network request failed|failed to fetch|network error|fetch failed|networkerror|internet|offline|functionsfetcherror/i;
const EXPIRED = /state mismatch|expired|tampered/i;

/**
 * Which calm sentence a failed link gets. Reads the BankConnectError's code and
 * the provider's own `?error=` value (providerError); never the message text of
 * anything beyond a few fixed phrases, and never returns raw text.
 */
export function classifyBankLinkError(err: unknown): BankLinkFailure {
    if (!err || typeof err !== 'object') return 'unavailable';
    const e = err as { name?: unknown; code?: unknown; message?: unknown; providerError?: unknown };
    const message = typeof e.message === 'string' ? e.message : '';
    if (e.name === 'BankLinkTimeoutError') return 'timeout';
    const code = typeof e.code === 'string' ? e.code : '';
    const provider = typeof e.providerError === 'string' ? e.providerError.toLowerCase() : '';

    if (code === 'cancelled') return 'cancelled';
    if (code === 'pro_required') return 'pro_required';
    // Another link (Accounts, other country) already holds the single slot.
    if (code === 'in_progress') return 'unavailable';
    if (provider) {
        if (provider === 'access_denied' || provider === 'user_denied' || provider === 'consent_denied') return 'denied';
        if (provider === 'user_cancelled' || provider === 'cancelled' || provider === 'canceled') return 'cancelled';
        if (EXPIRED.test(provider)) return 'expired';
        return 'unavailable';
    }
    if (code === 'invalid_callback') {
        if (/access_denied/i.test(message)) return 'denied';
        return EXPIRED.test(message) ? 'expired' : 'unavailable';
    }
    if (code === 'auth') return 'unavailable';
    if (NETWORK_FAILURE.test(message)) return 'offline';
    return 'unavailable';
}
