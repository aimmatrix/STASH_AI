import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { Lock, Sparkles } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Alert, Dimensions, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

const WAITLIST_STORAGE_KEY = 'roadmap_waitlist_joined';

const SCREEN_WIDTH = Dimensions.get('window').width;
const CARD_WIDTH = SCREEN_WIDTH * 0.75;

const COMING_SOON_FEATURES = [
    {
        id: 'bank-linking',
        emoji: '🏦',
        title: 'Link Your Bank Account',
        description: 'Connect your bank directly via Open Banking. Transactions, balances, and spending insights will sync automatically — no more manual entry.',
        accentColor: '#10B981',
        gradient: ['rgba(16, 185, 129, 0.15)', 'rgba(16, 185, 129, 0.05)'] as const,
        badge: 'v2.0',
    },
    {
        id: 'split-bills',
        emoji: '🍕',
        title: 'Split Bills & Invoices',
        description: 'Send invoices to friends for shared expenses. See exactly who has paid (e.g., "Mark paid £20") and who still owes you, with auto-balance updates.',
        accentColor: '#F59E0B',
        gradient: ['rgba(245, 158, 11, 0.15)', 'rgba(245, 158, 11, 0.05)'] as const,
        badge: 'v2.0',
    },
    {
        id: 'shared-social-goals',
        emoji: '🎯',
        title: 'Shared Social Goals',
        description: 'Team up with friends to fund a shared goal like a group trip. Visually add money to the pot and track everyone\'s progress together.',
        accentColor: '#3B82F6',
        gradient: ['rgba(59, 130, 246, 0.15)', 'rgba(59, 130, 246, 0.05)'] as const,
        badge: 'v2.0',
    },
    {
        id: 'stash-wrapped',
        emoji: '🎁',
        title: 'Stash AI Wrapped',
        description: 'An immersive, highly visual, and shareable yearly review of your financial journey. Like Spotify Wrapped, but for your money.',
        accentColor: '#EC4899',
        gradient: ['rgba(236, 72, 153, 0.15)', 'rgba(236, 72, 153, 0.05)'] as const,
        badge: 'v2.0',
    },
    {
        id: 'smart-calendar-sync',
        emoji: '📅',
        title: 'Smart Calendar Sync',
        description: 'Never miss a payment. Automatically push your upcoming bills and subscription renewal dates directly to your phone\'s native calendar.',
        accentColor: '#8B5CF6',
        gradient: ['rgba(139, 92, 246, 0.15)', 'rgba(139, 92, 246, 0.05)'] as const,
        badge: 'v2.0',
    },
    {
        id: 'ai-bill-negotiation',
        emoji: '🤖',
        title: 'AI Bill Negotiation',
        description: 'Let Atlas automatically scan your recurring subscriptions and negotiate lower rates or cancel them on your behalf.',
        accentColor: '#10B981',
        gradient: ['rgba(16, 185, 129, 0.15)', 'rgba(16, 185, 129, 0.05)'] as const,
        badge: 'BETA',
    },
    {
        id: 'smart-credit-card',
        emoji: '💳',
        title: 'Smart Credit Card Manager',
        description: 'Set self-imposed spending limits on your credit cards. Pick a target payoff date and let Stash AI send you smart reminders so you never miss a payment or max out a card again.',
        accentColor: '#6366F1',
        gradient: ['rgba(99, 102, 241, 0.15)', 'rgba(99, 102, 241, 0.05)'] as const,
        badge: 'v2.0',
    },
];

