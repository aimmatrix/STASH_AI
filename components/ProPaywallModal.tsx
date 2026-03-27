import { LinearGradient } from 'expo-linear-gradient';
import { Crown, X } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Animated,
    Linking,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getCurrentOffering, purchasePackage, restorePurchases } from '../lib/subscription';

// ─── Pro features ────────────────────────────────────────────────────────────

const PRO_FEATURES = [
    'Unlimited Bank Connections',
    'Atlas AI Auto-Categorisation',
    'Import Past 3 Months (CSV Data)',
    'Unlimited Virtual Pots',
    'Smart Credit Card Management',
    'Split Bills & Custom Invoices',
];

// ─── Component ───────────────────────────────────────────────────────────────

interface ProPaywallModalProps {
    visible: boolean;
    onClose: () => void;
    onSubscribe?: () => void;
}

export function ProPaywallModal({ visible, onClose, onSubscribe }: ProPaywallModalProps) {
    const insets = useSafeAreaInsets();
    const [isPurchasing, setIsPurchasing] = useState(false);

    // Animations
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(40)).current;
    const crownGlow = useRef(new Animated.Value(0.6)).current;

    useEffect(() => {
        if (visible) {
            fadeAnim.setValue(0);
            slideAnim.setValue(40);

            Animated.parallel([
                Animated.timing(fadeAnim, { toValue: 1, duration: 350, useNativeDriver: true }),
                Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 50, friction: 9 }),
            ]).start();

            // Pulsing glow on the crown
            Animated.loop(
                Animated.sequence([
                    Animated.timing(crownGlow, { toValue: 1, duration: 1200, useNativeDriver: true }),
                    Animated.timing(crownGlow, { toValue: 0.6, duration: 1200, useNativeDriver: true }),
                ]),
            ).start();
        }

        return () => {
            crownGlow.stopAnimation();
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    const handleSubscribe = async () => {
        setIsPurchasing(true);
        try {
            const offering = await getCurrentOffering();
            if (!offering) {
                Alert.alert(
                    'Not Available Yet',
                    'Subscriptions are being set up and will be available soon. Please try again later.',
                );
                return;
            }
            const pkg = offering.availablePackages[0];
            if (!pkg) {
                Alert.alert('Not Available Yet', 'No subscription packages found. Please try again later.');
                return;
            }
            const result = await purchasePackage(pkg);
            if (result.userCancelled) return;
            if (result.success && result.isPro) {
                Alert.alert('Welcome to Stash Pro! 🎉', 'Your premium features are now unlocked. Enjoy your free trial!');
                onSubscribe?.();
                onClose();
            } else if (result.error) {
                Alert.alert('Purchase failed', result.error);
            }
        } catch (e: any) {
            Alert.alert('Error', e.message || 'Something went wrong.');
        } finally {
            setIsPurchasing(false);
        }
    };

    const handleManageSubscription = async () => {
        setIsPurchasing(true);
        try {
            const result = await restorePurchases();
            if (result.isPro) {
                Alert.alert('Restored!', 'Your Pro subscription has been restored.');
                onClose();
            } else {
                Alert.alert('No subscription found', 'No active subscription was found for this account.');
            }
        } catch (e: any) {
            Alert.alert('Error', e.message || 'Something went wrong.');
        } finally {
            setIsPurchasing(false);
        }
    };

    return (
        <Modal
            visible={visible}
            transparent
            animationType="none"
            onRequestClose={onClose}
            statusBarTranslucent
        >
            <Animated.View style={[styles.root, { opacity: fadeAnim }]}>
                <Animated.View style={[styles.content, { transform: [{ translateY: slideAnim }] }]}>
                    {/* ── Close button ───────────────────────────────── */}
                    <Pressable
                        style={[styles.closeBtn, { top: insets.top + 12 }]}
                        onPress={onClose}
                        hitSlop={16}
                    >
                        <View style={styles.closeBtnBg}>
                            <X color="#999" size={20} />
                        </View>
                    </Pressable>

                    <ScrollView
                        contentContainerStyle={[
                            styles.scrollContent,
                            { paddingTop: insets.top + 56, paddingBottom: insets.bottom + 100 },
                        ]}
                        showsVerticalScrollIndicator={false}
                        bounces={false}
                    >
                        {/* ── Crown + Header ────────────────────────────── */}
                        <Animated.View style={[styles.crownContainer, { opacity: crownGlow }]}>
                            <View style={styles.crownGlowRing}>
                                <Crown color="#FBBF24" size={48} fill="#FBBF24" />
                            </View>
                        </Animated.View>

                        <Text style={styles.heading}>Unlock Stash Pro</Text>
                        <Text style={styles.subtitle}>Your personal AI financial team.</Text>

                        {/* ── Feature list ───────────────────────────────── */}
                        <View style={styles.featureList}>
                            {PRO_FEATURES.map((feature) => (
                                <View key={feature} style={styles.featureRow}>
                                    <View style={styles.checkCircle}>
                                        <Text style={styles.checkMark}>✓</Text>
                                    </View>
                                    <Text style={styles.featureText}>{feature}</Text>
                                </View>
                            ))}
                        </View>

                        {/* ── Price card ─────────────────────────────────── */}
                        <View style={styles.priceCard}>
                            <View style={styles.priceCardInner}>
                                <Text style={styles.priceAmount}>£9.99</Text>
                                <Text style={styles.pricePeriod}> / month</Text>
                            </View>
                            <View style={styles.cancelBadge}>
                                <Text style={styles.cancelBadgeText}>7-day free trial · Cancel anytime</Text>
                            </View>
                        </View>
                    </ScrollView>

                    {/* ── Floating CTA + Legal ──────────────────────── */}
                    <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 16 }]}>
                        <Pressable
                            onPress={handleSubscribe}
                            disabled={isPurchasing}
                            style={({ pressed }) => [
                                pressed && { opacity: 0.9 },
                                isPurchasing && { opacity: 0.6 },
                            ]}
                        >
                            <LinearGradient
                                colors={['#10B981', '#059669']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={styles.ctaButton}
                            >
                                {isPurchasing ? (
                                    <ActivityIndicator color="#fff" />
                                ) : (
                                    <Text style={styles.ctaText}>Start 7-Day Free Trial</Text>
                                )}
                            </LinearGradient>
                        </Pressable>

                        <View style={styles.legalRow}>
                            <Pressable onPress={handleManageSubscription} disabled={isPurchasing}>
                                <Text style={styles.legalLink}>Restore Purchase</Text>
                            </Pressable>
                            <Text style={styles.legalDot}>·</Text>
                            <Pressable onPress={() => Linking.openURL('https://stash.app/terms')}>
                                <Text style={styles.legalLink}>Terms of Service</Text>
                            </Pressable>
                            <Text style={styles.legalDot}>·</Text>
                            <Pressable onPress={() => Linking.openURL('https://stash.app/privacy')}>
                                <Text style={styles.legalLink}>Privacy Policy</Text>
                            </Pressable>
                        </View>
                    </View>
                </Animated.View>
            </Animated.View>
        </Modal>
    );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: '#111827',
    },
    content: {
        flex: 1,
    },

    // Close
    closeBtn: {
        position: 'absolute',
        right: 16,
        zIndex: 20,
    },
    closeBtnBg: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        alignItems: 'center',
        justifyContent: 'center',
    },

    // Scroll
    scrollContent: {
        alignItems: 'center',
        paddingHorizontal: 28,
    },

    // Crown
    crownContainer: {
        marginBottom: 24,
    },
    crownGlowRing: {
        width: 96,
        height: 96,
        borderRadius: 48,
        backgroundColor: 'rgba(251, 191, 36, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(251, 191, 36, 0.20)',
        alignItems: 'center',
        justifyContent: 'center',
    },

    // Header
    heading: {
        fontSize: 32,
        fontWeight: '800',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        textAlign: 'center',
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 16,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginBottom: 40,
    },

    // Features
    featureList: {
        alignSelf: 'stretch',
        gap: 18,
        marginBottom: 36,
    },
    featureRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
    },
    checkCircle: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.30)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    checkMark: {
        fontSize: 14,
        color: '#10B981',
        fontWeight: '700',
    },
    featureText: {
        fontSize: 16,
        color: '#E5E7EB',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },

    // Price card
    priceCard: {
        alignSelf: 'stretch',
        backgroundColor: 'rgba(255, 255, 255, 0.04)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.08)',
        borderRadius: 20,
        paddingVertical: 24,
        paddingHorizontal: 24,
        alignItems: 'center',
        gap: 12,
    },
    priceCardInner: {
        flexDirection: 'row',
        alignItems: 'baseline',
    },
    priceAmount: {
        fontSize: 40,
        fontWeight: '800',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    pricePeriod: {
        fontSize: 18,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
    },
    cancelBadge: {
        backgroundColor: 'rgba(16, 185, 129, 0.10)',
        borderRadius: 20,
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.20)',
    },
    cancelBadgeText: {
        fontSize: 12,
        color: '#10B981',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },

    // Bottom CTA bar
    bottomBar: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        paddingHorizontal: 20,
        paddingTop: 12,
        backgroundColor: '#111827',
        borderTopWidth: 1,
        borderTopColor: 'rgba(255, 255, 255, 0.06)',
    },
    ctaButton: {
        borderRadius: 16,
        paddingVertical: 18,
        alignItems: 'center',
        justifyContent: 'center',
    },
    ctaText: {
        fontSize: 18,
        fontWeight: '800',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.3,
    },

    // Legal
    legalRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 14,
        gap: 8,
    },
    legalLink: {
        fontSize: 11,
        color: '#4B5563',
        fontFamily: 'Inter_400Regular',
    },
    legalDot: {
        fontSize: 11,
        color: '#374151',
    },
});
