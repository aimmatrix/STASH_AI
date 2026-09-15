/**
 * lib/solonCharacter.ts
 *
 * Solon characters — the comedic personality Solon (spending verdicts, the
 * voice call) and Roast Me speak in. Stored on profiles.solon_character and
 * read SERVER-SIDE by gemini-proxy (prompt) and tts-stream (voice), so the
 * client only ever writes the enum and passes the id along with a TTS request.
 *
 * Product contract (2026-09-14, product-led growth via short-form video):
 *   solon        — today's voice (the default; server sends no extra prompt).
 *   african_mum  — love-through-scolding; "we have food at home".
 *   desi_aunty   — sweet on the surface, savage underneath; "beta".
 *   posh_banker  — dry City understatement; "Declined."
 *   gen_z_bestie — chaotic loyal best friend; "bestie, no."
 *   wise_shifu   — mischievous elder with practical wisdom.
 *   hype_man     — Recap; high energy, warm, repeats the decisive numbers.
 * The character changes DELIVERY only — every number and the verdict are
 * unchanged. Written as affectionate parody: never accent spelling, never a
 * joke at the person. A character replaces the coaching-style dial on Solon
 * turns (it carries its own intensity).
 *
 * Keep the id list in lockstep with the CHECK constraint in
 * supabase/migrations/20260914120000_profiles_solon_character.sql and
 * SOLON_CHARACTER_IDS in supabase/functions/_shared/solonCharacters.ts — a
 * value the server does not know fails the write with a silent 23514.
 *
 * Every string here is an ENGLISH SOURCE KEY rendered through components/Text
 * or translateUiString; constants/i18n/supplementalStrings.ts carries the
 * translations (pinned by __tests__/solonCharacterI18n.test.ts).
 */

export type SolonCharacter = 'solon' | 'african_mum' | 'desi_aunty' | 'posh_banker' | 'gen_z_bestie' | 'wise_shifu' | 'hype_man';

export const SOLON_CHARACTER_ORDER: readonly SolonCharacter[] = [
    'solon',
    'african_mum',
    'desi_aunty',
    'posh_banker',
    'gen_z_bestie',
    'wise_shifu',
    'hype_man',
];

export const DEFAULT_SOLON_CHARACTER: SolonCharacter = 'solon';

export function isSolonCharacter(value: unknown): value is SolonCharacter {
    return typeof value === 'string' && (SOLON_CHARACTER_ORDER as readonly string[]).includes(value);
}

/** Anything unexpected (null column, old build, typo) is today's Solon. */
export function normalizeSolonCharacter(value: unknown): SolonCharacter {
    return isSolonCharacter(value) ? value : DEFAULT_SOLON_CHARACTER;
}

export interface SolonCharacterMeta {
    /** Card title and chip label. */
    name: string;
    /** Emoji avatar — no image assets, renders everywhere including the share card. */
    emoji: string;
    /** One line under the name on the picker card. */
    tagline: string;
    /** A sample verdict so the user hears the voice before picking. */
    sample: string;
}

export const SOLON_CHARACTER_META: Record<SolonCharacter, SolonCharacterMeta> = {
    solon: {
        name: 'Solon',
        emoji: '🪐',
        tagline: 'Straight, calm and specific. The classic.',
        sample: 'Skip it. That’s most of your safe-to-spend until Friday.',
    },
    african_mum: {
        name: 'African Mum',
        emoji: '👩🏾',
        tagline: 'Loves you. Will still ask if money grows on trees.',
        sample: 'Ah ah! Eleven Deliveroo orders? We have food at home.',
    },
    desi_aunty: {
        name: 'Desi Aunty',
        emoji: '🧕🏽',
        tagline: 'Sweet on the surface. Savage underneath.',
        sample: 'Beta, that is nearly a tola of gold, gone on burritos.',
    },
    posh_banker: {
        name: 'Posh Banker',
        emoji: '🎩',
        tagline: 'Dry, clipped and faintly appalled.',
        sample: 'Declined. One does not finance a takeaway habit on an overdraft.',
    },
    gen_z_bestie: {
        name: 'Gen Z Bestie',
        emoji: '💅',
        tagline: 'Chaotic. Loyal. Has seen your bank app.',
        sample: 'Bestie, no. It’s giving overdraft.',
    },
    hype_man: {
        name: 'Hype Man',
        emoji: '🎤',
        tagline: 'Big hype. Real numbers. One more recap.',
        sample: 'Whoa, wait — £40 leaves £15? That’s fifteen left after forty out. Let’s pause this one.',
    },
    wise_shifu: {
        name: 'Wise Shifu',
        emoji: '🍵',
        tagline: 'Answers an impulse buy with a proverb.',
        sample: 'What you still want on Friday, you may keep.',
    },
};

