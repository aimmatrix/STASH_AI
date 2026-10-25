// Shared look for the free-Pro access screens (start notice, membership and
// expiry, recap): the onboarding journey's own surface family, so the notice
// after sign-up reads as the next step of the same flow (design benchmark
// 25 Oct 2026, "one surface family, one button, one type source").
//
//  · canvas surface.flow, cards surface.flowCard with a hairline and a top-edge
//    light (no shadows), radius.panel;
//  · the one primary action is PlanButton (52px, radius 14); this file styles
//    only what sits around it;
//  · type comes from the type tokens' sizes and weights on the system face (it
//    also covers Arabic), not the Inter_* family names the old styles used;
//  · colour ledger: green fills only the primary button, green text is only for
//    tappable text and success, amber means ending soon / locked, red only errors.
import { StyleSheet } from 'react-native';
import { accent, border, danger, radius, surface, text as ink, type as typeToken } from '../../constants/designTokens';

/** The top-edge light on a raised card (a faint highlight instead of a shadow). */
export const CARD_TOP_LIGHT = 'rgba(255,255,255,0.07)';
export const AMBER_WASH = 'rgba(245,158,11,0.10)';
export const AMBER_BORDER = 'rgba(245,158,11,0.30)';

/** The raised card of the flow: same family on the notice, the membership screen and the banner. */
export const flowCardStyle = {
    backgroundColor: surface.flowCard,
    borderRadius: radius.panel,
    borderWidth: 1,
    borderColor: border.hairline,
    borderTopColor: CARD_TOP_LIGHT,
    padding: 20,
} as const;

export const accessScreenStyles = StyleSheet.create({
    root: { flex: 1, backgroundColor: surface.flow },
    center: { alignItems: 'center', justifyContent: 'center' },
    scroll: { flexGrow: 1, paddingHorizontal: 24 },
    topRow: { flexDirection: 'row', justifyContent: 'flex-end' },
    close: { width: 44, height: 44, borderRadius: 22, backgroundColor: surface.flowCard, alignItems: 'center', justifyContent: 'center' },
    eyebrow: { ...typeToken.label, marginTop: 4, letterSpacing: 0.4, textTransform: 'uppercase', fontWeight: '700', color: ink.secondary },
    heading: { ...typeToken.display, marginTop: 10, color: ink.primary },
    subtitle: { marginTop: 12, fontSize: 16, lineHeight: 24, fontWeight: '400', color: ink.secondary },
    card: { ...flowCardStyle, marginTop: 20 },
    /** The small print at the foot of a section: 12/16 is the floor in these flows. */
    fine: { marginTop: 12, fontSize: 12, lineHeight: 16, fontWeight: '400', color: ink.muted },
    after: { marginTop: 22, ...flowCardStyle, padding: 16, gap: 6 },
    afterLabel: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: ink.muted, letterSpacing: 0.4, textTransform: 'uppercase' },
    afterText: { fontSize: 15, lineHeight: 22, fontWeight: '500', color: ink.primary },
    afterNote: { fontSize: 13, lineHeight: 18, fontWeight: '400', color: ink.muted },
    afterSpinner: { alignSelf: 'flex-start', marginVertical: 4 },
    /** A quiet text link: 14/20, 600, green, no underline, a 44pt target. */
    inlineLink: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
    inlineLinkText: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: accent.light },
    notice: { marginTop: 18, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: danger.border, backgroundColor: danger.wash },
    noticeText: { fontSize: 14, lineHeight: 20, fontWeight: '500', color: ink.primary },
    spacer: { flexGrow: 1, minHeight: 24 },
    inlineActions: { marginTop: 28 },
    /** The one primary action, pinned above the home indicator so it is never below the fold. */
    footer: { paddingHorizontal: 24, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(148,163,184,0.14)', backgroundColor: surface.flow, gap: 6 },
    /** A quiet alternative under the primary: 14/20, secondary colour, a 44pt target. */
    quiet: { marginTop: 6, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    quietText: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: ink.secondary, textAlign: 'center' },
});
