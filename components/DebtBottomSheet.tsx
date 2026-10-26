// components/DebtBottomSheet.tsx
//
// Track a debt — credit card, loan, BNPL, anything with a balance and
// minimum payment. Creates a `pots` row with goal_type='debt_payoff' so
// the existing calculate-debt-payoff edge function picks it up.
//
// Exposed alongside Add Transaction on the dashboard so users have a
// single mental anchor for "log something owed".

import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { BottomSheetTextInput } from './BottomSheetTextInput';
import * as Haptics from 'expo-haptics';
import { Check } from 'lucide-react-native';
import { forwardRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { translateUiString } from '../lib/i18n/translationStore';
import { Analytics } from '../lib/analytics';
import {
    DEBT_KINDS,
    debtNamePlaceholder,
    resolveDebtName,
    type DebtKind,
} from '../lib/debtKinds';
import { ResetOnResize } from './ResetOnResize';

interface DebtBottomSheetProps {
    onDebtAdded: () => void;
    currencySymbol?: string;
    /** ISO code of `currencySymbol`; lets a 3-decimal currency (OMR) parse "1,234" correctly. */
    currencyCode?: string;
}

type PayoffStrategy = 'avalanche' | 'snowball';

const PAYOFF_STRATEGIES: {
    value: PayoffStrategy;
    label: string;
    detail: string;
}[] = [
    { value: 'avalanche', label: 'Avalanche', detail: 'Highest APR first' },
    { value: 'snowball', label: 'Snowball', detail: 'Smallest balance first' },
];

export const DebtBottomSheet = forwardRef<BottomSheet, DebtBottomSheetProps>(
    function DebtBottomSheet({ onDebtAdded, currencySymbol = '$', currencyCode }, ref) {
        const [kind, setKind] = useState<DebtKind>('credit_card');
        const [name, setName] = useState('');
        const [balance, setBalance] = useState('');
        const [interestRate, setInterestRate] = useState('');
        const [minimumPayment, setMinimumPayment] = useState('');
        const [strategy, setStrategy] = useState<PayoffStrategy>('avalanche');
        const [loading, setLoading] = useState(false);
        const { user } = useAuth();

        const isOverdraft = kind === 'overdraft';

        const reset = () => {
            setKind('credit_card');
            setName('');
            setBalance('');
            setInterestRate('');
            setMinimumPayment('');
            setStrategy('avalanche');
        };

        const handleSubmit = async () => {
            if (!user) {
                Alert.alert('Not signed in', 'Please sign in again to track debts.');
                return;
            }

            const trimmedName = resolveDebtName(kind, name, translateUiString('Overdraft'));
            if (!trimmedName) {
                Alert.alert('Missing name', 'Give this debt a name (e.g. "Barclaycard").');
                return;
            }

            const balanceValue = parseMoneyInput(balance, currencyCode);
            if (!Number.isFinite(balanceValue) || balanceValue <= 0) {
                Alert.alert('Invalid balance', 'Outstanding balance must be greater than 0.');
                return;
            }

            const rateValue = parseMoneyInput(interestRate);
            if (!Number.isFinite(rateValue) || rateValue < 0 || rateValue > 200) {
                Alert.alert('Invalid rate', 'Annual interest rate must be a percentage between 0 and 200.');
                return;
            }

            // An overdraft has no contractual minimum — leaving it blank is the
            // normal case, not an error, so an empty field means 0 rather than
            // an alert the user cannot satisfy.
            const rawMinPayment = minimumPayment.trim();
            const minPaymentValue = rawMinPayment ? parseMoneyInput(minimumPayment, currencyCode) : 0;
            if (!Number.isFinite(minPaymentValue) || minPaymentValue < 0) {
                Alert.alert('Invalid minimum payment', 'Minimum payment must be 0 or greater.');
                return;
            }

            setLoading(true);

            try {
                const { error } = await supabase.from('pots').insert({
                    user_id: user.id,
                    name: trimmedName,
                    goal_type: 'debt_payoff',
                    amount_locked: balanceValue,
                    interest_rate: rateValue,
                    minimum_payment: minPaymentValue,
                    strategy,
                    created_at: new Date().toISOString(),
                });

                if (error) {
                    Alert.alert('Could not save debt', error.message);
                    setLoading(false);
                    return;
                }

                Analytics.debtAdded({
                    kind,
                    hasRate: rateValue > 0,
                    hasMinimum: minPaymentValue > 0,
                });
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                reset();
                setLoading(false);
                onDebtAdded();
                if (ref && typeof ref !== 'function' && ref.current) {
                    ref.current.close();
                }
            } catch (err) {
                console.error('[DebtBottomSheet] insert failed:', err);
                Alert.alert('Could not save debt', err instanceof Error ? err.message : 'Unexpected error.');
                setLoading(false);
            }
        };

        return (
            <ResetOnResize>
            <BottomSheet
                ref={ref}
                index={-1}
                snapPoints={['85%']}
                enablePanDownToClose
                backgroundStyle={styles.bottomSheetBackground}
                handleIndicatorStyle={styles.handleIndicator}
                keyboardBehavior="interactive"
                keyboardBlurBehavior="restore"
                android_keyboardInputMode="adjustResize"
            >
                <BottomSheetScrollView
                    style={styles.scrollContent}
                    contentContainerStyle={styles.content}
                    keyboardShouldPersistTaps="handled"
                >
                    <View style={styles.header}>
                        <Text style={styles.title}>Add Debt</Text>
                        <Pressable
                            onPress={() => {
                                Keyboard.dismiss();
                                if (ref && typeof ref !== 'function' && ref.current) ref.current.close();
                            }}
                            style={styles.doneButton}
                        >
                            <Text style={styles.doneButtonText}>Done</Text>
                        </Pressable>
                    </View>

                    <Text style={styles.subtitle}>
                        Track what you owe so Stash can plan a payoff strategy. You can switch
                        between snowball and avalanche later in the Debt Planner.
                    </Text>

                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>What is it?</Text>
                        <View style={styles.strategyChipRow}>
                            {DEBT_KINDS.map(item => {
                                const active = kind === item.value;
                                return (
                                    <Pressable
                                        key={item.value}
                                        onPress={() => setKind(item.value)}
                                        style={[
                                            styles.strategyChip,
                                            active && styles.strategyChipActive,
                                        ]}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: active }}
                                        accessibilityLabel={item.label}
                                    >
                                        {active ? <Check size={13} color="#FFFFFF" /> : null}
                                        <Text
                                            style={[
                                                styles.strategyChipText,
                                                active && styles.strategyChipTextActive,
                                            ]}
                                        >
                                            {item.label}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                    </View>

                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>{isOverdraft ? 'Bank' : 'Name'}</Text>
                        <BottomSheetTextInput
                            style={styles.input}
                            placeholder={translateUiString(debtNamePlaceholder(kind))}
                            placeholderTextColor="#666666"
                            value={name}
                            onChangeText={setName}
                            returnKeyType="next"
                        />
                    </View>

                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>
                            {isOverdraft ? 'Amount overdrawn' : 'Outstanding balance'}
                        </Text>
                        <View style={styles.inputWithPrefix}>
                            <Text style={styles.prefix}>{currencySymbol}</Text>
                            <BottomSheetTextInput
                                style={[styles.input, styles.inputWithPrefixField]}
                                placeholder="0.00"
                                placeholderTextColor="#666666"
                                value={balance}
                                onChangeText={setBalance}
                                keyboardType="decimal-pad"
                                returnKeyType="next"
                            />
                        </View>
                        {isOverdraft ? (
                            <Text style={styles.helper}>
                                How far into the overdraft you are right now, not the limit.
                            </Text>
                        ) : null}
                    </View>

                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Annual interest rate</Text>
                        <View style={styles.inputWithSuffix}>
                            <BottomSheetTextInput
                                style={[styles.input, styles.inputWithSuffixField]}
                                placeholder="0.0"
                                placeholderTextColor="#666666"
                                value={interestRate}
                                onChangeText={setInterestRate}
                                keyboardType="decimal-pad"
                                returnKeyType="next"
                            />
                            <Text style={styles.suffix}>% APR</Text>
                        </View>
                        <Text style={styles.helper}>
                            {isOverdraft
                                ? 'Student overdrafts are usually 0% while you study. Enter 0 now and update it when interest starts.'
                                : 'Your card or loan statement lists this — often called APR or representative rate.'}
                        </Text>
                    </View>

                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>
                            {isOverdraft ? 'Monthly repayment (optional)' : 'Minimum monthly payment'}
                        </Text>
                        <View style={styles.inputWithPrefix}>
                            <Text style={styles.prefix}>{currencySymbol}</Text>
                            <BottomSheetTextInput
                                style={[styles.input, styles.inputWithPrefixField]}
                                placeholder="0.00"
                                placeholderTextColor="#666666"
                                value={minimumPayment}
                                onChangeText={setMinimumPayment}
                                keyboardType="decimal-pad"
                                returnKeyType="done"
                                onSubmitEditing={() => Keyboard.dismiss()}
                            />
                        </View>
                        <Text style={styles.helper}>
                            {isOverdraft
                                ? 'What you plan to pay back each month. Leave blank if you are not sure yet.'
                                : 'The lowest payment required to stay current. Stash uses this to schedule payoff.'}
                        </Text>
                    </View>

                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Payoff strategy</Text>
                        <View style={styles.strategyChipRow}>
                            {PAYOFF_STRATEGIES.map(item => {
                                const active = strategy === item.value;
                                return (
                                    <Pressable
                                        key={item.value}
                                        onPress={() => setStrategy(item.value)}
                                        style={[
                                            styles.strategyChip,
                                            active && styles.strategyChipActive,
                                        ]}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: active }}
                                        accessibilityLabel={item.label}
                                        accessibilityHint={item.detail}
                                    >
                                        {active ? <Check size={13} color="#FFFFFF" /> : null}
                                        <Text
                                            style={[
                                                styles.strategyChipText,
                                                active && styles.strategyChipTextActive,
                                            ]}
                                        >
                                            {item.label} — {item.detail}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                    </View>

                    <Pressable
                        style={[styles.button, loading && styles.buttonDisabled]}
                        onPress={handleSubmit}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#000000" />
                        ) : (
                            <Text style={styles.buttonText}>Add debt</Text>
                        )}
                    </Pressable>
                </BottomSheetScrollView>
            </BottomSheet>
            </ResetOnResize>
        );
    },
);

DebtBottomSheet.displayName = 'DebtBottomSheet';

const styles = StyleSheet.create({
    bottomSheetBackground: { backgroundColor: '#1F2937' },
    handleIndicator: { backgroundColor: '#666666' },
    scrollContent: { flex: 1 },
    content: { padding: 20, gap: 20, paddingBottom: 40 },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    title: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    subtitle: {
        fontSize: 13,
        color: '#9CA3AF',
        lineHeight: 18,
    },
    doneButton: { paddingHorizontal: 12, paddingVertical: 6 },
    doneButtonText: {
        fontSize: 16,
        color: '#10B981',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    inputGroup: { gap: 8 },
    label: {
        fontSize: 14,
        color: '#FFFFFF',
        fontWeight: '600',
        marginLeft: 4,
        fontFamily: 'Inter_600SemiBold',
    },
    helper: {
        fontSize: 11,
        color: '#6B7280',
        marginLeft: 4,
        lineHeight: 14,
    },
    input: {
        backgroundColor: '#111827',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 16,
        fontSize: 16,
        color: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#222222',
    },
    inputWithPrefix: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
    },
    prefix: {
        fontSize: 16,
        color: '#10B981',
        fontWeight: '600',
        paddingLeft: 16,
        fontFamily: 'Inter_600SemiBold',
    },
    inputWithPrefixField: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    inputWithSuffix: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
    },
    inputWithSuffixField: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    suffix: {
        fontSize: 14,
        color: '#9CA3AF',
        paddingRight: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    strategyChipRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    strategyChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#374151',
        backgroundColor: '#111827',
    },
    strategyChipActive: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    strategyChipText: {
        color: '#9CA3AF',
        fontSize: 13,
        fontWeight: '700',
        fontFamily: 'Inter_600SemiBold',
    },
    strategyChipTextActive: {
        color: '#FFFFFF',
    },
    button: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 8,
    },
    buttonDisabled: { opacity: 0.7 },
    buttonText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});
