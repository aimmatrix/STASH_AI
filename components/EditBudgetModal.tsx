import { X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { CATEGORIES } from '../constants/Categories';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { KeyboardDoneBar } from './KeyboardDoneBar';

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
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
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
        if (!user) return;

        try {
            const { data, error } = await supabase
                .from('category_budgets')
                .select('category_name, monthly_limit')
                .eq('user_id', user.id);

            const limits: Record<string, number> = {};

            // Initialize with 0
            CATEGORIES.forEach(c => limits[c.name] = 0);

            if (data && !error && data.length > 0) {
                data.forEach((item: any) => {
                    limits[item.category_name] = Number(item.monthly_limit);
                });
            } else {
                // If no detail budgets, leave as 0
            }

            setCategoryLimits(limits);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const handleLimitChange = (category: string, text: string) => {
        const cleanText = text.replace(/[^0-9.]/g, '');
        const value = parseFloat(cleanText);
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
        return (amount / 4).toFixed(0);
    };

    const handleSaveAll = async () => {
        Keyboard.dismiss();
        if (!user) return;
        setSaving(true);

        try {
            const totalBudget = calculateTotal();

            // 1. Upsert Category Budgets
            const updates = Object.entries(categoryLimits).map(([category, amount]) => ({
                user_id: user.id,
                category_name: category,
                monthly_limit: amount
            }));

            const { error: catError } = await supabase
                .from('category_budgets')
                .upsert(updates, { onConflict: 'user_id, category_name' });

            if (catError) throw catError;

            // 2. Update Total Budget in Profile via props callback
            const success = await onUpdateBudget(totalBudget);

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
                                <Text style={styles.subtitle}>Set monthly limits for each category.</Text>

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
        marginBottom: 24,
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