/** Where a pick came from — analytics + the seen-key. */
export type SolonCharacterSource = 'roast' | 'chat' | 'call' | 'profile';

/** Picker sheet copy. */
export const SOLON_CHARACTER_PICKER_TITLE = 'Who’s talking?';
export const SOLON_CHARACTER_PICKER_SUBTITLE =
    'Same honest numbers, same verdict — only the delivery changes. Solon and Roast Me both use it.';
export const SOLON_CHARACTER_PICKER_DONE = 'Done';
export const SOLON_CHARACTER_PICKER_A11Y_DISMISS = 'Close character picker';

/**
 * Badge on the selected card. Picking a character ALREADY writes it to
 * profiles.solon_character and it persists across surfaces and sessions, but
 * nothing on screen said so — the card just changed colour, which reads as a
 * preview rather than a saved setting.
 */
export const SOLON_CHARACTER_DEFAULT_BADGE = 'Your default';
export const SOLON_CHARACTER_DEFAULT_HINT =
    'Saved. Solon and Roast Me will use this until you change it.';

/** Roast sheet strip label (sits above the heat slider). */
export const SOLON_CHARACTER_ROAST_LABEL = 'Roasted by';

/** Chat / call header chip. */
export const SOLON_CHARACTER_CHIP_A11Y = 'Change who Solon sounds like';

/** Profile → App settings row. */
export const SOLON_CHARACTER_ROW_TITLE = 'Solon’s character';
export const SOLON_CHARACTER_ROW_A11Y_HINT = 'Tap to choose the character Solon and Roast Me speak in';

/** Share card + share button copy. */
export const SOLON_SHARE_BUTTON = 'Share';
export const SOLON_SHARE_A11Y = 'Share this reply as an image';
export const SOLON_SHARE_CARD_FOOTER = 'Stash AI · Get roasted about your own spending';
export const SOLON_SHARE_CARD_VERDICT: Record<'go' | 'wait' | 'skip', string> = {
    go: 'Verdict: GO',
    wait: 'Verdict: WAIT',
    skip: 'Verdict: SKIP',
};

/** Every user-facing source string in this module, for the i18n pin test. */
export const SOLON_CHARACTER_UI_STRINGS: readonly string[] = [
    ...SOLON_CHARACTER_ORDER.flatMap((k) => [
        SOLON_CHARACTER_META[k].name,
        SOLON_CHARACTER_META[k].tagline,
        SOLON_CHARACTER_META[k].sample,
    ]),
    SOLON_CHARACTER_PICKER_TITLE,
    SOLON_CHARACTER_PICKER_SUBTITLE,
    SOLON_CHARACTER_PICKER_DONE,
    SOLON_CHARACTER_PICKER_A11Y_DISMISS,
    SOLON_CHARACTER_ROAST_LABEL,
    SOLON_CHARACTER_DEFAULT_BADGE,
    SOLON_CHARACTER_DEFAULT_HINT,
    SOLON_CHARACTER_CHIP_A11Y,
    SOLON_CHARACTER_ROW_TITLE,
    SOLON_CHARACTER_ROW_A11Y_HINT,
    SOLON_SHARE_BUTTON,
    SOLON_SHARE_A11Y,
    SOLON_SHARE_CARD_FOOTER,
    ...Object.values(SOLON_SHARE_CARD_VERDICT),
];
