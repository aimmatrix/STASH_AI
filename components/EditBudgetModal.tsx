import { Sparkles, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { CATEGORIES } from '../constants/Categories';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { auditSpending, buildBudgetFromAudit, budgetToCategoryLimits, type AuditTransaction } from '../lib/spendingAudit';
import { canonicalizeBudgetCategory, isCanonicalBudgetCategory } from '../lib/budgetCategories';
import { weeklyFromMonthly } from '../lib/budgetPeriod';
import { KeyboardDoneBar } from './KeyboardDoneBar';
import { parseMoneyInput } from '../lib/parseMoneyInput';

interface EditBudgetModalProps {
    visible: boolean;
    onClose: () => void;
    monthlyBudget: number; // Current total for fallback
    currencySymbol: string;
    currencyCode: string;
    onUpdateBudget: (newBudget: number) => Promise<boolean>;
}

// Categories imported from constants/Categories.ts

export function EditBudgetModal({ visible, onClose, monthlyBudget, currencySymbol, currencyCode, onUpdateBudget }: EditBudgetModalProps) {
    const { user } = useAuth();
    const [categoryLimits, setCategoryLimits] = useState<Record<string, number>>({});
    // Legacy freeform rows (pre-canonicalizer AI budgets, e.g. "Rent/Mortgage")
    // found on load. Their values are folded into the canonical inputs above;
    // saving deletes the freeform rows so the account self-heals.
    const [legacyCategoryNames, setLegacyCategoryNames] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [building, setBuilding] = useState(false);
    const [monthlyIncome, setMonthlyIncome] = useState(0);
    const [auditNote, setAuditNote] = useState<string | null>(null);
    const [focusedCategory, setFocusedCategory] = useState<string | null>(null);
    const [keyboardVisible, setKeyboardVisible] = useState(false);

    // Initialize or Fetch Data
    useEffect(() => {
        if (visible) {
            loadCategoryBudgets();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    // Keyboard Listeners
    useEffect(() => {
        const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
        const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

        const showSubscription = Keyboard.addListener(showEvent, () => {
            setKeyboardVisible(true);
        });
        const hideSubscription = Keyboard.addListener(hideEvent, () => {
            setKeyboardVisible(false);
        });

        return () => {
            showSubscription.remove();
            hideSubscription.remove();
        };
    }, []);

    const loadCategoryBudgets = async () => {
        setLoading(true);
        setAuditNote(null);
        if (!user) {
            setLoading(false);
            return;
        }

        try {
            const [{ data, error }, { data: profile }] = await Promise.all([
                supabase
                    .from('category_budgets')
                    .select('category_name, monthly_limit')
                    .eq('user_id', user.id),
                supabase
                    .from('profiles')
                    .select('monthly_income')
                    .eq('id', user.id)
                    .maybeSingle(),
            ]);

            setMonthlyIncome(Math.max(0, Number(profile?.monthly_income) || 0));

            const limits: Record<string, number> = {};

            // Initialize with 0
            CATEGORIES.forEach(c => limits[c.name] = 0);

            // Fold every row onto its canonical category. Legacy freeform rows
            // (old AI budgets like "Dining Out & Takeaways") would otherwise be
            // invisible here — not rendered, yet silently re-saved and counted
            // in the total. Folding makes them visible/editable; they're pruned
            // on save.
            const legacy: string[] = [];
            if (data && !error && data.length > 0) {
                data.forEach((item: any) => {
                    const canon = canonicalizeBudgetCategory(item.category_name);
                    limits[canon] = (limits[canon] || 0) + (Number(item.monthly_limit) || 0);
                    if (!isCanonicalBudgetCategory(item.category_name)) legacy.push(item.category_name);
                });
            }

            setLegacyCategoryNames(legacy);
            setCategoryLimits(limits);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    // ── Build a budget from the user's REAL spending ──────────────────────────
    // Pulls the last ~90 days of tracked transactions (manual + imported),
    // audits how they actually spend, and pre-fills category limits with a plan
    // that keeps essentials, trims excess discretionary, and sets a savings floor.
    const handleBuildFromSpending = async () => {
        if (!user || building) return;
        Keyboard.dismiss();
        setBuilding(true);
        setAuditNote(null);
        try {
            const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
            const { data: txns, error } = await supabase
                .from('transactions')
                .select('amount, category, created_at, type, is_one_off')
                .eq('user_id', user.id)
                .gte('created_at', since)
                .limit(2000);

            if (error) throw error;

            const audit = auditSpending((txns ?? []) as AuditTransaction[], {
                monthlyIncome,
                currencySymbol,
            });

            if (!audit.hasData) {
                setAuditNote('No spending history yet. Log or import some transactions, then try again.');
                return;
            }

            const budget = buildBudgetFromAudit(audit, { currencySymbol });
            const limits = budgetToCategoryLimits(budget);

            const next: Record<string, number> = {};
            CATEGORIES.forEach(c => { next[c.name] = Math.round(limits[c.name] ?? 0); });
            setCategoryLimits(next);
            setAuditNote(budget.advice);
        } catch (e) {
            console.error('[EditBudget] build from spending failed', e);
            setAuditNote('Could not analyse your spending right now. Please try again.');
        } finally {
            setBuilding(false);
        }
    };

    const handleLimitChange = (category: string, text: string) => {
        // Allow a comma so EU-locale decimal keys aren't dropped; parseMoneyInput
        // resolves "12,50" -> 12.5 (not 1250). See parseMoneyInput.
        const cleanText = text.replace(/[^0-9.,]/g, '');
        const value = parseMoneyInput(cleanText);
        setCategoryLimits(prev => ({
            ...prev,
            [category]: isNaN(value) ? 0 : value
        }));
    };

    const calculateTotal = () => {
        return Object.values(categoryLimits).reduce((sum, val) => sum + (val || 0), 0);
    };

    const calculateWeekly = (amount: number) => {
        if (!amount) return '0';
        return weeklyFromMonthly(amount).toFixed(0);
    };

    const handleSaveAll = async () => {
        Keyboard.dismiss();
        if (!user) return;
        setSaving(true);

        try {
            // 1. Prune legacy freeform rows BEFORE writing canonical values —
            // their amounts are already folded into categoryLimits, so leaving
            // them behind would double-count on the next load. Delete-first
            // ordering: if the upsert below then fails, retrying the save
            // re-runs both steps (legacy state is only cleared on full success);
            // upsert-first would instead persist doubled values on a re-save.
            if (legacyCategoryNames.length > 0) {
                const { error: legacyError } = await supabase
                    .from('category_budgets')
                    .delete()
                    .eq('user_id', user.id)
                    .in('category_name', legacyCategoryNames);
                if (legacyError) throw legacyError;
            }

            // 2. Upsert Category Budgets
            const updates = Object.entries(categoryLimits).map(([category, amount]) => ({
                user_id: user.id,
                category_name: category,
                monthly_limit: amount
            }));

            const { error: catError } = await supabase
                .from('category_budgets')
                .upsert(updates, { onConflict: 'user_id, category_name' });

            if (catError) throw catError;
            setLegacyCategoryNames([]);

            // 3. Update Total Budget in Profile via props callback.
            // monthly_budget = spendable budget (needs + wants); Savings is a
            // goal, not spendable, and including it would inflate safe-to-spend.
            const spendableBudget = Object.entries(categoryLimits)
                .filter(([category]) => category !== 'Savings')
                .reduce((sum, [, amount]) => sum + (amount || 0), 0);
            const success = await onUpdateBudget(spendableBudget);

            if (success) {
                onClose();
            }
        } catch (error) {
            console.error('Error saving budgets:', error);
            alert('Failed to save budgets. Please try again.');
        } finally {
            setSaving(false);
        }
    };

    const totalBudget = calculateTotal();

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={onClose}
        >
            <View style={styles.container}>
                <View style={styles.header}>
                    <Text style={styles.title}>Edit Monthly Budget</Text>
                    <Pressable onPress={onClose} hitSlop={20}>
                        <X size={24} color="#666" />
                    </Pressable>
                </View>

                {loading ? (
                    <View style={styles.loadingContainer}>
                        <ActivityIndicator size="large" color="#10B981" />
                    </View>
                ) : (
                    <View style={{ flex: 1 }}>
                        <KeyboardAvoidingView
                            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                            style={{ flex: 1 }}
                        >
                            <ScrollView
                                style={styles.scrollView}
                                contentContainerStyle={styles.scrollContent}
                                showsVerticalScrollIndicator={false}
                                keyboardShouldPersistTaps="handled"
                            >
                                <Text style={styles.subtitle}>Set a monthly limit for each category — or build one from how you actually spend.</Text>

                                <Pressable
                                    style={[styles.buildBtn, building && styles.buildBtnDisabled]}
                                    onPress={handleBuildFromSpending}
                                    disabled={building}
                                    accessibilityRole="button"
                                    accessibilityLabel="Build budget from my recent spending"
                                    accessibilityHint="Audits your last 90 days of transactions and fills in realistic category limits with a savings target"
                                >
                                    {building ? (
                                        <ActivityIndicator color="#10B981" />
                                    ) : (
                                        <>
                                            <Sparkles size={18} color="#10B981" />
                                            <Text style={styles.buildBtnText}>Build from my spending</Text>
                                        </>
                                    )}
                                </Pressable>

                                {auditNote ? (
                                    <View style={styles.noteCard} accessible accessibilityLabel={auditNote}>
                                        <Text style={styles.noteText}>{auditNote}</Text>
                                    </View>
                                ) : null}

                                <View style={styles.list}>
                                    {CATEGORIES.map((cat) => (
                                        <View key={cat.name} style={[
                                            styles.row,
                                            focusedCategory === cat.name && styles.rowFocused
                                        ]}>
                                            <View style={styles.categoryInfo}>
                                                <Text style={styles.emoji}>{cat.emoji}</Text>
                                                <View>
                                                    <Text style={styles.categoryName}>{cat.name}</Text>
                                                    <Text style={styles.weeklyText}>
                                                        ~{formatMoney(Number(calculateWeekly(categoryLimits[cat.name] || 0)), currencyCode as CurrencyCode)}/wk
                                                    </Text>
                                                </View>
                                            </View>

                                            <View style={styles.inputWrapper}>
                                                <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                                                <TextInput
                                                    style={styles.input}
                                                    value={categoryLimits[cat.name] > 0 ? categoryLimits[cat.name].toString() : ''}
                                                    onChangeText={(text) => handleLimitChange(cat.name, text)}
                                                    placeholder="0"
                                                    placeholderTextColor="#444"
                                                    keyboardType="decimal-pad"
                                                    returnKeyType="done"
                                                    onSubmitEditing={() => Keyboard.dismiss()}
                                                    onFocus={() => setFocusedCategory(cat.name)}
                                                    onBlur={() => setFocusedCategory(null)}
                                                    inputAccessoryViewID="doneButton"
                                                    accessibilityLabel={`${cat.name} monthly budget limit, in ${currencySymbol}`}
                                                />
                                            </View>
                                        </View>
                                    ))}
                                </View>
                            </ScrollView>

                            <KeyboardDoneBar nativeID="doneButton" />

                            {/* Footer with Total and Save */}
                            {!keyboardVisible && (
                                <View style={styles.footer}>
                                    <View style={styles.totalRow}>
                                        <Text style={styles.totalLabel}>Total Monthly Budget</Text>
                                        <Text style={styles.totalAmount}>{formatMoney(totalBudget, currencyCode as CurrencyCode)}</Text>
                                    </View>
                                    <Pressable
                                        style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
                                        onPress={handleSaveAll}
                                        disabled={saving}
                                    >
                                        {saving ? (
                                            <ActivityIndicator color="#000" />
                                        ) : (
                                            <Text style={styles.saveBtnText}>Save All Budgets</Text>
                                        )}
                                    </Pressable>
                                </View>
                            )}
                        </KeyboardAvoidingView>

                        {/* Android Accessory View - Absolute Positioned */}
                        {Platform.OS === 'android' && keyboardVisible && (
                            <View style={styles.androidAccessory}>
                                <Pressable onPress={() => Keyboard.dismiss()} style={styles.accessoryButton}>
                                    <Text style={styles.accessoryText}>Done</Text>
                                </Pressable>
                            </View>
                        )}
                    </View>
                )}
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#1F2937',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 20,
        paddingBottom: 20,
        borderBottomWidth: 1,
        borderBottomColor: '#1A1A1A',
    },
    title: {
        fontSize: 18,
        fontWeight: '700',
        color: '#fff',
        fontFamily: 'Inter_700Bold',
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        padding: 20,
        paddingBottom: 100, // Add bottom padding for scrolling above accessory
    },
    subtitle: {
        fontSize: 14,
        color: '#888',
        marginBottom: 16,
        fontFamily: 'Inter_400Regular',
    },
    buildBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#10B98115',
        borderWidth: 1,
        borderColor: '#10B98155',
        borderRadius: 12,
        paddingVertical: 14,
        marginBottom: 16,
    },
    buildBtnDisabled: {
        opacity: 0.6,
    },
    buildBtnText: {
        color: '#10B981',
        fontSize: 15,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    noteCard: {
        backgroundColor: '#10B98112',
        borderRadius: 12,
        padding: 14,
        marginBottom: 16,
    },
    noteText: {
        color: '#A7F3D0',
        fontSize: 13,
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
    },
    list: {
        gap: 12,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#1A1A1A',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    rowFocused: {
        borderColor: '#10B981',
        backgroundColor: '#161616',
    },
    categoryInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    emoji: {
        fontSize: 24,
    },
    categoryName: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    weeklyText: {
        color: '#666',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#000',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 8,
        minWidth: 80,
    },
    currencyPrefix: {
        color: '#666',
        fontSize: 16,
        fontWeight: '600',
        marginRight: 4,
    },
    input: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        minWidth: 40,
        textAlign: 'right',
        padding: 0,
    },
    footer: {
        padding: 20,
        paddingBottom: Platform.OS === 'ios' ? 40 : 20,
        borderTopWidth: 1,
        borderTopColor: '#1A1A1A',
        backgroundColor: '#1F2937',
    },
    totalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    totalLabel: {
        color: '#999',
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
    },
    totalAmount: {
        color: '#10B981',
        fontSize: 24,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    saveBtn: {
        backgroundColor: '#10B981',
        paddingVertical: 16,
        borderRadius: 12,
        alignItems: 'center',
    },
    saveBtnDisabled: {
        opacity: 0.7,
    },
    saveBtnText: {
        color: '#000',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    accessory: {
        backgroundColor: '#1A1A1A',
        padding: 12,
        alignItems: 'flex-end',
        borderTopWidth: 1,
        borderTopColor: '#333',
    },
    androidAccessory: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: '#1A1A1A',
        padding: 12,
        alignItems: 'flex-end',
        borderTopWidth: 1,
        borderTopColor: '#333',
        zIndex: 100,
    },
    accessoryButton: {
        paddingHorizontal: 16,
    },
    accessoryText: {
        color: '#10B981',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});