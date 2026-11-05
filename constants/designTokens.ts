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
    /**
     * Canvas of the onboarding and Stash Pro access flows (VFrame, the Save
     * screen, the 14-day start notice, the membership screen). One value so
     * the whole journey sits on the same surface; it was hard-coded in VFrame.
     */
    flow: '#0D1923',
    /** Card raised on the flow canvas: summary, date and stat cards. */
    flowCard: '#13222F',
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
    /**
     * Label colour for text sitting ON a filled emerald button. Near-black
     * rather than pure black — pure #000 against #10b981 reads as a hole.
     */
    onAccent: '#04140e',
} as const;

/** The line that passes over rows while Atlas searches shops (components/shopping/SearchScan.tsx). */
export const scan = {
    /** The line itself. */
    line: 'rgba(110,231,183,0.85)',
    /** Soft green trail just behind the line. */
    trail: 'rgba(52,211,153,0.13)',
    /** The trail's far end: the same green, fully clear, so the fade never greys. */
    trailClear: 'rgba(52,211,153,0)',
} as const;

/**
 * Solon's voice orb — the sphere on the call screen.
 *
 * The orb is lit rather than filled, so it needs three stops the flat `accent`
 * ramp does not carry: a near-white highlight where the light hits, the base
 * green through the body, and a deep shadow at the far edge. `glow` is the
 * halo painted behind the sphere; `ring` is the sonar ripple that leaves it
 * while Solon listens.
 *
 * Emerald on purpose: the orb used to be cyan/mint/gold and matched nothing
 * else in the app. One accent now covers every Solon surface.
 */
export const orb = {
    /** Specular highlight, top-left of the sphere. */
    highlight: '#6ee7b7',
    /** Body of the sphere — the same green as `accent.base`. */
    body: '#10b981',
    /** Terminator at the far edge, so the sphere reads as round. */
    shadow: '#047857',
    /** Halo behind the sphere, at its brightest centre stop. */
    glow: 'rgba(16,185,129,0.28)',
    /** Halo's mid stop — carries the falloff out to transparent. */
    glowMid: 'rgba(16,185,129,0.08)',
    /** Ripple ring that leaves the sphere while listening. */
    ring: 'rgba(52,211,153,0.5)',
    /** Dimmer ring, for the slow orbit drawn while Solon thinks. */
    ringFaint: 'rgba(52,211,153,0.35)',
} as const;

/**
 * Destructive / error state. Errors are drawn as a tinted container rather than
 * bare red text so they read as a block the eye can skip once resolved.
 */
export const danger = {
    /** Error text and icons. */
    base: '#ef4444',
    /** Fill behind an error message. */
    wash: 'rgba(239,68,68,0.10)',
    /** Border around an error container. */
    border: 'rgba(239,68,68,0.35)',
    /**
     * Label/icon colour ON a filled danger button (End call). Pure white, not
     * the off-white used elsewhere — on saturated red, an off-white reads dirty.
     */
    on: '#ffffff',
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

/**
 * Corner radii. Two values only: controls (inputs, buttons, chips) and the
 * larger panels they sit inside.
 */
export const radius = {
    control: 14,
    panel: 20,
    /** Checkbox / small square controls. */
    checkbox: 6,
} as const;

/** Fixed control heights, so a field and the button under it line up. */
export const control = {
    /** Inputs and the primary action button. */
    height: 52,
    /** Social sign-in buttons — deliberately shorter than the primary action. */
    socialHeight: 48,
} as const;

/**
 * Type scale. Sizes carry their line height and weight together so a caller
 * never has to re-derive leading; spreading one of these into a style is the
 * whole type decision.
 */
export const type = {
    /** Hero titles. */
    display: { fontSize: 30, lineHeight: 36, fontWeight: '700', letterSpacing: -0.5 },
    /** Body copy and subtitles. */
    body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
    /** Button labels. */
    button: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
    /** Field labels, helper lines, inline links. */
    label: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
    /** Legal text and other de-emphasised metadata. */
    meta: { fontSize: 11, lineHeight: 16, fontWeight: '500' },
} as const;

/** 8pt rhythm. Named by the gap they describe rather than by size. */
export const spacing = {
    /** Left/right padding for a full screen. */
    screenH: 24,
    /** Brand mark → title. */
    markToTitle: 32,
    /** Title → subtitle. */
    titleToSubtitle: 10,
    /** Subtitle → first field. */
    subtitleToForm: 32,
    /** Between stacked form fields. */
    field: 14,
    /** Last field → primary button. */
    formToAction: 24,
    /** Around the "or" divider. */
    divider: 20,
    /** Between stacked social buttons. */
    social: 12,
} as const;

export const designTokens = {
    surface,
    border,
    accent,
    orb,
    danger,
    text,
    mark,
    moneyFont,
    radius,
    control,
    type,
    spacing,
} as const;

export default designTokens;
