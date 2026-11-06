import BottomSheet, { BottomSheetModalProvider, BottomSheetView } from '@gorhom/bottom-sheet';
import { isWhiteTheme } from '../../lib/theme/applyTheme';
import { WHITE_GREEN } from '../../lib/theme/themeColors';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import * as LocalAuthentication from 'expo-local-authentication';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
    ArrowLeft,
    ChevronRight,
    Delete,
    Eye,
    EyeOff,
    Lock,
    MoreHorizontal,
    Plus,
    Timer,
} from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Platform, RefreshControl, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
// NOTE (bug-244): no nested GestureHandlerRootView — see app/(tabs)/index.tsx.
import { HiddenAmount } from '../../components/HiddenAmount';
import { PotBottomSheet } from '../../components/PotBottomSheet';
import { ProPaywallModal } from '../../components/ProPaywallModal';
import { WithdrawConfirmSheet } from '../../components/WithdrawConfirmSheet';
import SpendingSkeleton from '../../components/skeletons/SpendingSkeleton';
import { formatMoney, type CurrencyCode } from '../../constants/Currencies';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { Analytics } from '../../lib/analytics';
import { confirmAction } from '../../lib/webConfirm';
import { isPotLocked } from '../../lib/potLock';
import { canCreatePot, FREE_LIMITS } from '../../lib/subscription';
import { supabase } from '../../lib/supabase';
import { moveMoneyToPot, withdrawFromPot } from '../../lib/wallet';
import { emitDashboardInvalidate } from '../../lib/offlineEvents';
import { safeGoBack } from '../../lib/navigation';
import { useTranslation } from '../../context/LanguageContext';

const MONO_BOLD = 'JetBrainsMono_700Bold';
const MONO_MEDIUM = 'JetBrainsMono_500Medium';

// Share-of-total ramp for the hero distribution bar and each card's left edge.
// Biggest pot reads solid, the tail fades — so the bar is scannable at 3px tall.
const SHARE_OPACITY = [1, 0.55, 0.32, 0.2, 0.14];

const KEYPAD: ('1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | '0' | 'del')[] = [
    '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del',
];

interface Pot {
    id: string;
    name: string;
    amount_locked: number;
    lock_until?: string | null;
    created_at?: string | null;
}

type PendingWithdraw = { amount: number; potId: string; potName: string };

/** "Added 4d ago" — from the pot's real created_at, never a placeholder. */
function formatAdded(iso?: string | null): string {
    if (!iso) return '';
    const then = new Date(iso).getTime();
    if (!Number.isFinite(then)) return '';
    const days = Math.floor((Date.now() - then) / 86_400_000);
    if (days <= 0) return 'Added today';
    if (days === 1) return 'Added yesterday';
    if (days < 7) return `Added ${days}d ago`;
    if (days < 30) return `Added ${Math.floor(days / 7)}w ago`;
    if (days < 365) return `Added ${Math.floor(days / 30)}mo ago`;
    return `Added ${Math.floor(days / 365)}y ago`;
}

type PotCardProps = {
    pot: Pot;
    currencyCode: CurrencyCode;
    currencySymbol: string;
    hidden: boolean;
    /** Share of total locked, 0–100. Null when there's only one pot (a 100% chip is noise). */
    sharePct: number | null;
    shareOpacity: number;
    locked: boolean;
    isEditing: boolean;
    editingName: string;
    onChangeEditingName: (text: string) => void;
    onSaveRename?: () => void;
    onStartRename: (pot: Pot) => void;
    onOpenMenu: (pot: Pot) => void;
    onDeposit: (potId: string) => void;
    onWithdraw: (potId: string) => void;
};

