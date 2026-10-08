// lib/retentionOffers.ts
//
// Reason → "save step" mapping for the two exit flows (subscription cancel,
// account deletion). When a user picks a churn reason in ExitSurveyModal, this
// module decides whether we show ONE follow-up card that names the fix for
// their stated problem (and, on the cancel path only, may offer a free Pro
// extension). Returning null means no save step — the flow proceeds exactly
// as it did before this module existed.
//
// Pure module: no React, no network, no navigation. The modal renders the
// spec; the CALLER owns routing, sign-out, support mail and the grant RPC via
// its onSaveAction handler. That keeps ExitSurveyModal dependency-free and
// this file trivially testable.
//
// App Review guardrails (do not relax — see __tests__/retentionOffers.test.ts):
//   * Exactly one save step, never a second interception.
//   * The proceed ("continue anyway") action is ALWAYS present and rendered
//     with equal visual weight by the modal.
//   * The DELETE path NEVER carries an offer (guideline 5.1.1(v): paying a
//     user to not delete their account reads as obstruction). Fixes only.
//   * When the deleting user still has an active Pro subscription we ALWAYS
//     show the "deleting does not cancel your subscription" notice with a
//     manage link — that part is a 5.1.1(v) REQUIREMENT, not retention.
//
// Copy notes: static English strings only (no template literals — the
// source-keyed i18n layer can only match exact strings; translations live in
// constants/i18n/retentionStrings.ts). Never claim we changed their App Store
// subscription — a profiles-based grant is OUR unlock, not an Apple one.

import { isPromoWindowActive } from './promo';
import type { ExitSurveyResult } from '../components/ExitSurveyModal';

/** Server-side constant lives in grant_retention_extension() — keep in sync. */
export const RETENTION_EXTENSION_DAYS = 30;

/** Sentinel "routes" the caller must special-case (not router paths). */
export const SAVE_ACTION_SIGN_OUT = 'action:sign-out';
export const SAVE_ACTION_SUPPORT = 'action:support-email';

export interface SaveStepFix {
  label: string;
  /** An expo-router path, or one of the SAVE_ACTION_* sentinels above. */
  route: string;
}

export interface SaveStepOffer {
  label: string;
  days: number;
}

export interface SaveStepSpec {
  /** Stable analytics id. Do NOT change once shipped. */
  id: string;
  headline: string;
  /**
   * Paragraphs, rendered as separate <Text> nodes. Kept as an array (never
   * concatenated) because the source-keyed i18n layer can only translate
   * strings it matches EXACTLY — a merged string would silently stay English.
   */
  body: string[];
  fix: SaveStepFix | null;
  offer: SaveStepOffer | null;
  /** Label for the always-present "continue anyway" action. */
  proceedLabel: string;
}

const CANCEL_PROCEED = 'Continue to cancel';
const DELETE_PROCEED = 'Delete my account';

const EXTENSION_OFFER: SaveStepOffer = {
  label: 'Keep Pro free for 30 days',
  days: RETENTION_EXTENSION_DAYS,
};

/**
 * Save step for the subscription-cancel flow. Null → hand off to the
 * Customer Center immediately, exactly as before.
 */
