// components/goalCoach/GoalActivityList.tsx
//
// One "Activity" list for a personal goal: what used to be the Activity list and
// the Saved entries list. Every recorded saving and every withdrawal is a row;
// a saving that still has money in the goal keeps its per-row Undo, and a
// partly withdrawn one says how much is left. Rows come from
// lib/goalDetailModel.mergeGoalActivity.

import { History } from 'lucide-react-native';
import { Alert, StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import type { ActivityRow } from '../../lib/goalDetailModel';

export interface GoalActivityListProps {
    rows: ActivityRow[];
    /** Money in the goal's currency. */
    fmt: (n: number) => string;
    timeAgo: (iso: string) => string;
    /** Undo one saving (after the person confirms). */
    onUndo: (contributionId: string) => void;
}

export function GoalActivityList({ rows, fmt, timeAgo, onUndo }: GoalActivityListProps) {
    const t = translateUiString;

    const confirmUndo = (row: ActivityRow) => {
        if (!row.contributionId) return;
        const id = row.contributionId;
        Alert.alert(
            t('Undo this save?'),
            fillTokens(t('Refund {amount} to your spending balance?'), { '{amount}': fmt(row.remaining) }),
            [
                { text: t('Cancel'), style: 'cancel' },
                { text: t('Undo'), style: 'destructive', onPress: () => onUndo(id) },
            ],
        );
    };

    return (
        <View style={styles.section}>
            <View style={styles.titleRow}>
                <History color="#10B981" size={16} />
                <Text style={styles.title}>Activity</Text>
            </View>

            {rows.length === 0 ? (
                <View style={styles.empty}>
                    <Text style={styles.emptyText}>{t('Nothing recorded yet. Tap Record savings to start.')}</Text>
                </View>
            ) : (
                <View style={styles.list}>
                    {rows.map((row) => {
                        const isWithdrawal = row.kind === 'withdrawal';
                        return (
                            <View key={row.key} style={styles.row} testID={`activity-${row.key}`}>
                                <View style={styles.details}>
                                    <View style={styles.topRow}>
                                        <Text style={styles.name}>{isWithdrawal ? t('Withdrawn') : t('Recorded')}</Text>
                                        <Text style={[styles.amount, isWithdrawal && styles.amountNegative]}>
                                            {isWithdrawal ? '−' : '+'}{fmt(row.amount)}
                                        </Text>
                                        {row.canUndo ? (
                                            <Pressable
                                                onPress={() => confirmUndo(row)}
                                                style={styles.undoBtn}
                                                hitSlop={8}
                                                accessibilityRole="button"
                                                accessibilityLabel={`${t('Undo this save of')} ${fmt(row.amount)}`}
                                            >
                                                <Text style={styles.undoText}>{t('Undo')}</Text>
                                            </Pressable>
                                        ) : null}
                                    </View>
                                    {row.partlyWithdrawn ? (
                                        <Text style={styles.partial}>
                                            {fillTokens(t('{amount} left'), { '{amount}': fmt(row.remaining) })}
                                        </Text>
                                    ) : null}
                                    <Text style={styles.time}>{timeAgo(row.created_at)}</Text>
                                </View>
                            </View>
                        );
                    })}
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    section: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#374151',
        marginTop: 16,
    },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
    title: { fontSize: 16, color: '#FFFFFF', fontFamily: 'Inter_700Bold' },
    empty: { paddingVertical: 12 },
    emptyText: { fontSize: 14, color: '#9CA3AF', fontFamily: 'Inter_400Regular', lineHeight: 20 },
    list: { gap: 0 },
    row: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#374151' },
    details: { gap: 2 },
    topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    name: { flex: 1, fontSize: 15, color: '#FFFFFF', fontFamily: 'Inter_500Medium' },
    amount: { fontSize: 15, color: '#10B981', fontFamily: 'Inter_600SemiBold' },
    amountNegative: { color: '#F87171' },
    partial: { fontSize: 12, color: '#F59E0B', fontFamily: 'Inter_500Medium' },
    time: { fontSize: 12, color: '#9CA3AF', fontFamily: 'Inter_400Regular' },
    undoBtn: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: '#10B981' },
    undoText: { fontSize: 12, color: '#10B981', fontFamily: 'Inter_600SemiBold' },
});
