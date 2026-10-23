// Shared look for the seven-day access screens (start, subscribe/expiry, recap):
// the promo-offer screen's language (app/promo-offer.tsx) with the app's tokens.
import { StyleSheet } from 'react-native';
import { accent, danger, surface, text as ink } from '../../constants/designTokens';

export const accessScreenStyles = StyleSheet.create({
    root: { flex: 1, backgroundColor: surface.screen },
    center: { alignItems: 'center', justifyContent: 'center' },
    scroll: { flexGrow: 1, paddingHorizontal: 24 },
    topRow: { flexDirection: 'row', justifyContent: 'flex-end' },
    close: { width: 44, height: 44, borderRadius: 22, backgroundColor: surface.card, alignItems: 'center', justifyContent: 'center' },
    eyebrow: { marginTop: 4, fontSize: 13, letterSpacing: 0.4, textTransform: 'uppercase', fontFamily: 'Inter_700Bold', color: accent.light },
    iconBadge: { marginTop: 8, width: 44, height: 44, borderRadius: 22, backgroundColor: accent.washStrong, alignItems: 'center', justifyContent: 'center' },
    heading: { marginTop: 10, fontSize: 30, letterSpacing: -0.5, fontFamily: 'Inter_700Bold', color: ink.primary },
    subtitle: { marginTop: 12, fontSize: 16, fontFamily: 'Inter_400Regular', color: ink.secondary },
    timeline: { marginTop: 22, padding: 18, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(16,185,129,0.22)', backgroundColor: surface.card, gap: 6 },
    timelineLabel: { fontSize: 13, fontFamily: 'Inter_500Medium', color: ink.secondary },
    timelineValue: { fontSize: 22, fontFamily: 'Inter_700Bold', color: ink.bright },
    timelineNote: { fontSize: 14, fontFamily: 'Inter_400Regular', color: '#c9ced6' },
    list: { marginTop: 22, gap: 14 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    rowIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(16,185,129,0.14)', alignItems: 'center', justifyContent: 'center' },
    rowText: { flex: 1, fontSize: 15, fontFamily: 'Inter_400Regular', color: ink.primary },
    fine: { marginTop: 12, fontSize: 13, fontFamily: 'Inter_400Regular', color: ink.muted },
    after: { marginTop: 22, padding: 16, borderRadius: 16, backgroundColor: surface.panel, borderWidth: 1, borderColor: 'rgba(148,163,184,0.12)', gap: 6 },
    afterLabel: { fontSize: 13, fontFamily: 'Inter_700Bold', color: ink.secondary, letterSpacing: 0.3, textTransform: 'uppercase' },
    afterText: { fontSize: 15, fontFamily: 'Inter_500Medium', color: ink.primary },
    afterNote: { fontSize: 13, fontFamily: 'Inter_400Regular', color: ink.muted },
    afterSpinner: { alignSelf: 'flex-start', marginVertical: 4 },
    inlineLink: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
    inlineLinkText: { fontSize: 15, fontFamily: 'Inter_600SemiBold', color: accent.light },
    notice: { marginTop: 18, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: danger.border, backgroundColor: danger.wash },
    noticeText: { fontSize: 14, fontFamily: 'Inter_500Medium', color: ink.primary },
    spacer: { flexGrow: 1, minHeight: 24 },
    inlineActions: { marginTop: 28 },
    /** The one primary action, pinned above the home indicator so it is never below the fold. */
    footer: { paddingHorizontal: 24, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(148,163,184,0.14)', backgroundColor: surface.screen },
    cta: { minHeight: 56, borderRadius: 16, backgroundColor: accent.base, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
    ctaBusy: { opacity: 0.8 },
    ctaText: { fontSize: 17, fontFamily: 'Inter_700Bold', color: accent.onAccent, textAlign: 'center' },
    quiet: { marginTop: 6, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    quietText: { fontSize: 15, fontFamily: 'Inter_500Medium', color: ink.secondary, textAlign: 'center' },
});