// Memoized pot card so the pots FlatList virtualizes off-screen cards and a
// rename keystroke (editingName) only re-renders the pot being edited — other
// rows receive editingName='' and stable handlers, so React.memo short-circuits.
const PotCard = memo(function PotCard({
    pot,
    currencyCode,
    currencySymbol,
    hidden,
    sharePct,
    shareOpacity,
    locked,
    isEditing,
    editingName,
    onChangeEditingName,
    onSaveRename,
    onStartRename,
    onOpenMenu,
    onDeposit,
    onWithdraw,
}: PotCardProps) {
    const meta = locked && pot.lock_until
        ? `Locked until ${new Date(pot.lock_until).toLocaleDateString()}`
        : formatAdded(pot.created_at);

    const shareLabel = sharePct === null
        ? ''
        : sharePct > 0 && Math.round(sharePct) === 0
            ? '<1%'
            : `${Math.round(sharePct)}%`;

    return (
        <View style={styles.potCard}>
            {/* Left edge accent — weight tracks the pot's share of total. */}
            <View style={[styles.potEdge, { opacity: shareOpacity, backgroundColor: locked ? '#F59E0B' : isWhiteTheme() ? WHITE_GREEN : '#10B981' }]} />
            <LinearGradient
                colors={locked ? ['rgba(245,158,11,0.10)', 'rgba(245,158,11,0)'] : ['rgba(16,185,129,0.13)', 'rgba(16,185,129,0)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.potGlow}
                pointerEvents="none"
            />

            <View style={styles.potBody}>
                <View style={styles.potHeader}>
                    <Lock color={locked ? '#F59E0B' : '#666666'} size={12} strokeWidth={2.4} />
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
                            accessible={true}
                            accessibilityLabel="New pot name"
                        />
                    ) : (
                        <Pressable
                            style={styles.potTitleWrap}
                            onPress={() => onStartRename(pot)}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={`Rename ${pot.name}`}
                        >
                            <Text style={styles.potTitle} translate={false} numberOfLines={1}>{pot.name}</Text>
                        </Pressable>
                    )}

                    {locked ? (
                        <View style={[styles.potChip, styles.potChipLocked]}>
                            <Text style={[styles.potChipText, styles.potChipTextLocked]}>LOCKED</Text>
                        </View>
                    ) : sharePct !== null ? (
                        <View style={styles.potChip}>
                            <Text style={styles.potChipText} translate={false}>{shareLabel}</Text>
                        </View>
                    ) : null}

                    <Pressable
                        style={styles.potMenuButton}
                        onPress={() => onOpenMenu(pot)}
                        hitSlop={10}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel={`More options for ${pot.name}`}
                    >
                        <MoreHorizontal color="#4B5563" size={17} strokeWidth={2.2} />
                    </Pressable>
                </View>

                <View style={styles.potAmountRow}>
                    <Text style={styles.potAmount} translate={false}>
                        {hidden ? `${currencySymbol}••••` : formatMoney(pot.amount_locked, currencyCode)}
                    </Text>
                    {sharePct !== null && !hidden ? (
                        <Text style={styles.potShareLabel} translate={false}>{`${shareLabel} of pots`}</Text>
                    ) : null}
                </View>

                {sharePct !== null ? (
                    <View style={styles.potTrack}>
                        <View style={[styles.potTrackFill, { width: `${Math.max(sharePct, 2)}%` }]} />
                    </View>
                ) : null}

                <View style={styles.potActions}>
                    <Pressable
                        ph-label="pots.deposit"
                        style={styles.addButton}
                        onPress={() => onDeposit(pot.id)}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel={`Add money to ${pot.name}`}
                    >
                        <Plus color="#000000" size={13} strokeWidth={3} />
                        <Text style={styles.addButtonText}>Add</Text>
                    </Pressable>
                    <Pressable
                        ph-label="pots.withdraw"
                        style={styles.withdrawButton}
                        onPress={() => onWithdraw(pot.id)}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel={`Withdraw from ${pot.name}`}
                    >
                        <Text style={styles.withdrawButtonText}>Withdraw</Text>
                    </Pressable>
                    {meta ? <Text style={styles.potMeta} translate={false}>{meta}</Text> : null}
                </View>
            </View>
        </View>
    );
});

