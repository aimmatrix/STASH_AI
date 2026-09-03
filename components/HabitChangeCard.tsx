// components/HabitChangeCard.tsx
//
// Dashboard alert for the Money Personality engine (Phase 2). When the
// personality-engine has detected a material UP-drift this month — a real
// pattern, not a one-off — this surfaces the most student-relevant one.
// Renders nothing for free users or when there's no un-engaged drift.
// Tapping opens the full profile; dismissing marks it dismissed.

import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { TrendingUp, X } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useProStatus } from '../context/ProStatusContext';
import { Analytics } from '../lib/analytics';
import { fetchPersonalityDrift, setDriftStatus, type DriftEvent } from '../lib/financialPersonality';
import { translateUiString } from '../lib/i18n/translationStore';

interface Props {
    onOpenDetail?: () => void;
}

function fill(template: string, vars: Record<string, string>): string {
    return Object.entries(vars).reduce(
        (acc, [k, v]) => acc.split(k).join(v),
        translateUiString(template),
    );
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
            // Highest-severity un-engaged UP-drift. Prefer 'high' over 'watch'
            // so a noisy 30% wobble doesn't hide a real 60% food spike.
            const top = list.find(
                (d) => d.direction === 'up'
                    && d.severity === 'high'
                    && (d.status === 'new' || d.status === 'notified'),
            ) ?? list.find(
                (d) => d.direction === 'up'
                    && d.severity === 'watch'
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

    const accent = drift.severity === 'high' ? '#F59E0B' : '#6EE7B7';
    const tint = '#111827';
    const border = '#1F2937';
    const kicker = fill('{category} is up', { '{category}': drift.category });
    const hint = translateUiString('See what to cut');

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
            accessibilityLabel={fill('{category} spending is up. Tap to review.', { '{category}': drift.category })}
        >
            <View style={[styles.iconBadge, { backgroundColor: `${accent}1A` }]}>
                <TrendingUp size={18} color={accent} />
            </View>
            <View style={styles.body}>
                <Text style={[styles.kicker, { color: accent }]}>{kicker}</Text>
                <Text style={styles.message}>
                    {drift.message ?? fill('Your {category} spending is running above your usual this month.', { '{category}': drift.category })}
                </Text>
                <Text style={styles.hint}>{hint}</Text>
            </View>
            <Pressable
                onPress={handleDismiss}
                style={styles.close}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Dismiss')}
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
        borderRadius: 14,
        borderWidth: StyleSheet.hairlineWidth,
        padding: 16,
        paddingRight: 36,
        marginBottom: 16,
    },
    pressed: { opacity: 0.92 },
    iconBadge: {
        width: 36,
        height: 36,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    body: { flex: 1 },
    kicker: {
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        letterSpacing: -0.1,
        marginBottom: 4,
    },
    message: {
        fontSize: 14,
        lineHeight: 20,
        color: '#E5E7EB',
        fontFamily: 'Inter_400Regular',
    },
    hint: {
        marginTop: 8,
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
    },
    close: {
        position: 'absolute',
        top: 10,
        right: 10,
        padding: 4,
    },
});
