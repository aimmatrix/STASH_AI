// components/FamilyCard.tsx — dashboard entry point for Family Chores.
//
// Style-matches PromoBanner.tsx (rounded card, translucent mint fill, row
// layout with icon + copy), but this card is PERSISTENT — no dismiss control —
// because it's a navigation entry point, not an announcement.
//
// Self-gating like PromoBanner, but deliberately does NOT use useFamily() (that
// hook fetches full link + chore rows and opens a realtime channel — too heavy
// to mount unconditionally on the dashboard for every user, most of whom have
// never touched this feature). Instead: two cheap head-count reads on mount.

import { router } from 'expo-router';
import { ChevronRight, Users } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { supabase } from '../lib/supabase';

interface FamilyCardState {
    linkCount: number;
    actionableCount: number;
}

export const FamilyCard = React.memo(function FamilyCard() {
    const [state, setState] = useState<FamilyCardState | null>(null);

    useEffect(() => {
        let cancelled = false;

        (async () => {
            try {
                const { count: linkCount } = await supabase
                    .from('family_links')
                    .select('id', { count: 'exact', head: true })
                    .eq('status', 'active');
                if (cancelled) return;

                const { count: actionableCount } = await supabase
                    .from('family_chores')
                    .select('id', { count: 'exact', head: true })
                    .in('status', ['open', 'submitted']);
                if (cancelled) return;

                setState({ linkCount: linkCount ?? 0, actionableCount: actionableCount ?? 0 });
            } catch {
                // Best-effort. A failed count read just falls back to the
                // no-links teaser rather than blocking the dashboard.
                if (!cancelled) setState({ linkCount: 0, actionableCount: 0 });
            }
        })();

        return () => {
            cancelled = true;
        };
    }, []);

    if (!state) return null;

    const hasLinks = state.linkCount > 0;

    return (
        <Pressable
            style={styles.card}
            onPress={() => router.push('/family')}
            accessibilityRole="button"
            accessibilityLabel="Family chores"
            testID="family-card"
        >
            <View style={styles.iconWrap}>
                <Users size={18} color="#10B981" />
            </View>
            <View style={styles.textWrap}>
                {hasLinks ? (
                    <>
                        <Text style={styles.title}>Family</Text>
                        <Text style={styles.body}>
                            {state.linkCount === 1 ? '1 family member linked' : `${state.linkCount} family members linked`}
                        </Text>
                    </>
                ) : (
                    <>
                        <Text style={styles.title}>Family — get paid for chores</Text>
                        <Text style={styles.body}>Invite a parent or a kid to get started</Text>
                    </>
                )}
            </View>
            {hasLinks && state.actionableCount > 0 ? (
                <View style={styles.badge}>
                    <Text style={styles.badgeText}>{state.actionableCount} waiting</Text>
                </View>
            ) : null}
            <ChevronRight size={16} color="#6B7280" />
        </Pressable>
    );
});

const styles = StyleSheet.create({
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: 'rgba(16, 185, 129, 0.10)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.22)',
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        marginHorizontal: 16,
        marginBottom: 12,
    },
    iconWrap: {
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(16, 185, 129, 0.16)',
    },
    textWrap: {
        flex: 1,
        gap: 2,
    },
    title: {
        fontSize: 13.5,
        color: '#F9FAFB',
        fontFamily: 'Inter_700Bold',
    },
    body: {
        fontSize: 11.5,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    badge: {
        backgroundColor: 'rgba(245,158,11,0.18)',
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 4,
    },
    badgeText: {
        fontSize: 10.5,
        color: '#F59E0B',
        fontFamily: 'Inter_700Bold',
    },
});

export default FamilyCard;
