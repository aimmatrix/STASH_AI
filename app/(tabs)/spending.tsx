import BottomSheet, { BottomSheetModalProvider, BottomSheetScrollView, BottomSheetTextInput } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import * as LocalAuthentication from 'expo-local-authentication';
import { useRouter } from 'expo-router';
import { ArrowLeft, ChevronRight, Lock, Minus, Plus, Timer, Trash2 } from 'lucide-react-native';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Keyboard, Platform, RefreshControl, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
// NOTE (bug-244): no nested GestureHandlerRootView — see app/(tabs)/index.tsx.
import { KeyboardDoneBar } from '../../components/KeyboardDoneBar';
import { PotBottomSheet } from '../../components/PotBottomSheet';
import { ProPaywallModal } from '../../components/ProPaywallModal';
import { WithdrawConfirmSheet } from '../../components/WithdrawConfirmSheet';
import SpendingSkeleton from '../../components/skeletons/SpendingSkeleton';
import { formatMoney, type CurrencyCode } from '../../constants/Currencies';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { Analytics } from '../../lib/analytics';
import { parseMoneyInput } from '../../lib/parseMoneyInput';
import { confirmAction } from '../../lib/webConfirm';
import { canCreatePot, FREE_LIMITS } from '../../lib/subscription';
import { supabase } from '../../lib/supabase';
import { moveMoneyToPot, returnPotFundsToWallet, withdrawFromPot } from '../../lib/wallet';
import { safeGoBack } from '../../lib/navigation';
import { useTranslation } from '../../context/LanguageContext';

const INPUT_ACCESSORY_ID = 'spendingInputs';

interface Pot {
    id: string;
    name: string;
    amount_locked: number;
    lock_until?: string | null;
}

type PendingWithdraw = { amount: number; potId: string; potName: string };

type PotCardProps = {
    pot: Pot;
    currencyCode: CurrencyCode;
    isEditing: boolean;
    editingName: string;
    onChangeEditingName: (text: string) => void;
    onSaveRename?: () => void;
    onStartRename: (pot: Pot) => void;
    onDelete: (potId: string) => void;
    onDeposit: (potId: string) => void;
    onWithdraw: (potId: string) => void;
};

