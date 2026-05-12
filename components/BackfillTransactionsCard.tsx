import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import {
    ArrowDown,
    ArrowUp,
    Calendar,
    ChevronDown,
    History,
    Plus,
    Trash2,
} from 'lucide-react-native';
import { useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    LayoutAnimation,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { CATEGORIES } from '../constants/Categories';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { KeyboardDoneBar } from './KeyboardDoneBar';

interface BackfillTransactionsCardProps {
    currencySymbol: string;
    /** Called after each successful insert/delete so parent can refresh dashboard data. */
    onTransactionsChanged?: () => void;
}

interface AddedTransaction {
    id: string;
    amount: number;
    merchant: string;
    category: string;
    date: string;
    isIncome: boolean;
}

const BACKFILL_INPUT_ID = 'backfillTransactionsInputs';
const MAX_DAYS_BACK = 30;

function todayMinusDays(days: number): Date {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - days);
    return d;
}

function formatDateLabel(d: Date): string {
    return d.toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
    });
}

/**
 * Lets the user backfill historical transactions (date ≤ today, within the
 * last 30 days) without uploading a statement. Inserts directly into the
 * `transactions` table with `created_at` set to the chosen day so they
 * surface on the dashboard's monthly totals.
 *
 * Does NOT touch `manual_wallet_balance` — the user's current wallet
 * balance was set after these spends already happened, so backfilling
 * historical rows must not double-deduct.
 */
