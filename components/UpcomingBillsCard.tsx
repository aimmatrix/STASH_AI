// UpcomingBillsCard — dashboard surface for the Obligations Engine.
//
// Shows the next 2-3 bills with their monthly contribution + days until due.
// Tap navigates to /obligations. Empty state nudges the user to create their
// first obligation — without this, the Obligations Engine UI we just built
// would be invisible to anyone who doesn't randomly browse Profile.
//
// Data comes from the same `calculate_monthly_obligation_need` RPC that
// powers the full Obligations screen, so totals stay consistent across
// surfaces (no JS date math drift between the tile and the list).

import { useRouter } from 'expo-router';
import { Calendar, ChevronRight, Plus } from 'lucide-react-native';
import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useObligations, daysUntil } from '../hooks/useObligations';

const COLORS = {
    surface: '#1E293B',
    border: '#334155',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    amber: '#F59E0B',
};

function fmtMoney(n: number, code: string): string {
    try {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency: code, maximumFractionDigits: 0 }).format(n);
    } catch {
        return `${code} ${n.toFixed(0)}`;
    }
}

function daysCopy(days: number): string {
    if (days < 0) return `${-days}d overdue`;
    if (days === 0) return 'Due today';
    if (days === 1) return 'Tomorrow';
    if (days < 30) return `${days}d`;
    return `~${Math.round(days / 30)}mo`;
}

function UpcomingBillsCardBase() {
    const router = useRouter();
    const { obligations, summary, loading } = useObligations();

    const summaryById = useMemo(() => {
        const map = new Map<string, { monthly_needed: number; is_urgent: boolean }>();
        for (const row of summary?.obligations ?? []) {
            map.set(row.id, { monthly_needed: row.monthly_needed, is_urgent: row.is_urgent });
        }
        return map;
    }, [summary]);

    // Match the RPC + simulator: only active bills count toward totals.
    const activeBills = useMemo(
        () => obligations.filter(o => o.is_active),
        [obligations],
    );

    // Don't show anything while loading — avoids a layout flash on dashboard.
    // The dashboard already has plenty of skeletons; one fewer is fine.
    if (loading) return null;

    const hasBills = activeBills.length > 0;

    return (
        <Pressable
            onPress={() => router.push('/obligations')}
            style={styles.card}
            accessibilityRole="button"
            accessibilityLabel={hasBills ? `Upcoming bills, ${activeBills.length} tracked` : 'Add a recurring bill'}
        >
            <View style={styles.header}>
                <Calendar size={16} color={COLORS.emerald} strokeWidth={2} />
                <Text style={styles.title}>Upcoming bills</Text>
                {summary && summary.total_monthly_needed > 0 ? (
                    <Text style={styles.headerAmount}>
                        {fmtMoney(summary.total_monthly_needed, summary.currency_code)}/mo
                    </Text>
                ) : null}
                <ChevronRight size={14} color={COLORS.textMuted} style={{ marginLeft: 'auto' }} />
            </View>

            {hasBills ? (
                <View style={styles.list}>
                    {activeBills.slice(0, 3).map(o => {
                        const days = daysUntil(o.next_due_date);
                        const meta = summaryById.get(o.id);
                        const urgent = meta?.is_urgent ?? days <= 30;
                        const monthly = meta?.monthly_needed ?? 0;
                        return (
                            <View key={o.id} style={styles.row}>
                                <Text style={styles.rowName} numberOfLines={1}>{o.name}</Text>
                                <Text style={[styles.rowDays, urgent && styles.rowDaysUrgent]}>
                                    {daysCopy(days)}
                                </Text>
                                <Text style={styles.rowAmount}>
                                    {fmtMoney(monthly, o.currency_code)}/mo
                                </Text>
                            </View>
                        );
                    })}
                    {activeBills.length > 3 ? (
                        <Text style={styles.moreText}>+{activeBills.length - 3} more</Text>
                    ) : null}
                </View>
            ) : (
                <View style={styles.empty}>
                    <Plus size={16} color={COLORS.textMuted} />
                    <Text style={styles.emptyText}>
                        Track annual bills (car insurance, MOT, council tax) so they don't surprise you.
                    </Text>
                </View>
            )}
        </Pressable>
    );
}

// Zero-prop card backed by its own useObligations() hook — memoizing means the
// dashboard root re-rendering never reconciles it; it only updates on its data.
export const UpcomingBillsCard = memo(UpcomingBillsCardBase);

const styles = StyleSheet.create({
    card: {
        backgroundColor: COLORS.surface,
        borderRadius: 12,
        padding: 14,
        marginVertical: 8,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 10,
    },
    title: {
        color: COLORS.text,
        fontSize: 13,
        fontWeight: '600',
        letterSpacing: 0.5,
        textTransform: 'uppercase',
    },
    headerAmount: {
        color: COLORS.emerald,
        fontSize: 13,
        fontWeight: '700',
        marginLeft: 8,
    },
    list: {
        gap: 8,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    rowName: {
        color: COLORS.text,
        fontSize: 14,
        flex: 1,
    },
    rowDays: {
        color: COLORS.textMuted,
        fontSize: 12,
        minWidth: 60,
        textAlign: 'right',
    },
    rowDaysUrgent: {
        color: COLORS.amber,
        fontWeight: '600',
    },
    rowAmount: {
        color: COLORS.text,
        fontSize: 13,
        fontWeight: '600',
        minWidth: 72,
        textAlign: 'right',
    },
    moreText: {
        color: COLORS.textMuted,
        fontSize: 12,
        marginTop: 4,
    },
    empty: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 4,
    },
    emptyText: {
        color: COLORS.textMuted,
        fontSize: 12,
        lineHeight: 16,
        flex: 1,
    },
});