export function resolveCancelSaveStep(
  result: ExitSurveyResult,
  ctx?: { now?: Date; offerAvailable?: boolean },
): SaveStepSpec | null {
  // Skipped the survey → we have nothing to respond to. Never guess.
  if (!result.reasonId) return null;

  // While the all-Pro promo runs, everyone already has Pro free — a "30 free
  // days" offer would be a lie (the RPC would refuse it as already_covered).
  const promoActive = isPromoWindowActive(ctx?.now);
  // The server decides who may have the free extension (a current, paid
  // store subscriber who never had one). Never show an offer it will refuse.
  const offerAvailable = ctx?.offerAvailable !== false;

  switch (result.reasonId) {
    case 'too_expensive':
      if (promoActive) {
        return {
          id: 'cancel_expensive_promo',
          headline: 'Pro is free right now',
          body: ['Everyone has full Pro free until 1 October — you will not be charged before then. Cancelling now just turns it off early.'],
          fix: null,
          offer: null,
          proceedLabel: CANCEL_PROCEED,
        };
      }
      // No honourable offer → no save step at all: one fewer screen.
      if (!offerAvailable) return null;
      return {
        id: 'cancel_expensive_extension',
        headline: 'Have 30 days on us',
        body: ['Keep everything unlocked, free, for another 30 days. No charge, and you can still cancel any time.'],
        fix: null,
        offer: EXTENSION_OFFER,
        proceedLabel: CANCEL_PROCEED,
      };

    case 'not_using':
      return {
        id: 'cancel_not_using_autosave',
        headline: 'One setup most people missed',
        body: ['Auto-Save quietly moves spare change toward your goals — it is the feature people say made Stash click. Two taps to switch on.'],
        fix: { label: 'Try Auto-Save', route: '/auto-save' },
        offer: null,
        proceedLabel: CANCEL_PROCEED,
      };

    case 'missing_feature':
      return {
        id: 'cancel_missing_feature_compare',
        headline: 'It might already be here',
        body: ['Statement scanning, split bills and the Solon voice assistant are easy to miss. See everything Pro includes before you go.'],
        fix: { label: 'See all features', route: '/compare' },
        offer: null,
        proceedLabel: CANCEL_PROCEED,
      };

    case 'technical_issues':
      return {
        id: 'cancel_technical_support',
        headline: 'Let us fix it',
        body: [promoActive || !offerAvailable
          ? 'Bugs are on us. Email support and a human will look at it.'
          : 'Bugs are on us. Email support and a human will look at it — and your next 30 days of Pro are free as an apology.'],
        fix: { label: 'Email support', route: SAVE_ACTION_SUPPORT },
        // The apology extension only makes sense when Pro is not already free
        // and the server will honour it.
        offer: promoActive || !offerAvailable ? null : EXTENSION_OFFER,
        proceedLabel: CANCEL_PROCEED,
      };

    // 'found_alternative': respect the decision — a counter-offer here reads
    // as desperate and converts badly. 'other': we already have their words.
    default:
      return null;
  }
}

/**
 * Save step for the account-deletion flow. FIXES ONLY — `offer` is null for
 * every reason, by App Review policy (asserted in tests).
 *
 * When the user still holds an active Pro subscription we must always show
 * the "deleting does not cancel your subscription" notice (5.1.1(v)), even
 * for reasons that otherwise get no card.
 */
export function resolveDeleteSaveStep(
  result: ExitSurveyResult,
  ctx: { viewerIsPro: boolean },
): SaveStepSpec | null {
  const base = resolveDeleteBase(result);

  if (!ctx.viewerIsPro) return base;

  const notice =
    'Deleting your account does not cancel your Stash Pro subscription — manage or cancel it from your App Store settings so you are not billed again.';

  if (base) {
    // Append the compliance notice; keep the reason-specific fix as primary.
    return { ...base, body: [...base.body, notice] };
  }

  return {
    id: 'delete_active_subscription_notice',
    headline: 'One thing before you go',
    body: [notice],
    fix: { label: 'Manage subscription', route: '/customer-center' },
    offer: null,
    proceedLabel: DELETE_PROCEED,
  };
}

function resolveDeleteBase(result: ExitSurveyResult): SaveStepSpec | null {
  if (!result.reasonId) return null;

  switch (result.reasonId) {
    // 'privacy': never argue with (or bribe) a privacy concern.
    // 'found_alternative' / 'other': let them go with their words on record.
    case 'not_using':
      return {
        id: 'delete_not_using_autosave',
        headline: 'One setup most people missed',
        body: ['Auto-Save quietly moves spare change toward your goals — it is the feature people say made Stash click. Two taps to switch on.'],
        fix: { label: 'Try Auto-Save', route: '/auto-save' },
        offer: null,
        proceedLabel: DELETE_PROCEED,
      };

    case 'too_complicated':
      return {
        id: 'delete_complicated_atlas',
        headline: 'Ask Atlas anything',
        body: ['Atlas knows every corner of the app — ask it how to do something in plain words and it will walk you there.'],
        fix: { label: 'Ask Atlas', route: '/(tabs)/chat' },
        offer: null,
        proceedLabel: DELETE_PROCEED,
      };

    case 'duplicate_account':
      return {
        id: 'delete_duplicate_signout',
        headline: 'You can just sign out',
        body: ['If you have another account, signing out and back in with it keeps this one intact — deleting erases everything here forever.'],
        fix: { label: 'Sign out instead', route: SAVE_ACTION_SIGN_OUT },
        offer: null,
        proceedLabel: DELETE_PROCEED,
      };

    case 'missing_feature':
      return {
        id: 'delete_missing_feature_support',
        headline: 'Tell us what is missing',
        body: ['Feature requests from leaving users get read first. One email and it lands in front of the team.'],
        fix: { label: 'Email support', route: SAVE_ACTION_SUPPORT },
        offer: null,
        proceedLabel: DELETE_PROCEED,
      };

    default:
      return null;
  }
}
