// components/HabitChangeCard.tsx
//
// Dashboard alert for the Money Personality engine (Phase 2). When the
// personality-engine has detected a material UP-drift this month — "your X
// spending is running above your usual" — this surfaces it at a glance. Renders
// nothing for free users or when there's no un-engaged drift, so it's quiet by
// default. Tapping opens the full profile; dismissing marks it dismissed.

import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { TrendingUp, X } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useProStatus } from '../context/ProStatusContext';
import { Analytics } from '../lib/analytics';
import { fetchPersonalityDrift, setDriftStatus, type DriftEvent } from '../lib/financialPersonality';

interface Props {
    onOpenDetail?: () => void;
}

export const HabitChangeCard = React.memo(function HabitChangeCard({ onOpenDetail }: Props) {
    const { viewerIsPro } = useProStatus();
    const [drift, setDrift] = useState<DriftEvent | null>(null);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        if (!viewerIsPro) return () => { mounted.current = false; };
        fetchPersonalityDrift().then((list) => {
            if (!mounted.current || !list) return;
            // The highest-severity un-engaged UP-drift (new/notified, not seen/dismissed).
            const top = list.find(
                (d) => d.direction === 'up'
                    && (d.severity === 'high' || d.severity === 'watch')
                    && (d.status === 'new' || d.status === 'notified'),
            ) ?? null;
            setDrift(top);
            if (top) {
                Analytics.habitChangeShown({
                    category: top.category,
                    direction: top.direction,
                    severity: top.severity,
                    pct_change: top.pct_change,
                });
            }
        });
        return () => { mounted.current = false; };
    }, [viewerIsPro]);

    if (!viewerIsPro || !drift) return null;

    // Dark nudge styling — matches the AI Whisper / Subscription banners it sits
    // beside (near-black card, emerald accent, white body), not a light panel.
    const accent = '#10B981';
    const tint = '#0A0A0A';
    const border = '#1A1A1A';

    const handlePress = () => {
        Analytics.habitChangeExplored({ category: drift.category, severity: drift.severity });
        void setDriftStatus(drift.id, 'seen');
        onOpenDetail?.();
    };
    const handleDismiss = () => {
        Analytics.habitChangeDismissed({ category: drift.category, reason: 'dismiss' });
        void setDriftStatus(drift.id, 'dismissed');
        setDrift(null);
    };

    return (
        <Pressable
            onPress={handlePress}
            style={({ pressed }) => [styles.card, { backgroundColor: tint, borderColor: border }, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`Spending shift in ${drift.category}. Tap to review.`}
        >
            <View style={[styles.iconBadge, { backgroundColor: `${accent}1A` }]}>
                <TrendingUp size={20} color={accent} />
            </View>
            <View style={styles.body}>
                <Text style={[styles.kicker, { color: accent }]}>Your habits are shifting</Text>
                <Text style={styles.message}>
                    {drift.message ?? `Your ${drift.category} spending is running above your usual this month.`}
                </Text>
            </View>
            <Pressable
                onPress={handleDismiss}
                style={styles.close}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Dismiss"
            >
                <X size={16} color="#6B7280" />
            </Pressable>
        </Pressable>
    );
});

const styles = StyleSheet.create({
    card: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        borderRadius: 16,
        borderWidth: 1,
        padding: 16,
        paddingRight: 36,
        marginBottom: 16,
        // Subtle emerald glow, like the AI Whisper banner above it.
        shadowColor: '#10B981',
        shadowOpacity: 0.15,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 2 },
    },
    pressed: { opacity: 0.92 },
    iconBadge: {
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    body: { flex: 1 },
    kicker: {
        fontSize: 11,
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 3,
    },
    message: {
        fontSize: 14,
        lineHeight: 20,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
    close: {
        position: 'absolute',
        top: 10,
        right: 10,
        padding: 4,
    },
});
