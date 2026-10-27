// components/onboarding/plan/ui/planStyles.ts
//
// The surfaces every plan screen and sheet is built from — card, accent panel,
// list row, pill, field, hero type. Shared rather than repeated so a card on
// the reveal and a card in a sheet can never drift apart.
//
// Colours are all designTokens; the only literals are the amber pair (which has
// no token beyond the calendar markers, re-exported from ./Alert) and the two
// rgba washes the design specifies for chip/segment fills.

import { StyleSheet } from 'react-native';
import {
    accent,
    border,
    control,
    danger,
    moneyFont,
    radius,
    surface,
    text as textToken,
    type as typeToken,
} from '../../../../constants/designTokens';
import { AMBER_LINE, AMBER_TEXT, DANGER_TEXT } from './Alert';

/** Where a field's icon starts, measured from its outer edge (border included). */
export const FIELD_INSET = 16;
/** Between a field's icon and its text. */
export const FIELD_GAP = 12;
/** A field's leading icon. */
export const FIELD_ICON = 20;
/**
 * Window heights under this are compact for the Save screen (the iPhone SE and 8 at 667pt): it drops
 * anything optional so the sign-in choices and the legal line fit. Lives here, not in SavePlanScreen,
 * so the plan screens can read it without importing the auth stack.
 */
export const SAVE_COMPACT_HEIGHT = 700;

