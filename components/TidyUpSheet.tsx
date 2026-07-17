// TidyUpSheet — bulk auto-categorisation sweep.
//
// Opens as a full-screen modal listing merchant clusters that are currently
// uncategorised (NULL or 'Other'). Each row shows a chip picker for the
// category; the suggested category (rule-based heuristic → AI cache fallback)
// is pre-selected. The user can change the pick or tap a "Skip" indicator
// (the chip-row "× Skip" chip) to exclude that cluster. Tapping Save creates
// a rule per selected cluster and recategorises the matching history.
//
// Design tradeoffs:
//   • Auto-derived patterns use the first significant word + wildcard
//     (e.g. "Tesco*"). It's the same shape as the Pin button in ActivityModal
//     so users see a consistent rule format.
//   • Clusters with an existing matching rule are marked "Has rule" and
//     disabled so we don't trigger uq_txn_rules_user_pattern conflicts.
//   • Clusters with < 3 matching transactions are excluded by the hook
//     (filter is enforced server-side in getUncategorizedClusters).

import { CheckCircle2, Loader2, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Modal, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CATEGORY_EMOJIS } from '../constants/Categories';
import {
    CategoryRow,
    MerchantCluster,
    useTransactionRules,
} from '../hooks/useTransactionRules';

const COLORS = {
    bg: '#0F172A',
    surface: '#1E293B',
    border: '#334155',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    purple: '#A78BFA',
};

interface TidyUpSheetProps {
    visible: boolean;
    onClose: () => void;
    /** Optional. Called after a successful batch save so the parent can refetch. */
    onSaved?: (summary: { created: number; recategorised: number }) => void;
}

type Selection = Record<string /* cluster pattern */, string /* category id, '' = skip */>;

