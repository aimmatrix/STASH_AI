import { Check, Pause, Scale, X } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import type { SolonVerdictData } from '../lib/solon/verdictTypes';

interface SolonVerdictCardProps {
    verdict_data: SolonVerdictData;
    /** Slight copy tweak when showing a reactive impulse review after a spend. */
    impulseReview?: boolean;
    /** Optional primary action — typically used by the pre-purchase flow inside
     *  TransactionBottomSheet so the user can act on the verdict immediately. */
    onPrimaryAction?: () => void;
    primaryActionLabel?: string;
    /** Optional secondary "discuss" action — opens a chat thread for back-and-forth. */
    onDiscuss?: () => void;
}

const VERDICT_META: Record<SolonVerdictData['verdict'], {
    label: string;
    color: string;
    bg: string;
    icon: React.ComponentType<{ size?: number; color?: string }>;
}> = {
    allow: {
        label: 'Go ahead',
        color: '#10B981',
        bg: '#0D2B23',
        icon: Check,
    },
    reconsider: {
        label: 'Reconsider',
        color: '#F59E0B',
        bg: '#2B1F0D',
        icon: Pause,
    },
    reject: {
        label: 'Hold off',
        color: '#DC2626',
        bg: '#2B0D0D',
        icon: X,
    },
};

/**
 * Solon's verdict card — rendered inside the chat bubble (from `getSolonResponse`)
 * AND inside `TransactionBottomSheet` when the user taps "Ask Solon first".
 *
 * Tone is set by the verdict color: emerald for allow, amber for reconsider,
 * crimson for reject. The header always shows "SOLON" with the scales-of-justice
 * icon as a brand anchor — Solon was a lawgiver, after all.
 */
export const SolonVerdictCard = ({
    verdict_data,
    impulseReview = false,
    onPrimaryAction,
    primaryActionLabel,
    onDiscuss,
}: SolonVerdictCardProps) => {
    const meta = VERDICT_META[verdict_data.verdict];
    const Icon = meta.icon;

    return (
        <View style={[styles.cardContainer, { borderColor: meta.color, backgroundColor: meta.bg }]}>
            {/* Brand row */}
            <View style={styles.brandRow}>
                <Scale size={14} color={meta.color} />
                <Text style={[styles.brandLabel, { color: meta.color }]}>SOLON</Text>
            </View>

            {/* Verdict pill */}
            <View style={[styles.verdictPill, { backgroundColor: meta.color }]}>
                <Icon size={14} color="#000000" />
                <Text style={styles.verdictPillText}>{meta.label}</Text>
            </View>

            {/* Reasoning bullets */}
            {verdict_data.reasoning.length > 0 && (
                <View style={styles.section}>
                    <Text style={styles.sectionLabel}>{impulseReview ? 'What triggered this' : 'Why'}</Text>
                    {verdict_data.reasoning.map((line, i) => (
                        <View key={i} style={styles.bulletRow}>
                            <Text style={[styles.bulletDot, { color: meta.color }]}>•</Text>
                            <Text style={styles.bulletText}>{line}</Text>
                        </View>
                    ))}
                </View>
            )}

            {/* Alternatives */}
            {verdict_data.alternatives.length > 0 && (
                <View style={styles.section}>
                    <Text style={styles.sectionLabel}>Instead, consider</Text>
                    {verdict_data.alternatives.map((line, i) => (
                        <View key={i} style={styles.bulletRow}>
                            <Text style={[styles.bulletDot, { color: meta.color }]}>›</Text>
                            <Text style={styles.bulletText}>{line}</Text>
                        </View>
                    ))}
                </View>
            )}

            {/* Impact summary */}
            {verdict_data.impact_summary ? (
                <View style={styles.impactRow}>
                    <Text style={styles.impactText}>{verdict_data.impact_summary}</Text>
                </View>
            ) : null}

            {/* Action buttons */}
            {(onPrimaryAction || onDiscuss) && (
                <View style={styles.actionRow}>
                    {onPrimaryAction && primaryActionLabel ? (
                        <Pressable
                            style={[styles.actionButton, { backgroundColor: meta.color }]}
                            onPress={onPrimaryAction}
                            accessibilityRole="button"
                        >
                            <Text style={styles.actionButtonText}>{primaryActionLabel}</Text>
                        </Pressable>
                    ) : null}
                    {onDiscuss ? (
                        <Pressable
                            style={[styles.actionButton, styles.actionButtonSecondary, { borderColor: meta.color }]}
                            onPress={onDiscuss}
                            accessibilityRole="button"
                        >
                            <Text style={[styles.actionButtonTextSecondary, { color: meta.color }]}>Discuss</Text>
                        </Pressable>
                    ) : null}
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    cardContainer: {
        borderRadius: 14,
        borderWidth: 1,
        padding: 14,
        marginVertical: 6,
        gap: 10,
    },
    brandRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    brandLabel: {
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 1.2,
        fontFamily: 'Inter_700Bold',
    },
    verdictPill: {
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
    },
    verdictPillText: {
        color: '#000000',
        fontSize: 12,
        fontWeight: '800',
        fontFamily: 'Inter_700Bold',
    },
    section: {
        gap: 4,
    },
    sectionLabel: {
        color: '#9CA3AF',
        fontSize: 10,
        textTransform: 'uppercase',
        letterSpacing: 0.6,
        fontFamily: 'Inter_500Medium',
        marginBottom: 2,
    },
    bulletRow: {
        flexDirection: 'row',
        gap: 8,
    },
    bulletDot: {
        fontSize: 14,
        lineHeight: 18,
        marginTop: 1,
    },
    bulletText: {
        flex: 1,
        color: '#FFFFFF',
        fontSize: 13,
        lineHeight: 18,
        fontFamily: 'Inter_400Regular',
    },
    impactRow: {
        backgroundColor: 'rgba(0,0,0,0.25)',
        borderRadius: 10,
        padding: 10,
    },
    impactText: {
        color: '#D1D5DB',
        fontSize: 12,
        lineHeight: 17,
        fontFamily: 'Inter_400Regular',
    },
    actionRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 4,
    },
    actionButton: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 10,
        alignItems: 'center',
    },
    actionButtonSecondary: {
        backgroundColor: 'transparent',
        borderWidth: 1,
    },
    actionButtonText: {
        color: '#000000',
        fontSize: 13,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    actionButtonTextSecondary: {
        fontSize: 13,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
});
