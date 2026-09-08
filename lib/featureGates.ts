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
// Nothing is deleted in this pass. Bring a feature back by flipping the flag
// in app.config.js (OTA). Delete only after ≥300 MAU / 8 weeks of
// feature-stamped PostHog events show it is genuinely unused.
import { areOffThesisFeaturesEnabled, isUnprovenNavEnabled } from './featureFlags';

export const OFF_THESIS_FEATURES = [
    'tax',
    'complaints',
    'creditHealth',
    'summerChallenge',
    'debtHelp',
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
    void id; // one flag for the whole set today; per-feature later if needed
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
