/**
 * Feature-nudge persistence API — DB-backed.
 *
 * Implements the infrastructure the spec defines in
 * docs/superpowers/specs/2026-05-03-feature-discovery-design.md, promoted
 * from AsyncStorage to a Supabase-backed `user_nudge_state` table so the
 * "show once, never again" guarantee survives reinstalls and second
 * devices. The table + RLS live in
 * supabase/migrations/20260510000000_feature_nudges.sql.
 *
 * Fail-safe behaviour
 *   Per the spec's "Rollout Safety" section, every read that errors
 *   defaults to "don't show" (return `true` from `hasSeenNudge`). Better
 *   to suppress a tip than to crash a host screen because Supabase was
 *   briefly unreachable. Writes are best-effort: if the insert fails we
 *   swallow and move on — the user has already seen-and-dismissed the
 *   nudge in-memory via the hook, so at worst they'll see it once more
 *   on the next cold launch.
 */

import { supabase } from './supabase';

export const NUDGE_KEYS = {
    importSubsToFindThem: 'importSubsToFindThem',
    siriQuickExpense: 'siriQuickExpense',
    shareGoalsWithFriends: 'shareGoalsWithFriends',
    scanScreenshots: 'scanScreenshots',
    // Full-screen feature tour (welcome / what's-new deck). Bump the suffix when
    // a future release ships a new deck everyone should see once more.
    featureTourV1: 'featureTourV1',
    featureTourV2: 'featureTourV2',
    // Dashboard "Ask Atlas about this" aha CTA — the one-tap bridge from the AI
    // Whisper insight into a real Atlas chat. Retires once the user taps it, so
    // it nudges toward the AI aha (the funnel's biggest cliff) until they engage.
    askAtlasInsight: 'askAtlasInsight',
    // Value-moment soft paywall (growth plan #8) — the warm "Want this every
    // day?" upsell fired AFTER a peak value moment (a few great Atlas answers or
    // the free Solon call). A single shared key gates BOTH surfaces so the user
    // only ever sees one warm paywall — whichever value moment lands first wins,
    // and it never nags again.
    valueMomentPaywall: 'valueMomentPaywall',
    // First-run "First Wins" checklist (the dashboard getting-started card that
    // replaced the passive 5-slide tutorial). Retires once all three wins are
    // done (or the returning user already had them) so it never re-appears.
    // "Reset feature tips" re-arms it via resetAllNudges.
    firstWinsV1: 'firstWinsV1',
    // Sean-Ellis PMF survey ("how would you feel if you could no longer use
    // Stash?"). Shown ONCE to the activated cohort (activated ≥3 days ago).
    // DB-backed so the one-shot guarantee survives reinstalls / second devices.
    pmfSurveyV1: 'pmfSurveyV1',
    // Full-screen Pro welcome celebration. Fires once when a user subscribes,
    // and is back-filled once for users who were already Pro before it shipped.
    // Unlike the tips above this is also mirrored to a device-local flag — see
    // lib/proWelcome.ts for why the read can't simply fail closed.
    proWelcomeV1: 'proWelcomeV1',
    // "Tell us how money reaches you" catch-up card for users who onboarded before
    // income mode existed (profiles.income_mode = 'unset'). Retires once they answer
    // or dismiss, and the card self-hides as soon as a mode is set.
    incomeModeCatchUpV1: 'incomeModeCatchUpV1',
    // Dashboard entry point to the "Get money in" hub (app/get-money.tsx).
    // Shown only to the none / irregular / allowance / student modes — the
    // cohort whose real problem is the inflow side. Dismissible, because the
    // hub stays permanently reachable from Profile.
    getMoneyHubV1: 'getMoneyHubV1',
    // "New layout tuned for you — try it?" offer, shown once to a non-salary
    // user who ALREADY has a saved dashboard layout. A customised layout is
    // never reordered behind the user's back, so the mode-aware default is
    // offered here instead. Retires on apply or dismiss.
    modeLayoutSuggestV1: 'modeLayoutSuggestV1',
    // Calendar "loan landed → try Runway" strip for loan-funded students.
    // Runway's lump-sum countdown IS the maintenance-loan cadence tool
    // (docs/STUDENT_RESEARCH_AND_STRATEGY_2026-08-24.md §9.2.1) — this is
    // discovery, not a feature. One-shot: Runway stays reachable from the
    // dashboard widget and /runway.
    studentLoanRunwayV1: 'studentLoanRunwayV1',
    // Calendar "rent lands before your loan — ask accommodation to re-time"
    // strip. The highest-leverage advice in the student research; the point is
    // learning it exists, so one-shot is correct.
    rentRetimeV1: 'rentRetimeV1',
    // "Goodbye daily, hello weekly" swipe deck (lib/weeklyStsIntro.ts), shown once
    // to accounts that had the daily headline before the weekly hero shipped.
    weeklyStsIntroV1: 'weeklyStsIntroV1',
} as const;

export type NudgeKey = typeof NUDGE_KEYS[keyof typeof NUDGE_KEYS];

