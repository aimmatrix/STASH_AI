import * as Haptics from 'expo-haptics';
import { Crown, Sparkles, X } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Modal, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useAuth } from '../context/AuthContext';
import { useWaitlist } from '../hooks/useWaitlist';
import { MAX_FONT_SCALE } from './fontScaleCap';

// ─── Feature definitions ─────────────────────────────────────────────────────

export type ProFeature = 'bank_sync' | 'real_payouts';

const FEATURE_META: Record<ProFeature, { title: string; emoji: string; tagline: string; perks: string[] }> = {
    bank_sync: {
        title: 'Bank Sync',
        emoji: '🏦',
        tagline: 'Auto-import transactions from your bank account.',
        perks: [
            'No more manual entry',
            'Real-time balance tracking',
            'Smarter AI audits with full data',
        ],
    },
    real_payouts: {
        title: 'Real Payouts',
        emoji: '💸',
        tagline: 'Withdraw from Pots straight to your bank.',
        perks: [
            'Instant transfers to your account',
            'Scheduled auto-withdrawals',
            'Zero fees on Stash Pro',
        ],
    },
};

// ─── Component ───────────────────────────────────────────────────────────────

interface ProWaitlistModalProps {
    visible: boolean;
    onClose: () => void;
    feature: ProFeature;
}

