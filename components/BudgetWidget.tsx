import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { KeyboardDoneBar } from './KeyboardDoneBar';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { weeklyFromMonthly } from '../lib/budgetPeriod';

const INPUT_ACCESSORY_ID = 'budgetWidgetInput';

interface BudgetWidgetProps {
    monthlyBudget: number;
    monthlyIncome: number;
    currencySymbol: string;
    onUpdateBudget: (newBudget: number) => Promise<boolean>;
}

export function BudgetWidget({ monthlyBudget, monthlyIncome, currencySymbol, onUpdateBudget }: BudgetWidgetProps) {
    const [tempMonthlyBudget, setTempMonthlyBudget] = useState(monthlyBudget);
    const [saving, setSaving] = useState(false);

    // Sync local state when prop changes, but only if not currently editing (not fully possible to know "editing" easily, so we sync if diff is external)
    useEffect(() => {
        // Simple sync for now, assuming prop updates come from successful saves
        setTempMonthlyBudget(monthlyBudget);
    }, [monthlyBudget]);

    // Calculation for the Weekly Breakdown
    const calculateWeekly = (monthly: number) => {
        if (!monthly || monthly <= 0) return "0.00";
        return weeklyFromMonthly(monthly).toFixed(2);
    };

    const handleGenerateBasicBudget = async () => {
        const basicBudget = monthlyIncome > 0 ? monthlyIncome * 0.5 : 0;
        setTempMonthlyBudget(basicBudget);
        // Auto-save for this action as per previous context, or we can just set it and let them save. 
        // The prompt says "automatically sets the value". I'll auto-save it for convenience.
        setSaving(true);
        await onUpdateBudget(basicBudget);
        setSaving(false);
    };

    const handleTextChange = (text: string) => {
        // Allow a comma so EU-locale decimal keys aren't dropped; parseMoneyInput
        // resolves "12,50" -> 12.5 (not 1250). See parseMoneyInput.
        const cleanText = text.replace(/[^0-9.,]/g, '');
        const value = parseMoneyInput(cleanText);

        if (!isNaN(value)) {
            setTempMonthlyBudget(value);
        } else if (text === '') {
            setTempMonthlyBudget(0);
        }
    };

    const handleSave = async () => {
        setSaving(true);
        // Minimum loading time for better UX perception
        await Promise.all([
            onUpdateBudget(tempMonthlyBudget),
            new Promise(resolve => setTimeout(resolve, 500))
        ]);
        setSaving(false);
    };

    // Zero State: Show Generate Button
    if (monthlyBudget === 0 && tempMonthlyBudget === 0) {
        return (
            <View style={styles.card}>
                <View style={styles.header}>
                    <Text style={styles.title}>Monthly Budget</Text>
                </View>
                <View style={styles.zeroStateContainer}>
                    <Text style={styles.zeroStateText}>You haven&apos;t set a budget yet.</Text>
                    <Pressable
                        style={({ pressed }) => [
                            styles.generateBtn,
                            pressed && styles.btnPressed
                        ]}
                        onPress={handleGenerateBasicBudget}
                        disabled={saving}
                    >
                        {saving ? (
                            <ActivityIndicator size="small" color="#000" />
                        ) : (
                            <Text style={styles.generateBtnText}>Generate Basic Budget ({currencySymbol})</Text>
                        )}
                    </Pressable>
                </View>
            </View>
        );
    }

    // Active State
    return (
        <View style={styles.card}>
            <View style={styles.header}>
                <Text style={styles.title}>Monthly Budget</Text>
            </View>

            <View style={styles.contentContainer}>
                {/* Input Section */}
                <View style={styles.inputSection}>
                    <Text style={styles.label}>Monthly Limit</Text>
                    <View style={styles.inputWrapper}>
                        <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                        <TextInput
                            style={styles.amountInput}
                            value={tempMonthlyBudget > 0 ? tempMonthlyBudget.toString() : ''}
                            onChangeText={handleTextChange}
                            keyboardType="numeric"
                            placeholder="0"
                            placeholderTextColor="#666"
                            inputAccessoryViewID={INPUT_ACCESSORY_ID}
                        />
                    </View>
                </View>

                {/* Live Output Section */}
                <View style={styles.weeklySection}>
                    <Text style={[styles.label, { textAlign: 'right' }]}>Weekly Allowance</Text>
                    <Text style={styles.weeklyAmount}>
                        {currencySymbol}{calculateWeekly(tempMonthlyBudget)}
                    </Text>
                </View>
            </View>

            <Pressable
                style={({ pressed }) => [
                    styles.saveBtn,
                    pressed && styles.btnPressed,
                    saving && styles.btnDisabled
                ]}
                onPress={handleSave}
                disabled={saving}
            >
                {saving ? (
                    <ActivityIndicator size="small" color="#000" />
                ) : (
                    <Text style={styles.saveBtnText}>Save Budget</Text>
                )}
            </Pressable>
            <KeyboardDoneBar nativeID={INPUT_ACCESSORY_ID} />
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 20,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    header: {
        marginBottom: 20,
    },
    title: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    contentContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 24,
    },
    inputSection: {
        flex: 1,
    },
    weeklySection: {
        flex: 1,
        alignItems: 'flex-end',
    },
    label: {
        color: '#9CA3AF',
        fontSize: 12,
        marginBottom: 8,
        fontFamily: 'Inter_400Regular',
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    currencyPrefix: {
        color: '#fff',
        fontSize: 28,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        marginRight: 4,
    },
    amountInput: {
        color: '#fff',
        fontSize: 28,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        minWidth: 100,
        padding: 0,
    },
    weeklyAmount: {
        color: '#10B981', // Emerald Green highlight
        fontSize: 28,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    // Buttons
    saveBtn: {
        backgroundColor: '#10B981',
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    saveBtnText: {
        color: '#000',
        fontWeight: '600',
        fontSize: 16,
        fontFamily: 'Inter_600SemiBold',
    },
    zeroStateContainer: {
        alignItems: 'center',
        paddingVertical: 10,
        gap: 16,
    },
    zeroStateText: {
        color: '#9CA3AF',
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
    },
    generateBtn: {
        backgroundColor: '#10B981',
        paddingVertical: 12,
        paddingHorizontal: 24,
        borderRadius: 8,
    },
    generateBtnText: {
        color: '#000',
        fontWeight: '600',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    btnPressed: {
        opacity: 0.8,
    },
    btnDisabled: {
        opacity: 0.6,
    }
});