export function ComingSoonCarousel() {
    const { user } = useAuth();
    const [waitlisted, setWaitlisted] = useState<Record<string, boolean>>({});

    // Restore waitlisted state from storage on mount
    useEffect(() => {
        AsyncStorage.getItem(WAITLIST_STORAGE_KEY).then(saved => {
            if (saved) {
                try { setWaitlisted(JSON.parse(saved)); } catch { /* ignore */ }
            }
        });
    }, []);

    const handleNotifyMe = async (id: string, title: string) => {
        if (waitlisted[id]) return; // Already joined
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

        const newWaitlisted = { ...waitlisted, [id]: true };
        setWaitlisted(newWaitlisted);
        // Persist locally so state survives app restarts
        AsyncStorage.setItem(WAITLIST_STORAGE_KEY, JSON.stringify(newWaitlisted)).catch(() => {});

        // Store in DB with user email
        if (user) {
            try {
                const email = user.email ?? '';
                await supabase.from('feature_waitlist').upsert({
                    user_id: user.id,
                    email,
                    feature_id: id,
                    feature_name: title,
                    joined_at: new Date().toISOString(),
                }, { onConflict: 'user_id,feature_id', ignoreDuplicates: true });
            } catch { /* non-fatal — local state is already set */ }
        }

        Alert.alert('You\'re on the list!', `We'll notify you the minute ${title} goes live.`);
    };

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <View style={styles.headerLeft}>
                    <Sparkles size={18} color="#10B981" />
                    <Text style={styles.headerTitle}>The Roadmap</Text>
                </View>
                <Text style={styles.headerSub}>Unlock these features in v2.0</Text>
            </View>

            {/* Carousel */}
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
                snapToInterval={CARD_WIDTH + 16}
                decelerationRate="fast"
            >
                {COMING_SOON_FEATURES.map((feature) => {
                    const isWaitlisted = waitlisted[feature.id];

                    return (
                        <View key={feature.id} style={styles.cardWrapper}>
                            <LinearGradient
                                colors={feature.gradient}
                                style={styles.glassBackground}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                            />

                            {/* Badge */}
                            <View style={[styles.badge, { borderColor: feature.accentColor + '33' }]}>
                                <Text style={[styles.badgeText, { color: feature.accentColor }]}>
                                    {feature.badge}
                                </Text>
                            </View>

                            {/* Emoji Icon & Lock */}
                            <View style={styles.cardHeader}>
                                <View style={[styles.iconBox, { backgroundColor: feature.accentColor + '15' }]}>
                                    <Text style={styles.emoji}>{feature.emoji}</Text>
                                </View>
                                <Lock size={16} color="#666666" />
                            </View>

                            {/* Content */}
                            <View style={styles.cardContent}>
                                <Text style={styles.cardTitle}>{feature.title}</Text>
                                <Text style={styles.cardDesc} numberOfLines={4}>
                                    {feature.description}
                                </Text>
                            </View>

                            {/* CTA */}
                            <Pressable
                                style={({ pressed }) => [
                                    styles.notifyBtn,
                                    isWaitlisted && styles.notifyBtnActive,
                                    pressed && { opacity: 0.8 },
                                ]}
                                onPress={() => handleNotifyMe(feature.id, feature.title)}
                                disabled={isWaitlisted}
                            >
                                <Text style={[
                                    styles.notifyBtnText,
                                    isWaitlisted && styles.notifyBtnTextActive,
                                ]}>
                                    {isWaitlisted ? 'Joined Waitlist' : 'Notify Me'}
                                </Text>
                            </Pressable>
                        </View>
                    );
                })}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        marginVertical: 16,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        marginBottom: 16,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    headerTitle: {
        fontSize: 18,
        color: '#FFFFFF',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    headerSub: {
        fontSize: 13,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
    scrollContent: {
        paddingHorizontal: 20,
        gap: 16,
    },
    cardWrapper: {
        width: CARD_WIDTH,
        borderRadius: 24,
        padding: 20,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#4B5563',
        borderStyle: 'dashed',
        backgroundColor: '#1F2937',
    },
    glassBackground: {
        ...StyleSheet.absoluteFillObject,
        opacity: 0.8,
    },
    badge: {
        position: 'absolute',
        top: 20,
        right: 20,
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
        borderWidth: 1,
    },
    badgeText: {
        fontSize: 10,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.5,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 16,
        paddingRight: 80,
    },
    iconBox: {
        width: 48,
        height: 48,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emoji: {
        fontSize: 24,
    },
    cardContent: {
        flex: 1,
        marginBottom: 24,
    },
    cardTitle: {
        fontSize: 18,
        color: '#FFFFFF',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        marginBottom: 8,
    },
    cardDesc: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
    notifyBtn: {
        borderWidth: 1,
        borderColor: '#4B5563',
        backgroundColor: 'transparent',
        height: 44,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    notifyBtnText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    notifyBtnActive: {
        backgroundColor: '#10B98120',
        borderColor: '#10B981',
    },
    notifyBtnTextActive: {
        color: '#10B981',
    },
});
