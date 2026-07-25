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
    /** Software-keyboard block (only drawn in design specimens, never shipped). */
    keyboard: '#131c2b',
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
    /** Pressed state of a filled emerald button — same ramp as `deep`. */
    pressed: '#0ea472',
    /**
     * Text/icon colour on top of `base`. Near-black rather than pure black:
     * 8.9:1 against #10b981 and it stops the label looking punched out.
     */
    on: '#04140e',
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

/** Destructive / validation red. The only non-emerald, non-grey hue in the ramp. */
export const status = {
    error: '#ef4444',
} as const;

/**
 * The type scale, straight off the specimen sheet.
 *
 * `size`/`lineHeight`/`letterSpacing` only — colour and family stay at the call
 * site, because the same step is used in both `text.primary` and `text.secondary`
 * depending on whether it is a value or a label.
 */
export const type = {
    /** Hero headline — signup, login, "Check your email". */
    display: { fontSize: 30, lineHeight: 36, letterSpacing: -0.5, fontWeight: '700' },
    /** Screen title inside the funnel. */
    title: { fontSize: 28, lineHeight: 34, letterSpacing: -0.5, fontWeight: '700' },
    /** Title when the keyboard is up and there is no room for 28pt. */
    titleCompact: { fontSize: 24, lineHeight: 30, letterSpacing: -0.5, fontWeight: '700' },
    /** Section heading inside a card. */
    heading: { fontSize: 20, lineHeight: 26, fontWeight: '600' },
    /** List-row label and typed input value. */
    row: { fontSize: 16, lineHeight: 22, fontWeight: '500' },
    /** Body copy and subtitles. */
    body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
    /** Button label. */
    button: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
    /** Field label and helper text. */
    label: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
    /** "Step 3 of 8" — the only step with positive tracking. */
    step: { fontSize: 12, lineHeight: 16, letterSpacing: 0.4, fontWeight: '500' },
    /** Legal lines, counters, eyebrows. */
    meta: { fontSize: 11, lineHeight: 16, fontWeight: '500' },
} as const;

/** Corner radii. One value per role — never per-corner. */
export const radius = {
    /** Inputs, buttons, cards, icon buttons. */
    control: 14,
    /** Hero panels and specimen cards. */
    panel: 20,
    /** Chips are pills at the 36pt chip height. */
    chip: 18,
    /** Progress bar and the home indicator. */
    bar: 3,
} as const;

/**
 * Vertical rhythm for the auth + funnel screens (8pt scale; 4 appears only
 * inside a control). Named by the gap they close rather than by size, so a step
 * that needs "title → subtitle" doesn't have to remember it is 10.
 */
export const space = {
    screenH: 24,
    markToTitle: 32,
    titleToSubtitle: 10,
    subtitleToControl: 32,
    fieldGap: 14,
    labelToInput: 8,
    controlToPrimary: 24,
    dividerBlock: 20,
    socialGap: 12,
} as const;

/**
 * Fixed control metrics. These are the numbers that make the flow feel still:
 * every screen's button lands on the same baseline and the title block never
 * reflows between steps.
 */
export const metric = {
    /** Primary/secondary button and text input height. */
    control: 52,
    /** Back / close icon button. 40pt box, 44pt touch target via hitSlop 2. */
    iconButton: 40,
    /** Settings-style list row. */
    listRow: 56,
    /** Chip height (pairs with radius.chip for a true pill). */
    chip: 36,
    /** Progress bar thickness. */
    bar: 4,
    /**
     * Never let the bar read as empty on step 1 — 1/8 of the width is visible
     * but ambiguous, so the fill floors here.
     */
    barMinPercent: 12,
    /**
     * Reserved height for title + subtitle in the funnel. Measured against the
     * longest German subtitle at 15/22 (2-line title + 3-line subtitle), so
     * shorter steps keep the whitespace instead of pulling the control up.
     */
    titleSlot: 142,
} as const;

export const designTokens = {
    surface, border, accent, text, mark, status, type, radius, space, metric, moneyFont,
} as const;

export default designTokens;
