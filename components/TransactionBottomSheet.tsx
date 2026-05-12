import BottomSheet, { BottomSheetScrollView, BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Users, WifiOff } from 'lucide-react-native';
import { forwardRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Keyboard,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    View
} from 'react-native';
import { FeatureNudgeCard } from './FeatureNudgeCard';
import { KeyboardDoneBar } from './KeyboardDoneBar';
import { SiriShortcutSetupSheet } from './SiriShortcutSetupSheet';
import { CATEGORIES } from '../constants/Categories';
import { useAuth } from '../context/AuthContext';
import { useNetwork } from '../context/NetworkContext';
import { useFeatureNudge } from '../hooks/useFeatureNudge';
import { NUDGE_KEYS } from '../lib/featureNudges';
import { confirmSubscription } from '../lib/subscriptionDetector';
import { advanceSubscriptionIfMatch } from '../lib/subscriptionBilling';
import { supabase } from '../lib/supabase';
import { getManualWalletBalance } from '../lib/wallet';
import { enqueue, OfflineTransaction } from '../lib/offlineQueue';
import { evaluateTransactionForSolon } from '../lib/solonTrigger';
import 'react-native-get-random-values';
import { v4 as uuidv4 } from 'uuid';

const TXN_INPUT_ACCESSORY_ID = 'transactionBottomSheetInputs';

interface TransactionBottomSheetProps {
    onTransactionAdded: () => void;
    currencySymbol?: string;
}