export function TidyUpSheet({ visible, onClose, onSaved }: TidyUpSheetProps) {
    const { categories, getUncategorizedClusters, createRulesBatch } = useTransactionRules();
    const [clusters, setClusters] = useState<MerchantCluster[]>([]);
    const [selections, setSelections] = useState<Selection>({});
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);

    // Reload clusters every time the sheet opens so we never show a stale list.
    // closing → opening also resets selections to the fresh suggestions.
    useEffect(() => {
        if (!visible) return;
        let cancelled = false;
        (async () => {
            setLoading(true);
            try {
                const cs = await getUncategorizedClusters();
                if (cancelled) return;
                setClusters(cs);
                const initial: Selection = {};
                for (const c of cs) {
                    // Default: pre-pick the suggested category; skip when there's no
                    // suggestion (the user must consciously pick or skip).
                    initial[c.pattern] = c.hasExistingRule ? '' : (c.suggestedCategoryId ?? '');
                }
                setSelections(initial);
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [visible, getUncategorizedClusters]);

    const sortedCategories = useMemo(() => {
        // Mirror the editor modal order so users get a consistent picker.
        const PRIMARY = ['Food','Transport','Housing','Bills','Shopping','Entertainment','Health','Subscriptions','Savings','Other'];
        const order = new Map(PRIMARY.map((n, i) => [n, i]));
        return [...categories].sort((a, b) => (order.get(a.name) ?? 99) - (order.get(b.name) ?? 99));
    }, [categories]);

    const pickCount = useMemo(
        () => Object.values(selections).filter(v => v && v.length > 0).length,
        [selections],
    );

    const handleSave = async () => {
        const inputs = clusters
            .filter(c => !c.hasExistingRule && selections[c.pattern])
            .map(c => ({
                match_pattern: c.pattern,
                target_category_id: selections[c.pattern]!,
                priority: 10,
                is_active: true,
            }));

        if (inputs.length === 0) {
            Alert.alert('Nothing selected', 'Pick at least one category before saving.');
            return;
        }

        setSaving(true);
        try {
            const result = await createRulesBatch(inputs);
            const lines: string[] = [];
            if (result.created > 0) lines.push(`Created ${result.created} rule${result.created === 1 ? '' : 's'}.`);
            if (result.recategorised > 0) lines.push(`Recategorised ${result.recategorised} past transaction${result.recategorised === 1 ? '' : 's'}.`);
            if (result.skipped > 0) lines.push(`Skipped ${result.skipped} (already existed).`);
            if (result.errors.length > 0) lines.push(`${result.errors.length} error${result.errors.length === 1 ? '' : 's'}.`);

            onSaved?.({ created: result.created, recategorised: result.recategorised });
            Alert.alert('Tidy-Up complete', lines.join('\n') || 'No changes.', [
                { text: 'OK', onPress: onClose },
            ]);
        } finally {
            setSaving(false);
        }
    };

    const renderItem = ({ item }: { item: MerchantCluster }) => {
        const selected = selections[item.pattern] ?? '';
        const isSkipped = selected === '';

        return (
            <View style={[styles.row, item.hasExistingRule && styles.rowDisabled]}>
                <View style={styles.rowHeader}>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.rowPattern}>{item.pattern}</Text>
                        <Text style={styles.rowMeta} numberOfLines={1}>
                            {item.count} transaction{item.count === 1 ? '' : 's'} · e.g. {item.samples.join(', ')}
                        </Text>
                    </View>
                    {item.hasExistingRule ? (
                        <View style={styles.hasRulePill}>
                            <CheckCircle2 size={12} color={COLORS.emerald} />
                            <Text style={styles.hasRuleText}>Has rule</Text>
                        </View>
                    ) : null}
                </View>

                {!item.hasExistingRule && (
                    <View style={styles.chipRow}>
                        {/* Skip chip first so it's always reachable */}
                        <Pressable
                            onPress={() => setSelections(s => ({ ...s, [item.pattern]: '' }))}
                            style={[styles.chip, isSkipped && styles.chipSkipSelected]}
                            accessibilityRole="button"
                            accessibilityLabel={`Skip ${item.pattern}`}
                        >
                            <Text style={[styles.chipText, isSkipped && styles.chipTextSkipSelected]}>× Skip</Text>
                        </Pressable>

                        {sortedCategories.map(c => {
                            const isSelected = selected === c.id;
                            const isSuggested = c.id === item.suggestedCategoryId;
                            const emoji = CATEGORY_EMOJIS[c.name] ?? '🏷️';
                            return (
                                <Pressable
                                    key={c.id}
                                    onPress={() => setSelections(s => ({ ...s, [item.pattern]: c.id }))}
                                    style={[
                                        styles.chip,
                                        isSelected && styles.chipSelected,
                                        !isSelected && isSuggested && styles.chipSuggested,
                                    ]}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Set ${item.pattern} to ${c.name}`}
                                >
                                    <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>
                                        {emoji} {c.name}
                                    </Text>
                                </Pressable>
                            );
                        })}
                    </View>
                )}
            </View>
        );
    };

    return (
        <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
            <SafeAreaView style={styles.container} edges={['top']}>
                <View style={styles.header}>
                    <Pressable onPress={onClose} hitSlop={10} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Close Tidy-Up sheet">
                        <X size={22} color={COLORS.text} />
                    </Pressable>
                    <Text style={styles.headerTitle}>Tidy-Up</Text>
                    <View style={styles.iconBtn} />
                </View>

                <FlatList
                    data={clusters}
                    keyExtractor={c => c.pattern}
                    renderItem={renderItem}
                    contentContainerStyle={styles.list}
                    ListHeaderComponent={
                        <View style={styles.intro}>
                            <Text style={styles.introBody}>
                                Pick a category for each merchant. We'll create a rule + recategorise past matching transactions. Suggestions are highlighted.
                            </Text>
                        </View>
                    }
                    ListEmptyComponent={
                        loading ? (
                            <View style={styles.empty}>
                                <Loader2 size={20} color={COLORS.textMuted} />
                                <Text style={styles.emptyTitle}>Loading…</Text>
                            </View>
                        ) : (
                            <View style={styles.empty}>
                                <CheckCircle2 size={32} color={COLORS.emerald} />
                                <Text style={styles.emptyTitle}>Nothing to tidy</Text>
                                <Text style={styles.emptyBody}>Every frequent merchant has a category. New transactions will keep getting categorised automatically.</Text>
                            </View>
                        )
                    }
                />

                {clusters.length > 0 && (
                    <Pressable
                        onPress={handleSave}
                        disabled={saving || pickCount === 0}
                        style={[styles.saveBtn, (saving || pickCount === 0) && { opacity: 0.5 }]}
                        accessibilityRole="button"
                        accessibilityLabel="Save selected rules"
                    >
                        <Text style={styles.saveBtnText}>
                            {saving ? 'Saving…' : `Save ${pickCount} rule${pickCount === 1 ? '' : 's'}`}
                        </Text>
                    </Pressable>
                )}
            </SafeAreaView>
        </Modal>
    );
}

// Useful for the discovery banner — caller can fetch the count without
// mounting the full sheet so the entry-point UI knows when to show itself.
export async function countUncategorizedClusters(
    fetcher: () => Promise<MerchantCluster[]>,
): Promise<number> {
    const cs = await fetcher();
    return cs.filter(c => !c.hasExistingRule).length;
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.bg },
    header: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingVertical: 12,
        borderBottomWidth: 1, borderBottomColor: COLORS.border,
    },
    iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: COLORS.text, fontSize: 17, fontWeight: '600' },
    list: { padding: 16, paddingBottom: 100 },
    intro: { marginBottom: 12 },
    introBody: { color: COLORS.textMuted, fontSize: 13, lineHeight: 18 },
    empty: { alignItems: 'center', paddingVertical: 60, gap: 8 },
    emptyTitle: { color: COLORS.text, fontSize: 16, fontWeight: '600', marginTop: 8 },
    emptyBody: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center', paddingHorizontal: 24 },
    row: {
        backgroundColor: COLORS.surface, borderRadius: 12, padding: 14,
        marginBottom: 10, borderWidth: 1, borderColor: COLORS.border,
    },
    rowDisabled: { opacity: 0.55 },
    rowHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    rowPattern: { color: COLORS.text, fontSize: 15, fontWeight: '600', marginBottom: 4 },
    rowMeta: { color: COLORS.textMuted, fontSize: 12 },
    hasRulePill: {
        flexDirection: 'row', alignItems: 'center', gap: 4,
        paddingHorizontal: 8, paddingVertical: 4,
        borderRadius: 10, backgroundColor: 'rgba(16, 185, 129, 0.15)',
    },
    hasRuleText: { color: COLORS.emerald, fontSize: 11, fontWeight: '600' },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: {
        paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999,
        borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg,
    },
    chipSelected: { borderColor: COLORS.emerald, backgroundColor: 'rgba(16, 185, 129, 0.18)' },
    chipSuggested: { borderColor: COLORS.purple, borderStyle: 'dashed' },
    chipSkipSelected: { borderColor: COLORS.textMuted, backgroundColor: 'rgba(156, 163, 175, 0.15)' },
    chipText: { color: COLORS.textMuted, fontSize: 12 },
    chipTextSelected: { color: COLORS.emerald, fontWeight: '600' },
    chipTextSkipSelected: { color: COLORS.text, fontWeight: '600' },
    saveBtn: {
        margin: 16, padding: 16, borderRadius: 12,
        backgroundColor: COLORS.emerald, alignItems: 'center', justifyContent: 'center',
    },
    saveBtnText: { color: '#0F172A', fontSize: 16, fontWeight: '700' },
});
