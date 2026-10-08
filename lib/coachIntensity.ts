/**
 * lib/coachIntensity.ts
 *
 * "Solon's style" — how Solon (and, more mildly, Atlas, whisper cards,
 * check-ins and the monthly report) talks to the user about their money.
 * Stored on profiles.coach_intensity and read SERVER-SIDE by gemini-proxy, so
 * the client only ever writes it.
 *
 * Product contract (2026-09-03, from user interviews — some wanted brutal
 * accountability, some found it discouraging; 2026-09-29: "Roast me" added as
 * its own stored value):
 *   gentle   — leads with the path forward, then the number. Still honest,
 *              never hides an overspend.
 *   balanced — today's voice (the default; server sends no extra prompt).
 *   roast    — shown as "Roast me". The user's explicit consent to be insulted.
 *              On SOLON it is brutal comedy: Solon calls the user out and
 *              insults them, for laughs. On Atlas and the other surfaces it
 *              stays plain blunt — verdict first, no cushioning, never
 *              insulting. A "no" still comes with a way through. The app has
 *              minors, hence one value that means exactly one thing.
 *   direct   — LEGACY. Written only by builds before 2026-09-29, under the old
 *              "Direct — no cushioning" copy. It stays blunt everywhere and is
 *              NEVER insulting. The new UI never writes it. A stored 'direct'
 *              shows as "Direct" on the Profile row and ticks no option in the
 *              card or the chat segments; any tap writes the tapped choice.
 *
 * `roast` needs the migration that widens the profiles CHECK
 * (20260930000748_profiles_coach_intensity_roast.sql) before this ships.
 * Old builds are unaffected by design: they normalise an unknown 'roast' to
 * 'balanced' for display and never write it back on their own.
 *
 * Two types, on purpose: CoachIntensity is everything the column can hold;
 * CoachIntensityChoice is the three options the UI offers and writes.
 *
 * Every string here is an ENGLISH SOURCE KEY rendered through components/Text
 * or translateUiString; constants/i18n/supplementalStrings.ts carries the
 * translations (pinned by __tests__/coachIntensityI18n.test.ts). Emoji are
 * data, not copy: render them with translate={false}, never inside a
 * translated string.
 */

/** Everything profiles.coach_intensity can hold. */
export type CoachIntensity = 'gentle' | 'balanced' | 'direct' | 'roast';

/** The three options the UI offers, and the only values it writes ('direct' is legacy). */
export type CoachIntensityChoice = 'gentle' | 'balanced' | 'roast';

export const COACH_INTENSITY_ORDER: readonly CoachIntensityChoice[] = ['gentle', 'balanced', 'roast'];

export const DEFAULT_COACH_INTENSITY: CoachIntensity = 'balanced';

export function isCoachIntensity(value: unknown): value is CoachIntensity {
    return value === 'gentle' || value === 'balanced' || value === 'direct' || value === 'roast';
}

/** Anything unexpected (null column, old client, typo) is the default. */
export function normalizeCoachIntensity(value: unknown): CoachIntensity {
    return isCoachIntensity(value) ? value : DEFAULT_COACH_INTENSITY;
}

/**
 * Where a pick came from — analytics only (`coach_style_set.source`). The
 * Profile row reports 'settings' (its value since the event shipped), never
 * 'profile': renaming a value splits every existing PostHog filter.
 */
export type CoachIntensitySource = 'prompt' | 'settings' | 'chat' | 'call';

/**
 * Short name shown on the Profile row, the picker rows and the chat segments.
 * 'Direct' is only ever shown for a legacy stored 'direct' (the Profile row);
 * its translations already exist in supplementalStrings.ts, so it is reused,
 * not redefined.
 */
export const COACH_INTENSITY_LABEL: Record<CoachIntensity, string> = {
    gentle: 'Gentle',
    balanced: 'Balanced',
    direct: 'Direct',
    roast: 'Roast me',
};

export interface CoachIntensityMeta {
    /** Data, not copy: render with translate={false}. */
    emoji: string;
    name: string;
    /** One line under the name. */
    line: string;
}

export const COACH_INTENSITY_META: Record<CoachIntensityChoice, CoachIntensityMeta> = {
    gentle: {
        emoji: '🕊️',
        name: COACH_INTENSITY_LABEL.gentle,
        line: 'Kind and encouraging. Still honest about the numbers.',
    },
    balanced: {
        emoji: '⚖️',
        name: COACH_INTENSITY_LABEL.balanced,
        line: 'Straight answers. No drama.',
    },
    roast: {
        emoji: '🔥',
        name: COACH_INTENSITY_LABEL.roast,
        line: 'Brutal. Solon calls you out and insults you. For laughs.',
    },
};

/** Profile row title, and the heading over the three segments in Solon's chat sheet. */
export const COACH_STYLE_ROW_TITLE = "Solon's style";
/** Screen-reader hint on the Profile row (it opens the card, which a reader cannot see coming). */
export const COACH_STYLE_ROW_A11Y_HINT = 'Opens the style picker';

/** Shown when the profiles write fails (the value is rolled back). */
export const COACH_STYLE_SAVE_ERROR = "Couldn't save Solon's style. Try again.";

/**
 * The card (components/CoachStylePrompt.tsx): asked ONCE on the dashboard for
 * everyone, and opened again from Profile. The seen-key is per user and
 * device-local (like the Roast invite): written when the card is SHOWN, so it
 * asks once. It is versioned (v2, 2026-09-29) so every user — including the
 * few who answered the old "Set your accountability" card — sees this one.
 */
export const COACH_PROMPT_TITLE = 'How should Solon talk to you?';
export const COACH_PROMPT_BODY = 'Same honest numbers. You pick the attitude.';
export const COACH_PROMPT_FOOTNOTE =
    "Only Solon insults you. Change it any time in Profile or in Solon's chat.";
export const COACH_PROMPT_NOT_NOW = 'Not now';
export const COACH_PROMPT_DISMISS_A11Y = 'Close style picker';

export function coachStylePromptSeenKey(userId: string): string {
    return `coachStylePromptSeen:v2:${userId}`;
}

/** Every user-facing source string in this module, for the i18n pin test. */
export const COACH_INTENSITY_UI_STRINGS: readonly string[] = [
    ...Object.values(COACH_INTENSITY_LABEL),
    ...COACH_INTENSITY_ORDER.map((level) => COACH_INTENSITY_META[level].line),
    COACH_STYLE_ROW_TITLE,
    COACH_STYLE_ROW_A11Y_HINT,
    COACH_STYLE_SAVE_ERROR,
    COACH_PROMPT_TITLE,
    COACH_PROMPT_BODY,
    COACH_PROMPT_FOOTNOTE,
    COACH_PROMPT_NOT_NOW,
    COACH_PROMPT_DISMISS_A11Y,
];
