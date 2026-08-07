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
import { setAppBadgeCount } from '../lib/notificationService';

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
                // Deliberately GET (no head:true): a HEAD request on a missing
                // relation resolves as {count: null, error: null, status: 204} —
                // verified against prod supabase-js — which would render the
                // "get started" teaser for every user against a DB with no
                // family tables, with every tap a dead end. A GET surfaces
                // PGRST205 in `error`. Any error at all → render nothing, same
                // discipline as PromoBanner — this card is never worth an error
                // state. limit(1) keeps the payload one tiny row.
                const { count: linkCount, error: linkError } = await supabase
                    .from('family_links')
                    .select('id', { count: 'exact' })
                    .eq('status', 'active')
                    .limit(1);
                if (cancelled) return;
                if (linkError) {
                    setState(null);
                    return;
                }

                // Count only chores waiting on THIS viewer, not everything
                // visible on the link. assignee_id is always the member side
                // (chore → member does it, request → member receives, gift →
                // pre-approved), so with RLS limiting rows to my own links:
                //   assignee = me  → I'm the member: actionable = chores I
                //                    still have to do (chore/open). A request
                //                    I sent or proof I submitted waits on the
                //                    parent, not me.
                //   assignee ≠ me  → I'm the parent: actionable = proof to
                //                    review (chore/submitted) or a money
                //                    request to decide (request/open). A
                //                    chore I assigned that's still open waits
                //                    on the member.
                const { data: sessionData } = await supabase.auth.getSession();
                const uid = sessionData.session?.user?.id;
                if (!uid) {
                    if (!cancelled) setState(null);
                    return;
                }
                const { count: actionableCount, error: choreError } = await supabase
                    .from('family_chores')
                    .select('id', { count: 'exact' })
                    .or(
                        `and(assignee_id.eq.${uid},kind.eq.chore,status.eq.open),`
                        + `and(assignee_id.neq.${uid},kind.eq.chore,status.eq.submitted),`
                        + `and(assignee_id.neq.${uid},kind.eq.request,status.eq.open)`,
                    )
                    .limit(1);
                if (cancelled) return;
                if (choreError) {
                    setState(null);
                    return;
                }

                setState({ linkCount: linkCount ?? 0, actionableCount: actionableCount ?? 0 });
                // Dashboard is the first thing a returning user sees — sync the
                // app-icon badge to the same count the card shows.
                if ((linkCount ?? 0) > 0) void setAppBadgeCount(actionableCount ?? 0);
            } catch {
                // Transport failure — stay a silent no-op rather than teasing a
                // feature this client may not be able to reach.
                if (!cancelled) setState(null);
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
