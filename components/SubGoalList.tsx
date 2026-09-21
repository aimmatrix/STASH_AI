import { Crown, Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useProStatus } from '../context/ProStatusContext';
import type { SubGoal } from '../hooks/useSubGoals';
import { canCreateSubGoal } from '../lib/subscription';

/**
 * Presentational. This used to call `useSubGoals(parentGoalId)` itself, which
 * meant the goal detail screen — which calls the hook already and renders this
 * component in its own JSX, zero levels of prop drilling away — held two
 * instances for one goal. Instances collide on the hook's realtime topic and
 * kill it outright (see hooks/useSubGoals.ts), and each one paid its own
 * `get_sub_goal_progress` round trip. The screen owns the data; this renders it.
 */
interface SubGoalListProps {
    subGoals: SubGoal[];
    loading: boolean;
    currencySymbol?: string;
    onAddPress?: () => void;
}

export function SubGoalList({ subGoals, loading, currencySymbol = '£', onAddPress }: SubGoalListProps) {
    const { openPaywall } = useProStatus();
    const [canCreate, setCanCreate] = useState(false);

    useEffect(() => {
        let alive = true;
        canCreateSubGoal().then((ok) => {
            if (alive) setCanCreate(ok);
        });
        return () => {
            alive = false;
        };
    }, []);

    if (loading && subGoals.length === 0) {
        return (
            <View style={styles.empty}>
                <ActivityIndicator color="#9CA3AF" />
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <Text style={styles.heading}>Sub-goals</Text>

            {subGoals.length === 0 ? (
                <Text style={styles.helper}>No sub-goals yet.</Text>
            ) : (
                subGoals.map((sg) => {
                    const target = sg.target_amount;
                    const pct =
                        target && target > 0
                            ? Math.max(0, Math.min(1, sg.current_amount / target))
                            : null;
                    return (
                        <View key={sg.sub_goal_id} style={styles.row}>
                            <View style={styles.rowHead}>
                                <Text style={styles.rowName} numberOfLines={1}>{sg.name}</Text>
                                <Text style={styles.rowAmt}>
                                    {currencySymbol}{Number(sg.current_amount).toLocaleString('en-GB', { maximumFractionDigits: 2 })}
                                    {target != null ? ` / ${currencySymbol}${Number(target).toLocaleString('en-GB', { maximumFractionDigits: 2 })}` : ''}
                                </Text>
                            </View>
                            {pct != null ? (
                                <View style={styles.barTrack}>
                                    <View style={[styles.barFill, { width: `${pct * 100}%` }]} />
                                </View>
                            ) : null}
                        </View>
                    );
                })
            )}

            {canCreate && onAddPress ? (
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add a sub-goal"
                    onPress={onAddPress}
                    style={styles.addBtn}
                >
                    <Plus size={16} color="#10B981" />
                    <Text style={styles.addBtnText}>Add sub-goal</Text>
                </Pressable>
            ) : (
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add a sub-goal — Pro feature, locked"
                    onPress={() => openPaywall('subGoals')}
                    style={[styles.addBtn, styles.addBtnLocked]}
                >
                    <Crown size={16} color="#FBBF24" />
                    <Text style={styles.addBtnText}>Add sub-goal</Text>
                    <Text style={styles.proLabel}>Pro</Text>
                </Pressable>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { marginTop: 16, paddingHorizontal: 16 },
    heading: { color: '#F9FAFB', fontSize: 15, fontWeight: '600', marginBottom: 8 },
    helper: { color: '#9CA3AF', fontSize: 13, marginBottom: 12 },
    empty: { paddingVertical: 16, alignItems: 'center' },
    row: { backgroundColor: '#1F2937', borderRadius: 12, padding: 12, marginBottom: 8 },
    rowHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
    rowName: { color: '#F9FAFB', fontSize: 14, fontWeight: '500', flex: 1, marginRight: 8 },
    rowAmt: { color: '#D1D5DB', fontSize: 13 },
    barTrack: { height: 6, backgroundColor: '#111827', borderRadius: 3, overflow: 'hidden' },
    barFill: { height: 6, backgroundColor: '#10B981' },
    addBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#10B981',
        borderStyle: 'dashed',
        marginTop: 4,
    },
    addBtnText: { color: '#10B981', fontSize: 14, fontWeight: '600' },
    addBtnLocked: { borderColor: '#FBBF24', opacity: 0.6 },
    proLabel: { color: '#FBBF24', fontSize: 12, fontWeight: '700' },
});