export const TransactionBottomSheet = forwardRef<BottomSheet, TransactionBottomSheetProps>(
    function TransactionBottomSheet({ onTransactionAdded, currencySymbol = '$' }, ref) {
        const [amount, setAmount] = useState('');
        const [merchant, setMerchant] = useState('');
        const [selectedCategory, setSelectedCategory] = useState('Food');
        const [loading, setLoading] = useState(false);
        const [siriSheetOpen, setSiriSheetOpen] = useState(false);
        const [splitWithOthers, setSplitWithOthers] = useState(false);
        const router = useRouter();
        const { user } = useAuth();
        const siriNudge = useFeatureNudge(NUDGE_KEYS.siriQuickExpense, {
            enabled: Platform.OS === 'ios',
            surface: 'transaction_sheet',
        });
        const { isOnline, refreshPendingCount } = useNetwork();

        const handleSubmit = async () => {
            const amountValue = parseFloat(amount);
            if (isNaN(amountValue) || amountValue <= 0) {
                Alert.alert('Error', 'Please enter a valid amount');
                return;
            }

            if (!merchant.trim()) {
                Alert.alert('Error', 'Please enter a merchant name');
                return;
            }

            if (!user) {
                Alert.alert('Error', 'User not authenticated');
                return;
            }

            // Re-validate that the session is still active before proceeding
            const { data: { user: currentUser } } = await supabase.auth.getUser();
            if (!currentUser || currentUser.id !== user.id) {
                Alert.alert('Session Error', 'Your session has changed. Please try again.');
                setLoading(false);
                return;
            }

            setLoading(true);

            try {
                // ── Offline path: queue locally ──────────────────────────
                if (!isOnline) {
                    const offlineTxn: OfflineTransaction = {
                        localId: uuidv4(),
                        user_id: user.id,
                        amount: -amountValue,
                        merchant: merchant.trim(),
                        category: selectedCategory,
                        created_at: new Date().toISOString(),
                        queued_at: new Date().toISOString(),
                    };
                    await enqueue(offlineTxn);
                    await refreshPendingCount();
                    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

                    // Reset form
                    setAmount('');
                    setMerchant('');
                    setSelectedCategory('Food');
                    setLoading(false);

                    onTransactionAdded();

                    if (ref && typeof ref !== 'function' && ref.current) {
                        ref.current.close();
                    }
                    return;
                }

                // ── Online path ──────────────────────────────────────────
                // Fetch balance first and check affordability before inserting.
                // Use the canonical wallet helper (handles null vs 0 correctly).
                const currentBalance = await getManualWalletBalance(user.id);

                if (amountValue > currentBalance) {
                    // Tracked wallet balance is below this expense. Don't
                    // block — most users haven't manually topped up the
                    // wallet but still paid for the thing in real life.
                    // Confirm so they can choose to log it anyway.
                    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                    const shortfall = amountValue - currentBalance;
                    const proceed = await new Promise<boolean>((resolve) => {
                        Alert.alert(
                            'Over your tracked balance',
                            `Your tracked wallet balance is ${currencySymbol}${currentBalance.toFixed(2)} — this expense is ${currencySymbol}${shortfall.toFixed(2)} over.\n\nLog it anyway? You can top up your wallet later from the dashboard.`,
                            [
                                { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
                                { text: 'Log it', style: 'default', onPress: () => resolve(true) },
                            ],
                        );
                    });
                    if (!proceed) {
                        setLoading(false);
                        return;
                    }
                }

                let insertResult: { data?: { id: string } | null; error: any } | null = null;
                try {
                    insertResult = await supabase.from('transactions').insert({
                        user_id: user.id,
                        amount: -amountValue, // Negative for spending
                        merchant: merchant.trim(),
                        category: selectedCategory,
                        created_at: new Date().toISOString(),
                    }).select('id').single();
                } catch (netErr: any) {
                    // FIX (BUG-26-2): NetworkContext.isOnline is debounced 3.5s.
                    // If the user hits "Add" within that window while actually
                    // offline, the insert throws a network error here. Fall
                    // back to the offline queue instead of showing "Something
                    // went wrong" — the save is still valid, just deferred.
                    console.warn('[TxnSheet] Online insert threw, falling back to offline queue:', netErr?.message ?? netErr);
                    insertResult = { error: { code: 'NETWORK', message: netErr?.message ?? 'Network error' } };
                }

                const err = insertResult?.error;
                if (err) {
                    const isNetworkError =
                        err.code === 'NETWORK' ||
                        String(err.message ?? '').toLowerCase().includes('network') ||
                        String(err.message ?? '').toLowerCase().includes('failed to fetch');

                    if (isNetworkError) {
                        // Offline save fallback
                        const offlineTxn: OfflineTransaction = {
                            localId: uuidv4(),
                            user_id: user.id,
                            amount: -amountValue,
                            merchant: merchant.trim(),
                            category: selectedCategory,
                            created_at: new Date().toISOString(),
                            queued_at: new Date().toISOString(),
                        };
                        await enqueue(offlineTxn);
                        await refreshPendingCount();
                        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                        setAmount('');
                        setMerchant('');
                        setSelectedCategory('Food');
                        setLoading(false);
                        onTransactionAdded();
                        if (ref && typeof ref !== 'function' && ref.current) {
                            ref.current.close();
                        }
                        return;
                    }

                    Alert.alert('Something went wrong', 'We couldn\'t save this transaction. Please try again.');
                    setLoading(false);
                    return;
                }

                // Solon impulse-guard: evaluate the new transaction asynchronously.
                // Any flag fires its own push notification + lands in
                // solon_flags so the dashboard SolonFlagsCard surfaces it.
                if (insertResult?.data?.id) {
                    evaluateTransactionForSolon(insertResult.data.id).catch((e) => {
                        if (__DEV__) console.warn('[solon] post-txn-sheet eval failed', e);
                    });
                }

                // Auto-deduct from manual_wallet_balance (and legacy wallet_balance).
                // Dashboard has a realtime subscription on transactions, so the
                // insert above already triggers a refetch — this keeps the
                // persisted balance in sync for screens that read it directly.
                const newBalance = currentBalance - amountValue;
                await supabase
                    .from('profiles')
                    .update({
                        manual_wallet_balance: newBalance,
                        wallet_balance: newBalance,
                    })
                    .eq('id', user.id);

                // Advance next_billing_date if merchant matches an existing subscription
                await advanceSubscriptionIfMatch(user.id, merchant.trim());

                // Auto-add to subscriptions if category is "Subscriptions"
                if (selectedCategory === 'Subscriptions') {
                    console.log('[TxnSheet] Category is Subscriptions — adding to subscriptions table...');
                    try {
                        const today = new Date();
                        const added = await confirmSubscription(
                            merchant.trim(),
                            amountValue,
                            'Subscriptions',
                            today.getDate(),
                            'monthly'
                        );
                        console.log('[TxnSheet] confirmSubscription result:', added);
                    } catch (subErr) {
                        console.error('[TxnSheet] Failed to auto-add subscription:', subErr);
                        Alert.alert('Note', 'Transaction saved but we couldn\'t auto-detect it as a subscription. You can add it manually in the Subscriptions tab.');
                    }
                }

                // Success Haptic
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

                // Capture pre-reset values for the optional split-bill handoff.
                const handoffMerchant = merchant.trim();
                const handoffAmount = amountValue;
                const shouldHandoffToSplit = splitWithOthers;

                // Reset form
                setAmount('');
                setMerchant('');
                setSelectedCategory('Food');
                setSplitWithOthers(false);
                setLoading(false);

                // Notify parent to refresh
                onTransactionAdded();

                // Close bottom sheet
                if (ref && typeof ref !== 'function' && ref.current) {
                    ref.current.close();
                }

                // If the user opted to split this expense, hand off to the
                // split-bill create flow with the merchant + amount prefilled.
                if (shouldHandoffToSplit) {
                    router.push({
                        pathname: '/split-bill/create',
                        params: {
                            merchant: handoffMerchant,
                            amount: handoffAmount.toFixed(2),
                        },
                    } as never);
                }
            } catch (err) {
                // Surface the real error so users + Sentry can act on it.
                // Previously this was a bare `catch {}` that swallowed
                // everything, which is what users hit when something
                // downstream of the insert (subscription detect, Solon eval,
                // wallet update) threw — they'd see "An unexpected error
                // occurred" with no clue what went wrong.
                console.error('[TxnSheet] log expense failed:', err);
                const msg = err instanceof Error ? err.message : String(err || '');
                Alert.alert(
                    'Could not log expense',
                    msg
                        ? `${msg}\n\nIf this keeps happening, please pull to refresh the dashboard or restart the app.`
                        : 'Something went wrong. Pull to refresh the dashboard or restart the app and try again.',
                );
                setLoading(false);
            }
        };

        return (
            <>
            <BottomSheet
                ref={ref}
                index={-1}
                snapPoints={['80%']}
                enablePanDownToClose
                backgroundStyle={styles.bottomSheetBackground}
                handleIndicatorStyle={styles.handleIndicator}
                keyboardBehavior="interactive"
                keyboardBlurBehavior="restore"
                android_keyboardInputMode="adjustResize"
            >
                <BottomSheetScrollView style={styles.scrollContent} contentContainerStyle={styles.content}>
                    {/* Siri Shortcut tip — iOS only, dismissible, shows once */}
                    {siriNudge.visible && (
                        <FeatureNudgeCard
                            emoji="💡"
                            body="Say 'Hey Siri, log expense' from anywhere — set it up in 30 seconds"
                            ctaLabel="Set up Siri Shortcut"
                            onPressCta={() => {
                                siriNudge.markActed();
                                setSiriSheetOpen(true);
                            }}
                            onDismiss={siriNudge.dismiss}
                            variant="inline-strip"
                        />
                    )}
                    {/* Header with Done button */}
                    <View style={styles.header}>
                        <Text style={styles.title}>Add Transaction</Text>
                        <Pressable onPress={() => { Keyboard.dismiss(); if (ref && typeof ref !== 'function' && ref.current) ref.current.close(); }} style={styles.doneButton}>
                            <Text style={styles.doneButtonText}>Done</Text>
                        </Pressable>
                    </View>

                    {/* Amount Input */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Amount</Text>
                        <View style={styles.inputWithPrefix}>
                            <Text style={styles.prefix}>{currencySymbol}</Text>
                            <BottomSheetTextInput
                                style={[styles.input, styles.inputWithPrefixField]}
                                placeholder="0.00"
                                placeholderTextColor="#666666"
                                value={amount}
                                onChangeText={setAmount}
                                keyboardType="decimal-pad"
                                returnKeyType="done"
                                onSubmitEditing={() => Keyboard.dismiss()}
                                inputAccessoryViewID={TXN_INPUT_ACCESSORY_ID}
                            />
                        </View>
                    </View>

                    {/* Merchant Input */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Merchant</Text>
                        <BottomSheetTextInput
                            style={styles.input}
                            placeholder="e.g., Tesco"
                            placeholderTextColor="#666666"
                            value={merchant}
                            onChangeText={setMerchant}
                            returnKeyType="done"
                            onSubmitEditing={() => Keyboard.dismiss()}
                            inputAccessoryViewID={TXN_INPUT_ACCESSORY_ID}
                        />
                    </View>

                    {/* Category Selector */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Category</Text>
                        <View style={styles.categoryGrid}>
                            {CATEGORIES.map((cat) => (
                                <Pressable
                                    key={cat.name}
                                    style={[
                                        styles.categoryChip,
                                        selectedCategory === cat.name && styles.categoryChipSelected,
                                    ]}
                                    onPress={() => setSelectedCategory(cat.name)}
                                >
                                    <Text
                                        style={[
                                            styles.categoryChipText,
                                            selectedCategory === cat.name && styles.categoryChipTextSelected,
                                        ]}
                                    >
                                        {cat.emoji} {cat.name}
                                    </Text>
                                </Pressable>
                            ))}
                        </View>
                    </View>

                    {/* Offline notice */}
                    {!isOnline && (
                        <View style={styles.offlineNotice}>
                            <WifiOff color="#F59E0B" size={14} />
                            <Text style={styles.offlineNoticeText}>
                                You're offline — transaction will sync when you reconnect
                            </Text>
                        </View>
                    )}

                    {/* Split-with-others toggle. When on, we save the expense
                        then hand off to /split-bill/create with merchant +
                        amount prefilled so the user lands on a started form. */}
                    {isOnline ? (
                        <Pressable
                            onPress={() => setSplitWithOthers((v) => !v)}
                            style={[styles.splitToggle, splitWithOthers && styles.splitToggleActive]}
                            accessibilityRole="switch"
                            accessibilityState={{ checked: splitWithOthers }}
                            accessibilityLabel="Split this expense with others"
                        >
                            <Users size={16} color={splitWithOthers ? '#10B981' : '#9CA3AF'} />
                            <View style={{ flex: 1 }}>
                                <Text style={[styles.splitToggleTitle, splitWithOthers && styles.splitToggleTitleActive]}>
                                    Split this with others
                                </Text>
                                <Text style={styles.splitToggleHint}>
                                    {splitWithOthers
                                        ? "After saving we'll open the split-bill flow with this amount prefilled."
                                        : 'Save the expense and create a split bill in one tap.'}
                                </Text>
                            </View>
                        </Pressable>
                    ) : null}

                    {/* Submit Button */}
                    <Pressable
                        style={[styles.button, loading && styles.buttonDisabled]}
                        onPress={handleSubmit}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#000000" />
                        ) : (
                            <Text style={styles.buttonText}>
                                {isOnline ? 'Add Transaction' : 'Save Offline'}
                            </Text>
                        )}
                    </Pressable>

                </BottomSheetScrollView>
                <KeyboardDoneBar nativeID={TXN_INPUT_ACCESSORY_ID} />
            </BottomSheet>
            <SiriShortcutSetupSheet
                visible={siriSheetOpen}
                onClose={() => setSiriSheetOpen(false)}
                initialShortcut="expense"
            />
            </>
        );
    }
);

TransactionBottomSheet.displayName = 'TransactionBottomSheet';

const styles = StyleSheet.create({
    bottomSheetBackground: {
        backgroundColor: '#1F2937',
    },
    handleIndicator: {
        backgroundColor: '#666666',
    },
    scrollContent: {
        flex: 1,
    },
    content: {
        padding: 20,
        gap: 24,
        paddingBottom: 40,
    },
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
    doneButton: {
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    doneButtonText: {
        fontSize: 16,
        color: '#10B981',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    inputGroup: {
        gap: 8,
    },
    label: {
        fontSize: 14,
        color: '#FFFFFF',
        fontWeight: '600',
        marginLeft: 4,
        fontFamily: 'Inter_600SemiBold',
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
    categoryGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    categoryChip: {
        backgroundColor: '#111827',
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#222222',
    },
    categoryChipSelected: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    categoryChipText: {
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
    categoryChipTextSelected: {
        color: '#000000',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    button: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 8,
    },
    buttonDisabled: {
        opacity: 0.7,
    },
    buttonText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    offlineNotice: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F59E0B15',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#F59E0B33',
    },
    offlineNoticeText: {
        flex: 1,
        fontSize: 13,
        color: '#F59E0B',
        fontFamily: 'Inter_400Regular',
    },
    splitToggle: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    splitToggleActive: {
        borderColor: '#10B981',
        backgroundColor: '#0D2B23',
    },
    splitToggleTitle: {
        color: '#E5E7EB',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    splitToggleTitleActive: { color: '#10B981' },
    splitToggleHint: {
        color: '#9CA3AF',
        fontSize: 11,
        marginTop: 2,
        fontFamily: 'Inter_400Regular',
    },
});
