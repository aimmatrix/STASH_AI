/**
 * Design tokens from the "Stash AI Screens" redesign.
 *
 * Source: claude.ai/design project 689f057e-1932-4319-8d41-40b3d485dbe4,
 * file "Stash AI Screens.dc.html".
 *
 * These replace the app's older neutral-gray surfaces (#111827 and friends)
 * with a navy-tinted ramp. The calendar screen is the first consumer; other
 * screens keep their current look until migrated deliberately, so treat this
 * as the target palette rather than a description of what ships everywhere.
 */

export const surface = {
    /** Screen background behind all cards. */
    screen: '#0b1220',
    /** Standard raised card (calendar card, list cards). */
    card: '#121b2c',
    /** Accent-bordered panel — slightly cooler than `card`. */
    panel: '#101b2a',
    /** Low-contrast fill for icon buttons and inert chips. */
    subtle: 'rgba(148,163,184,0.07)',
    /** Track behind a progress bar. */
    track: 'rgba(148,163,184,0.12)',
} as const;

export const border = {
    /** 1px hairline separating cards from the background, and rows from rows. */
    hairline: 'rgba(148,163,184,0.10)',
    /** Divider inside a card — marginally lighter than `hairline` in use. */
    divider: 'rgba(148,163,184,0.09)',
    /** Border for accent-tinted panels (next payday). */
    accent: 'rgba(16,185,129,0.16)',
    /** Border for accent-tinted buttons. */
    accentStrong: 'rgba(16,185,129,0.20)',
} as const;

export const accent = {
    /** Deep end of the green ramp — gradient start, today's ring. */
    deep: '#0ea472',
    /** Base green — payday marker, progress fill. */
    base: '#10b981',
    /** Light green — icons, labels, interactive text. */
    light: '#34d399',
    /** Barely-there green wash for button fills. */
    wash: 'rgba(16,185,129,0.07)',
    /** Stronger wash for the today pill and header icon. */
    washStrong: 'rgba(16,185,129,0.12)',
    /** Fill behind today's date number. */
    todayFill: 'rgba(16,185,129,0.13)',
} as const;

export const text = {
    /** Card titles and primary values. */
    primary: '#f2f0ea',
    /** Brightest text — large numerals in the payday panel. */
    bright: '#f5f3ee',
    /** Day numbers in the month grid. */
    day: '#e7eaf0',
    /** Day number for today (sits on the green fill). */
    today: '#eafbf3',
    /** Body copy and row subtitles. */
    secondary: '#8493a8',
    /** Section eyebrows and de-emphasised metadata. */
    muted: '#7c8aa0',
    /** Weekday header row in the month grid. */
    weekday: '#66748c',
    /** Day numbers outside the displayed month. */
    dayMuted: '#3a4657',
} as const;

/**
 * Colours for the calendar's day markers, keyed to the legend.
 *
 * `intended` is drawn as an outlined dot rather than a filled one — it marks a
 * payday that would have fallen on this date before the weekend/holiday
 * adjustment moved it, so it reads as "not the real thing".
 */
export const mark = {
    payday: '#10b981',
    subscription: '#f59e0b',
    goal: '#fbbf24',
    // Violet, matching the event card — a countdown to a real-world date reads
    // differently from a savings deadline.
    event: '#a78bfa',
    intended: '#7c8aa0',
} as const;

/**
 * Money is set in a monospace face so figures align across rows.
 *
 * The design specifies Space Mono, but the app already loads JetBrains Mono for
 * exactly this purpose (see GoalProgressCard and the share cards). Reusing it
 * keeps money looking consistent app-wide and avoids shipping a second
 * monospace family for one screen.
 */
export const moneyFont = 'JetBrainsMono_700Bold';

export const designTokens = { surface, border, accent, text, mark, moneyFont } as const;

export default designTokens;