// The optional feedback prompt's two rows (lib/feedbackPrompt.ts,
// components/FeedbackPromptCard.tsx). Deliberately OUTSIDE NUDGE_KEYS, so
// resetAllNudges ("Reset tips" in Profile → App & security) never touches them:
// resetting tips must not re-enable a prompt the user stopped, or re-ask the
// once-per-account "How did you first hear about Stash?" question.
/** Written after the 3rd lifetime "Not now": the prompt never shows again. */
export const FEEDBACK_PROMPT_STOP_KEY = 'feedback_prompt_stop_v1';
/** Written when the discovery question is answered or waved away with "Not now". */
export const FEEDBACK_DISCOVERY_DONE_KEY = 'feedback_discovery_done_v1';

/**
 * One-time "3 free scans" announcement (lib/scanGiftPopup.ts). Outside NUDGE_KEYS
 * for the same reason as the feedback rows: "Reset tips" must not re-arm it.
 */
export const SCAN_ANNOUNCEMENT_NUDGE_KEY = 'scan_allowance_3_v1';

/** Every key hasSeenNudge / markNudgeSeen accept: the tips plus the non-resettable rows. */
export type NudgeStateKey =
    | NudgeKey
    | typeof FEEDBACK_PROMPT_STOP_KEY
    | typeof FEEDBACK_DISCOVERY_DONE_KEY
    | typeof SCAN_ANNOUNCEMENT_NUDGE_KEY;

export type NudgeReason = 'dismissed' | 'acted';

const ALL_NUDGE_KEYS: NudgeKey[] = Object.values(NUDGE_KEYS);

const TABLE = 'user_nudge_state';

/**
 * Has the given user already dismissed or acted on this nudge?
 *
 * Returns `true` (seen → don't show) on any error: missing userId, network
 * failure, RLS rejection, etc. This mirrors the cerebrum bug-164 lesson
 * about always inspecting `{ error }` from supabase — on error we fail
 * closed so we don't show a tip we shouldn't.
 */
export async function hasSeenNudge(userId: string, key: NudgeStateKey): Promise<boolean> {
    if (!userId) return true;
    try {
        const { data, error } = await supabase
            .from(TABLE)
            .select('user_id')
            .eq('user_id', userId)
            .eq('nudge_key', key)
            .maybeSingle();
        if (error) return true;
        return data != null;
    } catch {
        return true;
    }
}

/**
 * Record that the user has seen (dismissed or acted on) a nudge. Idempotent:
 * safe to call repeatedly — the composite PK on (user_id, nudge_key) collapses
 * duplicates via upsert. `reason` lets downstream queries distinguish
 * intentional action from passive dismissal.
 *
 * Does NOT fire analytics — per the nudge-infrastructure task boundary,
 * PostHog wiring is added by the main agent during integration.
 */
export async function markNudgeSeen(
    userId: string,
    key: NudgeStateKey,
    reason: NudgeReason,
): Promise<void> {
    if (!userId) return;
    try {
        await supabase
            .from(TABLE)
            .upsert(
                {
                    user_id: userId,
                    nudge_key: key,
                    reason,
                    seen_at: new Date().toISOString(),
                },
                { onConflict: 'user_id,nudge_key' },
            );
    } catch {
        // best-effort write; worst case the nudge appears once more.
    }
}

/**
 * Like hasSeenNudge but tells "no row" apart from "could not read": `null` on any
 * error (or missing userId). For callers that must not treat a failed read as a
 * decision (they cache the answer or promise something based on it).
 */
export async function readNudgeSeen(userId: string, key: NudgeStateKey): Promise<boolean | null> {
    if (!userId) return null;
    try {
        const { data, error } = await supabase
            .from(TABLE)
            .select('user_id')
            .eq('user_id', userId)
            .eq('nudge_key', key)
            .maybeSingle();
        if (error) return null;
        return data != null;
    } catch {
        return null;
    }
}

/**
 * Like markNudgeSeen but reports whether the row was really written, so a caller
 * can keep a pending-sync flag and retry. Same upsert, same idempotence.
 */
export async function markNudgeSeenChecked(
    userId: string,
    key: NudgeStateKey,
    reason: NudgeReason,
): Promise<boolean> {
    if (!userId) return false;
    try {
        const { error } = await supabase
            .from(TABLE)
            .upsert(
                { user_id: userId, nudge_key: key, reason, seen_at: new Date().toISOString() },
                { onConflict: 'user_id,nudge_key' },
            );
        return !error;
    } catch {
        return false;
    }
}

/**
 * QA / "Reset feature tips" helper — removes every nudge row for a user so
 * every tip is eligible to show again on the next mount. Only NUDGE_KEYS: the
 * feedback prompt's stop and discovery rows are never reset.
 */
export async function resetAllNudges(userId: string): Promise<void> {
    if (!userId) return;
    try {
        await supabase
            .from(TABLE)
            .delete()
            .eq('user_id', userId)
            .in('nudge_key', ALL_NUDGE_KEYS);
    } catch {
        // best-effort
    }
}