export function ProWaitlistModal({ visible, onClose, feature }: ProWaitlistModalProps) {
    const { user } = useAuth();
    const {
        isOnWaitlist,
        position,
        totalWaitlist,
        joinWaitlist,
        loading: waitlistLoading,
    } = useWaitlist(feature);

    // UI state tracks the modal's visual phase (independent of the hook's data)
    const [uiState, setUiState] = useState<'idle' | 'joining' | 'confirmed'>('idle');

    // Animations
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const scaleAnim = useRef(new Animated.Value(0.9)).current;
    const confettiAnim = useRef(new Animated.Value(0)).current;

    const meta = FEATURE_META[feature];

    // Sync UI state when hook reports user is already on list
    useEffect(() => {
        if (!waitlistLoading && isOnWaitlist) {
            setUiState('confirmed');
        }
    }, [waitlistLoading, isOnWaitlist]);

    // Reset & animate when modal opens
    useEffect(() => {
        if (visible) {
            // If already on list, jump straight to confirmed
            setUiState(isOnWaitlist ? 'confirmed' : 'idle');
            fadeAnim.setValue(0);
            scaleAnim.setValue(0.9);
            confettiAnim.setValue(0);

            Animated.parallel([
                Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
                Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 8 }),
            ]).start();
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    const handleJoinWaitlist = async () => {
        if (!user?.email || !user?.id) return;

        setUiState('joining');

        const assignedPosition = await joinWaitlist();

        if (assignedPosition != null) {
            // Celebrate
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            Animated.spring(confettiAnim, {
                toValue: 1,
                useNativeDriver: true,
                tension: 40,
                friction: 6,
            }).start();

            setUiState('confirmed');
        } else {
            // If join returned null but hook says we're on list (duplicate key),
            // still show confirmed state
            setUiState(isOnWaitlist ? 'confirmed' : 'idle');
        }
    };

    // Derived: are we in the "show perks + CTA" phase?
    const showPreJoin = uiState === 'idle' || uiState === 'joining';

    const confettiScale = confettiAnim.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: [0, 1.3, 1],
    });

    return (
        <Modal
            visible={visible}
            transparent
            animationType="none"
            onRequestClose={onClose}
        >
            <Animated.View style={[styles.overlay, { opacity: fadeAnim }]}>
                <Pressable style={() => styles.backdrop} /* no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong */ onPress={onClose}  accessibilityElementsHidden importantForAccessibility="no"/>

                <Animated.View style={[
                    styles.card,
                    { transform: [{ scale: scaleAnim }] },
                ]}>
                    {/* Close button */}
                    <Pressable style={styles.closeBtn} onPress={onClose} hitSlop={12}>
                        <X color="#666" size={20} />
                    </Pressable>

                    {/* ── Pre-join: perks + CTA ─────────────────────────── */}
                    {showPreJoin && (
                        <>
                            {/* Header */}
                            <View style={styles.headerBadge}>
                                <Crown color="#FBBF24" size={16} />
                                <Text style={styles.badgeText}>STASH PRO</Text>
                            </View>

                            <Text style={styles.featureEmoji}>{meta.emoji}</Text>
                            <Text style={styles.featureTitle}>{meta.title}</Text>
                            <Text style={styles.tagline}>{meta.tagline}</Text>

                            {/* Perks */}
                            <View style={styles.perksList}>
                                {meta.perks.map((perk, i) => (
                                    <View key={i} style={styles.perkRow}>
                                        <Sparkles color="#10B981" size={14} />
                                        <Text style={styles.perkText}>{perk}</Text>
                                    </View>
                                ))}
                            </View>

                            {/* CTA */}
                            <Pressable
                                style={[styles.joinButton, uiState === 'joining' && styles.joinButtonDisabled]}
                                onPress={handleJoinWaitlist}
                                disabled={uiState === 'joining'}
                            >
                                {uiState === 'joining' ? (
                                    <ActivityIndicator color="#000" />
                                ) : (
                                    <Text style={styles.joinButtonText}>Join the Pro Waitlist</Text>
                                )}
                            </Pressable>

                            <Text style={styles.finePrint}>
                                Free to join — we&apos;ll notify you when it&apos;s ready
                            </Text>
                        </>
                    )}

                    {/* ── Post-join: confirmation + position ──────────── */}
                    {uiState === 'confirmed' && (
                        <>
                            <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[
                                styles.confettiEmoji,
                                { transform: [{ scale: confettiScale }] },
                            ]}>
                                🎉
                            </Animated.Text>

                            <Text style={styles.confirmedTitle}>
                                {isOnWaitlist ? "You're On the List!" : "You're On the List!"}
                            </Text>

                            {/* Position badge — "You are #X out of Y" */}
                            {position != null && (
                                <View style={styles.positionCard}>
                                    <Text style={styles.positionHash}>#</Text>
                                    <Text style={styles.positionNumber}>{position}</Text>
                                    <Text style={styles.positionLabel}>
                                        out of {totalWaitlist.toLocaleString()}
                                    </Text>
                                </View>
                            )}

                            {totalWaitlist > 1 && (
                                <Text style={styles.socialProof}>
                                    🔥 {totalWaitlist.toLocaleString()} {totalWaitlist === 1 ? 'person' : 'people'} waiting for {meta.title}
                                </Text>
                            )}

                            <Text style={styles.confirmedBody}>
                                We&apos;ll send you an email at{'\n'}
                                <Text style={styles.emailHighlight}>{user?.email}</Text>
                                {'\n'}when {meta.title} is ready.
                            </Text>

                            <Pressable style={styles.doneButton} onPress={onClose}>
                                <Text style={styles.doneButtonText}>Got It</Text>
                            </Pressable>
                        </>
                    )}
                </Animated.View>
            </Animated.View>
        </Modal>
    );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0, 0, 0, 0.80)',
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
    },
    card: {
        width: '88%',
        backgroundColor: '#1F2937',
        borderRadius: 24,
        padding: 28,
        borderWidth: 1,
        borderColor: '#222222',
        alignItems: 'center',
    },
    closeBtn: {
        position: 'absolute',
        top: 16,
        right: 16,
        zIndex: 10,
    },

    // ── Pre-join ──────────────────────────────────────────────────────────
    headerBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#1A1500',
        borderWidth: 1,
        borderColor: '#FBBF2440',
        borderRadius: 20,
        paddingHorizontal: 14,
        paddingVertical: 6,
        marginBottom: 20,
    },
    badgeText: {
        fontSize: 11,
        fontWeight: '800',
        color: '#FBBF24',
        letterSpacing: 1.2,
        fontFamily: 'Inter_700Bold',
    },
    featureEmoji: {
        fontSize: 48,
        marginBottom: 12,
    },
    featureTitle: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginBottom: 6,
    },
    tagline: {
        fontSize: 14,
        color: '#999999',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        marginBottom: 24,
        lineHeight: 20,
    },
    perksList: {
        alignSelf: 'stretch',
        gap: 12,
        marginBottom: 28,
    },
    perkRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    perkText: {
        fontSize: 14,
        color: '#CCCCCC',
        fontFamily: 'Inter_500Medium',
    },
    joinButton: {
        alignSelf: 'stretch',
        backgroundColor: '#10B981',
        borderRadius: 14,
        paddingVertical: 16,
        alignItems: 'center',
    },
    joinButtonDisabled: {
        opacity: 0.6,
    },
    joinButtonText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    finePrint: {
        fontSize: 12,
        color: '#555555',
        marginTop: 12,
        fontFamily: 'Inter_400Regular',
    },

    // ── Post-join ─────────────────────────────────────────────────────────
    confettiEmoji: {
        fontSize: 56,
        marginBottom: 12,
        marginTop: 8,
    },
    confirmedTitle: {
        fontSize: 22,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginBottom: 20,
    },
    positionCard: {
        flexDirection: 'row',
        alignItems: 'baseline',
        backgroundColor: '#0A0A0A',
        borderWidth: 1,
        borderColor: '#10B98140',
        borderRadius: 16,
        paddingHorizontal: 24,
        paddingVertical: 16,
        marginBottom: 16,
        gap: 2,
    },
    positionHash: {
        fontSize: 20,
        fontWeight: '700',
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
    },
    positionNumber: {
        fontSize: 40,
        fontWeight: '800',
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
    },
    positionLabel: {
        fontSize: 16,
        color: '#666666',
        fontFamily: 'Inter_500Medium',
        marginLeft: 6,
    },
    socialProof: {
        fontSize: 13,
        color: '#FBBF24',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 16,
        textAlign: 'center',
    },
    confirmedBody: {
        fontSize: 14,
        color: '#888888',
        textAlign: 'center',
        lineHeight: 22,
        fontFamily: 'Inter_400Regular',
        marginBottom: 24,
    },
    emailHighlight: {
        color: '#10B981',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    doneButton: {
        alignSelf: 'stretch',
        backgroundColor: '#1A1A1A',
        borderRadius: 14,
        paddingVertical: 16,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#333333',
    },
    doneButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
});
