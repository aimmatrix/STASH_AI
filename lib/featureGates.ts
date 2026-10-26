// lib/featureGates.ts
//
// "Cut to the spine" (2026-09-05). One place that answers "should this feature
// show up?" so every entry point — dashboard widget, profile row, tab, pill,
// route — agrees. Two tiers, two questions:
//
//   isFeatureAvailable(id)  — OFF-THESIS set. false ⇒ the feature does not
//                             exist for the user: no entry points AND its route
//                             renders <FeatureUnavailable/> (deep links, stale
//                             pushes, old widgets all land safely).
//   isFeatureInNav(id)      — UNPROVEN set. false ⇒ hidden from navigation and
//                             dashboard defaults only; the route still works so
//                             users who set something up keep it.
//
// Bring a feature back by flipping the flag in app.config.js (OTA). On 26 Oct
// 2026 the owner had the off-thesis features with no real use deleted rather
// than kept dark; a hidden feature that holds live user money or records is
// still wound down server-side before its client code goes.
//
// 'openBanking' (PLAN Decision 3, 22 Sep 2026) sits in the off-thesis set but
// answers to its own flag, featureFlags.openBanking, not offThesisFeatures:
// its provider routes (truelayer/enablebanking/plaid connect + callbacks)
// render <FeatureUnavailable/> while it is false. Existing connections keep
// their list, sync and disconnect on Your accounts (D10).
import { areOffThesisFeaturesEnabled, isOpenBankingEnabled, isUnprovenNavEnabled } from './featureFlags';

// Tax, complaints, credit health, the summer challenge and debt help were in
// this set until 26 Oct 2026, when they were deleted (no real use while hidden).
export const OFF_THESIS_FEATURES = [
    'openBanking',
] as const;
export type OffThesisFeature = (typeof OFF_THESIS_FEATURES)[number];

export const UNPROVEN_FEATURES = [
    // family carries live money (requests, chore rewards) — nav-hidden only,
    // routes + pushes stay live so nothing is stranded.
    'family',
    'splitBill',
    'pots',
    'moneyPersonality',
    'autoSave',
    'getMoney',
] as const;
export type UnprovenFeature = (typeof UNPROVEN_FEATURES)[number];

export type GatedFeature = OffThesisFeature | UnprovenFeature;

/** Off-thesis: whole feature exists or not. */
export function isFeatureAvailable(id: OffThesisFeature): boolean {
    if (id === 'openBanking') return isOpenBankingEnabled();
    return areOffThesisFeaturesEnabled();
}

/** Unproven: shown in navigation / dashboard defaults or not. */
export function isFeatureInNav(id: UnprovenFeature): boolean {
    // Everyday student needs remain discoverable independently of experimental features.
    if (id === 'splitBill' || id === 'getMoney' || id === 'pots') return true;
    return isUnprovenNavEnabled();
}

/**
 * Convenience for entry points that don't care which tier a feature is in:
 * "should I render a link to this?" Off-thesis ⇒ availability; unproven ⇒ nav.
 */
export function shouldShowEntryPoint(id: GatedFeature): boolean {
    return (OFF_THESIS_FEATURES as readonly string[]).includes(id)
        ? isFeatureAvailable(id as OffThesisFeature)
        : isFeatureInNav(id as UnprovenFeature);
}