// Memoized pot card so the pots FlatList virtualizes off-screen cards and a
// rename keystroke (editingName) only re-renders the pot being edited — other
// rows receive editingName='' and stable handlers, so React.memo short-circuits.
const PotCard = memo(function PotCard({
    pot,
    currencyCode,
    isEditing,
    editingName,
    onChangeEditingName,
    onSaveRename,
    onStartRename,
    onDelete,
    onDeposit,
    onWithdraw,
}: PotCardProps) {
    return (
        <View style={styles.potCard}>
            <View style={styles.potHeader}>
                <Lock color="#10B981" size={20} strokeWidth={1.5} />
                {isEditing ? (
                    <TextInput
                        style={styles.potTitleInput}
                        value={editingName}
                        onChangeText={onChangeEditingName}
                        onBlur={onSaveRename}
                        onSubmitEditing={onSaveRename}
                        returnKeyType="done"
                        autoFocus
                        selectTextOnFocus
                        inputAccessoryViewID={INPUT_ACCESSORY_ID}
                        accessible={true}
                        accessibilityLabel="New pot name"
                    />
                ) : (
                    <Pressable
                        onPress={() => onStartRename(pot)}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel={`Rename ${pot.name}`}
                    >
                        <Text style={styles.potTitle}>{pot.name}</Text>
                    </Pressable>
                )}
                {/* Delete Button */}
                <Pressable
                    style={styles.deleteButton}
                    onPress={() => onDelete(pot.id)}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${pot.name}`}
                >
                    <Trash2 color="#666666" size={18} strokeWidth={1.5} />
                </Pressable>
            </View>
            <Text style={styles.potAmount}>{formatMoney(pot.amount_locked, currencyCode)}</Text>
            <Text style={styles.potLabel}>Locked</Text>

            {/* Action Buttons */}
            <View style={styles.actionRow}>
                <Pressable
                    style={styles.depositButton}
                    onPress={() => onDeposit(pot.id)}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel={`Deposit to ${pot.name}`}
                >
                    <Plus color="#000000" size={18} strokeWidth={2.5} />
                    <Text style={styles.depositButtonText}>Deposit</Text>
                </Pressable>
                <Pressable
                    style={styles.withdrawButton}
                    onPress={() => onWithdraw(pot.id)}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel={`Withdraw from ${pot.name}`}
                >
                    <Minus color="#FFFFFF" size={18} strokeWidth={2.5} />
                    <Text style={styles.withdrawButtonText}>Withdraw</Text>
                </Pressable>
            </View>
        </View>
    );
});

const PotSeparator = () => <View style={{ height: 16 }} />;

export default function SpendingScreen() {
    const [pots, setPots] = useState<Pot[]>([]);
    const [loading, setLoading] = useState(true);
    // Currency from Context
    const { currencySymbol, currencyCode } = useCurrency();
    const { t } = useTranslation();
    const router = useRouter();
    const bottomSheetRef = useRef<BottomSheet>(null);
    const amountSheetRef = useRef<BottomSheet>(null);
    const withdrawConfirmRef = useRef<BottomSheet>(null);
    const pendingWithdrawRef = useRef<PendingWithdraw | null>(null);
    const { user } = useAuth();

    // Rename state
    const [editingPotId, setEditingPotId] = useState<string | null>(null);
    const [editingName, setEditingName] = useState('');

    // Amount bottom sheet state
    const [amountModalPotId, setAmountModalPotId] = useState<string | null>(null);
    const [amountModalMode, setAmountModalMode] = useState<'deposit' | 'withdraw'>('deposit');
    const [amountInput, setAmountInput] = useState('');
    const [amountLoading, setAmountLoading] = useState(false);
    const [pendingWithdraw, setPendingWithdraw] = useState<PendingWithdraw | null>(null);

    // ...

    const fetchPots = useCallback(async (opts?: { silent?: boolean }) => {
        if (!user) return;

        if (!opts?.silent) setLoading(true);

        try {
            // Pots screen lists savings only. Debt pots live on the Dashboard
            // Debt card and Debt Planner — they have their own UI and shouldn't
            // appear alongside savings goals.
            const { data, error } = await supabase
                .from('pots')
                .select('*')
                .eq('user_id', user.id)
                .neq('goal_type', 'debt_payoff')
                .order('created_at', { ascending: false });

            if (!error && data) {
                setPots(data);
            }
        } catch (err) {
            if (__DEV__) console.error('fetchPots error:', err);
        } finally {
            if (!opts?.silent) setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        fetchPots();
    }, [fetchPots]);

    // Pull-to-refresh uses a `silent` fetch so it doesn't flip `loading` (which
    // would swap the whole screen for <SpendingSkeleton /> mid-pull).
    const [refreshing, setRefreshing] = useState(false);
    const handleRefresh = useCallback(async () => {
        setRefreshing(true);
        try {
            await fetchPots({ silent: true });
        } finally {
            // try/finally is mandatory here: without it a rejected fetchPots
            // leaves `refreshing` true forever, and a RefreshControl stuck
            // spinning wedges the ScrollView's contentInset (same class as the
            // dashboard pull-to-refresh freeze).
            setRefreshing(false);
        }
    }, [fetchPots]);

    const [paywallVisible, setPaywallVisible] = useState(false);

    const handleOpenBottomSheet = async () => {
        if (!user?.id) return;
        const allowed = await canCreatePot(user.id);
        if (!allowed) {
            Alert.alert(
                'Pot Limit Reached',
                `Free users can create up to ${FREE_LIMITS.pots} pots. Upgrade to Pro for unlimited pots.`,
                [
                    { text: 'Not Now', style: 'cancel' },
                    { text: 'Upgrade to Pro', onPress: () => setPaywallVisible(true) },
                ]
            );
            return;
        }
        bottomSheetRef.current?.expand();
    };

    const handlePotAdded = () => {
        fetchPots();
    };

    // Rename handlers
    const handleStartRename = useCallback((pot: Pot) => {
        if (Platform.OS === 'web') {
            const newName = window.prompt('Rename pot', pot.name);
            if (newName && newName.trim() && newName.trim() !== pot.name) {
                supabase
                    .from('pots')
                    .update({ name: newName.trim() })
                    .eq('id', pot.id)
                    .then(({ error }) => {
                        if (error) {
                            window.alert('Failed to rename pot');
                        } else {
                            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                            fetchPots();
                        }
                    });
            }
            return;
        }
        setEditingPotId(pot.id);
        setEditingName(pot.name);
    }, [fetchPots]);

    const handleSaveRename = useCallback(async () => {
        if (!editingPotId || !editingName.trim()) {
            setEditingPotId(null);
            return;
        }

        const { error } = await supabase
            .from('pots')
            .update({ name: editingName.trim() })
            .eq('id', editingPotId);

        if (error) {
            Alert.alert('Error', 'Failed to rename pot');
        } else {
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            fetchPots();
        }
        setEditingPotId(null);
    }, [editingPotId, editingName, fetchPots]);

    // Biometric/PIN authentication helper
    const authenticateUser = async (reason: string): Promise<boolean> => {
        const hasHardware = await LocalAuthentication.hasHardwareAsync();
        const isEnrolled = await LocalAuthentication.isEnrolledAsync();
        if (!hasHardware || !isEnrolled) return true; // No biometrics available — allow through

        const result = await LocalAuthentication.authenticateAsync({
            promptMessage: reason,
            fallbackLabel: 'Use Passcode',
            disableDeviceFallback: false,
        });
        return result.success;
    };

    // Amount bottom sheet handlers
    const openAmountModal = useCallback((potId: string, mode: 'deposit' | 'withdraw') => {
        setAmountModalPotId(potId);
        setAmountModalMode(mode);
        // Default withdraw to full pot amount; deposit starts empty
        if (mode === 'withdraw') {
            const pot = pots.find(p => p.id === potId);
            setAmountInput(pot?.amount_locked ? String(pot.amount_locked) : '');
        } else {
            setAmountInput('');
        }
        amountSheetRef.current?.expand();
    }, [pots]);

    const handleDepositPress = useCallback((potId: string) => openAmountModal(potId, 'deposit'), [openAmountModal]);
    const handleWithdrawPress = useCallback((potId: string) => openAmountModal(potId, 'withdraw'), [openAmountModal]);

    const dismissWithdrawConfirm = useCallback(() => {
        pendingWithdrawRef.current = null;
        setPendingWithdraw(null);
        withdrawConfirmRef.current?.close();
    }, []);

    const handleWithdrawReasonConfirm = (reason: string) => {
        const pending = pendingWithdrawRef.current;
        if (!pending || !user) return;
        const pot = pots.find((p) => p.id === pending.potId);
        if (!pot) return;

        const isEmptyingPot = pending.amount >= pot.amount_locked;

        const proceed = async () => {
            withdrawConfirmRef.current?.close();
            pendingWithdrawRef.current = null;
            setPendingWithdraw(null);

            const authReason = `Authenticate to withdraw from ${pot.name}`;
            const authenticated = await authenticateUser(authReason);
            if (!authenticated) return;

            setAmountLoading(true);
            const result = await withdrawFromPot(user.id, pending.amount, pending.potId, pot.name);
            setAmountLoading(false);

            if (!result.success) {
                // Pot is locked — offer an override confirm
                if (result.locked) {
                    const lockedUntil = result.lockUntil
                        ? new Date(result.lockUntil).toLocaleDateString()
                        : 'a future date';
                    confirmAction(
                        'Pot is locked',
                        `This pot is locked until ${lockedUntil}. Withdraw anyway?`,
                        [
                            { text: 'Cancel', style: 'cancel' },
                            {
                                text: 'Withdraw anyway',
                                style: 'destructive',
                                onPress: async () => {
                                    setAmountLoading(true);
                                    const forced = await withdrawFromPot(
                                        user.id,
                                        pending.amount,
                                        pending.potId,
                                        pot.name,
                                        { force: true },
                                    );
                                    setAmountLoading(false);
                                    if (!forced.success) {
                                        Alert.alert('Error', forced.error || 'Failed to withdraw');
                                        return;
                                    }
                                    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                                    Analytics.potWithdrawn({ amount: pending.amount, pot_name: pot.name, reason });
                                    Analytics.potEarlyWithdraw();
                                    fetchPots();
                                },
                            },
                        ],
                    );
                    return;
                }
                Alert.alert('Error', result.error || 'Failed to withdraw');
                return;
            }

            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            Analytics.potWithdrawn({ amount: pending.amount, pot_name: pot.name, reason });
            fetchPots();
        };

        if (isEmptyingPot) {
            confirmAction(
                'Empty this pot?',
                `You're withdrawing everything from "${pot.name}". Continue?`,
                [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Withdraw all', style: 'destructive', onPress: () => void proceed() },
                ],
            );
        } else {
            void proceed();
        }
    };

    const handleAmountSubmit = async () => {
        const amount = parseMoneyInput(amountInput);
        if (isNaN(amount) || amount <= 0) {
            Alert.alert('Error', 'Please enter a valid amount');
            return;
        }

        if (!amountModalPotId || !user) return;

        const pot = pots.find(p => p.id === amountModalPotId);

        // Validate withdrawal doesn't exceed current pot balance
        if (amountModalMode === 'withdraw' && pot && amount > pot.amount_locked) {
            Alert.alert('Insufficient Funds', `You can only withdraw up to ${formatMoney(pot.amount_locked, currencyCode)} from this pot.`);
            return;
        }

        if (amountModalMode === 'withdraw' && pot) {
            const pending = { amount, potId: amountModalPotId, potName: pot.name };
            pendingWithdrawRef.current = pending;
            setPendingWithdraw(pending);
            amountSheetRef.current?.close();
            withdrawConfirmRef.current?.expand();
            return;
        }

        if (!pot) return;

        // Deposit path — require biometric/PIN before proceeding
        const authReason = `Authenticate to deposit into ${pot.name}`;
        const authenticated = await authenticateUser(authReason);
        if (!authenticated) return;

        setAmountLoading(true);

        const result = await moveMoneyToPot(user.id, amount, amountModalPotId, pot.name);

        if (!result.success) {
            Alert.alert(
                result.error === 'Insufficient funds in wallet' ? 'Insufficient Funds' : 'Error',
                result.error === 'Insufficient funds in wallet'
                    ? 'Your wallet is too light for this deposit. Add some funds first!'
                    : result.error || 'Failed to deposit',
            );
            setAmountLoading(false);
            return;
        }

        setAmountLoading(false);
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Analytics.potDeposited({ amount, pot_name: pot.name });
        amountSheetRef.current?.close();
        fetchPots();
    };

    // Delete handler — returns pot funds to manual_wallet_balance
    const handleDeletePot = useCallback((potId: string) => {
        const pot = pots.find(p => p.id === potId);
        const potAmount = pot?.amount_locked || 0;
        const potName = pot?.name || 'Pot';
        const lockUntil = pot?.lock_until;
        const isLocked = !!lockUntil && new Date(lockUntil) > new Date();

        const proceedDelete = async () => {
            if (!user) return;

            // Return pot funds to manual_wallet_balance first
            if (potAmount > 0) {
                const result = await returnPotFundsToWallet(user.id, potAmount, potName);
                if (!result.success) {
                    Alert.alert('Error', result.error || 'Failed to return funds');
                    return;
                }
            }

            const { error } = await supabase
                .from('pots')
                .delete()
                .eq('id', potId);

            if (error) {
                Alert.alert('Error', 'Failed to delete pot');
                return;
            }

            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            fetchPots();
        };

        const confirmLockedDelete = () => {
            const lockedUntil = lockUntil
                ? new Date(lockUntil).toLocaleDateString()
                : 'a future date';
            confirmAction(
                'Pot is locked',
                `This pot is locked until ${lockedUntil}. Withdraw anyway?`,
                [
                    { text: 'Cancel', style: 'cancel' },
                    {
                        text: 'Withdraw anyway',
                        style: 'destructive',
                        onPress: async () => {
                            Analytics.potEarlyWithdraw();
                            await proceedDelete();
                        },
                    },
                ],
            );
        };

        confirmAction(
            'Delete Pot',
            potAmount > 0
                ? `This will return ${formatMoney(potAmount, currencyCode)} to your wallet. Continue?`
                : 'Are you sure you want to permanently delete this pot?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        if (isLocked) {
                            confirmLockedDelete();
                            return;
                        }
                        await proceedDelete();
                    },
                },
            ]
        );
    }, [pots, currencyCode, user, fetchPots]);

    const totalLocked = pots.reduce((sum, pot) => sum + pot.amount_locked, 0);

    const renderPot = useCallback(({ item: pot }: { item: Pot }) => {
        const isEditing = editingPotId === pot.id;
        return (
            <PotCard
                pot={pot}
                currencyCode={currencyCode}
                isEditing={isEditing}
                editingName={isEditing ? editingName : ''}
                onChangeEditingName={setEditingName}
                onSaveRename={isEditing ? handleSaveRename : undefined}
                onStartRename={handleStartRename}
                onDelete={handleDeletePot}
                onDeposit={handleDepositPress}
                onWithdraw={handleWithdrawPress}
            />
        );
    }, [editingPotId, editingName, currencyCode, handleSaveRename, handleStartRename, handleDeletePot, handleDepositPress, handleWithdrawPress]);

    if (loading) {
        return <SpendingSkeleton />;
    }

    return (
        <BottomSheetModalProvider>
            <View style={styles.container}>
                <FlatList
                    data={pots}
                    keyExtractor={(p) => p.id}
                    renderItem={renderPot}
                    style={styles.scrollView}
                    contentContainerStyle={styles.content}
                    keyboardShouldPersistTaps="handled"
                    ItemSeparatorComponent={PotSeparator}
                    removeClippedSubviews
                    initialNumToRender={6}
                    maxToRenderPerBatch={6}
                    windowSize={11}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#10B981" colors={['#10B981']} />
                    }
                    ListHeaderComponent={
                        <View style={styles.header}>
                            <View style={styles.headerRow}>
                                <Pressable onPress={() => safeGoBack('/(tabs)')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back">
                                    <ArrowLeft size={24} color="#FFFFFF" />
                                </Pressable>
                                <View>
                                    <Text style={styles.headerTitle}>Pots</Text>
                                    <Text style={styles.headerSubtitle}>
                                        {formatMoney(totalLocked, currencyCode)} locked away
                                    </Text>
                                </View>
                            </View>
                        </View>
                    }
                    ListEmptyComponent={
                        <View style={styles.emptyState}>
                            <Lock color="#666666" size={48} strokeWidth={1.5} />
                            <Text style={styles.emptyStateTitle}>No Pots Yet</Text>
                            <Text style={styles.emptyStateText}>
                                Create a pot to lock money away for specific goals
                            </Text>
                        </View>
                    }
                />

                    {/* Runway entry point — the other way into "make this
                        amount last", alongside the dashboard widget. Free for
                        everyone; the screen decides between setup and detail. */}
                    <Pressable
                        style={styles.runwayRow}
                        onPress={() => {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                            router.push('/runway');
                        }}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel={t('runway_spending_row_title')}
                        testID="spending-runway-row"
                    >
                        <Timer color="#10B981" size={20} />
                        <View style={styles.runwayRowText}>
                            <Text style={styles.runwayRowTitle}>{t('runway_spending_row_title')}</Text>
                            <Text style={styles.runwayRowSubtitle}>{t('runway_spending_row_subtitle')}</Text>
                        </View>
                        <ChevronRight color="#9CA3AF" size={18} />
                    </Pressable>

                    {/* Create Pot Button */}
                    <Pressable
                        style={styles.createButton}
                        onPress={handleOpenBottomSheet}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Create new pot"
                    >
                        <Plus color="#000000" size={24} strokeWidth={2.5} />
                        <Text style={styles.createButtonText}>Create New Pot</Text>
                    </Pressable>

                    {/* Pot Bottom Sheet */}
                    <PotBottomSheet ref={bottomSheetRef} onPotAdded={handlePotAdded} currencySymbol={currencySymbol} />

                    {/* Amount Input Bottom Sheet */}
                    <BottomSheet
                        ref={amountSheetRef}
                        index={-1}
                        snapPoints={['75%']}
                        enablePanDownToClose
                        backgroundStyle={styles.bottomSheetBackground}
                        handleIndicatorStyle={styles.handleIndicator}
                        keyboardBehavior="interactive"
                        keyboardBlurBehavior="restore"
                        android_keyboardInputMode="adjustResize"
                    >
                        <BottomSheetScrollView contentContainerStyle={styles.sheetContent}>
                            {/* Header with Done button */}
                            <View style={styles.sheetHeader}>
                                <Text style={styles.sheetTitle}>
                                    {amountModalMode === 'deposit' ? 'Deposit to Pot' : 'Withdraw from Pot'}
                                </Text>
                                <Pressable
                                    onPress={() => { Keyboard.dismiss(); amountSheetRef.current?.close(); }}
                                    style={styles.doneButton}
                                    accessible={true}
                                    accessibilityRole="button"
                                    accessibilityLabel="Close amount input"
                                >
                                    <Text style={styles.doneButtonText}>Done</Text>
                                </Pressable>
                            </View>

                            {/* Amount Input */}
                            <View style={styles.inputGroup}>
                                <Text style={styles.inputLabel}>Amount</Text>
                                <View style={styles.inputWithPrefix}>
                                    <Text style={styles.inputPrefix}>{currencySymbol}</Text>
                                    <BottomSheetTextInput
                                        style={styles.amountTextInput}
                                        placeholder="0.00"
                                        placeholderTextColor="#666666"
                                        keyboardType="decimal-pad"
                                        returnKeyType="done"
                                        onSubmitEditing={() => Keyboard.dismiss()}
                                        value={amountInput}
                                        onChangeText={setAmountInput}
                                        inputAccessoryViewID={INPUT_ACCESSORY_ID}
                                        accessible={true}
                                        accessibilityLabel="Enter amount"
                                    />
                                </View>
                            </View>

                            {/* Action Buttons */}
                            <View style={styles.sheetButtonRow}>
                                <Pressable
                                    style={styles.sheetCancelButton}
                                    onPress={() => amountSheetRef.current?.close()}
                                    accessible={true}
                                    accessibilityRole="button"
                                    accessibilityLabel="Cancel"
                                >
                                    <Text style={styles.sheetCancelButtonText}>Cancel</Text>
                                </Pressable>
                                <Pressable
                                    style={[
                                        styles.sheetConfirmButton,
                                        amountModalMode === 'deposit'
                                            ? styles.depositConfirmButton
                                            : styles.withdrawConfirmButton,
                                        amountLoading && styles.buttonDisabled,
                                    ]}
                                    onPress={handleAmountSubmit}
                                    disabled={amountLoading}
                                    accessible={true}
                                    accessibilityRole="button"
                                    accessibilityLabel={amountModalMode === 'deposit' ? 'Confirm deposit' : 'Confirm withdrawal'}
                                >
                                    {amountLoading ? (
                                        <ActivityIndicator color="#000000" size="small" />
                                    ) : (
                                        <Text
                                            style={[
                                                styles.sheetConfirmButtonText,
                                                amountModalMode === 'withdraw' && styles.withdrawConfirmText,
                                            ]}
                                        >
                                            {amountModalMode === 'deposit' ? 'Deposit' : 'Withdraw'}
                                        </Text>
                                    )}
                                </Pressable>
                            </View>

                        </BottomSheetScrollView>
                    </BottomSheet>

                    <WithdrawConfirmSheet
                        ref={withdrawConfirmRef}
                        potName={pendingWithdraw?.potName}
                        withdrawAmountMajor={pendingWithdraw?.amount ?? 0}
                        onConfirm={handleWithdrawReasonConfirm}
                        onCancel={dismissWithdrawConfirm}
                    />
            </View>
            <KeyboardDoneBar nativeID={INPUT_ACCESSORY_ID} />
            <ProPaywallModal visible={paywallVisible} onClose={() => setPaywallVisible(false)} />
        </BottomSheetModalProvider>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    scrollView: {
        flex: 1,
    },
    loadingContainer: {
        flex: 1,
        backgroundColor: '#111827',
        alignItems: 'center',
        justifyContent: 'center',
    },
    content: {
        padding: 20,
        paddingBottom: 100,
    },
    header: {
        marginBottom: 32,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    headerTitle: {
        fontSize: 32,
        fontWeight: '700',
        color: '#FFFFFF',
        marginBottom: 8,
        fontFamily: 'Inter_700Bold',
    },
    headerSubtitle: {
        fontSize: 16,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 80,
        gap: 16,
    },
    emptyStateTitle: {
        fontSize: 20,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    emptyStateText: {
        fontSize: 14,
        color: '#666666',
        textAlign: 'center',
        paddingHorizontal: 40,
        fontFamily: 'Inter_400Regular',
    },
    potsList: {
        gap: 16,
    },
    potCard: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 20,
    },
    potHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 12,
    },
    potTitle: {
        fontSize: 16,
        color: '#FFFFFF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        flex: 1,
    },
    potTitleInput: {
        fontSize: 16,
        color: '#FFFFFF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        flex: 1,
        backgroundColor: '#222222',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    deleteButton: {
        marginLeft: 'auto',
        padding: 8,
    },
    potAmount: {
        fontSize: 32,
        fontWeight: '700',
        color: '#FFFFFF',
        marginBottom: 4,
        fontFamily: 'Inter_700Bold',
    },
    potLabel: {
        fontSize: 12,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
        marginBottom: 16,
    },
    actionRow: {
        flexDirection: 'row',
        gap: 12,
    },
    depositButton: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#10B981',
        borderRadius: 10,
        paddingVertical: 12,
    },
    depositButtonText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#000000',
        fontFamily: 'Inter_600SemiBold',
    },
    withdrawButton: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#666666',
        borderRadius: 10,
        paddingVertical: 12,
    },
    withdrawButtonText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    runwayRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginHorizontal: 20,
        marginBottom: 12,
        padding: 16,
        borderRadius: 16,
        backgroundColor: '#111827',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.22)',
    },
    runwayRowText: {
        flex: 1,
    },
    runwayRowTitle: {
        color: '#F9FAFB',
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
    runwayRowSubtitle: {
        color: '#9CA3AF',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    createButton: {
        position: 'absolute',
        bottom: 20,
        left: 20,
        right: 20,
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    createButtonText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    // BottomSheet styles
    bottomSheetBackground: {
        backgroundColor: '#1F2937',
    },
    handleIndicator: {
        backgroundColor: '#666666',
    },
    sheetContent: {
        padding: 20,
        gap: 24,
        paddingBottom: 40,
    },
    sheetHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    sheetTitle: {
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
    inputLabel: {
        fontSize: 14,
        color: '#FFFFFF',
        fontWeight: '600',
        marginLeft: 4,
        fontFamily: 'Inter_600SemiBold',
    },
    inputWithPrefix: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
    },
    inputPrefix: {
        fontSize: 16,
        color: '#10B981',
        fontWeight: '600',
        paddingLeft: 16,
        fontFamily: 'Inter_600SemiBold',
    },
    amountTextInput: {
        flex: 1,
        fontSize: 18,
        color: '#FFFFFF',
        paddingHorizontal: 12,
        paddingVertical: 16,
        fontFamily: 'Inter_400Regular',
        // BottomSheetTextInput bypasses our TextInput wrapper, so pin
        // letterSpacing here too (Fabric placeholder-spacing bug — see
        // components/TextInput.tsx).
        letterSpacing: 0,
        backgroundColor: 'transparent',
    },
    sheetButtonRow: {
        flexDirection: 'row',
        gap: 12,
    },
    sheetCancelButton: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#333333',
        alignItems: 'center',
    },
    sheetCancelButtonText: {
        fontSize: 16,
        color: '#FFFFFF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    sheetConfirmButton: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 10,
        alignItems: 'center',
    },
    depositConfirmButton: {
        backgroundColor: '#10B981',
    },
    withdrawConfirmButton: {
        backgroundColor: '#666666',
    },
    sheetConfirmButtonText: {
        fontSize: 16,
        color: '#000000',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    withdrawConfirmText: {
        color: '#FFFFFF',
    },
    buttonDisabled: {
        opacity: 0.7,
    },
});
