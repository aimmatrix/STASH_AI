/**
 * lib/coachIntensity.ts
 *
 * "Coaching style" — how blunt the AI (Atlas, Solon, whisper cards, check-ins,
 * monthly report) is about the user's money. Stored on profiles.coach_intensity
 * and read SERVER-SIDE by gemini-proxy, so the client only ever writes it.
 *
 * Product contract (2026-09-03, from user interviews — some wanted brutal
 * accountability, some found it discouraging):
 *   gentle   — leads with the path forward, then the number. Still honest,
 *              never hides an overspend.
 *   balanced — today's voice (the default; server sends no extra prompt).
 *   direct   — verdict first, no hedging or cushioning. Blunt, never shaming:
 *              a "no" still comes with a way through. The app has minors.
 *
 * Every string here is an ENGLISH SOURCE KEY rendered through components/Text
 * or translateUiString; constants/i18n/supplementalStrings.ts carries the
 * translations (pinned by __tests__/coachIntensityI18n.test.ts).
 */

export type CoachIntensity = 'gentle' | 'balanced' | 'direct';

export const COACH_INTENSITY_ORDER: readonly CoachIntensity[] = ['gentle', 'balanced', 'direct'];

export const DEFAULT_COACH_INTENSITY: CoachIntensity = 'balanced';

export function isCoachIntensity(value: unknown): value is CoachIntensity {
    return value === 'gentle' || value === 'balanced' || value === 'direct';
}

/** Anything unexpected (null column, old client, typo) is the default. */
export function normalizeCoachIntensity(value: unknown): CoachIntensity {
    return isCoachIntensity(value) ? value : DEFAULT_COACH_INTENSITY;
}

/** Settings row cycles gentle → balanced → direct → gentle. */
export function nextCoachIntensity(current: CoachIntensity): CoachIntensity {
    const i = COACH_INTENSITY_ORDER.indexOf(current);
    return COACH_INTENSITY_ORDER[(i + 1) % COACH_INTENSITY_ORDER.length];
}

/** Short value shown on the Profile → App settings row. */
export const COACH_INTENSITY_LABEL: Record<CoachIntensity, string> = {
    gentle: 'Gentle',
    balanced: 'Balanced',
    direct: 'Direct',
};

/** Profile row copy. */
export const COACH_STYLE_ROW_TITLE = 'Coaching style';
export const COACH_STYLE_ROW_HINT =
    'How blunt Atlas and Solon are about your money. Same honest numbers — only the delivery changes.';
/** Screen-reader hint on the row (it cycles, which the eye can see and a reader cannot). */
export const COACH_STYLE_ROW_A11Y_HINT = 'Tap to switch between gentle, balanced and direct.';

/**
 * Onboarding card copy. The card_selection step stores the OPTION STRING in
 * formData, so the save path maps it back to the enum with
 * coachIntensityFromOnboardingOption. Keep the two in sync.
 */
export const COACH_STYLE_STEP_TITLE = 'How should we talk to you about money?';
export const COACH_STYLE_STEP_SUBTITLE =
    'Same honest numbers either way — this only changes the delivery. Change it any time in settings.';

export const COACH_INTENSITY_ONBOARDING_OPTION: Record<CoachIntensity, string> = {
    gentle: 'Gentle — encourage me first, then the numbers',
    balanced: 'Balanced — straight, but kind',
    direct: 'Direct — no cushioning, just the verdict',
};

export const COACH_STYLE_STEP_OPTIONS: readonly string[] = COACH_INTENSITY_ORDER.map(
    (k) => COACH_INTENSITY_ONBOARDING_OPTION[k],
);

export function coachIntensityFromOnboardingOption(option: unknown): CoachIntensity {
    for (const key of COACH_INTENSITY_ORDER) {
        if (COACH_INTENSITY_ONBOARDING_OPTION[key] === option) return key;
    }
    return DEFAULT_COACH_INTENSITY;
}

/**
 * One-time dashboard card for accounts that onboarded before the step existed
 * (components/CoachStylePrompt.tsx). Seen-key is per user and device-local
 * (like the Roast invite): written when the card is SHOWN, so it asks once.
 */
export const COACH_PROMPT_TITLE = 'Set your accountability';
export const COACH_PROMPT_BODY =
    'How blunt should Atlas and Solon be about your money? Same honest numbers — only the delivery changes.';
export const COACH_PROMPT_FOOTNOTE = 'You can change this any time in Profile → App settings.';
export const COACH_PROMPT_DISMISS_A11Y = 'Dismiss coaching style prompt';

export function coachStylePromptSeenKey(userId: string): string {
    return `coachStylePromptSeen:${userId}`;
}

/** Every user-facing source string in this module, for the i18n pin test. */
export const COACH_INTENSITY_UI_STRINGS: readonly string[] = [
    ...Object.values(COACH_INTENSITY_LABEL),
    COACH_STYLE_ROW_TITLE,
    COACH_STYLE_ROW_HINT,
    COACH_STYLE_ROW_A11Y_HINT,
    COACH_STYLE_STEP_TITLE,
    COACH_STYLE_STEP_SUBTITLE,
    ...COACH_STYLE_STEP_OPTIONS,
    COACH_PROMPT_TITLE,
    COACH_PROMPT_BODY,
    COACH_PROMPT_FOOTNOTE,
    COACH_PROMPT_DISMISS_A11Y,
];
