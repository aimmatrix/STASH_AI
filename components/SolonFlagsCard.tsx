import { Scale, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import type { SolonSeverity } from '../lib/solon/impulseRules';

export interface SolonFlagRow {
    id: string;
    transaction_id: string | null;
    merchant: string;
    amount: number;
    category: string;
    reason: string;
    severity: SolonSeverity;
    created_at: string;
}

/** Shape expected by dashboard deep-link into Solon chat (transaction-centric). */
export interface SolonTapPayload {
    id: string;
    merchant: string;
    amount: number;
    category: string;
    solon_reason: string;
    solon_flagged_at: string;
}

interface SolonFlagsCardProps {
    currencySymbol?: string;
    onFlagPress: (row: SolonTapPayload) => void;
}

const SEVERITY_STYLES: Record<
    SolonSeverity,
    { border: string; accent: string; chipBg: string }
> = {
    caution: {
        border: '#CA8A04',
        accent: '#EAB308',
        chipBg: 'rgba(234,179,8,0.18)',
    },
    warn: {
        border: '#EA580C',
        accent: '#F97316',
        chipBg: 'rgba(249,115,22,0.18)',
    },
    critical: {
        border: '#DC2626',
        accent: '#F87171',
        chipBg: 'rgba(220,38,38,0.18)',
    },
};

export const SolonFlagsCard = React.memo(function SolonFlagsCard({ currencySymbol = '£', onFlagPress }: SolonFlagsCardProps) {
    const { user } = useAuth();
    const [flags, setFlags] = useState<SolonFlagRow[]>([]);

    const fetchFlags = useCallback(async () => {
        if (!user) return;
        const { data: rows, error } = await supabase
            .from('solon_flags')
            .select('id, transaction_id, severity, reason, created_at')
            .eq('user_id', user.id)
            .eq('status', 'active')
            .order('created_at', { ascending: false })
            .limit(8);

        if (error) {
            console.warn('[solon] flags fetch', error.message);
            return;
        }
        if (!rows?.length) {
            setFlags([]);
            return;
        }

        const txnIds = rows.map((r) => r.transaction_id).filter((id): id is string => !!id);
        let txnMap: Record<string, { merchant: string | null; amount: number; category: string | null }> = {};
        if (txnIds.length > 0) {
            const { data: txns, error: txErr } = await supabase
                .from('transactions')
                .select('id, merchant, amount, category')
                .eq('user_id', user.id)
                .in('id', txnIds);
            if (txErr) {
                console.warn('[solon] flags txn join', txErr.message);
            }
            txnMap = Object.fromEntries(
                (txns ?? []).map((t) => [
                    t.id as string,
                    {
                        merchant: (t.merchant as string | null) ?? null,
                        amount: Number(t.amount),
                        category: (t.category as string | null) ?? null,
                    },
                ]),
            );
        }

        setFlags(
            rows.map((row) => {
                const t = row.transaction_id ? txnMap[row.transaction_id] : undefined;
                const amount = t ? Math.abs(Number(t.amount ?? 0)) : 0;
                const sev =
                    row.severity === 'critical' || row.severity === 'warn' || row.severity === 'caution'
                        ? row.severity
                        : 'warn';
                return {
                    id: row.id,
                    transaction_id: row.transaction_id,
                    merchant: t?.merchant ?? '',
                    amount,
                    category: t?.category ?? 'Other',
                    reason: row.reason,
                    severity: sev,
                    created_at: row.created_at,
                };
            }),
        );
    }, [user]);

    useEffect(() => { void fetchFlags(); }, [fetchFlags]);
    useFocusEffect(useCallback(() => { void fetchFlags(); }, [fetchFlags]));

    const dismissFlag = useCallback(async (flagId: string, transactionId: string | null, e?: { stopPropagation?: () => void }) => {
        e?.stopPropagation?.();
        if (!user) return;
        const dismissedAt = new Date().toISOString();
        const { error: flagErr } = await supabase
            .from('solon_flags')
            .update({ status: 'dismissed', dismissed_at: dismissedAt })
            .eq('id', flagId)
            .eq('user_id', user.id);

        if (flagErr) {
            console.warn('[solon-write-failed] solon_flags dismiss', flagErr.message);
            return;
        }

        if (transactionId) {
            const { error: txErr } = await supabase
                .from('transactions')
                .update({ solon_status: 'dismissed' })
                .eq('id', transactionId)
                .eq('user_id', user.id);
            if (txErr) {
                console.warn('[solon-write-failed] transactions dismiss sync', txErr.message);
            }
        }

        void fetchFlags();
    }, [user, fetchFlags]);

    if (flags.length === 0) return null;

    return (
        <View style={styles.container}>
            <View style={styles.headerRow}>
                <View style={styles.headerLeft}>
                    <Scale size={16} color="#F87171" />
                    <Text style={styles.headerTitle}>Solon flagged</Text>
                </View>
                <Text style={styles.headerCount}>{flags.length}</Text>
            </View>

            <View style={styles.list}>
                {flags.map((flag) => {
                    const sev = SEVERITY_STYLES[flag.severity];
                    return (
                        <Pressable
                            key={flag.id}
                            style={[styles.flagRow, { borderColor: sev.border }]}
                            onPress={() =>
                                onFlagPress({
                                    id: flag.transaction_id ?? flag.id,
                                    merchant: flag.merchant,
                                    amount: flag.amount,
                                    category: flag.category,
                                    solon_reason: flag.reason,
                                    solon_flagged_at: flag.created_at,
                                })}
                            accessibilityRole="button"
                            accessibilityLabel={`Discuss ${currencySymbol}${flag.amount.toFixed(2)} ${flag.merchant || flag.category} with Solon`}
                        >
                            <View style={styles.flagLeft}>
                                <View style={styles.chipRow}>
                                    <Text style={[styles.severityChip, { color: sev.accent, backgroundColor: sev.chipBg }]}>
                                        {flag.severity}
                                    </Text>
                                </View>
                                <Text style={styles.flagMerchant} numberOfLines={1}>
                                    {flag.merchant || flag.category}
                                </Text>
                                <Text style={styles.flagReason} numberOfLines={2}>
                                    {flag.reason}
                                </Text>
                            </View>
                            <View style={styles.flagRight}>
                                <Pressable
                                    hitSlop={12}
                                    onPress={(ev) => dismissFlag(flag.id, flag.transaction_id, ev)}
                                    accessibilityRole="button"
                                    accessibilityLabel="Dismiss Solon flag"
                                    style={styles.dismissHit}
                                >
                                    <X size={18} color="#6B7280" />
                                </Pressable>
                                <Text style={[styles.flagAmount, { color: sev.accent }]}>
                                    {currencySymbol}{flag.amount.toFixed(2)}
                                </Text>
                                <Text style={styles.flagDiscuss}>Discuss ›</Text>
                            </View>
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );
});

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#1A0F12',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#3F3F46',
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
    flagRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#0E0709',
        borderRadius: 10,
        padding: 10,
        borderWidth: 1,
    },
    flagLeft: {
        flex: 1,
        marginRight: 10,
    },
    chipRow: { marginBottom: 4 },
    severityChip: {
        alignSelf: 'flex-start',
        fontSize: 10,
        fontWeight: '800',
        textTransform: 'uppercase',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
        fontFamily: 'Inter_700Bold',
        overflow: 'hidden',
    },
    flagMerchant: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 2,
    },
    flagReason: {
        color: '#9CA3AF',
        fontSize: 12,
        lineHeight: 16,
        fontFamily: 'Inter_400Regular',
    },
    flagRight: {
        alignItems: 'flex-end',
        gap: 2,
    },
    dismissHit: { padding: 4, marginBottom: 2 },
    flagAmount: {
        fontSize: 15,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    flagDiscuss: {
        color: '#9CA3AF',
        fontSize: 11,
        fontFamily: 'Inter_500Medium',
    },
});
