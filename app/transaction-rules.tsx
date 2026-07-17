// app/transaction-rules.tsx
//
// Categorisation Rules — user-managed auto-categorisation. Each rule is a
// merchant-string pattern (with * wildcards) that resolves to a category.
// The server-side trigger `apply_transaction_rules` evaluates them at INSERT
// time, so a freshly-created rule starts working on the NEXT transaction.
// "Apply to past transactions" runs a client-side UPDATE that covers history.

import { Stack } from 'expo-router';
import { HOME_ROUTE, safeGoBack } from '../lib/navigation';
import { ArrowLeft, Plus, Sparkles, Trash2, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { TidyUpSheet } from '../components/TidyUpSheet';
import { Alert, FlatList, KeyboardAvoidingView, Modal, Platform, RefreshControl, StyleSheet, Switch, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { TextInput } from '../components/TextInput';
import { Text } from '../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CATEGORY_EMOJIS } from '../constants/Categories';
import {
    CategoryRow,
    PotChoice,
    TransactionRule,
    useTransactionRules,
} from '../hooks/useTransactionRules';

const COLORS = {
    bg: '#0F172A',
    surface: '#1E293B',
    border: '#334155',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    rose: '#EF4444',
};

interface RuleFormState {
    id?: string;
    pattern: string;
    categoryId: string | null;
    potId: string | null;       // null = no pot tag
    priority: string;
    isActive: boolean;
    applyToHistory: boolean;
}

const EMPTY_FORM: RuleFormState = {
    pattern: '',
    categoryId: null,
    potId: null,
    priority: '10',
    isActive: true,
    applyToHistory: false,
};

export default function TransactionRulesScreen() {
    const {
        rules,
        categories,
        pots,
        loading,
        refreshing,
        error,
        refetch,
        createRule,
        updateRule,
        deleteRule,
        applyRuleToHistory,
    } = useTransactionRules();

    const [editorOpen, setEditorOpen] = useState(false);
    const [tidyOpen, setTidyOpen] = useState(false);
    const [form, setForm] = useState<RuleFormState>(EMPTY_FORM);
    const [submitting, setSubmitting] = useState(false);

    const openCreate = () => {
        setForm({ ...EMPTY_FORM, categoryId: categories[0]?.id ?? null });
        setEditorOpen(true);
    };

    const openEdit = (r: TransactionRule) => {
        setForm({
            id: r.id,
            pattern: r.match_pattern,
            categoryId: r.target_category_id,
            potId: r.target_pot_id ?? null,
            priority: String(r.priority),
            isActive: r.is_active,
            applyToHistory: false,
        });
        setEditorOpen(true);
    };

    const close = () => {
        setEditorOpen(false);
        setForm(EMPTY_FORM);
    };

    const handleSave = async () => {
        const trimmedPattern = form.pattern.trim();
        if (!trimmedPattern) {
            Alert.alert('Pattern required', 'Enter a merchant pattern (e.g. "Starbucks *").');
            return;
        }
        if (!form.categoryId) {
            Alert.alert('Category required', 'Pick a category for this rule.');
            return;
        }
        const priorityNum = Number.parseInt(form.priority, 10);
        if (Number.isNaN(priorityNum) || priorityNum < 0) {
            Alert.alert('Invalid priority', 'Priority must be a non-negative number.');
            return;
        }

        setSubmitting(true);
        try {
            let saved: TransactionRule | null = null;
            if (form.id) {
                const ok = await updateRule(form.id, {
                    match_pattern: trimmedPattern,
                    target_category_id: form.categoryId,
                    target_pot_id: form.potId,
                    priority: priorityNum,
                    is_active: form.isActive,
                });
                if (!ok) return;
                // Re-fetch happens inside updateRule; pull the latest row here for the
                // optional apply-to-history step.
                saved = rules.find(r => r.id === form.id) ?? null;
            } else {
                saved = await createRule({
                    match_pattern: trimmedPattern,
                    target_category_id: form.categoryId,
                    target_pot_id: form.potId,
                    priority: priorityNum,
                    is_active: form.isActive,
                });
            }

            if (saved && form.applyToHistory) {
                // categories haven't necessarily resolved on `saved`; look the name up
                // from the local categories array so applyRuleToHistory can write it.
                const catName = categories.find(c => c.id === form.categoryId)?.name ?? null;
                const ruleForApply: TransactionRule = {
                    ...saved,
                    category_name: catName ?? saved.category_name ?? undefined,
                };
                const updated = await applyRuleToHistory(ruleForApply);
                Alert.alert(
                    'Rule saved',
                    updated > 0
                        ? `Updated ${updated} matching transaction${updated === 1 ? '' : 's'}.`
                        : 'No past transactions matched this pattern.',
                );
            }

            close();
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = (r: TransactionRule) => {
        Alert.alert(
            'Delete rule?',
            `Stop auto-categorising "${r.match_pattern}" as ${r.category_name ?? 'this category'}?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        await deleteRule(r.id);
                    },
                },
            ],
        );
    };

    const renderItem = ({ item }: { item: TransactionRule }) => {
        const emoji = item.category_name ? CATEGORY_EMOJIS[item.category_name] ?? '🏷️' : '🏷️';
        return (
            <Pressable
                onPress={() => openEdit(item)}
                style={[styles.rule, !item.is_active && styles.ruleInactive]}
                accessibilityRole="button"
                accessibilityLabel={`Edit rule ${item.match_pattern}`}
            >
                <View style={styles.ruleHeader}>
                    <Text style={styles.rulePattern} numberOfLines={1}>
                        {item.match_pattern}
                    </Text>
                    <Text style={styles.rulePriority}>Priority {item.priority}</Text>
                </View>
                <View style={styles.ruleFooter}>
                    <Text style={styles.ruleCategory} numberOfLines={1}>
                        {emoji} {item.category_name ?? 'Unknown'}
                        {item.pot_name ? <Text style={styles.rulePotTag}>{`  →  🏦 ${item.pot_name}`}</Text> : null}
                    </Text>
                    {!item.is_active && <Text style={styles.ruleOff}>Paused</Text>}
                    <Pressable
                        onPress={() => handleDelete(item)}
                        hitSlop={10}
                        style={styles.ruleDeleteBtn}
                        accessibilityRole="button"
                        accessibilityLabel={`Delete rule ${item.match_pattern}`}
                    >
                        <Trash2 size={16} color={COLORS.rose} />
                    </Pressable>
                </View>
            </Pressable>
        );
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable onPress={() => safeGoBack(HOME_ROUTE)} hitSlop={10} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Go back">
                    <ArrowLeft size={22} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Categorisation Rules</Text>
                <View style={styles.backBtn} />
            </View>

            <FlatList
                data={rules}
                keyExtractor={r => r.id}
                renderItem={renderItem}
                contentContainerStyle={styles.list}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refetch} tintColor={COLORS.emerald} />}
                ListHeaderComponent={
                    <View style={styles.intro}>
                        <Text style={styles.introBody}>
                            Auto-categorise new transactions by merchant name. Use <Text style={styles.code}>*</Text> as a wildcard — e.g. <Text style={styles.code}>Starbucks *</Text>, <Text style={styles.code}>TFL*</Text>. Highest-priority match wins; ties go to the oldest rule.
                        </Text>
                        {error ? <Text style={styles.error}>{error}</Text> : null}
                        <Pressable
                            onPress={() => setTidyOpen(true)}
                            style={styles.tidyCta}
                            accessibilityRole="button"
                            accessibilityLabel="Open Tidy-Up sweep"
                        >
                            <Sparkles size={18} color={COLORS.emerald} />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.tidyCtaTitle}>Tidy-Up uncategorised merchants</Text>
                                <Text style={styles.tidyCtaBody}>Sweep through every merchant without a category in one sheet.</Text>
                            </View>
                        </Pressable>
                    </View>
                }
                ListEmptyComponent={
                    !loading ? (
                        <View style={styles.empty}>
                            <Text style={styles.emptyTitle}>No rules yet</Text>
                            <Text style={styles.emptyBody}>Tap the + button to add your first auto-categorisation rule.</Text>
                        </View>
                    ) : null
                }
            />

            <Pressable
                onPress={openCreate}
                style={styles.fab}
                accessibilityRole="button"
                accessibilityLabel="Add new rule"
            >
                <Plus size={24} color="#0F172A" />
            </Pressable>

            <RuleEditorModal
                visible={editorOpen}
                form={form}
                categories={categories}
                pots={pots}
                submitting={submitting}
                onChange={setForm}
                onClose={close}
                onSave={handleSave}
            />

            <TidyUpSheet
                visible={tidyOpen}
                onClose={() => setTidyOpen(false)}
                onSaved={() => { void refetch(); }}
            />
        </SafeAreaView>
    );
}

// ─── Editor modal ────────────────────────────────────────────────────────────

interface RuleEditorModalProps {
    visible: boolean;
    form: RuleFormState;
    categories: CategoryRow[];
    pots: PotChoice[];
    submitting: boolean;
    onChange: (f: RuleFormState) => void;
    onClose: () => void;
    onSave: () => void;
}

function RuleEditorModal({ visible, form, categories, pots, submitting, onChange, onClose, onSave }: RuleEditorModalProps) {
    const isEdit = !!form.id;
    const sortedCategories = useMemo(() => {
        // Surface the canonical 10 spending categories first, then everything else
        // (notably "Income") at the end so the new-user picker doesn't lead with it.
        const PRIMARY = ['Food','Transport','Housing','Bills','Shopping','Entertainment','Health','Subscriptions','Savings','Other'];
        const order = new Map(PRIMARY.map((n, i) => [n, i]));
        return [...categories].sort((a, b) => (order.get(a.name) ?? 99) - (order.get(b.name) ?? 99));
    }, [categories]);

    return (
        <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
            <SafeAreaView style={styles.container} edges={['top']}>
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    style={styles.keyboardView}
                >
                <View style={styles.header}>
                    <Pressable onPress={onClose} hitSlop={10} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Close editor">
                        <X size={22} color={COLORS.text} />
                    </Pressable>
                    <Text style={styles.headerTitle}>{isEdit ? 'Edit rule' : 'New rule'}</Text>
                    <View style={styles.backBtn} />
                </View>

                <View style={styles.formBody}>
                    <Text style={styles.label}>Merchant pattern</Text>
                    <TextInput
                        style={styles.input}
                        value={form.pattern}
                        onChangeText={pattern => onChange({ ...form, pattern })}
                        placeholder="Starbucks * or TFL*"
                        placeholderTextColor={COLORS.textMuted}
                        autoCapitalize="none"
                        autoCorrect={false}
                    />

                    <Text style={[styles.label, styles.labelMt]}>Category</Text>
                    <View style={styles.chipRow}>
                        {sortedCategories.map(c => {
                            const selected = c.id === form.categoryId;
                            const emoji = CATEGORY_EMOJIS[c.name] ?? '🏷️';
                            return (
                                <Pressable
                                    key={c.id}
                                    onPress={() => onChange({ ...form, categoryId: c.id })}
                                    style={[styles.chip, selected && styles.chipSelected]}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Set category ${c.name}`}
                                >
                                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                                        {emoji} {c.name}
                                    </Text>
                                </Pressable>
                            );
                        })}
                    </View>

                    {pots.length > 0 && (
                        <>
                            <Text style={[styles.label, styles.labelMt]}>Earmark to pot (optional)</Text>
                            <Text style={styles.helper}>Matching transactions get auto-tagged to this pot. Handy for sinking funds (e.g. "Spotify*" → "Subscriptions").</Text>
                            <View style={[styles.chipRow, { marginTop: 8 }]}>
                                <Pressable
                                    onPress={() => onChange({ ...form, potId: null })}
                                    style={[styles.chip, form.potId === null && styles.chipSelected]}
                                    accessibilityRole="button"
                                    accessibilityLabel="No pot"
                                >
                                    <Text style={[styles.chipText, form.potId === null && styles.chipTextSelected]}>
                                        × No pot
                                    </Text>
                                </Pressable>
                                {pots.map(p => {
                                    const selected = p.id === form.potId;
                                    return (
                                        <Pressable
                                            key={p.id}
                                            onPress={() => onChange({ ...form, potId: p.id })}
                                            style={[styles.chip, selected && styles.chipSelected]}
                                            accessibilityRole="button"
                                            accessibilityLabel={`Earmark to pot ${p.name}`}
                                        >
                                            <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                                                🏦 {p.name}
                                            </Text>
                                        </Pressable>
                                    );
                                })}
                            </View>
                        </>
                    )}

                    <Text style={[styles.label, styles.labelMt]}>Priority</Text>
                    <TextInput
                        style={styles.input}
                        value={form.priority}
                        onChangeText={priority => onChange({ ...form, priority })}
                        placeholder="10"
                        placeholderTextColor={COLORS.textMuted}
                        keyboardType="number-pad"
                    />
                    <Text style={styles.helper}>Higher wins when multiple rules match. Default 10.</Text>

                    <View style={[styles.toggleRow, styles.labelMt]}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.label}>Active</Text>
                            <Text style={styles.helper}>Paused rules don't apply to new transactions.</Text>
                        </View>
                        <Switch
                            value={form.isActive}
                            onValueChange={isActive => onChange({ ...form, isActive })}
                            trackColor={{ false: COLORS.border, true: COLORS.emerald }}
                        />
                    </View>

                    <View style={[styles.toggleRow, styles.labelMt]}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.label}>Apply to past transactions</Text>
                            <Text style={styles.helper}>Recategorise existing matching rows when saving.</Text>
                        </View>
                        <Switch
                            value={form.applyToHistory}
                            onValueChange={applyToHistory => onChange({ ...form, applyToHistory })}
                            trackColor={{ false: COLORS.border, true: COLORS.emerald }}
                        />
                    </View>
                </View>

                <Pressable
                    onPress={onSave}
                    disabled={submitting}
                    style={[styles.saveBtn, submitting && { opacity: 0.6 }]}
                    accessibilityRole="button"
                    accessibilityLabel="Save rule"
                >
                    <Text style={styles.saveBtnText}>{submitting ? 'Saving…' : (isEdit ? 'Save changes' : 'Create rule')}</Text>
                </Pressable>
                </KeyboardAvoidingView>
            </SafeAreaView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.bg },
    header: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingVertical: 12,
        borderBottomWidth: 1, borderBottomColor: COLORS.border,
    },
    backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: COLORS.text, fontSize: 17, fontWeight: '600' },
    list: { padding: 16, paddingBottom: 100 },
    intro: { marginBottom: 16 },
    introBody: { color: COLORS.textMuted, fontSize: 13, lineHeight: 18 },
    tidyCta: {
        flexDirection: 'row', alignItems: 'center', gap: 12,
        marginTop: 12, padding: 12, borderRadius: 10,
        backgroundColor: 'rgba(16, 185, 129, 0.10)',
        borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.35)',
    },
    tidyCtaTitle: { color: COLORS.text, fontSize: 14, fontWeight: '600', marginBottom: 2 },
    tidyCtaBody: { color: COLORS.textMuted, fontSize: 12, lineHeight: 16 },
    code: { color: COLORS.emerald, fontFamily: 'Menlo' },
    error: { color: COLORS.rose, fontSize: 13, marginTop: 8 },
    empty: { alignItems: 'center', paddingVertical: 60 },
    emptyTitle: { color: COLORS.text, fontSize: 16, fontWeight: '600', marginBottom: 6 },
    emptyBody: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center', paddingHorizontal: 24 },
    rule: {
        backgroundColor: COLORS.surface, borderRadius: 12, padding: 14,
        marginBottom: 10, borderWidth: 1, borderColor: COLORS.border,
    },
    ruleInactive: { opacity: 0.55 },
    ruleHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
    rulePattern: { color: COLORS.text, fontSize: 15, fontWeight: '600', flex: 1, marginRight: 12 },
    rulePriority: { color: COLORS.textMuted, fontSize: 11 },
    ruleFooter: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    ruleCategory: { color: COLORS.text, fontSize: 13, flex: 1 },
    rulePotTag: { color: COLORS.textMuted, fontSize: 12 },
    ruleOff: { color: COLORS.textMuted, fontSize: 11, fontStyle: 'italic' },
    ruleDeleteBtn: { padding: 4 },
    fab: {
        position: 'absolute', right: 20, bottom: 32,
        width: 56, height: 56, borderRadius: 28,
        backgroundColor: COLORS.emerald,
        alignItems: 'center', justifyContent: 'center',
        shadowColor: '#000', shadowOpacity: 0.3, shadowOffset: { width: 0, height: 4 }, shadowRadius: 8,
        elevation: 6,
    },
    keyboardView: { flex: 1 },
    formBody: { paddingHorizontal: 16, paddingTop: 16, flex: 1 },
    label: { color: COLORS.text, fontSize: 14, fontWeight: '600', marginBottom: 6 },
    labelMt: { marginTop: 18 },
    input: {
        backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border,
        borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12,
        color: COLORS.text, fontSize: 15,
    },
    helper: { color: COLORS.textMuted, fontSize: 12, marginTop: 4 },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
        paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999,
        borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface,
    },
    chipSelected: { borderColor: COLORS.emerald, backgroundColor: '#10B98122' },
    chipText: { color: COLORS.textMuted, fontSize: 13 },
    chipTextSelected: { color: COLORS.emerald, fontWeight: '600' },
    toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    saveBtn: {
        margin: 16, padding: 16, borderRadius: 12,
        backgroundColor: COLORS.emerald, alignItems: 'center', justifyContent: 'center',
    },
    saveBtnText: { color: '#0F172A', fontSize: 16, fontWeight: '700' },
});