export function BackfillTransactionsCard({
    currencySymbol,
    onTransactionsChanged,
}: BackfillTransactionsCardProps) {
    const { user } = useAuth();
    const [expanded, setExpanded] = useState(false);
    const [date, setDate] = useState<Date>(new Date());
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [amount, setAmount] = useState('');
    const [merchant, setMerchant] = useState('');
    const [category, setCategory] = useState('Food');
    const [isIncome, setIsIncome] = useState(false);
    const [saving, setSaving] = useState(false);
    const [addedThisSession, setAddedThisSession] = useState<AddedTransaction[]>([]);

    const minDate = todayMinusDays(MAX_DAYS_BACK);
    const maxDate = new Date();

    const toggleExpanded = () => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setExpanded(v => !v);
    };

    const handleSave = async () => {
        if (!user) {
            Alert.alert('Not signed in', 'Please sign in first.');
            return;
        }

        const amountValue = parseFloat(amount);
        if (isNaN(amountValue) || amountValue <= 0) {
            Alert.alert('Enter an amount', 'Amount must be a positive number.');
            return;
        }

        if (!merchant.trim()) {
            Alert.alert(
                isIncome ? 'Enter a source' : 'Enter a merchant',
                isIncome
                    ? 'Add a name for this income (e.g. Salary).'
                    : 'Add the merchant or description for this transaction.'
            );
            return;
        }

        if (date < minDate || date > maxDate) {
            Alert.alert('Date out of range', 'Backfill is limited to the past 30 days.');
            return;
        }

        setSaving(true);

        // Anchor to midday on the selected date so the row falls on that calendar
        // day in every reasonable timezone — avoids 23:59 → next-day rollovers.
        const createdAt = new Date(date);
        createdAt.setHours(12, 0, 0, 0);

        const signedAmount = isIncome ? Math.abs(amountValue) : -Math.abs(amountValue);

        try {
            const { data: insertedRow, error } = await supabase
                .from('transactions')
                .insert({
                    user_id: user.id,
                    amount: signedAmount,
                    merchant: merchant.trim(),
                    category: isIncome ? 'Other' : category,
                    created_at: createdAt.toISOString(),
                })
                .select('id')
                .single();

            if (error || !insertedRow) {
                console.error('[Backfill] insert error:', error);
                Alert.alert('Could not save', error?.message ?? 'Please try again.');
                setSaving(false);
                return;
            }

            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

            setAddedThisSession(prev => [
                {
                    id: insertedRow.id,
                    amount: amountValue,
                    merchant: merchant.trim(),
                    category: isIncome ? 'Income' : category,
                    date: createdAt.toISOString(),
                    isIncome,
                },
                ...prev,
            ]);

            // Reset entry fields but keep the date so the user can quickly add
            // another row for the same day without re-picking it.
            setAmount('');
            setMerchant('');
            setSaving(false);

            onTransactionsChanged?.();
        } catch (e: any) {
            console.error('[Backfill] unexpected error:', e);
            Alert.alert('Error', e?.message ?? 'Something went wrong. Please try again.');
            setSaving(false);
        }
    };

    const handleUndo = async (item: AddedTransaction) => {
        if (!user) return;

        const proceed = await new Promise<boolean>((resolve) => {
            Alert.alert(
                'Remove transaction?',
                `${item.merchant} • ${currencySymbol}${item.amount.toFixed(2)}`,
                [
                    { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
                    { text: 'Remove', style: 'destructive', onPress: () => resolve(true) },
                ]
            );
        });
        if (!proceed) return;

        const { error } = await supabase
            .from('transactions')
            .delete()
            .eq('id', item.id)
            .eq('user_id', user.id);

        if (error) {
            Alert.alert('Could not remove', error.message);
            return;
        }

        setAddedThisSession(prev => prev.filter(t => t.id !== item.id));
        onTransactionsChanged?.();
    };

    const subtitle =
        addedThisSession.length === 0
            ? 'Quickly backfill recent purchases without uploading a statement'
            : `${addedThisSession.length} added in this session — tap to add more`;

    return (
        <View style={styles.card}>
            <Pressable
                style={styles.header}
                onPress={toggleExpanded}
                accessibilityRole="button"
                accessibilityLabel="Add past 30 days transactions"
            >
                <View style={styles.iconWrap}>
                    <History size={18} color="#10B981" />
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={styles.title}>Add Past 30 Days Transactions</Text>
                    <Text style={styles.subtitle}>{subtitle}</Text>
                </View>
                <ChevronDown
                    size={18}
                    color="#666"
                    style={expanded ? { transform: [{ rotate: '180deg' }] } : undefined}
                />
            </Pressable>

            {expanded && (
                <View style={styles.body}>
                    {/* Type toggle */}
                    <View style={styles.typeToggle}>
                        <Pressable
                            style={[styles.typeChip, !isIncome && styles.typeChipActive]}
                            onPress={() => setIsIncome(false)}
                        >
                            <ArrowDown size={14} color={!isIncome ? '#000' : '#9CA3AF'} />
                            <Text style={[styles.typeChipText, !isIncome && styles.typeChipTextActive]}>
                                Expense
                            </Text>
                        </Pressable>
                        <Pressable
                            style={[styles.typeChip, isIncome && styles.typeChipActive]}
                            onPress={() => setIsIncome(true)}
                        >
                            <ArrowUp size={14} color={isIncome ? '#000' : '#9CA3AF'} />
                            <Text style={[styles.typeChipText, isIncome && styles.typeChipTextActive]}>
                                Income
                            </Text>
                        </Pressable>
                    </View>

                    {/* Date */}
                    <View style={styles.fieldGroup}>
                        <Text style={styles.label}>Date</Text>
                        <Pressable
                            style={styles.dateBtn}
                            onPress={() => setShowDatePicker(v => !v)}
                            accessibilityRole="button"
                            accessibilityLabel={`Transaction date: ${formatDateLabel(date)}. Tap to change.`}
                        >
                            <Calendar size={16} color="#10B981" />
                            <Text style={styles.dateText}>{formatDateLabel(date)}</Text>
                            <Text style={styles.dateHint}>Last 30 days</Text>
                        </Pressable>
                        {showDatePicker && (
                            <View style={styles.datePickerWrap}>
                                <DateTimePicker
                                    value={date}
                                    mode="date"
                                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                    minimumDate={minDate}
                                    maximumDate={maxDate}
                                    themeVariant="dark"
                                    onChange={(_event, picked) => {
                                        if (Platform.OS === 'android') setShowDatePicker(false);
                                        if (picked) setDate(picked);
                                    }}
                                />
                            </View>
                        )}
                    </View>

                    {/* Amount */}
                    <View style={styles.fieldGroup}>
                        <Text style={styles.label}>Amount</Text>
                        <View style={styles.inputWithPrefix}>
                            <Text style={styles.prefix}>{currencySymbol}</Text>
                            <TextInput
                                style={[styles.input, styles.inputWithPrefixField]}
                                placeholder="0.00"
                                placeholderTextColor="#666"
                                value={amount}
                                onChangeText={setAmount}
                                keyboardType="decimal-pad"
                                inputAccessoryViewID={BACKFILL_INPUT_ID}
                            />
                        </View>
                    </View>

                    {/* Merchant / source */}
                    <View style={styles.fieldGroup}>
                        <Text style={styles.label}>{isIncome ? 'Source' : 'Merchant'}</Text>
                        <TextInput
                            style={styles.input}
                            placeholder={isIncome ? 'e.g. Salary' : 'e.g. Tesco'}
                            placeholderTextColor="#666"
                            value={merchant}
                            onChangeText={setMerchant}
                            returnKeyType="done"
                            inputAccessoryViewID={BACKFILL_INPUT_ID}
                        />
                    </View>

                    {/* Category — expenses only */}
                    {!isIncome && (
                        <View style={styles.fieldGroup}>
                            <Text style={styles.label}>Category</Text>
                            <View style={styles.categoryGrid}>
                                {CATEGORIES.map(cat => (
                                    <Pressable
                                        key={cat.name}
                                        style={[
                                            styles.categoryChip,
                                            category === cat.name && styles.categoryChipSelected,
                                        ]}
                                        onPress={() => setCategory(cat.name)}
                                    >
                                        <Text
                                            style={[
                                                styles.categoryChipText,
                                                category === cat.name && styles.categoryChipTextSelected,
                                            ]}
                                        >
                                            {cat.emoji} {cat.name}
                                        </Text>
                                    </Pressable>
                                ))}
                            </View>
                        </View>
                    )}

                    {/* Save */}
                    <Pressable
                        style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
                        disabled={saving}
                        onPress={handleSave}
                        accessibilityRole="button"
                        accessibilityLabel="Save backfilled transaction"
                    >
                        {saving ? (
                            <ActivityIndicator color="#000" />
                        ) : (
                            <>
                                <Plus size={16} color="#000" />
                                <Text style={styles.saveBtnText}>Save Transaction</Text>
                            </>
                        )}
                    </Pressable>

                    {/* Recently added in this session */}
                    {addedThisSession.length > 0 && (
                        <View style={styles.addedList}>
                            <Text style={styles.addedTitle}>
                                Added in this session ({addedThisSession.length})
                            </Text>
                            {addedThisSession.map(item => (
                                <View key={item.id} style={styles.addedRow}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.addedMerchant} numberOfLines={1}>
                                            {item.merchant}
                                        </Text>
                                        <Text style={styles.addedMeta}>
                                            {formatDateLabel(new Date(item.date))} · {item.category}
                                        </Text>
                                    </View>
                                    <Text
                                        style={[
                                            styles.addedAmount,
                                            { color: item.isIncome ? '#10B981' : '#FFFFFF' },
                                        ]}
                                    >
                                        {item.isIncome ? '+' : '−'}
                                        {currencySymbol}
                                        {item.amount.toFixed(2)}
                                    </Text>
                                    <Pressable
                                        onPress={() => handleUndo(item)}
                                        hitSlop={8}
                                        style={styles.removeBtn}
                                        accessibilityRole="button"
                                        accessibilityLabel={`Remove ${item.merchant}`}
                                    >
                                        <Trash2 color="#EF4444" size={14} />
                                    </Pressable>
                                </View>
                            ))}
                        </View>
                    )}
                </View>
            )}

            <KeyboardDoneBar nativeID={BACKFILL_INPUT_ID} />
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#10B98133',
        marginBottom: 16,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 16,
    },
    iconWrap: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#10B98115',
        alignItems: 'center',
        justifyContent: 'center',
    },
    title: {
        fontSize: 15,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    subtitle: {
        fontSize: 12,
        color: '#9CA3AF',
        marginTop: 2,
        fontFamily: 'Inter_400Regular',
    },
    body: {
        paddingHorizontal: 16,
        paddingBottom: 16,
        gap: 14,
        borderTopWidth: 1,
        borderTopColor: '#2A2A2A',
        paddingTop: 16,
    },
    typeToggle: {
        flexDirection: 'row',
        gap: 8,
    },
    typeChip: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        borderRadius: 10,
        backgroundColor: '#111827',
        borderWidth: 1,
        borderColor: '#222222',
    },
    typeChipActive: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    typeChipText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    typeChipTextActive: {
        color: '#000',
    },
    fieldGroup: {
        gap: 6,
    },
    label: {
        fontSize: 11,
        color: '#9CA3AF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    dateBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#111827',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderWidth: 1,
        borderColor: '#222222',
    },
    dateText: {
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
        flex: 1,
    },
    dateHint: {
        fontSize: 11,
        color: '#666',
        fontFamily: 'Inter_400Regular',
    },
    datePickerWrap: {
        backgroundColor: '#111827',
        borderRadius: 10,
        marginTop: 8,
        overflow: 'hidden',
    },
    input: {
        backgroundColor: '#111827',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 14,
        color: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#222222',
    },
    inputWithPrefix: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#222222',
    },
    prefix: {
        fontSize: 14,
        color: '#10B981',
        fontWeight: '600',
        paddingLeft: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    inputWithPrefixField: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    categoryGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    categoryChip: {
        backgroundColor: '#111827',
        borderRadius: 16,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderWidth: 1,
        borderColor: '#222222',
    },
    categoryChipSelected: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    categoryChipText: {
        fontSize: 12,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
    categoryChipTextSelected: {
        color: '#000000',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    saveBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#10B981',
        borderRadius: 10,
        paddingVertical: 13,
    },
    saveBtnDisabled: {
        opacity: 0.7,
    },
    saveBtnText: {
        color: '#000',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    addedList: {
        marginTop: 8,
        gap: 8,
    },
    addedTitle: {
        fontSize: 11,
        color: '#9CA3AF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 4,
    },
    addedRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#111827',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#222222',
    },
    addedMerchant: {
        fontSize: 13,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    addedMeta: {
        fontSize: 11,
        color: '#9CA3AF',
        marginTop: 2,
        fontFamily: 'Inter_400Regular',
    },
    addedAmount: {
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    removeBtn: {
        padding: 4,
    },
});