const PotSeparator = () => <View style={{ height: 12 }} />;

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

    // Privacy toggle — screen-local, matching the dashboard's hide-amounts gesture.
    const [hidden, setHidden] = useState(false);

    // Amount bottom sheet state
    const [amountModalPotId, setAmountModalPotId] = useState<string | null>(null);
    const [amountModalMode, setAmountModalMode] = useState<'deposit' | 'withdraw'>('deposit');
    const [amountInput, setAmountInput] = useState('');
    const [amountLoading, setAmountLoading] = useState(false);
    const [pendingWithdraw, setPendingWithdraw] = useState<PendingWithdraw | null>(null);

    // A `?stash=` amount handed over by another screen — today the weekly
    // report, whose "Put £94 in a pot" button knows the amount but not which
    // pot. It types the figure into the next deposit the user opens, then
    // clears itself, so the pot stays the user's choice and nothing is moved
    // without them pressing the button on this screen.
    const { stash } = useLocalSearchParams<{ stash?: string }>();
    const pendingStashRef = useRef<string | null>(null);
    useEffect(() => {
        const amount = Number(Array.isArray(stash) ? stash[0] : stash);
        pendingStashRef.current =
            Number.isFinite(amount) && amount > 0 ? String(Math.floor(amount)) : null;
    }, [stash]);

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

    // Amount bottom sheet handlers. The sheet uses an in-sheet keypad rather
    // than a TextInput: it keeps the entry format canonical ("12.30", never
    // "12,3" or "£12"), and sidesteps the Fabric inputAccessoryView keyboard
    // bugs entirely since no system keyboard is ever raised here.
    const openAmountModal = useCallback((potId: string, mode: 'deposit' | 'withdraw') => {
        setAmountModalPotId(potId);
        setAmountModalMode(mode);
        // A handed-over amount prefills the first deposit and is then spent, so
        // going back to a pot a second time starts blank like every other time.
        const prefill = mode === 'deposit' ? pendingStashRef.current : null;
        pendingStashRef.current = null;
        setAmountInput(prefill ?? '');
        amountSheetRef.current?.expand();
    }, []);

    const handleDepositPress = useCallback((potId: string) => openAmountModal(potId, 'deposit'), [openAmountModal]);
    const handleWithdrawPress = useCallback((potId: string) => openAmountModal(potId, 'withdraw'), [openAmountModal]);

    const handleKeyPress = useCallback((key: (typeof KEYPAD)[number]) => {
        void Haptics.selectionAsync().catch(() => {});
        setAmountInput((prev) => {
            if (key === 'del') return prev.slice(0, -1);
            if (key === '.') return prev.includes('.') ? prev : (prev || '0') + '.';
            // Cap at 2 decimal places and 7 significant digits.
            const [, decimals] = prev.split('.');
            if (decimals !== undefined && decimals.length >= 2) return prev;
            if (prev.replace('.', '').length >= 7) return prev;
            return prev === '0' ? key : prev + key;
        });
    }, []);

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
        const amount = Math.round(parseFloat(amountInput || '0') * 100) / 100;
        if (!Number.isFinite(amount) || amount <= 0) {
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

            // Empty the pot into the wallet first, in one row-locked step: the
            // pot goes to 0 as the wallet is credited. If the delete below then
            // fails, what's left is an empty pot, and deleting again can't credit
            // the money twice. (The user already confirmed a locked pot.)
            if (potAmount > 0) {
                const result = await withdrawFromPot(user.id, potAmount, potId, potName, {
                    force: true,
                    label: potName ? `Pot deleted: ${potName}` : 'Pot deleted — funds returned',
                });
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
            // The withdrawal already told the dashboard about the wallet; tell
            // it again now the pot is gone, so the pot drops off the dashboard.
            emitDashboardInvalidate('pot-deleted');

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

    // Rename and Delete moved off the card face into an overflow menu — the card
    // is now a money surface, and destructive actions shouldn't sit next to
    // "Add". Both stay one tap away and keep their existing confirm flows.
    const handleOpenMenu = useCallback((pot: Pot) => {
        // confirmAction collapses to a binary window.confirm on web, which would
        // silently swallow the third option. Tapping the pot name already opens
        // the web rename prompt, so there the menu is the delete path only.
        if (Platform.OS === 'web') {
            handleDeletePot(pot.id);
            return;
        }
        Alert.alert(
            pot.name,
            'What would you like to do with this pot?',
            [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Rename', onPress: () => handleStartRename(pot) },
                { text: 'Delete', style: 'destructive', onPress: () => handleDeletePot(pot.id) },
            ],
        );
    }, [handleStartRename, handleDeletePot]);

    const totalLocked = pots.reduce((sum, pot) => sum + pot.amount_locked, 0);
    const lockedCount = useMemo(() => {
        const nowISO = new Date().toISOString();
        return pots.filter((p) => isPotLocked(p.lock_until, nowISO)).length;
    }, [pots]);

    // Share of total per pot — the one progress dimension the schema actually
    // backs. `pots` has no target/goal column, so a "62% of target" bar would be
    // fabricated; share-of-total is real and matches the hero's segment bar.
    const shareById = useMemo(() => {
        const map = new Map<string, number>();
        if (pots.length < 2 || totalLocked <= 0) return map;
        // Unrounded — the card rounds for display but needs the true value to
        // tell "genuinely 0" apart from "rounds down to 0" (a £2 pot in £2,172).
        pots.forEach((p) => map.set(p.id, (p.amount_locked / totalLocked) * 100));
        return map;
    }, [pots, totalLocked]);

    const rankById = useMemo(() => {
        const map = new Map<string, number>();
        [...pots]
            .sort((a, b) => b.amount_locked - a.amount_locked)
            .forEach((p, i) => map.set(p.id, i));
        return map;
    }, [pots]);

    const activePot = amountModalPotId ? pots.find((p) => p.id === amountModalPotId) ?? null : null;
    const isAddMode = amountModalMode === 'deposit';
    const entryAmount = Math.round(parseFloat(amountInput || '0') * 100) / 100;
    const entryValid = Number.isFinite(entryAmount) && entryAmount > 0;
    const quickChips: (number | 'max')[] = isAddMode ? [10, 25, 50, 100] : [10, 25, 50, 'max'];

    const renderPot = useCallback(({ item: pot }: { item: Pot }) => {
        const isEditing = editingPotId === pot.id;
        const rank = rankById.get(pot.id) ?? 0;
        return (
            <PotCard
                pot={pot}
                currencyCode={currencyCode}
                currencySymbol={currencySymbol}
                hidden={hidden}
                sharePct={shareById.get(pot.id) ?? null}
                shareOpacity={SHARE_OPACITY[Math.min(rank, SHARE_OPACITY.length - 1)]}
                locked={isPotLocked(pot.lock_until, new Date().toISOString())}
                isEditing={isEditing}
                editingName={isEditing ? editingName : ''}
                onChangeEditingName={setEditingName}
                onSaveRename={isEditing ? handleSaveRename : undefined}
                onStartRename={handleStartRename}
                onOpenMenu={handleOpenMenu}
                onDeposit={handleDepositPress}
                onWithdraw={handleWithdrawPress}
            />
        );
    }, [editingPotId, editingName, currencyCode, currencySymbol, hidden, shareById, rankById, handleSaveRename, handleStartRename, handleOpenMenu, handleDepositPress, handleWithdrawPress]);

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
                        <View style={styles.headerBlock}>
                            <View style={styles.headerRow}>
                                <Pressable
                                    onPress={() => safeGoBack('/(tabs)')}
                                    hitSlop={12}
                                    style={styles.backButton}
                                    accessibilityRole="button"
                                    accessibilityLabel="Go back"
                                >
                                    <ArrowLeft size={22} color="#FFFFFF" />
                                </Pressable>
                                <View style={styles.headerTitleBlock}>
                                    <Text style={styles.headerTitle}>Pots</Text>
                                    <Text style={styles.headerSubtitle} translate={false}>
                                        {pots.length === 0
                                            ? 'Nothing locked away yet'
                                            : hidden
                                                ? `${pots.length} ${pots.length === 1 ? 'pot' : 'pots'} locked`
                                                : `${formatMoney(totalLocked, currencyCode)} locked away`}
                                    </Text>
                                </View>
                                <View style={styles.headerActions}>
                                    <Pressable
                                        style={styles.headerIconButton}
                                        onPress={() => {
                                            void Haptics.selectionAsync().catch(() => {});
                                            setHidden((v) => !v);
                                        }}
                                        hitSlop={8}
                                        accessibilityRole="button"
                                        accessibilityLabel={hidden ? 'Show amounts' : 'Hide amounts'}
                                    >
                                        {hidden
                                            ? <EyeOff color="#10B981" size={16} strokeWidth={2} />
                                            : <Eye color="#9CA3AF" size={16} strokeWidth={2} />}
                                    </Pressable>
                                    <Pressable
                                        ph-label="pots.create"
                                        style={[styles.headerIconButton, styles.headerIconButtonAccent]}
                                        onPress={handleOpenBottomSheet}
                                        hitSlop={8}
                                        accessibilityRole="button"
                                        accessibilityLabel="Create new pot"
                                        testID="spending-create-pot"
                                    >
                                        <Plus color="#10B981" size={17} strokeWidth={2.4} />
                                    </Pressable>
                                </View>
                            </View>

                            {pots.length > 0 ? (
                                <View style={styles.heroCard}>
                                    <LinearGradient
                                        colors={['rgba(16,185,129,0.18)', 'rgba(16,185,129,0)']}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 0.9, y: 1 }}
                                        style={styles.heroGlow}
                                        pointerEvents="none"
                                    />
                                    <View style={styles.heroBody}>
                                        <View style={styles.heroEyebrowRow}>
                                            <Lock color="#10B981" size={12} strokeWidth={2.4} />
                                            <Text style={styles.heroEyebrow}>LOCKED AWAY</Text>
                                        </View>

                                        {hidden ? (
                                            <HiddenAmount currencyCode={currencyCode} variant="hero" />
                                        ) : (
                                            <Text style={styles.heroAmount} translate={false}>
                                                {formatMoney(totalLocked, currencyCode)}
                                            </Text>
                                        )}

                                        {pots.length > 1 && totalLocked > 0 ? (
                                            <View style={styles.heroSegments}>
                                                {[...pots]
                                                    .sort((a, b) => b.amount_locked - a.amount_locked)
                                                    .map((p, i) => (
                                                        <View
                                                            key={p.id}
                                                            style={{
                                                                flex: Math.max(p.amount_locked, 0.0001),
                                                                // A near-empty pot would otherwise render as a
                                                                // sub-pixel sliver and read as a rendering bug.
                                                                minWidth: 6,
                                                                height: '100%',
                                                                borderRadius: 999,
                                                                backgroundColor: '#10B981',
                                                                opacity: SHARE_OPACITY[Math.min(i, SHARE_OPACITY.length - 1)],
                                                            }}
                                                        />
                                                    ))}
                                            </View>
                                        ) : null}

                                        <Text style={styles.heroCaption} translate={false}>
                                            {`Across ${pots.length} ${pots.length === 1 ? 'pot' : 'pots'}${lockedCount > 0 ? ` · ${lockedCount} locked` : ''}`}
                                        </Text>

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
                                            <Timer color="#10B981" size={15} strokeWidth={2} />
                                            <View style={styles.runwayRowText}>
                                                <Text style={styles.runwayRowTitle}>{t('runway_spending_row_title')}</Text>
                                                <Text style={styles.runwayRowSubtitle}>{t('runway_spending_row_subtitle')}</Text>
                                            </View>
                                            <ChevronRight color="#9CA3AF" size={16} />
                                        </Pressable>
                                    </View>
                                </View>
                            ) : null}

                            {pots.length > 0 ? (
                                <View style={styles.sectionRow}>
                                    <Text style={styles.sectionLabel}>YOUR POTS</Text>
                                    <Text style={styles.sectionCount} translate={false}>{String(pots.length)}</Text>
                                </View>
                            ) : null}
                        </View>
                    }
                    ListEmptyComponent={
                        <View style={styles.emptyState}>
                            <View style={styles.emptyIconRing}>
                                <Lock color="#4B5563" size={30} strokeWidth={1.8} />
                            </View>
                            <View style={styles.emptyTextBlock}>
                                <Text style={styles.emptyStateTitle}>Nothing locked away yet</Text>
                                <Text style={styles.emptyStateText}>
                                    A pot keeps money out of reach until you actually need it.
                                </Text>
                            </View>
                            <Pressable
                                ph-label="pots.create-first"
                                style={styles.emptyCta}
                                onPress={handleOpenBottomSheet}
                                accessible={true}
                                accessibilityRole="button"
                                accessibilityLabel="Create your first pot"
                            >
                                <Text style={styles.emptyCtaText}>Create your first pot</Text>
                            </Pressable>
                        </View>
                    }
                />

                {/* Pot Bottom Sheet */}
                <PotBottomSheet ref={bottomSheetRef} onPotAdded={handlePotAdded} currencySymbol={currencySymbol} currencyCode={currencyCode} />

                {/* Amount keypad sheet — no system keyboard, so no inputAccessoryView. */}
                <BottomSheet
                    ref={amountSheetRef}
                    index={-1}
                    snapPoints={['80%']}
                    enableDynamicSizing={false}
                    enablePanDownToClose
                    backgroundStyle={styles.bottomSheetBackground}
                    handleIndicatorStyle={styles.handleIndicator}
                >
                    <BottomSheetView style={styles.sheetContent}>
                        <View style={styles.sheetHeader}>
                            <View style={styles.sheetHeaderText}>
                                <Text style={styles.sheetEyebrow}>{isAddMode ? 'ADD TO' : 'WITHDRAW FROM'}</Text>
                                <Text style={styles.sheetPotName} translate={false} numberOfLines={1}>
                                    {activePot?.name ?? ''}
                                </Text>
                            </View>
                            <Text style={styles.sheetBalance} translate={false}>
                                {activePot ? `${formatMoney(activePot.amount_locked, currencyCode)} in pot` : ''}
                            </Text>
                        </View>

                        <View style={styles.entryRow}>
                            <Text style={styles.entrySymbol} translate={false}>{currencySymbol}</Text>
                            <Text style={styles.entryValue} translate={false}>{amountInput || '0'}</Text>
                        </View>

                        <View style={styles.chipRow}>
                            {quickChips.map((chip) => (
                                <Pressable
                                    key={String(chip)}
                                    style={styles.chip}
                                    onPress={() => {
                                        void Haptics.selectionAsync().catch(() => {});
                                        setAmountInput(
                                            chip === 'max'
                                                ? String(activePot?.amount_locked ?? 0)
                                                : String(chip),
                                        );
                                    }}
                                    accessibilityRole="button"
                                    accessibilityLabel={chip === 'max' ? 'Use full pot balance' : `Set amount to ${chip}`}
                                >
                                    <Text style={styles.chipText} translate={false}>
                                        {chip === 'max' ? 'Max' : `${currencySymbol}${chip}`}
                                    </Text>
                                </Pressable>
                            ))}
                        </View>

                        <View style={styles.keypad}>
                            {KEYPAD.map((key) => (
                                <Pressable
                                    key={key}
                                    style={styles.key}
                                    onPress={() => handleKeyPress(key)}
                                    accessibilityRole="button"
                                    accessibilityLabel={key === 'del' ? 'Delete last digit' : `Key ${key}`}
                                >
                                    {key === 'del'
                                        ? <Delete color="#F9FAFB" size={20} strokeWidth={2} />
                                        : <Text style={styles.keyText} translate={false}>{key}</Text>}
                                </Pressable>
                            ))}
                        </View>

                        <Pressable
                            ph-label="pots.amount-confirm"
                            style={[
                                isAddMode ? styles.sheetConfirmAdd : styles.sheetConfirmWithdraw,
                                (!entryValid || amountLoading) && styles.buttonDisabled,
                            ]}
                            onPress={handleAmountSubmit}
                            disabled={!entryValid || amountLoading}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={isAddMode ? 'Confirm deposit' : 'Confirm withdrawal'}
                        >
                            {amountLoading ? (
                                <ActivityIndicator color={isAddMode ? '#000000' : '#F9FAFB'} size="small" />
                            ) : (
                                <Text
                                    style={isAddMode ? styles.sheetConfirmAddText : styles.sheetConfirmWithdrawText}
                                    translate={false}
                                >
                                    {`${isAddMode ? 'Add' : 'Withdraw'} ${formatMoney(entryValid ? entryAmount : 0, currencyCode)}`}
                                </Text>
                            )}
                        </Pressable>

                        <Pressable
                            style={styles.sheetCancel}
                            onPress={() => amountSheetRef.current?.close()}
                            accessibilityRole="button"
                            accessibilityLabel="Cancel"
                        >
                            <Text style={styles.sheetCancelText}>Cancel</Text>
                        </Pressable>
                    </BottomSheetView>
                </BottomSheet>

                <WithdrawConfirmSheet
                    ref={withdrawConfirmRef}
                    potName={pendingWithdraw?.potName}
                    withdrawAmountMajor={pendingWithdraw?.amount ?? 0}
                    onConfirm={handleWithdrawReasonConfirm}
                    onCancel={dismissWithdrawConfirm}
                />
            </View>
            <ProPaywallModal visible={paywallVisible} onClose={() => setPaywallVisible(false)} trigger="pot_limit" />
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
    content: {
        padding: 20,
        // Clears the tab bar + home indicator so the last pot card isn't cut off.
        paddingBottom: 100,
    },

    // ─── Header ──────────────────────────────────────────────────────────────
    headerBlock: {
        gap: 22,
        marginBottom: 12,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
    },
    backButton: {
        paddingTop: 4,
    },
    headerTitleBlock: {
        flex: 1,
        gap: 5,
    },
    headerTitle: {
        fontSize: 32,
        color: '#FFFFFF',
        fontFamily: 'Inter_800ExtraBold',
        letterSpacing: -0.6,
    },
    headerSubtitle: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    headerActions: {
        flexDirection: 'row',
        gap: 8,
        paddingTop: 3,
    },
    headerIconButton: {
        width: 36,
        height: 36,
        borderRadius: 999,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerIconButtonAccent: {
        backgroundColor: 'rgba(16,185,129,0.12)',
        borderColor: 'rgba(16,185,129,0.28)',
    },

    // ─── Hero card ───────────────────────────────────────────────────────────
    heroCard: {
        position: 'relative',
        overflow: 'hidden',
        backgroundColor: '#0F1116',
        borderWidth: 1,
        borderColor: '#1F2937',
        borderRadius: 20,
    },
    heroGlow: {
        position: 'absolute',
        top: -80,
        left: -50,
        width: 260,
        height: 220,
        borderRadius: 999,
    },
    heroBody: {
        padding: 20,
        paddingBottom: 16,
        gap: 12,
    },
    heroEyebrowRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
    },
    heroEyebrow: {
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.8,
    },
    heroAmount: {
        fontSize: 42,
        lineHeight: 48,
        color: '#FFFFFF',
        fontFamily: MONO_BOLD,
        letterSpacing: -1.6,
        includeFontPadding: false,
    },
    heroSegments: {
        flexDirection: 'row',
        gap: 4,
        height: 3,
        marginTop: 2,
    },
    heroCaption: {
        fontSize: 12,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
    runwayRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginTop: 4,
        backgroundColor: '#111827',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.22)',
        borderRadius: 12,
        paddingVertical: 11,
        paddingHorizontal: 13,
    },
    runwayRowText: {
        flex: 1,
    },
    runwayRowTitle: {
        color: '#F9FAFB',
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
    },
    runwayRowSubtitle: {
        color: '#9CA3AF',
        fontSize: 11,
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },

    // ─── Section label ───────────────────────────────────────────────────────
    sectionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    sectionLabel: {
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.8,
    },
    sectionCount: {
        fontSize: 11,
        color: '#666666',
        fontFamily: MONO_BOLD,
    },

    // ─── Pot card ────────────────────────────────────────────────────────────
    potCard: {
        position: 'relative',
        overflow: 'hidden',
        backgroundColor: '#1F2937',
        borderRadius: 16,
    },
    potEdge: {
        position: 'absolute',
        left: 0,
        top: 14,
        bottom: 14,
        width: 3,
        borderRadius: 999,
    },
    potGlow: {
        position: 'absolute',
        left: 0,
        top: 26,
        width: 190,
        height: 96,
    },
    potBody: {
        paddingTop: 16,
        paddingRight: 14,
        paddingBottom: 14,
        paddingLeft: 20,
        gap: 10,
    },
    potHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
    },
    potTitleWrap: {
        flex: 1,
    },
    potTitle: {
        fontSize: 16,
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -0.2,
    },
    potTitleInput: {
        flex: 1,
        fontSize: 16,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
        backgroundColor: '#111827',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
    },
    potChip: {
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 4,
        backgroundColor: 'rgba(16,185,129,0.12)',
    },
    potChipLocked: {
        backgroundColor: 'rgba(245,158,11,0.12)',
    },
    potChipText: {
        fontSize: 10.5,
        color: '#10B981',
        fontFamily: MONO_BOLD,
        letterSpacing: 0.4,
    },
    potChipTextLocked: {
        color: '#F59E0B',
    },
    potMenuButton: {
        paddingLeft: 4,
        paddingVertical: 2,
    },
    potAmountRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 8,
    },
    potAmount: {
        fontSize: 28,
        lineHeight: 32,
        color: '#FFFFFF',
        fontFamily: MONO_BOLD,
        letterSpacing: -0.8,
        includeFontPadding: false,
    },
    potShareLabel: {
        fontSize: 12,
        color: '#666666',
        fontFamily: MONO_MEDIUM,
    },
    potTrack: {
        height: 4,
        borderRadius: 999,
        backgroundColor: '#111827',
        overflow: 'hidden',
    },
    potTrackFill: {
        height: '100%',
        borderRadius: 999,
        backgroundColor: '#10B981',
    },
    potActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 2,
    },
    addButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        height: 34,
        paddingHorizontal: 15,
        borderRadius: 999,
        backgroundColor: '#10B981',
        shadowColor: '#10B981',
        shadowOpacity: 0.24,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
    },
    addButtonText: {
        fontSize: 13,
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    withdrawButton: {
        height: 34,
        paddingHorizontal: 12,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
    },
    withdrawButtonText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
    },
    potMeta: {
        marginLeft: 'auto',
        fontSize: 11,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },

    // ─── Empty state ─────────────────────────────────────────────────────────
    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: 56,
        gap: 16,
    },
    emptyIconRing: {
        width: 76,
        height: 76,
        borderRadius: 999,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyTextBlock: {
        alignItems: 'center',
        gap: 8,
    },
    emptyStateTitle: {
        fontSize: 18,
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -0.3,
    },
    emptyStateText: {
        fontSize: 13.5,
        lineHeight: 20,
        color: '#9CA3AF',
        textAlign: 'center',
        maxWidth: 250,
        fontFamily: 'Inter_400Regular',
    },
    emptyCta: {
        marginTop: 6,
        height: 44,
        paddingHorizontal: 22,
        borderRadius: 999,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#10B981',
        shadowOpacity: 0.26,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 6 },
    },
    emptyCtaText: {
        fontSize: 14,
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },

    // ─── Amount keypad sheet ─────────────────────────────────────────────────
    bottomSheetBackground: {
        backgroundColor: '#1F2937',
    },
    handleIndicator: {
        backgroundColor: '#374151',
    },
    sheetContent: {
        paddingHorizontal: 20,
        // The sheet renders inside the (tabs) navigator, so the tab bar + home
        // indicator overlay its bottom ~85pt. Pad past them or the confirm and
        // cancel actions sit under the tab bar and can't be tapped.
        paddingBottom: 96,
        gap: 16,
    },
    sheetHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    sheetHeaderText: {
        flex: 1,
        gap: 4,
    },
    sheetEyebrow: {
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.8,
    },
    sheetPotName: {
        fontSize: 17,
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    sheetBalance: {
        fontSize: 11,
        color: '#666666',
        fontFamily: MONO_BOLD,
    },
    entryRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'center',
        gap: 4,
        paddingTop: 10,
        paddingBottom: 4,
    },
    entrySymbol: {
        fontSize: 26,
        color: '#666666',
        fontFamily: MONO_BOLD,
        includeFontPadding: false,
    },
    entryValue: {
        fontSize: 44,
        lineHeight: 50,
        color: '#F9FAFB',
        fontFamily: MONO_BOLD,
        letterSpacing: -1.4,
        includeFontPadding: false,
    },
    chipRow: {
        flexDirection: 'row',
        gap: 8,
    },
    chip: {
        flex: 1,
        height: 34,
        borderRadius: 999,
        backgroundColor: '#111827',
        borderWidth: 1,
        borderColor: '#374151',
        alignItems: 'center',
        justifyContent: 'center',
    },
    chipText: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: MONO_BOLD,
    },
    keypad: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    key: {
        // 3-up grid: (100% - 2 gaps of 8) / 3
        width: '31.5%',
        height: 46,
        borderRadius: 12,
        backgroundColor: '#111827',
        alignItems: 'center',
        justifyContent: 'center',
    },
    keyText: {
        fontSize: 19,
        color: '#F9FAFB',
        fontFamily: MONO_BOLD,
        includeFontPadding: false,
    },
    sheetConfirmAdd: {
        height: 52,
        borderRadius: 12,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#10B981',
        shadowOpacity: 0.24,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
    },
    sheetConfirmAddText: {
        fontSize: 15,
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    sheetConfirmWithdraw: {
        height: 52,
        borderRadius: 12,
        backgroundColor: '#111827',
        borderWidth: 1,
        borderColor: '#374151',
        alignItems: 'center',
        justifyContent: 'center',
    },
    sheetConfirmWithdrawText: {
        fontSize: 15,
        color: '#F9FAFB',
        fontFamily: 'Inter_700Bold',
    },
    sheetCancel: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 2,
    },
    sheetCancelText: {
        fontSize: 13,
        color: '#666666',
        fontFamily: 'Inter_600SemiBold',
    },
    buttonDisabled: {
        opacity: 0.5,
    },
});