export const planStyles = StyleSheet.create({
    /* ---------------------------------------------------------- structure */
    screen: { flex: 1, backgroundColor: surface.screen },
    body: { flex: 1, flexDirection: 'column' },
    scroll: { flex: 1 },
    scrollContent: {
        paddingHorizontal: 24,
        paddingTop: 20,
        paddingBottom: 16,
        flexDirection: 'column',
        gap: 24,
    },

    /* --------------------------------------------------------------- type */
    h1: { ...typeToken.display, color: textToken.primary },
    /** Welcome's slightly larger hero. */
    h1Large: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.5, color: textToken.primary },
    body16: { ...typeToken.body, color: textToken.secondary },
    /** Body weight, primary colour — a statement rather than a caption. */
    bodyStrong: { ...typeToken.body, fontWeight: '600', color: textToken.primary },
    label: { ...typeToken.label, color: textToken.secondary },
    labelPrimary: { ...typeToken.label, color: textToken.primary },
    labelMuted: { ...typeToken.label, color: textToken.muted },
    labelAccent: { ...typeToken.label, color: accent.light, fontWeight: '600' },
    /** A quiet text link in the vNext flow: tappable, so green; no underline, 14/20. */
    quietLink: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: accent.light },
    labelAmber: { ...typeToken.label, color: AMBER_TEXT },
    labelDanger: { ...typeToken.label, color: DANGER_TEXT },
    meta: { ...typeToken.meta, color: textToken.muted },
    center: { textAlign: 'center' },

    /* -------------------------------------------------------------- money */
    money: { fontFamily: moneyFont, color: textToken.bright },
    moneyHero: { fontFamily: moneyFont, fontSize: 52, lineHeight: 58, color: textToken.bright },
    moneyBig: { fontFamily: moneyFont, fontSize: 44, lineHeight: 50, color: textToken.bright },
    moneyMedium: { fontFamily: moneyFont, fontSize: 22, lineHeight: 28, color: textToken.bright },
    moneyRow: { fontFamily: moneyFont, fontSize: 17, lineHeight: 22, color: textToken.bright },
    moneySmall: { fontFamily: moneyFont, fontSize: 18, lineHeight: 22, color: textToken.bright },

    /* ----------------------------------------------------------- surfaces */
    card: {
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
        borderRadius: radius.panel,
    },
    cardAmber: { borderColor: 'rgba(245,158,11,0.30)' },
    panel: {
        backgroundColor: surface.panel,
        borderWidth: 1,
        borderColor: border.accent,
        borderRadius: radius.panel,
    },
    /**
     * A card raised on the flow canvas (surface.flow): the same hue, a little
     * lighter, a hairline, and a faint light along the top edge. No shadow, so
     * it can sit around anything. Used by every vNext card (bills, calendar,
     * the Save summary).
     */
    flowCard: {
        backgroundColor: surface.flowCard,
        borderWidth: 1,
        borderColor: border.hairline,
        borderTopColor: 'rgba(255,255,255,0.07)',
        borderRadius: radius.panel,
    },
    /** flowCard with the accent border: the one panel that says something good (the Save perk). */
    flowPanel: {
        backgroundColor: surface.flowCard,
        borderWidth: 1,
        borderColor: border.accent,
        borderRadius: radius.panel,
    },
    /** A card whose only content is a list of rows. */
    list: { paddingHorizontal: 16, paddingVertical: 4 },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 14,
        borderTopWidth: 1,
        borderTopColor: border.divider,
    },
    rowFirst: { borderTopWidth: 0 },
    rowFill: { flex: 1, minWidth: 0 },

    /* -------------------------------------------------------------- pills */
    pill: {
        alignSelf: 'flex-start',
        height: 24,
        paddingHorizontal: 10,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    pillText: { fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0.3 },
    pillMuted: { backgroundColor: 'rgba(148,163,184,0.10)' },
    pillMutedText: { color: textToken.secondary },
    pillGreen: { backgroundColor: accent.washStrong },
    pillGreenText: { color: accent.light },
    pillAmber: {
        backgroundColor: 'rgba(245,158,11,0.12)',
        borderWidth: 1,
        borderColor: 'rgba(245,158,11,0.30)',
    },
    pillAmberText: { color: AMBER_TEXT },
    /** The small STATEMENT tag beside a payment name. */
    tag: { height: 20, paddingHorizontal: 7, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    tagText: { fontSize: 10, lineHeight: 14, fontWeight: '600', letterSpacing: 0.3 },

    /* ------------------------------------------------------------- fields */
    /**
     * Every field and field-shaped row shares one grid: with the 1px border,
     * a 20px icon starts 16px in and the text starts 48px in (16 + 20 + 12).
     * The code, email and password fields, the date row and the money field
     * all line up on it, so nothing on a screen starts at its own offset.
     */
    field: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: FIELD_GAP,
        height: control.height,
        borderRadius: radius.control,
        paddingHorizontal: FIELD_INSET - 1,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    /**
     * Focus and error are BORDER-COLOUR changes only. Toggling a shadow* on a
     * View that contains a TextInput drops the iOS keyboard ~100ms after focus
     * (the "frozen budget editor" bug) — never add one here.
     */
    fieldFocus: { borderColor: 'rgba(16,185,129,0.6)' },
    fieldError: { borderColor: 'rgba(239,68,68,0.6)' },
    fieldInput: { flex: 1, minWidth: 0, color: textToken.bright },
    /**
     * Typed text in a field: one size for email, password and code. It fills
     * the box's height so a tap anywhere on the box focuses it (a centred
     * 20pt input left dead bands that dropped the keyboard). No lineHeight —
     * it shifts iOS input text.
     */
    fieldText: { alignSelf: 'stretch', fontSize: 16, fontWeight: '500', paddingHorizontal: 0, paddingVertical: 0 },
    /** A field-shaped row with a second line (the date on Q2); grows with large text sizes. */
    fieldTall: { height: 'auto', minHeight: 64, paddingVertical: 10 },
    /** The 64px currency field on Q1; the right side holds the currency chip. */
    fieldMoney: { height: 64, paddingRight: 11 },

    /* ------------------------------------------------------------ choices */
    checkbox: {
        width: 24,
        height: 24,
        borderRadius: radius.checkbox,
        borderWidth: 1.5,
        borderColor: 'rgba(148,163,184,0.35)',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'transparent',
    },
    checkboxOn: { backgroundColor: accent.base, borderColor: accent.base },
    segment: { flexDirection: 'row', gap: 8 },
    segmentOption: {
        flex: 1,
        height: control.socialHeight,
        borderRadius: radius.control,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    segmentOptionOn: { backgroundColor: accent.washStrong, borderColor: 'rgba(16,185,129,0.35)' },
    segmentText: { ...typeToken.label, fontWeight: '600', color: textToken.primary },
    segmentTextOn: { color: accent.light },
    toggle: {
        width: 44,
        height: 26,
        borderRadius: 13,
        backgroundColor: 'rgba(148,163,184,0.18)',
        padding: 3,
        justifyContent: 'center',
    },
    toggleOn: { backgroundColor: accent.base },
    toggleKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: textToken.primary },
    toggleKnobOn: { marginLeft: 18 },

    /* -------------------------------------------------------------- icons */
    iconTile: {
        width: 44,
        height: 44,
        borderRadius: radius.control,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: accent.washStrong,
    },
    iconTileSmall: {
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: accent.washStrong,
    },
    iconButton: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: surface.subtle,
    },

    /* ------------------------------------------------------------ layout */
    rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    rowBaseline: { flexDirection: 'row', alignItems: 'baseline' },
    wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    stack8: { flexDirection: 'column', gap: 8 },
    stack10: { flexDirection: 'column', gap: 10 },
    stack12: { flexDirection: 'column', gap: 12 },
    stack14: { flexDirection: 'column', gap: 14 },
    stack16: { flexDirection: 'column', gap: 16 },
    stack20: { flexDirection: 'column', gap: 20 },

    /* -------------------------------------------------------------- misc */
    progressTrack: { height: 6, borderRadius: 3, backgroundColor: surface.track, overflow: 'hidden' },
    progressFill: { height: '100%', borderRadius: 3, backgroundColor: accent.base },
    stepDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(148,163,184,0.25)' },
    stepDotOn: { backgroundColor: accent.base },
    stepRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    stepText: { ...typeToken.label, color: textToken.muted },
    stepTextDone: { color: textToken.secondary },
    stepTextNow: { color: textToken.primary, fontWeight: '600' },
    errorBlock: {
        padding: 12,
        borderRadius: radius.control,
        backgroundColor: danger.wash,
        borderWidth: 1,
        borderColor: danger.border,
    },
});

export const AMBER = { line: AMBER_LINE, text: AMBER_TEXT } as const;
