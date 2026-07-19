// components/MoneyMetricSheet.tsx — explainer sheet behind the Money Profile
// hero rings.
//
// Tapping "Form", "Today" or "Goals" on app/money-personality.tsx used to jump
// straight into Atlas. It now opens this bottom sheet first: what the metric
// measures, what the user's own number means, the figures behind it, and an
// "Analyse with Atlas" CTA at the bottom that carries the same seeded question.
//
// All copy comes from lib/moneyMetricInsight.ts (pure + unit-tested); this file
// is presentation only.

import { MessageCircle, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { translateUiString } from '../lib/i18n/translationStore';
import type { MetricInsight } from '../lib/moneyMetricInsight';
import { Pressable } from './Pressable';
import { ScoreRing } from './ScoreRing';
import { Text } from './Text';

const COLORS = {
    surface: '#1F2937',
    surfaceAlt: 'rgba(255,255,255,0.04)',
    border: '#374151',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
};

interface Props {
    /** null = closed. The payload doubles as the open/closed signal. */
    insight: MetricInsight | null;
    onClose: () => void;
    /** Fired by the CTA with the insight's pre-filled Atlas question. */
    onAnalyse: (insight: MetricInsight) => void;
}

export function MoneyMetricSheet({ insight, onClose, onAnalyse }: Props) {
    const insets = useSafeAreaInsets();
    const { height } = useWindowDimensions();
    // iOS keeps a Modal's children mounted for the whole ~300ms slide-out, so
    // rendering `insight` directly would empty the card one frame in and slide
    // a bare scrim off screen. Hold the last non-null payload for the exit.
    const [shown, setShown] = useState(insight);
    useEffect(() => {
        if (insight != null) setShown(insight);
    }, [insight]);

    return (
        <Modal
            visible={insight != null}
            transparent
            animationType="slide"
            statusBarTranslucent
            onRequestClose={onClose}
        >
            <View style={styles.root}>
                <Pressable
                    // no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong
                    style={() => styles.backdrop}
                    onPress={onClose}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Close')}
                />
                {shown && (
                    <View
                        style={[
                            styles.sheet,
                            { maxHeight: height * 0.88, paddingBottom: Math.max(insets.bottom, 16) },
                        ]}
                        accessibilityViewIsModal
                    >
                        <View style={styles.grabber} />

                        <View style={styles.headRow}>
                            <ScoreRing
                                score={shown.score}
                                color={shown.color}
                                size={74}
                                strokeWidth={7}
                                caption={shown.caption}
                                accessibilityLabel={shown.title}
                            />
                            <View style={styles.headText}>
                                <Text style={styles.eyebrow}>{shown.eyebrow}</Text>
                                <Text style={styles.title}>{shown.title}</Text>
                                {shown.statusLabel && (
                                    <View
                                        style={[
                                            styles.statusPill,
                                            { backgroundColor: `${shown.statusColor ?? COLORS.emerald}26` },
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.statusPillText,
                                                { color: shown.statusColor ?? COLORS.emerald },
                                            ]}
                                        >
                                            {shown.statusLabel}
                                        </Text>
                                    </View>
                                )}
                            </View>
                            <Pressable
                                onPress={onClose}
                                hitSlop={12}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Close')}
                                style={styles.closeButton}
                            >
                                <X size={18} color={COLORS.textMuted} />
                            </Pressable>
                        </View>

                        <ScrollView
                            style={styles.scroll}
                            contentContainerStyle={styles.scrollInner}
                            showsVerticalScrollIndicator={false}
                        >
                            <Text style={styles.sectionLabel}>What this measures</Text>
                            <Text style={styles.body}>{shown.whatItMeans}</Text>

                            <Text style={[styles.sectionLabel, styles.sectionLabelSpaced]}>
                                What your score means
                            </Text>
                            <Text style={styles.body}>{shown.scoreMeaning}</Text>

                            {shown.rows.length > 0 && (
                                <View style={styles.rowsBox}>
                                    {shown.rows.map((row, i) => (
                                        <View
                                            key={row.label}
                                            style={[styles.row, i === shown.rows.length - 1 && styles.rowLast]}
                                        >
                                            <Text style={styles.rowLabel} numberOfLines={2}>{row.label}</Text>
                                            <Text style={[styles.rowValue, row.muted && styles.rowValueMuted]}>
                                                {row.value}
                                            </Text>
                                        </View>
                                    ))}
                                </View>
                            )}

                            <Text style={styles.footnote}>{shown.footnote}</Text>
                        </ScrollView>

                        <Pressable
                            style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
                            onPress={() => onAnalyse(shown)}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Analyse with Atlas')}
                        >
                            <MessageCircle size={17} color="#052e21" />
                            <Text style={styles.ctaText}>Analyse with Atlas</Text>
                        </Pressable>
                    </View>
                )}
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.6)' },
    sheet: {
        backgroundColor: COLORS.surface,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingHorizontal: 20,
        paddingTop: 10,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: COLORS.border,
    },
    grabber: {
        alignSelf: 'center',
        width: 38,
        height: 4,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.18)',
        marginBottom: 14,
    },
    headRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    headText: { flex: 1, gap: 3 },
    closeButton: { alignSelf: 'flex-start', padding: 4 },
    eyebrow: {
        color: COLORS.textMuted,
        fontSize: 10,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.7,
    },
    title: { color: COLORS.text, fontSize: 21, fontWeight: '800' },
    statusPill: {
        alignSelf: 'flex-start',
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 4,
        marginTop: 2,
    },
    statusPillText: { fontSize: 12, fontWeight: '700' },
    scroll: { marginTop: 18 },
    scrollInner: { paddingBottom: 16 },
    sectionLabel: {
        color: COLORS.textMuted,
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.7,
        marginBottom: 6,
    },
    sectionLabelSpaced: { marginTop: 18 },
    body: { color: COLORS.text, fontSize: 14, lineHeight: 21 },
    rowsBox: {
        marginTop: 18,
        backgroundColor: COLORS.surfaceAlt,
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 4,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 11,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: 'rgba(255,255,255,0.07)',
    },
    rowLast: { borderBottomWidth: 0 },
    rowLabel: { flex: 1, color: COLORS.textMuted, fontSize: 13, lineHeight: 18 },
    rowValue: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
    rowValueMuted: { color: COLORS.textMuted, fontWeight: '600' },
    footnote: { color: '#6B7280', fontSize: 12, lineHeight: 18, marginTop: 16 },
    cta: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: COLORS.emerald,
        borderRadius: 14,
        paddingVertical: 15,
        marginTop: 4,
    },
    ctaPressed: { opacity: 0.85 },
    ctaText: { color: '#052e21', fontSize: 15, fontWeight: '800' },
});
