// lib/access/devFixture.ts
//
// DEVELOPMENT-ONLY synthetic access states for visual review on a simulator
// (VERIFICATION.md). Production has no way in: every reader returns null
// unless __DEV__, so a release bundle always uses the server.
//
// Why it exists: the simulator's app talks to the production database, where
// the pilot migrations are not applied and no test account may be created.
// The fixture lets the REAL screens, banner and gates render each state
// without writing anything. Evidence captured this way is labelled "fixture
// state, not server-verified"; server behaviour is proven by
// scripts/audit/access-pilot-smoke.mjs instead.
//
// Choose a state: EXPO_PUBLIC_ACCESS_PILOT_FIXTURE=<phase> at Metro start, or
// the dev screen /access/dev at runtime.

import type { AccessOfferTerms } from './accessOffer';
import { ACCESS_GRANT_HOURS, ACCESS_GRANT_MS, nextLondonWeekStart, type AccessServerState, type ExpiredAllowance } from './accessPolicy';

/**
 * 'expired_allowance' and 'expired_allowance_used' are the expired phase with the free weekly allowance on (D26): 3 of 5
 * left, and none left. They are expired states with `expiredAllowance` filled in, nothing more.
 */
export const FIXTURE_PHASES = [
    'eligible', 'not_started', 'active', 'ending_soon', 'expired', 'expired_allowance', 'expired_allowance_used', 'subscribed',
] as const;
export type FixturePhase = (typeof FIXTURE_PHASES)[number];
export const FIXTURE_TERMS = ['intro', 'regular', 'unavailable'] as const;
export type FixtureTerms = (typeof FIXTURE_TERMS)[number];

const isDev = () => typeof __DEV__ !== 'undefined' && __DEV__ === true;

function fromEnv<T extends string>(raw: string | undefined, allowed: readonly T[]): T | null {
    return raw && (allowed as readonly string[]).includes(raw) ? (raw as T) : null;
}

let phase: FixturePhase | null = isDev() ? fromEnv(process.env.EXPO_PUBLIC_ACCESS_PILOT_FIXTURE, FIXTURE_PHASES) : null;
let terms: FixtureTerms | null = isDev() ? fromEnv(process.env.EXPO_PUBLIC_ACCESS_PILOT_FIXTURE_TERMS, FIXTURE_TERMS) : null;
// An account that has been using Stash free (the existing-account wording). Set from /access/dev only.
let existing = false;
const listeners = new Set<() => void>();

export function devFixturePhase(): FixturePhase | null {
    return isDev() ? phase : null;
}

export function devFixtureTerms(): FixtureTerms | null {
    return isDev() && phase ? terms : null;
}

export function devFixtureExisting(): boolean {
    return isDev() && phase !== null && existing;
}

export function setDevFixture(next: { phase?: FixturePhase | null; terms?: FixtureTerms | null; existing?: boolean }): void {
    if (!isDev()) return;
    if (next.phase !== undefined) phase = next.phase;
    if (next.terms !== undefined) terms = next.terms;
    if (next.existing !== undefined) existing = next.existing;
    listeners.forEach(l => l());
}

export function subscribeDevFixture(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

/** A server-shaped answer for a fixture phase, timed relative to `now`. */
export function fixtureState(p: FixturePhase, now: number): AccessServerState {
    const base: AccessServerState = {
        serverNow: now,
        policyVersion: 'fourteen_day_v1',
        member: true,
        existingAccount: devFixtureExisting(),
        eligibility: 'member',
        startsEnabled: true,
        enforcementEnabled: true,
        grantHours: ACCESS_GRANT_HOURS,
        grant: null,
        experiment: { key: 'uk_first_month_price_v1', arm: 'A', offerConfigVersion: 'fixture', products: { ios: 'stash_ai_pro_monthly' } },
        entitled: false,
        independentEntitlement: false,
        coreEnforced: false,
        expiredAllowance: null,
    };
    const grantEnding = (endsAt: number) => ({ id: 'fixture-grant', startedAt: endsAt - ACCESS_GRANT_MS, endsAt });
    switch (p) {
        case 'eligible':
            return { ...base, member: false, eligibility: 'eligible', experiment: null };
        case 'not_started':
            return { ...base, coreEnforced: true };
        case 'active':
            return { ...base, grant: grantEnding(now + 9 * 86_400_000 + 3 * 3_600_000), entitled: true };
        case 'ending_soon':
            return { ...base, grant: grantEnding(now + 2 * 86_400_000 + 20 * 3_600_000), entitled: true };
        case 'expired':
            return { ...base, grant: grantEnding(now - 3 * 3_600_000), coreEnforced: true };
        case 'expired_allowance':
        case 'expired_allowance_used':
            return {
                ...base,
                grant: grantEnding(now - 3 * 3_600_000),
                coreEnforced: true,
                expiredAllowance: fixtureAllowance(now, p === 'expired_allowance' ? 3 : 0),
            };
        case 'subscribed':
        default:
            return { ...base, grant: grantEnding(now - 2 * 86_400_000), entitled: true, independentEntitlement: true };
    }
}

/** A server-shaped allowance: 5 a week, `remaining` left, back at the next London Monday midnight. */
function fixtureAllowance(now: number, remaining: number): ExpiredAllowance {
    const perWeek = 5;
    return { enabled: true, perWeek, applies: true, usedThisWeek: perWeek - remaining, remaining, resetsAt: nextLondonWeekStart(now) };
}

/** Synthetic store terms for the fixture. Never purchasable. */
export function fixtureTermsValue(t: FixtureTerms): AccessOfferTerms | null {
    if (t === 'unavailable') return null;
    return t === 'intro'
        ? { kind: 'intro', productId: 'fixture_monthly', firstPriceString: '£3.99', renewalPriceString: '£6.99', firstAmount: 3.99, renewalAmount: 6.99, currencyCode: 'GBP', arm: 'A', armMismatch: false }
        : { kind: 'regular', productId: 'fixture_monthly', firstPriceString: '£6.99', renewalPriceString: '£6.99', firstAmount: 6.99, renewalAmount: 6.99, currencyCode: 'GBP', arm: 'B', armMismatch: false };
}
