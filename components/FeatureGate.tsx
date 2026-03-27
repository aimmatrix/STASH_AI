import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Check, Lock, Users } from 'lucide-react-native';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, Layout } from 'react-native-reanimated';
import { useWaitlist } from '../hooks/useWaitlist';

interface FeatureGateProps {
    featureSlug: string;
    title: string;
    description: string;
    icon?: React.ReactNode;
}

export function FeatureGate({ featureSlug, title, description, icon }: FeatureGateProps) {
    const { isOnWaitlist, position, totalWaitlist, joinWaitlist, loading } = useWaitlist(featureSlug);

    const handleJoin = async () => {
        await Haptics.selectionAsync();
        const result = await joinWaitlist();
        if (result !== null) {
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
    };

    // calculate a fake "people waiting" count if totalWaitlist is 0 (for demo/fallback)
    const socialProofCount = totalWaitlist > 0 ? totalWaitlist : 500;

    return (
        <View style={styles.container}>
            {/* Background Gradient/Glass effect container */}
            <View style={styles.card}>
                <BlurView intensity={20} tint="dark" style={StyleSheet.absoluteFill} />

                {/* Content Container with Layout Animation */}
                <Animated.View layout={Layout.springify().damping(15)} style={styles.content}>
                    {!isOnWaitlist ? (
                        <Animated.View entering={FadeIn} exiting={FadeOut} style={styles.stateContainer}>
                            <View style={styles.headerRow}>
                                <View style={styles.iconContainer}>
                                    {icon || <Lock size={20} color="#666" />}
                                </View>
                                <View style={styles.badge}>
                                    <Text style={styles.badgeText}>COMING SOON</Text>
                                </View>
                            </View>

                            <Text style={styles.title}>{title}</Text>
                            <Text style={styles.description}>{description}</Text>

                            <Pressable
                                style={({ pressed }) => [
                                    styles.joinButton,
                                    pressed && styles.joinButtonPressed
                                ]}
                                onPress={handleJoin}
                                disabled={loading}
                            >
                                {loading ? (
                                    <ActivityIndicator color="#000" size="small" />
                                ) : (
                                    <Text style={styles.joinButtonText}>Join Priority Waitlist</Text>
                                )}
                            </Pressable>
                        </Animated.View>
                    ) : (
                        <Animated.View entering={FadeIn} exiting={FadeOut} style={styles.stateContainer}>
                            <View style={styles.successHeader}>
                                <View style={styles.successIcon}>
                                    <Check size={24} color="#000" />
                                </View>
                                <Text style={styles.successTitle}>You're in line! 🚀</Text>
                            </View>

                            <View style={styles.positionCard}>
                                <Text style={styles.positionLabel}>Current Position</Text>
                                <Text style={styles.positionNumber}>#{position?.toLocaleString() ?? '-'}</Text>
                            </View>

                            <View style={styles.socialProof}>
                                <Users size={14} color="#666" style={{ marginRight: 6 }} />
                                <Text style={styles.socialProofText}>
                                    Join {socialProofCount.toLocaleString()}+ others waiting for this feature.
                                </Text>
                            </View>
                        </Animated.View>
                    )}
                </Animated.View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        marginBottom: 24,
        borderRadius: 24,
        overflow: 'hidden',
    },
    card: {
        backgroundColor: 'rgba(18, 18, 18, 0.8)', // Fallback / Base color
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.1)',
        borderRadius: 24,
        overflow: 'hidden',
    },
    content: {
        padding: 24,
    },
    stateContainer: {
        gap: 16,
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    iconContainer: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    badge: {
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 100,
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.2)',
    },
    badgeText: {
        color: '#10B981',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1,
    },
    title: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFF',
        fontFamily: 'Inter_700Bold',
    },
    description: {
        fontSize: 14,
        color: '#A1A1AA',
        lineHeight: 22,
        fontFamily: 'Inter_400Regular',
    },
    joinButton: {
        backgroundColor: '#10B981',
        paddingVertical: 16,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 8,
    },
    joinButtonPressed: {
        opacity: 0.9,
    },
    joinButtonText: {
        color: '#000',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    // Success State Styles
    successHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginBottom: 8,
    },
    successIcon: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
    },
    successTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#FFF',
        fontFamily: 'Inter_700Bold',
    },
    positionCard: {
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
        borderRadius: 16,
        padding: 20,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.05)',
    },
    positionLabel: {
        fontSize: 12,
        color: '#666',
        textTransform: 'uppercase',
        letterSpacing: 1,
        marginBottom: 4,
        fontWeight: '600',
    },
    positionNumber: {
        fontSize: 32,
        fontWeight: '700',
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
    },
    socialProof: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 4,
    },
    socialProofText: {
        fontSize: 12,
        color: '#666',
        fontFamily: 'Inter_400Regular',
    },
});
