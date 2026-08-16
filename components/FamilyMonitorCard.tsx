// components/FamilyMonitorCard.tsx — dashboard entry point for Family
// Monitoring (parent-side spending summaries for linked family members).
//
// Deliberate near-clone of components/FamilyCard.tsx: same self-gating shape
// (AsyncStorage hidden key re-read on focus, renders null when hidden or
// irrelevant, own dismiss X with Alert confirm), same visual language (same
// card container, mint icon well, fonts, spacing), same "any query error →
// render nothing" discipline. See FamilyCard.tsx's header comment for the
// full rationale — it applies here unchanged.
//
// Parent-side only: a member with zero links where THEY are parent_id gets
// null, even if they themselves are being monitored by someone else. That
// surface belongs to the family hub (/family), not the dashboard.
//
// "Monitoring active" per the server contract = status='active' AND
// monitoring_consented_at IS NOT NULL. A parent can have links where they
// requested monitoring but the member hasn't consented yet — those are
// silently excluded from both card states below (neither teaser nor
// summary row) rather than described as "pending", to keep this card to the
// two states the spec calls for.

import { router } from 'expo-router';
import { ChevronRight, ShieldCheck, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { supabase } from '../lib/supabase';
import { canonicalizeTransactionCategory } from '../lib/budgetCategories';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
import { translateUiString } from '../lib/i18n/translationStore';

const HIDDEN_KEY = '@stashai:family_monitor_card_hidden';

/** Max summary rows rendered — keeps the card compact and caps RPC calls. */
const MAX_ROWS = 2;

interface ProfileRow {
    id: string;
    nickname?: string | null;
    username?: string | null;
    full_name?: string | null;
}

function resolveName(p: ProfileRow | undefined): string {
    if (!p) return 'Family member';
    const candidates = [p.nickname, p.username, p.full_name];
    for (const v of candidates) {
        if (v && String(v).trim()) return String(v).trim();
    }
    return 'Family member';
}

interface SpendingSummaryPayload {
    error?: string;
    currency_code?: string;
    week?: {
        start?: string;
        total?: number;
        /** RAW (uncanonicalized) category → positive sum — a jsonb OBJECT, not a list. */
        categories?: Record<string, number>;
    };
}

interface SummaryRow {
    linkId: string;
    name: string;
    /** null → RPC failed/errored; render "Summary unavailable" for this row. */
    weekLabel: string | null;
    statusLine: string | null;
}

interface MonitorState {
    mode: 'teaser' | 'active';
    rows: SummaryRow[];
}

/**
 * Biggest category by spend, plus how many others there were.
 *
 * The RPC hands back a RAW category→sum map, so the keys are folded through
 * the TRANSACTION canonicalizer first — the same fold the monitor screen's
 * breakdown uses, so this line and that screen never disagree about which
 * bucket a spend landed in (or how many buckets there are).
 *
 * null → nothing worth saying; the caller renders no status line.
 */
function categoryLabel(categories: Record<string, number> | undefined): string | null {
    const folded: Record<string, number> = {};
    for (const [key, value] of Object.entries(categories ?? {})) {
        const amount = Number(value) || 0;
        if (amount <= 0) continue;
        const canonical = canonicalizeTransactionCategory(key);
        folded[canonical] = (folded[canonical] || 0) + amount;
    }
    const entries = Object.entries(folded).sort((a, b) => b[1] - a[1]);
    if (entries.length === 0) return null;
    // Canonical names have table entries from the budget features, so
    // translate here; the "+N" tail is language-neutral on purpose (a worded
    // "and N more" can't survive the exact-match fragment translator).
    if (entries.length === 1) return translateUiString(entries[0][0]);
    return `${translateUiString(entries[0][0])} +${entries.length - 1}`;
}

export const FamilyMonitorCard = React.memo(function FamilyMonitorCard() {
    const [state, setState] = useState<MonitorState | null>(null);
    /** null until the stored preference has been read once. */
    const [hidden, setHidden] = useState<boolean | null>(null);

    // Per-FOCUS: the dismiss preference only — see FamilyCard.tsx for why this
    // has to re-run on focus (un-hiding from Profile settings mid-session).
    useFocusEffect(
        useCallback(() => {
            let cancelled = false;

            (async () => {
                try {
                    const hiddenPref = await AsyncStorage.getItem(HIDDEN_KEY);
                    if (cancelled) return;
                    if (hiddenPref === '1') {
                        setHidden(true);
                        setState(null);
                        return;
                    }
                    setHidden(false);
                } catch {
                    if (!cancelled) setHidden(false);
                }
            })();

            return () => {
                cancelled = true;
            };
        }, []),
    );

    // Per-MOUNT: the link query + per-link RPC summaries. Keyed on `hidden`
    // only, same discipline as FamilyCard — re-focusing the dashboard does not
    // re-query.
    useEffect(() => {
        if (hidden !== false) return;
        let cancelled = false;

        (async () => {
            try {
                const { data: sessionData } = await supabase.auth.getSession();
                const uid = sessionData.session?.user?.id;
                if (!uid) {
                    if (!cancelled) setState(null);
                    return;
                }

                const { data: linkRows, error: linkError } = await supabase
                    .from('family_links')
                    .select('id, member_id, monitoring_consented_at')
                    .eq('parent_id', uid)
                    .eq('status', 'active');
                if (cancelled) return;
                if (linkError || !linkRows) {
                    setState(null);
                    return;
                }
                // Parent-side only — a user with no links where they are the
                // parent gets nothing here, regardless of being monitored
                // themselves as a member elsewhere.
                if (linkRows.length === 0) {
                    setState(null);
                    return;
                }

                const activeLinks = linkRows.filter((l) => !!l.monitoring_consented_at).slice(0, MAX_ROWS);

                if (activeLinks.length === 0) {
                    setState({ mode: 'teaser', rows: [] });
                    return;
                }

                const memberIds = Array.from(new Set(activeLinks.map((l) => l.member_id)));
                const { data: profiles } = await supabase
                    .from('profiles')
                    .select('id, nickname, username, full_name')
                    .in('id', memberIds);
                const profilesById = new Map((profiles ?? []).map((p: ProfileRow) => [p.id, p]));

                const rows = await Promise.all(
                    activeLinks.map(async (link): Promise<SummaryRow> => {
                        const name = resolveName(profilesById.get(link.member_id));
                        try {
                            const { data, error } = await supabase.rpc('get_family_spending_summary', {
                                p_link_id: link.id,
                            });
                            const payload = data as SpendingSummaryPayload | null;
                            if (error || !payload || payload.error || !payload.week || !payload.currency_code) {
                                return { linkId: link.id, name, weekLabel: null, statusLine: null };
                            }
                            const total = Number.isFinite(payload.week.total) ? (payload.week.total as number) : 0;
                            return {
                                linkId: link.id,
                                name,
                                weekLabel: formatMoneyAnyCurrency(total, payload.currency_code),
                                statusLine: categoryLabel(payload.week.categories),
                            };
                        } catch {
                            return { linkId: link.id, name, weekLabel: null, statusLine: null };
                        }
                    }),
                );

                if (cancelled) return;
                setState({ mode: 'active', rows });
            } catch {
                if (!cancelled) setState(null);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [hidden]);

    if (hidden !== false || !state) return null;

    const handleDismissPress = () => {
        Alert.alert(
            'Hide this card?',
            'You can turn it back on in Profile → Settings.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Hide',
                    style: 'destructive',
                    onPress: () => {
                        setHidden(true);
                        AsyncStorage.setItem(HIDDEN_KEY, '1').catch(() => {});
                    },
                },
            ],
        );
    };

    const isTeaser = state.mode === 'teaser';

    return (
        <View style={styles.cardWrap}>
            {isTeaser ? (
                <Pressable
                    style={styles.card}
                    onPress={() => router.push('/family')}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Family monitoring')}
                    testID="family-monitor-card"
                >
                    <View style={styles.iconWrap}>
                        <ShieldCheck size={18} color="#10B981" />
                    </View>
                    <View style={styles.textWrap}>
                        <Text style={styles.title}>Family monitoring</Text>
                        <Text style={styles.body}>See spending summaries and set limits for your linked family members.</Text>
                    </View>
                    <ChevronRight size={16} color="#6B7280" />
                </Pressable>
            ) : (
                <View style={styles.card} testID="family-monitor-card">
                    <View style={styles.headerRow}>
                        <View style={styles.iconWrap}>
                            <ShieldCheck size={18} color="#10B981" />
                        </View>
                        <View style={styles.textWrap}>
                            <Text style={styles.title}>Family monitoring</Text>
                        </View>
                    </View>
                    {state.rows.map((row) => (
                        <Pressable
                            key={row.linkId}
                            style={styles.row}
                            onPress={() => router.push(`/family/monitor/${row.linkId}` as never)}
                            accessibilityRole="button"
                            accessibilityLabel={`${translateUiString('Family monitoring')} — ${row.name}`}
                            testID="family-monitor-card-row"
                        >
                            <View style={styles.textWrap}>
                                <Text style={styles.rowName}>{row.name}</Text>
                                <Text style={styles.body}>
                                    {row.weekLabel ? <>{'This week: '}{row.weekLabel}</> : 'Summary unavailable'}
                                </Text>
                                {row.weekLabel && row.statusLine ? (
                                    <Text style={styles.rowStatus}>{row.statusLine}</Text>
                                ) : null}
                            </View>
                            <ChevronRight size={16} color="#6B7280" />
                        </Pressable>
                    ))}
                </View>
            )}
            <Pressable
                style={styles.dismissButton}
                onPress={handleDismissPress}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Hide Family monitoring section')}
                testID="family-monitor-card-dismiss"
            >
                <X size={13} color="#6B7280" />
            </Pressable>
        </View>
    );
});

const styles = StyleSheet.create({
    cardWrap: {
        position: 'relative',
        marginHorizontal: 16,
        marginBottom: 12,
    },
    card: {
        backgroundColor: 'rgba(16, 185, 129, 0.10)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.22)',
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        paddingRight: 26,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginTop: 10,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: 'rgba(16, 185, 129, 0.16)',
    },
    dismissButton: {
        position: 'absolute',
        top: 6,
        right: 6,
        padding: 4,
        zIndex: 2,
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
    rowName: {
        fontSize: 13,
        color: '#F9FAFB',
        fontFamily: 'Inter_700Bold',
    },
    body: {
        fontSize: 11.5,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    rowStatus: {
        fontSize: 10.5,
        color: '#6EE7B7',
        fontFamily: 'Inter_400Regular',
    },
});

export default FamilyMonitorCard;
