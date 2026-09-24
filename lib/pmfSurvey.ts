// lib/pmfSurvey.ts
//
// Sean-Ellis PMF survey ("How would you feel if you could no longer use
// Stash?") — shown ONCE to the ACTIVATED cohort only (activated ≥3 days ago),
// so we read PMF from people who actually reached value, not tourists. Mirrors
// the error-discipline of lib/exitSurvey.ts: every sink is best-effort and
// NON-BLOCKING — recording a response must never throw or stall the UI.
//
// Two sinks:
//   1. PostHog — primary PMF-analysis sink (Analytics wrapper). The
//      % "very disappointed" on this cohort is the ≥40% PMF threshold.
//   2. Supabase `pmf_survey_responses` — durable store for cross-tab analysis
//      (RLS: authenticated INSERT self only; no client SELECT).
//
// Eligibility + the show-once guarantee:
//   - "activated" = AsyncStorage 'analytics:activated_v1' holds an ISO timestamp
//     (stamped by markActivatedOnce on the first value moment). ≥3 days old gates
//     the survey to the activated cohort with enough tenure to judge value.
//   - DB-backed user_nudge_state (hasSeenNudge / markNudgeSeen) makes "show once,
//     never again" survive reinstalls and second devices.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { Analytics } from './analytics';
import { supabase } from './supabase';
import { hasSeenNudge, markNudgeSeen, NUDGE_KEYS } from './featureNudges';
import { hasEnoughActiveDays } from './firstDaysGate';

// Must match the key markActivatedOnce stamps in lib/analytics.ts.
const ACTIVATED_FLAG_KEY = 'analytics:activated_v1';
const ACTIVATED_MIN_AGE_MS = 3 * 24 * 60 * 60 * 1000; // 3 days

export type PmfAnswer = 'very' | 'somewhat' | 'not';

/**
 * Read the activation timestamp (ISO) stamped by markActivatedOnce, or null if
 * the user has never activated / the value is unreadable. Never throws.
 */
async function readActivatedAt(): Promise<Date | null> {
  try {
    const raw = await AsyncStorage.getItem(ACTIVATED_FLAG_KEY);
    if (!raw) return null;
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  } catch {
    return null;
  }
}

/**
 * Should the PMF survey be shown to this user right now?
 *
 * True only when ALL of:
 *   (a) the user is activated AND that activation is ≥3 days old,
 *   (b) they have opened the app on MIN_ACTIVE_DAYS_FOR_ASKS distinct days
 *       (lib/firstDaysGate; fails closed), and
 *   (c) they have NOT already seen the survey (DB-backed nudge state).
 *
 * Never throws — any error resolves to `false` (don't show).
 */
export async function shouldShowPmfSurvey(userId: string): Promise<boolean> {
  if (!userId) return false;
  try {
    const activatedAt = await readActivatedAt();
    if (!activatedAt) return false;
    if (Date.now() - activatedAt.getTime() < ACTIVATED_MIN_AGE_MS) return false;
    if (!(await hasEnoughActiveDays(undefined, { userId }))) return false;

    // hasSeenNudge fails CLOSED (returns true → "seen") on any error, so a
    // brief Supabase blip suppresses the survey rather than risking a re-show.
    const seen = await hasSeenNudge(userId, NUDGE_KEYS.pmfSurveyV1);
    return !seen;
  } catch {
    return false;
  }
}

export interface RecordPmfParams {
  answer: PmfAnswer;
  /** Free-text "what's the main benefit you'd miss?" — optional. */
  reason?: string;
  /** The first_action that activated this user, if known (for cohort slicing). */
  activationAction?: string;
  /** Days since activation at the moment of answering, if known. */
  daysSinceActivation?: number;
  /** Whether the viewer was a Pro subscriber at the time. */
  wasPro?: boolean;
}

/**
 * Record a PMF survey response. Fires analytics, best-effort persists to
 * Supabase, then marks the nudge seen so it never shows again. Always resolves;
 * never rejects — a failed sink must not block dismissing the survey.
 */
export async function recordPmfResponse(params: RecordPmfParams): Promise<void> {
  const { answer, activationAction, daysSinceActivation, wasPro } = params;
  const cleanReason = params.reason?.trim() ? params.reason.trim() : undefined;

  // 1) PostHog — primary PMF sink. The wrapper already swallows errors; guard
  //    again so a malformed call can never bubble up here.
  try {
    Analytics.pmfSurveyAnswered({
      answer,
      has_reason: !!cleanReason,
      activation_action: activationAction,
      days_since_activation: daysSinceActivation,
    });
  } catch {
    // analytics must never crash the survey flow
  }

  // 2) Durable store — best-effort. Skips silently on missing table / network.
  let userId: string | null = null;
  try {
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id ?? null;
    await supabase.from('pmf_survey_responses').insert({
      user_id: userId,
      answer,
      reason: cleanReason ? { text: cleanReason } : null,
      metadata: {
        was_pro: !!wasPro,
        platform: Platform.OS,
        activation_action: activationAction ?? null,
        days_since_activation: daysSinceActivation ?? null,
      },
    });
  } catch (e) {
    if (__DEV__) console.warn('[pmfSurvey] durable persist failed (non-blocking):', e);
  }

  // 3) Mark seen so the survey retires — even if the DB insert above failed, the
  //    user has answered, so we never want to re-ask. markNudgeSeen is itself
  //    best-effort and won't throw.
  if (userId) {
    await markNudgeSeen(userId, NUDGE_KEYS.pmfSurveyV1, 'acted');
  }
}

/**
 * Record a dismissal (the user skipped / closed the survey without answering).
 * Fires the dismissed analytics event and marks the nudge seen so it never
 * re-shows. Best-effort; never throws.
 */
export async function dismissPmfSurvey(userId: string): Promise<void> {
  try {
    Analytics.pmfSurveyDismissed();
  } catch {
    // analytics must never crash the survey flow
  }
  if (userId) {
    await markNudgeSeen(userId, NUDGE_KEYS.pmfSurveyV1, 'dismissed');
  }
}
