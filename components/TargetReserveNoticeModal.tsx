// components/TargetReserveNoticeModal.tsx
//
// The message a user sees the moment they create a dated target — see
// lib/targetReserveNotice.ts for the decision and the numbers.
//
// Two faces, one component:
//   accepted    — "we're holding £X/day back for this, here's why, here's your
//                  new daily number." Actions: accept, or talk to Atlas.
//   unreachable — the target needs more per day than the user can spare. Shows
//                  the real gap ("you'd need £X/day, you have £Y/day spare"),
//                  keeps the target, and leads with the Atlas handoff.
//
// Everything the user reads comes from constants/i18n/strings.ts. Money and
// dates are pre-formatted by the caller, so this file contains no maths.

import * as Haptics from 'expo-haptics';
import { CalendarClock, TriangleAlert } from 'lucide-react-native';
import { Modal, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useTranslation } from '../context/LanguageContext';
import { fillTemplate } from '../lib/runway';
import type { TargetReserveNotice } from '../lib/targetReserveNotice';

interface Props {
    visible: boolean;
    notice: TargetReserveNotice | null;
    /** Accept and move on (the create flow continues). */
    onAccept: () => void;
    /** Open Atlas pre-seeded with the numbers below. */
    onTalkToAtlas: () => void;
}

export function TargetReserveNoticeModal({ visible, notice, onAccept, onTalkToAtlas }: Props) {
    const { t } = useTranslation();
    if (!notice) return null;

    const flagged = notice.outcome === 'unreachable';
    const line = (key: Parameters<typeof t>[0]) => fillTemplate(t(key), notice.vars);

    const press = (fn: () => void) => () => {
        void Haptics.selectionAsync().catch(() => {});
        fn();
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onAccept}>
            <View style={styles.backdrop}>
                <View style={[styles.sheet, flagged && styles.sheetFlagged]}>
                    <View style={styles.headerRow}>
                        <View style={[styles.iconWrap, flagged && styles.iconWrapFlagged]}>
                            {flagged
                                ? <TriangleAlert size={18} color="#F59E0B" />
                                : <CalendarClock size={18} color="#10B981" />}
                        </View>
                        <Text style={styles.title}>{line(notice.titleKey)}</Text>
                    </View>

                    <Text style={styles.body}>{line(notice.bodyKey)}</Text>

                    {flagged ? (
                        // The gap, in real numbers, side by side. This is the
                        // whole point of the flag path — a user who can't see
                        // both figures can't judge what to change.
                        <View style={styles.compareRow}>
                            <View style={styles.compareCell}>
                                <Text style={styles.compareLabel}>{t('target_reserve_flag_needed_label')}</Text>
                                <Text style={styles.compareValueBad}>{notice.vars.needed}</Text>
                            </View>
                            <View style={styles.compareDivider} />
                            <View style={styles.compareCell}>
                                <Text style={styles.compareLabel}>{t('target_reserve_flag_have_label')}</Text>
                                <Text style={styles.compareValue}>{notice.vars.spare}</Text>
                            </View>
                        </View>
                    ) : (
                        <View style={styles.amountBlock}>
                            <Text style={styles.amount}>{notice.vars.amount}</Text>
                            <Text style={styles.amountCaption}>{t('target_reserve_per_day')}</Text>
                        </View>
                    )}

                    {notice.whyKey ? <Text style={styles.why}>{line(notice.whyKey)}</Text> : null}
                    {notice.footnoteKey ? <Text style={styles.footnote}>{line(notice.footnoteKey)}</Text> : null}

                    <View style={styles.actions}>
                        <Pressable
                            style={[styles.btn, styles.btnSecondary]}
                            onPress={press(onAccept)}
                            accessibilityRole="button"
                        >
                            <Text style={styles.btnSecondaryText}>{line(notice.acceptKey)}</Text>
                        </Pressable>
                        <Pressable
                            style={[styles.btn, styles.btnPrimary, flagged && styles.btnPrimaryFlagged]}
                            onPress={press(onTalkToAtlas)}
                            accessibilityRole="button"
                        >
                            <Text style={styles.btnPrimaryText}>{line(notice.atlasKey)}</Text>
                        </Pressable>
                    </View>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    sheet: {
        width: '100%',
        maxWidth: 420,
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 20,
        gap: 12,
        borderWidth: 1,
        borderColor: '#374151',
    },
    sheetFlagged: { borderColor: '#B45309' },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    iconWrap: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#064E3B',
    },
    iconWrapFlagged: { backgroundColor: '#451A03' },
    title: {
        flex: 1,
        fontSize: 18,
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
    },
    body: {
        fontSize: 14,
        color: '#D1D5DB',
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
    amountBlock: {
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        paddingVertical: 14,
        gap: 2,
    },
    amount: {
        fontSize: 28,
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
    },
    amountCaption: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    compareRow: {
        flexDirection: 'row',
        alignItems: 'stretch',
        backgroundColor: '#111827',
        borderRadius: 12,
        paddingVertical: 14,
    },
    compareCell: { flex: 1, alignItems: 'center', gap: 4 },
    compareDivider: { width: 1, backgroundColor: '#374151' },
    compareLabel: {
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },
    compareValue: {
        fontSize: 20,
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
    },
    compareValueBad: {
        fontSize: 20,
        color: '#F59E0B',
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
    },
    why: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 19,
    },
    footnote: {
        fontSize: 13,
        color: '#E5E7EB',
        fontFamily: 'Inter_600SemiBold',
        lineHeight: 19,
    },
    actions: { flexDirection: 'row', gap: 12, marginTop: 4 },
    btn: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    btnSecondary: { borderWidth: 1, borderColor: '#374151' },
    btnSecondaryText: {
        fontSize: 15,
        color: '#D1D5DB',
        fontFamily: 'Inter_600SemiBold',
    },
    btnPrimary: { backgroundColor: '#10B981' },
    btnPrimaryFlagged: { backgroundColor: '#F59E0B' },
    btnPrimaryText: {
        fontSize: 15,
        color: '#0B1220',
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
    },
});
