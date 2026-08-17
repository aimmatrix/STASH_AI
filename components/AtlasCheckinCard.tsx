import { ChevronRight, Repeat, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
import { fetchPendingCheckins, updateCheckinStatus } from '../lib/atlasCheckin';
import { track } from '../lib/analytics';
import { translateUiString } from '../lib/i18n/translationStore';
import { formatIsolatedAmount } from '../lib/currencyBidi';

/** Shape of an atlas_checkins row as rendered by this card. */
export interface AtlasCheckinRow {
    id: string;
    merchant_label: string;
    cadence: 'weekly' | 'biweekly' | 'monthly';
    avg_amount: number;
    currency_code: string;
    monthly_estimate: number;
    status: 'pending' | 'opened' | 'answered' | 'advised' | 'dismissed';
    created_at: string;
}

interface AtlasCheckinCardProps {
    limit?: number;
}

const CADENCE_LABEL: Record<AtlasCheckinRow['cadence'], string> = {
    weekly: 'every week',
    biweekly: 'every other week',
    monthly: 'every month',
};

function cadenceLine(row: AtlasCheckinRow): string {
    // Isolate the already-formatted amount so RTL prose can't reorder it
    // (Arabic currency bidi gotcha) — same pattern as DebtSummaryCard.
    const avg = formatIsolatedAmount('', formatMoneyAnyCurrency(row.avg_amount, row.currency_code));
    const monthly = formatIsolatedAmount('', formatMoneyAnyCurrency(row.monthly_estimate, row.currency_code));
    // Composed dynamic strings never exact-match in <Text>'s auto-translate,
    // so the cadence fragment is translated on its own before composition.
    const cadence = translateUiString(CADENCE_LABEL[row.cadence] ?? row.cadence);
    if (row.cadence === 'monthly') {
        return `≈ ${avg} ${cadence}`;
    }
    return `≈ ${avg} ${cadence} · ~${monthly}${translateUiString('/mo')}`;
}

export const AtlasCheckinCard = React.memo(function AtlasCheckinCard({ limit = 3 }: AtlasCheckinCardProps) {
    const { user } = useAuth();
    const router = useRouter();
    const [checkins, setCheckins] = useState<AtlasCheckinRow[]>([]);

    const loadCheckins = useCallback(async () => {
        if (!user) return;
        try {
            const rows = await fetchPendingCheckins(limit);
            setCheckins(rows ?? []);
        } catch (err) {
            console.warn('[atlas-checkin] fetch', err instanceof Error ? err.message : err);
        }
    }, [user, limit]);

    // useFocusEffect already fires on first focus — a parallel useEffect would
    // double-fetch every mount.
    useFocusEffect(useCallback(() => { void loadCheckins(); }, [loadCheckins]));

    const openCheckin = useCallback((id: string) => {
        try { track('checkin_card_opened', { checkin_id: id }); } catch { /* best-effort */ }
        router.push(`/assistant/atlas?checkin=${encodeURIComponent(id)}` as Href);
    }, [router]);

    const dismissCheckin = useCallback(async (id: string, e?: { stopPropagation?: () => void }) => {
        e?.stopPropagation?.();
        try {
            const row = checkins.find((c) => c.id === id);
            // status_before matches the in-chat dismiss event's shape.
            track('checkin_dismissed', { checkin_id: id, source: 'card', status_before: row?.status ?? 'pending' });
        } catch { /* best-effort */ }
        setCheckins((prev) => prev.filter((c) => c.id !== id));
        // updateCheckinStatus never throws — it reports failure via its return
        // value, so a failed write must be checked, not caught.
        const ok = await updateCheckinStatus(id, 'dismissed');
        if (!ok) {
            console.warn('[atlas-checkin] dismiss failed; reloading');
            // Reload from source of truth rather than leaving a client/server
            // mismatch (row still pending server-side).
            void loadCheckins();
        }
    }, [loadCheckins, checkins]);

    if (checkins.length === 0) return null;

    return (
        <View style={styles.container}>
            <View style={styles.headerRow}>
                <View style={styles.headerLeft}>
                    <Repeat size={16} color="#60A5FA" />
                    <Text style={styles.headerTitle}>Atlas check-ins</Text>
                </View>
                <Text style={styles.headerCount}>{checkins.length}</Text>
            </View>

            <View style={styles.list}>
                {checkins.map((row) => (
                    <Pressable
                        key={row.id}
                        style={styles.checkinRow}
                        onPress={() => openCheckin(row.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`${row.merchant_label} — ${translateUiString('Discuss with Atlas')}`}
                    >
                        <View style={styles.checkinLeft}>
                            <Text style={styles.checkinMerchant} numberOfLines={1}>
                                {row.merchant_label}
                            </Text>
                            <Text style={styles.checkinCadence} numberOfLines={1}>
                                {cadenceLine(row)}
                            </Text>
                        </View>
                        <View style={styles.checkinRight}>
                            <Pressable
                                hitSlop={12}
                                onPress={(ev) => dismissCheckin(row.id, ev)}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Dismiss check-in')}
                                style={styles.dismissHit}
                            >
                                <X size={18} color="#6B7280" />
                            </Pressable>
                            <ChevronRight size={18} color="#71717A" />
                        </View>
                    </Pressable>
                ))}
            </View>
        </View>
    );
});

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#0F172A',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#27272A',
        padding: 14,
        gap: 10,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    headerTitle: {
        color: '#F4F4F5',
        fontSize: 12,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 1.2,
        fontFamily: 'Inter_700Bold',
    },
    headerCount: {
        color: '#A1A1AA',
        fontSize: 12,
        fontWeight: '700',
        backgroundColor: 'rgba(244,244,245,0.08)',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 999,
        fontFamily: 'Inter_700Bold',
    },
    list: {
        gap: 6,
    },
    checkinRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#0B1220',
        borderRadius: 10,
        padding: 10,
        borderWidth: 1,
        borderColor: '#1E293B',
    },
    checkinLeft: {
        flex: 1,
        marginRight: 10,
    },
    checkinMerchant: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 2,
    },
    checkinCadence: {
        color: '#9CA3AF',
        fontSize: 12,
        lineHeight: 16,
        fontFamily: 'Inter_400Regular',
    },
    checkinRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    dismissHit: { padding: 4 },
});
