// lib/exitSurveyReasons.ts
//
// Reason options for the two "why are you leaving?" exit surveys:
//   - trial_cancel  → shown before we hand off to Apple's subscription manager
//                     (customer-center.tsx). iOS does not let us intercept the
//                     native cancel button, so this is the closest honest hook.
//   - account_delete → shown as the final step of the account-deletion flow
//                     (profile.tsx), before the irreversible server call.
//
// Each option has a stable `id` (sent to analytics / persisted — never change
// these once shipped) and a human `label` (shown in the UI — safe to reword).
// Mirrors the lightweight `as const` pattern used by lib/withdrawalReasons.ts.

export interface ExitSurveyReason {
  /** Stable analytics key. Do NOT change once shipped. */
  id: string;
  /** User-facing label. Safe to reword. */
  label: string;
}

export const TRIAL_CANCEL_REASONS = [
  { id: 'too_expensive', label: 'Too expensive' },
  { id: 'not_using', label: "Not using it enough" },
  { id: 'missing_feature', label: 'Missing a feature I need' },
  { id: 'found_alternative', label: 'Found a better app' },
  { id: 'technical_issues', label: 'Bugs or technical problems' },
  { id: 'other', label: 'Other' },
] as const satisfies readonly ExitSurveyReason[];

export const ACCOUNT_DELETE_REASONS = [
  { id: 'privacy', label: 'Privacy concerns' },
  { id: 'not_using', label: 'Not using the app' },
  { id: 'too_complicated', label: 'Too complicated to use' },
  { id: 'found_alternative', label: 'Found a better app' },
  { id: 'duplicate_account', label: 'I have another account' },
  { id: 'missing_feature', label: 'Missing features I need' },
  { id: 'other', label: 'Other' },
] as const satisfies readonly ExitSurveyReason[];

export type TrialCancelReasonId = (typeof TRIAL_CANCEL_REASONS)[number]['id'];
export type AccountDeleteReasonId = (typeof ACCOUNT_DELETE_REASONS)[number]['id'];
