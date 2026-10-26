import DateTimePicker from '@react-native-community/datetimepicker';
import { useFocusEffect } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import {
    Calendar,
    Check,
    CreditCard,
    Gift,
    Plus,
    X,
    ChevronRight,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { DeleteButton } from './ui/ActionButtons';
import { iconForCategory } from '../lib/categoryIcon';
import { translateUiString } from '../lib/i18n/translationStore';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { removeSubscription, saveSubscriptionEdit } from '../lib/subscriptionEdit';
import { nameColumnForRename, STORE_BILLER_SUGGESTIONS, storeBillerToName } from '../lib/storeBilledSubscription';
import { CATEGORY_NAMES } from '../constants/Categories';
import { formatMoney, formatMoneyAnyCurrency, type CurrencyCode } from '../constants/Currencies';
import { CoinFlipSpinner } from './animations/CoinFlipSpinner';
import { requestImportHistoryOpen } from '../lib/dashboardEvents';
import { DEMO_SUBSCRIPTIONS, USE_DEMO_DATA } from '../lib/demoData';
import { isForeignCurrencyRow, monthlyAmountOf } from '../lib/subscriptionMath';
import { NUDGE_KEYS } from '../lib/featureNudges';
import { accountDisplayLabel, fetchBankAccountOptions, shortAccountName, type BankAccountOption } from '../lib/accountOptions';
import { confirmSubscription, hydrateSubscriptionSource, SUBSCRIPTION_WITH_SOURCE_SELECT, Subscription, subscriptionDisplayName } from '../lib/subscriptionDetector';
import { markBnplInstallmentPaid } from '../lib/subscriptionBilling';
import { bnplProgress, bnplCountLabel, formatBnplBadge, resolveBnplTotal, bnplExtraOverSimpleSum, planTotal } from '../lib/bnpl';
import { notifySubscriptionsChanged, subscribeToSubscriptionChanges } from '../lib/subscriptionEvents';
import { cancelSubscriptionReminder } from '../lib/subscriptionNotifications';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { Analytics } from '../lib/analytics';
import { safeEmit } from '../lib/analyticsPolicy';
import { useFeatureNudge } from '../hooks/useFeatureNudge';
import { FeatureNudgeCard } from './FeatureNudgeCard';


interface SubscriptionCarouselProps {
    currencySymbol: string;
    currencyCode: string;
    onUpdate?: () => void;
    compact?: boolean;
    /** Focused Home: with no subscriptions the tile reads "None yet" (no sub-line). False = today's tile. */
    focused?: boolean;
    /** Increment to refresh subscription data without remounting the carousel. */
    refetchToken?: number;
}

function getDaysUntil(dateStr: string): number {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const target = new Date(dateStr);
    const targetDay = new Date(target.getFullYear(), target.getMonth(), target.getDate());
    return Math.ceil((targetDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

const CYCLE_OPTIONS: ('weekly' | 'biweekly' | 'monthly' | 'yearly')[] = ['weekly', 'biweekly', 'monthly', 'yearly'];
const CATEGORY_OPTIONS = CATEGORY_NAMES;

const SubSeparator = () => <View style={{ height: 10 }} />;

// Memoized subscription row so the manage-subscriptions list virtualizes
// off-screen rows and only the changed row reconciles. Handlers arrive stable
// (useCallback) so React.memo can short-circuit unchanged rows.
const SubRow = React.memo(function SubRow({
    sub,
    currencyCode,
    onEdit,
    onRemove,
    onMarkPaid,
    markingPaid,
}: {
    sub: Subscription;
    currencyCode: string;
    onEdit: (sub: Subscription) => void;
    onRemove: (sub: Subscription) => void;
    onMarkPaid: (sub: Subscription) => void;
    markingPaid: boolean;
}) {
    const IconComp = iconForCategory(sub.category);
    const daysUntil = getDaysUntil(sub.next_billing_date);
    const cycleLabel = sub.cycle.charAt(0).toUpperCase() + sub.cycle.slice(1);
    const dateLabel = daysUntil <= 0
        ? 'Due today'
        : daysUntil === 1
            ? 'Tomorrow'
            : new Date(sub.next_billing_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const isUrgent = daysUntil > 0 && daysUntil <= 5;

    // BNPL installment plan: render progress + a "Mark paid" action.
    const isBnplPlan = !!(sub.is_bnpl && sub.bnpl_installment_count && sub.bnpl_installment_count > 0);
    const progress = isBnplPlan
        ? bnplProgress({
            paid: sub.bnpl_installments_paid ?? 0,
            count: sub.bnpl_installment_count!,
            perInstallment: Number(sub.amount),
            total: sub.bnpl_total_amount,
            currencyCode: sub.currency_code || currencyCode,
        })
        : null;

    return (
        <Pressable
            style={({ pressed }) => [
                styles.subRow,
                pressed && { opacity: 0.72 },
            ]}
            onPress={() => onEdit(sub)}
        >
            <View style={styles.subRowLeft}>
                <View style={styles.subRowIcon}>
                    <IconComp size={17} color={isBnplPlan ? '#F59E0B' : '#10B981'} />
                </View>
                <View style={styles.subRowInfo}>
                    <Text style={styles.subRowName}>{subscriptionDisplayName(sub)}</Text>
                    <View style={styles.subMetaRow}>
                        {storeBillerToName(sub) ? (
                            <Text style={styles.subMetaAsk}>{translateUiString('Which app is this?')}</Text>
                        ) : (
                            <Text style={styles.subMetaText}>{cycleLabel}</Text>
                        )}
                        <View style={styles.metaDot} />
                        <Text style={styles.subMetaText}>{dateLabel}</Text>
                        {!!sub.source_account_name && (
                            <>
                                <View style={styles.metaDot} />
                                <View style={styles.accountPill}>
                                    <Text style={styles.accountPillText} numberOfLines={1}>{sub.source_account_name}</Text>
                                </View>
                            </>
                        )}
                        {isUrgent && (
                            <View style={styles.urgentPill}>
                                <Text style={styles.urgentPillText}>{daysUntil}d</Text>
                            </View>
                        )}
                        {daysUntil <= 0 && (
                            <View style={styles.duePill}>
                                <Text style={styles.duePillText}>due</Text>
                            </View>
                        )}
                    </View>
                    {progress && (
                        <View style={styles.bnplBlock}>
                            <Text style={styles.bnplBadgeText}>
                                {formatBnplBadge(sub.bnpl_provider)} · {bnplCountLabel(progress.paidCount, progress.totalCount)}
                            </Text>
                            <View style={styles.bnplProgressTrack}>
                                <View style={[styles.bnplProgressFill, { width: `${Math.round(progress.fraction * 100)}%` }]} />
                            </View>
                            <View style={styles.bnplProgressFooter}>
                                <Text style={styles.bnplPaidText}>
                                    {formatMoneyAnyCurrency(progress.paidAmount, sub.currency_code || currencyCode)} of {formatMoneyAnyCurrency(progress.totalAmount, sub.currency_code || currencyCode)}
                                </Text>
                                <Pressable
                                    style={({ pressed }) => [styles.markPaidBtn, (pressed || markingPaid) && { opacity: 0.6 }]}
                                    onPress={(e) => { e.stopPropagation(); if (!markingPaid) onMarkPaid(sub); }}
                                    disabled={markingPaid}
                                    hitSlop={8}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Mark a ${sub.merchant} payment as paid`}
                                >
                                    <Text style={styles.markPaidText}>{markingPaid ? '…' : 'Mark paid'}</Text>
                                </Pressable>
                            </View>
                        </View>
                    )}
                </View>
            </View>
            <View style={styles.subRowRight}>
                <Text style={styles.subRowAmount}>
                    {/* Store-billed rows (Stash Pro) are priced in the App
                        Store's storefront currency — render in THAT currency,
                        not the display one (₦9,900 must never show as £9,900). */}
                    {formatMoneyAnyCurrency(Number(sub.amount), sub.currency_code || currencyCode)}
                </Text>
                {isBnplPlan && <Text style={styles.subRowPerLabel}>/ payment</Text>}
                <DeleteButton
                    style={styles.inlineDeleteBtn}
                    onPress={() => onRemove(sub)}
                    variant="bare"
                    iconSize={15}
                    accessibilityLabel="Remove subscription"
                />
            </View>
        </Pressable>
    );
});

function SubscriptionCarouselBase({ currencySymbol, currencyCode, onUpdate, compact = false, refetchToken, focused = false }: SubscriptionCarouselProps) {
    const { user: authUser } = useAuth();
    const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
    const [loading, setLoading] = useState(true);
    const [modalVisible, setModalVisible] = useState(false);
    const [modalMode, setModalMode] = useState<'list' | 'edit' | 'add'>('list');

    const importNudge = useFeatureNudge(NUDGE_KEYS.importSubsToFindThem, {
        enabled: !loading && subscriptions.length === 0,
        surface: 'subscriptions_empty',
    });

    const [selectedSub, setSelectedSub] = useState<Subscription | null>(null);
    const editBiller = storeBillerToName(selectedSub);
    const [editMerchant, setEditMerchant] = useState('');
    const [editAmount, setEditAmount] = useState('');
    const [editCategory, setEditCategory] = useState('Bills');
    const [editNextDate, setEditNextDate] = useState(new Date());
    const [showEditDatePicker, setShowEditDatePicker] = useState(false);
    const [editCycle, setEditCycle] = useState<'weekly' | 'biweekly' | 'monthly' | 'yearly'>('monthly');
    const [editIsFreeTrial, setEditIsFreeTrial] = useState(false);
    const [editTrialEndDate, setEditTrialEndDate] = useState<Date>(new Date());
    const [showEditTrialDatePicker, setShowEditTrialDatePicker] = useState(false);
    const [saving, setSaving] = useState(false);

    const [addMerchant, setAddMerchant] = useState('');
    const [addAmount, setAddAmount] = useState('');
    const [addCategory, setAddCategory] = useState('Bills');
    const [addNextDate, setAddNextDate] = useState(new Date());
    const [showAddDatePicker, setShowAddDatePicker] = useState(false);
    const [addCycle, setAddCycle] = useState<'weekly' | 'biweekly' | 'monthly' | 'yearly'>('monthly');
    const [addIsFreeTrial, setAddIsFreeTrial] = useState(false);
    const [addTrialEndDate, setAddTrialEndDate] = useState<Date>(() => {
        const d = new Date();
        d.setDate(d.getDate() + 7);
        return d;
    });
    const [showAddTrialDatePicker, setShowAddTrialDatePicker] = useState(false);
    const [addSaving, setAddSaving] = useState(false);
    const [addIsBnpl, setAddIsBnpl] = useState(false);
    const [addBnplProvider, setAddBnplProvider] = useState('');
    const [addBnplInstallments, setAddBnplInstallments] = useState('');
    // Optional total-to-repay override — blank means per-payment × count.
    const [addBnplTotal, setAddBnplTotal] = useState('');
    const [markingPaidId, setMarkingPaidId] = useState<string | null>(null);
    const [bankAccounts, setBankAccounts] = useState<BankAccountOption[]>([]);
    const [editSourceAccountId, setEditSourceAccountId] = useState<string | null>(null);
    const [addSourceAccountId, setAddSourceAccountId] = useState<string | null>(null);

    const fetchSubscriptions = useCallback(async () => {
        if (__DEV__ && USE_DEMO_DATA) {
            setSubscriptions(DEMO_SUBSCRIPTIONS);
            setLoading(false);
            return;
        }

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data, error } = await supabase
                .from('subscriptions')
                .select(SUBSCRIPTION_WITH_SOURCE_SELECT)
                .eq('user_id', user.id)
                .eq('is_active', true)
                .order('next_billing_date', { ascending: true });

            if (!error && data) {
                setSubscriptions((data as Record<string, unknown>[]).map(hydrateSubscriptionSource));
            }
        } catch (err) {
            console.error('[SubCarousel] Fetch error:', err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchSubscriptions();
    }, [fetchSubscriptions]);

    useEffect(() => {
        if (!modalVisible) return;
        void (async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            setBankAccounts(await fetchBankAccountOptions(user.id));
        })();
    }, [modalVisible]);

    useEffect(() => {
        if (refetchToken == null || refetchToken === 0) return;
        fetchSubscriptions();
    }, [refetchToken, fetchSubscriptions]);

    useEffect(() => {
        return subscribeToSubscriptionChanges(() => {
            fetchSubscriptions();
        });
    }, [fetchSubscriptions]);

    // Defensive: refetch on focus. Covers the case where the user subscribed
    // to Stash Pro from a paywall, ensureStashProSync wrote the row to
    // Supabase, but the notify event fired before this carousel had mounted
    // (e.g. the dashboard wasn't on screen). On returning to the dashboard,
    // we re-pull the latest subscriptions list. (bug-160)
    useFocusEffect(
        useCallback(() => {
            fetchSubscriptions();
        }, [fetchSubscriptions]),
    );

    const handleRemove = useCallback((sub: Subscription) => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        Alert.alert(
            'Remove Subscription',
            `Remove ${sub.merchant}? This won't cancel your actual subscription.`,
            [
                { text: 'Keep', style: 'cancel' },
                {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: async () => {
                        const result = await removeSubscription(sub.id!);
                        if (result.ok) {
                            setSubscriptions(prev => prev.filter(s => s.id !== sub.id));
                            onUpdate?.();
                        }
                    },
                },
            ]
        );
    }, [onUpdate]);

    // Manual "Mark paid" on a BNPL row: records one installment, advances the
    // plan, and — on the final payment — removes it from the list entirely.
    const handleMarkBnplPaid = useCallback(async (sub: Subscription) => {
        if (markingPaidId) return;
        setMarkingPaidId(sub.id);
        try {
            const adv = await markBnplInstallmentPaid(sub);
            if (!adv) {
                Alert.alert('Could not update', 'That payment could not be recorded. Please try again.');
                return;
            }
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            if (adv.isComplete) {
                await cancelSubscriptionReminder(sub.id);
                setSubscriptions(prev => prev.filter(s => s.id !== sub.id));
            } else {
                setSubscriptions(prev => prev.map(s => s.id === sub.id
                    ? { ...s, bnpl_installments_paid: adv.paid, next_billing_date: adv.nextBillingISO }
                    : s));
            }
            notifySubscriptionsChanged();
            onUpdate?.();
        } finally {
            setMarkingPaidId(null);
        }
    }, [markingPaidId, onUpdate]);

    const handleOpenEdit = useCallback((sub: Subscription) => {
        setSelectedSub(sub);
        // A row known only as "Apple" opens asking which app it is.
        setEditMerchant(storeBillerToName(sub) ? '' : sub.merchant);
        setEditAmount(String(sub.amount));
        setEditCategory(sub.category || 'Bills');
        setEditNextDate(sub.next_billing_date ? new Date(sub.next_billing_date) : new Date());
        setShowEditDatePicker(false);
        setEditCycle((sub.cycle as 'weekly' | 'biweekly' | 'monthly' | 'yearly') || 'monthly');
        setEditIsFreeTrial(!!sub.is_free_trial);
        setEditTrialEndDate(
            sub.trial_end_date
                ? new Date(sub.trial_end_date)
                : (() => {
                    const d = new Date();
                    d.setDate(d.getDate() + 7);
                    return d;
                })()
        );
        setShowEditTrialDatePicker(false);
        setEditSourceAccountId(sub.source_bank_account_id ?? null);
        setModalMode('edit');
    }, []);

    const handleSaveEdit = async () => {
        if (!selectedSub) return;
        // Naming a store-billed row is optional: left blank, it stays "Apple".
        const merchant = editMerchant.trim() || (storeBillerToName(selectedSub) ? selectedSub.merchant : '');
        const newAmount = parseMoneyInput(editAmount, selectedSub.currency_code || currencyCode);
        const billingDay = editNextDate.getDate();

        setSaving(true);
        const trialEndIso = editIsFreeTrial ? editTrialEndDate.toISOString() : null;
        const editAccountName = shortAccountName(
            bankAccounts.find(a => a.id === editSourceAccountId) ?? null,
        );
        // The write, the reminder re-key and the broadcast all live in
        // lib/subscriptionEdit.ts so this editor and the one on Bills &
        // Subscriptions can never disagree about what saving means.
        const result = await saveSubscriptionEdit(
            selectedSub.id!,
            {
                merchant,
                amount: newAmount,
                cycle: editCycle,
                nextBillingDate: editNextDate,
                category: editCategory,
                freeTrial: { isFreeTrial: editIsFreeTrial, trialEndDate: editTrialEndDate },
                sourceBankAccountId: editSourceAccountId,
                previous: { merchant: selectedSub.merchant, name: selectedSub.name },
            },
            { currencySymbol, accountLabel: editAccountName, userId: authUser?.id },
        );

        if (!result.ok) {
            setSaving(false);
            Alert.alert('Error', result.message);
            return;
        }

        {
            setSubscriptions(prev =>
                prev.map(s => s.id === selectedSub.id ? {
                    ...s,
                    merchant,
                    name: nameColumnForRename(selectedSub, merchant),
                    amount: newAmount,
                    category: editCategory,
                    billing_day: billingDay,
                    cycle: editCycle,
                    next_billing_date: editNextDate.toISOString(),
                    is_free_trial: editIsFreeTrial,
                    trial_end_date: trialEndIso,
                    source_bank_account_id: editSourceAccountId,
                    source_account_name: shortAccountName(
                        bankAccounts.find(a => a.id === editSourceAccountId) ?? null,
                    ),
                } : s)
            );
            onUpdate?.();
        }
        setSaving(false);
        setModalMode('list');
    };

    const handleOpenAddModal = () => {
        setAddMerchant('');
        setAddAmount('');
        setAddCategory('Bills');
        setAddNextDate(new Date());
        setShowAddDatePicker(false);
        setAddCycle('monthly');
        setAddIsFreeTrial(false);
        const fresh = new Date();
        fresh.setDate(fresh.getDate() + 7);
        setAddTrialEndDate(fresh);
        setShowAddTrialDatePicker(false);
        setAddIsBnpl(false);
        setAddBnplProvider('');
        setAddBnplInstallments('');
        setAddBnplTotal('');
        setAddSourceAccountId(null);
        setModalMode('add');
    };

    const handleAddSubscription = async () => {
        const merchant = addMerchant.trim();
        const amount = parseMoneyInput(addAmount, currencyCode);
        const trialAnchor = addIsFreeTrial ? addTrialEndDate : addNextDate;
        const billingDay = trialAnchor.getDate();

        if (!merchant) {
            Alert.alert('Error', 'Please enter a merchant name');
            return;
        }
        if (isNaN(amount) || amount <= 0) {
            Alert.alert('Error', 'Please enter a valid amount');
            return;
        }
        if (addIsFreeTrial && addTrialEndDate.getTime() <= Date.now()) {
            Alert.alert('Error', 'The free-trial end date must be in the future');
            return;
        }
        const bnplCount = addIsBnpl ? parseInt(addBnplInstallments, 10) : 0;
        if (addIsBnpl && (!Number.isFinite(bnplCount) || bnplCount < 1)) {
            Alert.alert('How many payments?', 'Enter the number of installments for this Buy Now, Pay Later plan.');
            return;
        }

        setAddSaving(true);
        const success = await confirmSubscription(
            merchant,
            amount,
            addCategory,
            billingDay,
            addCycle,
            addIsFreeTrial ? addTrialEndDate : addNextDate,
            addIsFreeTrial
                ? { isFreeTrial: true, trialEndDate: addTrialEndDate }
                : { isFreeTrial: false, trialEndDate: null },
            addIsBnpl && bnplCount >= 1
                ? {
                    provider: addBnplProvider.trim() || null,
                    installmentCount: bnplCount,
                    totalAmount: resolveBnplTotal(amount, bnplCount, parseMoneyInput(addBnplTotal, currencyCode), currencyCode),
                }
                : undefined,
            addSourceAccountId,
        );
        if (success) {
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            await fetchSubscriptions();
            notifySubscriptionsChanged();
            onUpdate?.();

            // Write BNPL flag to recurring_payments (billing tracker).
            if (addIsBnpl) {
                const nextDueDate = addIsFreeTrial ? addTrialEndDate : addNextDate;
                const nextDueDateIso = nextDueDate.toISOString().slice(0, 10);
                try {
                    const { data: { user: bnplUser } } = await supabase.auth.getUser();
                    if (bnplUser) {
                        await supabase.from('recurring_payments').insert({
                            user_id: bnplUser.id,
                            name: merchant,
                            amount,
                            frequency: addCycle,
                            next_due_date: nextDueDateIso,
                            source: 'manual',
                            is_bnpl: true,
                            bnpl_provider: addBnplProvider.trim() || null,
                        });
                    }
                } catch {
                    // Best-effort — BNPL metadata write failure does not block the main save.
                }
                // Whether a provider was named, never the typed name.
                safeEmit(() => Analytics.bnplMarked({ has_provider: !!addBnplProvider.trim() }));
            }
        } else {
            Alert.alert('Error', 'Failed to add subscription. Please try again.');
        }
        setAddSaving(false);
        setModalMode('list');
    };

    const monthlyOf = monthlyAmountOf;
    // Store-billed rows (Stash Pro) carry their own currency_code; adding
    // their raw number into a display-currency sum is how ₦9,900 inflated a
    // GBP total by "£9,900". Sum display-currency rows, and append each
    // foreign currency as its own formatted term instead of fake-converting.
    const isForeignRow = (s: Subscription) => isForeignCurrencyRow(s, currencyCode);
    const monthlyTotal = subscriptions.filter((s) => !isForeignRow(s)).reduce((sum, s) => sum + monthlyOf(s), 0);
    const foreignMonthly = subscriptions.filter(isForeignRow).reduce<Record<string, number>>((acc, s) => {
        const code = (s.currency_code as string).toUpperCase();
        acc[code] = (acc[code] ?? 0) + monthlyOf(s);
        return acc;
    }, {});
    const foreignNote = Object.entries(foreignMonthly)
        .map(([code, amt]) => formatMoneyAnyCurrency(amt, code))
        .join(' + ');
    const monthlyTotalLabel = subscriptions.length === 0
        ? (focused ? 'None yet' : '—')
        : monthlyTotal > 0 && foreignNote
            ? `${formatMoney(monthlyTotal, currencyCode as CurrencyCode)} + ${foreignNote}`
            : foreignNote || formatMoney(monthlyTotal, currencyCode as CurrencyCode);

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                {/* B12 — coin-flip spinner */}
                <CoinFlipSpinner />
            </View>
        );
    }

    return (
        <View style={[styles.container, compact && styles.containerCompact]}>
            {/* ── Summary Card ── */}
            <View style={styles.summaryRow}>
                <Pressable
                    style={({ pressed }) => [
                        styles.summaryCard,
                        pressed && styles.summaryCardPressed,
                    ]}
                    onPress={() => { setModalMode('list'); setModalVisible(true); }}
                >
                    {/* Top row: icon label + chevron */}
                    <View style={styles.summaryHeader}>
                        <CreditCard color="#10B981" size={24} strokeWidth={1.5} />
                        <Text style={styles.summaryTitle} numberOfLines={1} ellipsizeMode="tail">
                            Subscriptions
                        </Text>
                        <ChevronRight size={12} color="#4B5563" style={{ marginLeft: 'auto' }} />
                    </View>

                    {/* Hero amount */}
                    <Text style={styles.summaryAmount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
                        {monthlyTotalLabel}
                    </Text>

                    {/* Sub label (focused + empty: the hero already reads "None yet") */}
                    {!(focused && subscriptions.length === 0) && (
                        <Text style={styles.summarySub} numberOfLines={1} ellipsizeMode="tail" adjustsFontSizeToFit minimumFontScale={0.8} translate={false}>
                            {subscriptions.length > 0
                                ? translateUiString('{count} active • est. monthly').split('{count}').join(String(subscriptions.length))
                                : translateUiString('None tracked')}
                        </Text>
                    )}
                </Pressable>
            </View>

            {/* ===== Subscription Sheet Modal ===== */}
            <Modal
                visible={modalVisible}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={() => {
                    if (modalMode !== 'list') { setModalMode('list'); }
                    else { setModalVisible(false); }
                }}
            >
                <View style={styles.sheetContainer}>
                    {/* Drag handle */}
                    <View style={styles.sheetHandle} />

                    {/* ── LIST VIEW ── */}
                    {modalMode === 'list' && (
                        <>
                            <View style={styles.sheetHeader}>
                                <Text style={styles.sheetTitle}>Subscriptions</Text>
                                <View style={styles.sheetHeaderActions}>
                                    <Pressable style={styles.sheetAddBtn} onPress={handleOpenAddModal} hitSlop={20} accessibilityRole="button" accessibilityLabel="Add subscription">
                                        <Plus size={16} color="#10B981" />
                                    </Pressable>
                                    <Pressable onPress={() => setModalVisible(false)} hitSlop={20} accessibilityRole="button" accessibilityLabel="Close">
                                        <View style={styles.sheetCloseBtn}>
                                            <X size={16} color="#9CA3AF" />
                                        </View>
                                    </Pressable>
                                </View>
                            </View>

                            {subscriptions.length > 0 && (
                                <View style={styles.sheetTotalRow}>
                                    <View>
                                        <Text style={styles.sheetTotalLabel}>Est. Monthly Total</Text>
                                        <Text style={styles.sheetTotalAmount}>
                                            {monthlyTotalLabel}
                                        </Text>
                                    </View>
                                    <View style={styles.sheetTotalBadge}>
                                        <Text style={styles.sheetTotalBadgeText}>
                                            {subscriptions.length} active
                                        </Text>
                                    </View>
                                </View>
                            )}

                            <FlatList
                                data={subscriptions}
                                keyExtractor={(sub) => sub.id}
                                renderItem={({ item }) => (
                                    <SubRow
                                        sub={item}
                                        currencyCode={currencyCode}
                                        onEdit={handleOpenEdit}
                                        onRemove={handleRemove}
                                        onMarkPaid={handleMarkBnplPaid}
                                        markingPaid={markingPaidId === item.id}
                                    />
                                )}
                                style={styles.sheetScroll}
                                contentContainerStyle={styles.sheetScrollContent}
                                showsVerticalScrollIndicator={false}
                                ItemSeparatorComponent={SubSeparator}
                                removeClippedSubviews
                                initialNumToRender={10}
                                maxToRenderPerBatch={10}
                                windowSize={11}
                                ListEmptyComponent={
                                    <View>
                                        {importNudge.visible && (
                                            <FeatureNudgeCard
                                                emoji="🔍"
                                                title="Find your subscriptions automatically"
                                                body="Don't add them one by one — upload a recent bank statement and we'll detect every subscription you have."
                                                ctaLabel="Import a statement"
                                                onPressCta={() => {
                                                    importNudge.markActed();
                                                    setModalVisible(false);
                                                    requestImportHistoryOpen();
                                                }}
                                                onDismiss={importNudge.dismiss}
                                                variant="card"
                                            />
                                        )}
                                        <View style={styles.emptyState}>
                                            <View style={styles.emptyIconCircle}>
                                                <CreditCard size={26} color="#10B981" />
                                            </View>
                                            <Text style={styles.emptyTitle}>No subscriptions yet</Text>
                                            <Text style={styles.emptySub}>Track recurring charges in one place</Text>
                                            <Pressable
                                                style={({ pressed }) => [
                                                    styles.emptyAddBtn,
                                                    pressed && { opacity: 0.85 },
                                                ]}
                                                onPress={handleOpenAddModal}
                                            >
                                                <Plus size={16} color="#000000" />
                                                <Text style={styles.emptyAddBtnText}>Add Subscription</Text>
                                            </Pressable>
                                        </View>
                                    </View>
                                }
                            />
                        </>
                    )}

                    {/* ── EDIT VIEW ── */}
                    {modalMode === 'edit' && (
                        <>
                            <View style={styles.sheetHeader}>
                                <Text style={styles.sheetTitle}>Edit Subscription</Text>
                                <Pressable onPress={() => setModalMode('list')} hitSlop={20} accessibilityRole="button" accessibilityLabel="Back to subscription list">
                                    <View style={styles.sheetCloseBtn}>
                                        <X size={16} color="#9CA3AF" />
                                    </View>
                                </Pressable>
                            </View>

                            <KeyboardAvoidingView
                                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                                style={styles.keyboardAvoider}
                            >
                                <ScrollView
                                    style={styles.sheetScroll}
                                    contentContainerStyle={styles.formContent}
                                    showsVerticalScrollIndicator={false}
                                    keyboardShouldPersistTaps="handled"
                                >
                                    <Text style={styles.addLabel}>
                                        {editBiller ? translateUiString('Which app is this?') : 'Name'}
                                    </Text>
                                    {editBiller ? (
                                        <Text style={styles.editHint}>
                                            {translateUiString('{store} charges for lots of apps. Name this one so you can spot paying twice.').replace('{store}', editBiller)}
                                        </Text>
                                    ) : null}
                                    <TextInput
                                        style={styles.addInput}
                                        value={editMerchant}
                                        onChangeText={setEditMerchant}
                                        placeholder={editBiller ? translateUiString('e.g., iCloud+') : 'e.g. Netflix'}
                                        placeholderTextColor="#4B5563"
                                        accessibilityLabel={editBiller ? translateUiString('Which app is this?') : undefined}
                                    />
                                    {editBiller && STORE_BILLER_SUGGESTIONS[editBiller].length > 0 ? (
                                        <View style={[styles.chipRow, styles.appChipRow]}>
                                            {STORE_BILLER_SUGGESTIONS[editBiller].map(app => (
                                                <Pressable
                                                    key={app}
                                                    style={[styles.chip, editMerchant.trim() === app && styles.chipActive]}
                                                    onPress={() => setEditMerchant(app)}
                                                    accessibilityRole="button"
                                                    accessibilityState={{ selected: editMerchant.trim() === app }}
                                                    accessibilityLabel={app}
                                                >
                                                    <Text style={[styles.chipText, editMerchant.trim() === app && styles.chipTextActive]}>
                                                        {app}
                                                    </Text>
                                                </Pressable>
                                            ))}
                                        </View>
                                    ) : null}

                                    <Text style={styles.addLabel}>Amount</Text>
                                    <View style={styles.editInputContainer}>
                                        {/* Store-billed rows keep their own currency —
                                            show its code so editing ₦9,900 doesn't look
                                            like editing £9,900. */}
                                        <Text style={styles.editPrefix}>
                                            {selectedSub?.currency_code && selectedSub.currency_code !== currencyCode
                                                ? selectedSub.currency_code.toUpperCase()
                                                : currencySymbol}
                                        </Text>
                                        <TextInput
                                            style={styles.editInput}
                                            value={editAmount}
                                            onChangeText={setEditAmount}
                                            keyboardType="decimal-pad"
                                            placeholder="0.00"
                                            placeholderTextColor="#4B5563"
                                        />
                                    </View>

                                    <Text style={styles.addLabel}>Category</Text>
                                    <ScrollView horizontal directionalLockEnabled showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                                        <View style={styles.chipRow}>
                                            {CATEGORY_OPTIONS.map(cat => (
                                                <Pressable
                                                    key={cat}
                                                    style={[styles.chip, editCategory === cat && styles.chipActive]}
                                                    onPress={() => setEditCategory(cat)}
                                                >
                                                    <Text style={[styles.chipText, editCategory === cat && styles.chipTextActive]}>
                                                        {cat}
                                                    </Text>
                                                </Pressable>
                                            ))}
                                        </View>
                                    </ScrollView>


                                    {bankAccounts.length > 0 && (
                                        <>
                                            <Text style={styles.addLabel}>{translateUiString('Charged from')}</Text>
                                            <ScrollView horizontal directionalLockEnabled showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                                                <View style={styles.chipRow}>
                                                    <Pressable
                                                        style={[styles.chip, editSourceAccountId === null && styles.chipActive]}
                                                        onPress={() => setEditSourceAccountId(null)}
                                                    >
                                                        <Text style={[styles.chipText, editSourceAccountId === null && styles.chipTextActive]}>
                                                            {translateUiString('Not set')}
                                                        </Text>
                                                    </Pressable>
                                                    {bankAccounts.map((account) => {
                                                        const active = editSourceAccountId === account.id;
                                                        return (
                                                            <Pressable
                                                                key={account.id}
                                                                style={[styles.chip, active && styles.chipActive]}
                                                                onPress={() => setEditSourceAccountId(account.id)}
                                                            >
                                                                {active ? <Check size={12} color="#10B981" /> : null}
                                                                <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
                                                                    {accountDisplayLabel(account)}
                                                                </Text>
                                                            </Pressable>
                                                        );
                                                    })}
                                                </View>
                                            </ScrollView>
                                        </>
                                    )}

                                    <Text style={styles.addLabel}>Next Billing Date</Text>
                                    <Pressable
                                        style={styles.datePickerBtn}
                                        onPress={() => setShowEditDatePicker(!showEditDatePicker)}
                                    >
                                        <Calendar size={16} color="#10B981" />
                                        <Text style={styles.datePickerBtnText}>
                                            {editNextDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                                        </Text>
                                    </Pressable>
                                    {showEditDatePicker && (
                                        <View style={styles.datePickerContainer}>
                                            <DateTimePicker
                                                value={editNextDate}
                                                mode="date"
                                                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                                onChange={(_event: any, date?: Date) => {
                                                    if (Platform.OS === 'android') setShowEditDatePicker(false);
                                                    if (date) setEditNextDate(date);
                                                }}
                                                minimumDate={new Date()}
                                                themeVariant="dark"
                                            />
                                        </View>
                                    )}

                                    <Text style={styles.addLabel}>Billing Cycle</Text>
                                    <View style={styles.chipRow}>
                                        {CYCLE_OPTIONS.map(c => (
                                            <Pressable
                                                key={c}
                                                style={[styles.chip, editCycle === c && styles.chipActive]}
                                                onPress={() => setEditCycle(c)}
                                            >
                                                <Text style={[styles.chipText, editCycle === c && styles.chipTextActive]}>
                                                    {c.charAt(0).toUpperCase() + c.slice(1)}
                                                </Text>
                                            </Pressable>
                                        ))}
                                    </View>

                                    <View style={styles.trialCard}>
                                        <View style={styles.trialHeaderRow}>
                                            <View style={styles.trialHeaderLeft}>
                                                <Gift size={15} color="#10B981" />
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.trialTitle}>Free trial</Text>
                                                    <Text style={styles.trialHint}>Reminders 3 days and 1 day before it ends.</Text>
                                                </View>
                                            </View>
                                            <Switch
                                                value={editIsFreeTrial}
                                                onValueChange={setEditIsFreeTrial}
                                                trackColor={{ false: '#1F2937', true: '#10B981' }}
                                                thumbColor={Platform.OS === 'android' ? (editIsFreeTrial ? '#FFFFFF' : '#9CA3AF') : undefined}
                                            />
                                        </View>
                                        {editIsFreeTrial && (
                                            <>
                                                <Pressable
                                                    style={styles.trialDateBtn}
                                                    onPress={() => setShowEditTrialDatePicker(v => !v)}
                                                >
                                                    <Calendar size={14} color="#10B981" />
                                                    <Text style={styles.trialDateText}>
                                                        Trial ends {editTrialEndDate.toLocaleDateString('en-GB', {
                                                            day: 'numeric',
                                                            month: 'short',
                                                            year: 'numeric',
                                                        })}
                                                    </Text>
                                                </Pressable>
                                                {showEditTrialDatePicker && (
                                                    <View style={styles.trialDatePickerContainer}>
                                                        <DateTimePicker
                                                            value={editTrialEndDate}
                                                            mode="date"
                                                            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                                            onChange={(_event: any, date?: Date) => {
                                                                if (Platform.OS === 'android') setShowEditTrialDatePicker(false);
                                                                if (date) setEditTrialEndDate(date);
                                                            }}
                                                            minimumDate={new Date()}
                                                            themeVariant="dark"
                                                        />
                                                    </View>
                                                )}
                                            </>
                                        )}
                                    </View>

                                    <View style={[styles.editActions, { marginTop: 20 }]}>
                                        <Pressable
                                            style={styles.editCancel}
                                            onPress={() => setModalMode('list')}
                                        >
                                            <Text style={styles.editCancelText}>Cancel</Text>
                                        </Pressable>
                                        <Pressable
                                            style={[styles.editSave, saving && styles.editSaveDisabled]}
                                            onPress={handleSaveEdit}
                                            disabled={saving}
                                        >
                                            {saving ? (
                                                <ActivityIndicator size="small" color="#000000" />
                                            ) : (
                                                <Text style={styles.editSaveText}>Save</Text>
                                            )}
                                        </Pressable>
                                    </View>

                                    <Pressable
                                        style={styles.deleteBtn}
                                        onPress={() => {
                                            setModalMode('list');
                                            if (selectedSub) handleRemove(selectedSub);
                                        }}
                                    >
                                        <Text style={styles.deleteBtnText}>Delete Subscription</Text>
                                    </Pressable>
                                </ScrollView>
                            </KeyboardAvoidingView>
                        </>
                    )}

                    {/* ── ADD VIEW ── */}
                    {modalMode === 'add' && (
                        <>
                            <View style={styles.sheetHeader}>
                                <Text style={styles.sheetTitle}>Add Subscription</Text>
                                <Pressable onPress={() => setModalMode('list')} hitSlop={20} accessibilityRole="button" accessibilityLabel="Back to subscription list">
                                    <View style={styles.sheetCloseBtn}>
                                        <X size={16} color="#9CA3AF" />
                                    </View>
                                </Pressable>
                            </View>

                            <KeyboardAvoidingView
                                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                                style={styles.keyboardAvoider}
                            >
                                <ScrollView
                                    style={styles.sheetScroll}
                                    contentContainerStyle={styles.formContent}
                                    showsVerticalScrollIndicator={false}
                                    keyboardShouldPersistTaps="handled"
                                >
                                    <Text style={styles.addLabel}>Merchant</Text>
                                    <TextInput
                                        style={styles.addInput}
                                        value={addMerchant}
                                        onChangeText={setAddMerchant}
                                        placeholder="e.g. Netflix"
                                        placeholderTextColor="#4B5563"
                                        autoFocus
                                    />

                                    <Text style={styles.addLabel}>{addIsBnpl ? translateUiString('Amount per payment') : 'Amount'}</Text>
                                    <View style={styles.editInputContainer}>
                                        <Text style={styles.editPrefix}>{currencySymbol}</Text>
                                        <TextInput
                                            style={styles.editInput}
                                            value={addAmount}
                                            onChangeText={setAddAmount}
                                            keyboardType="decimal-pad"
                                            placeholder="0.00"
                                            placeholderTextColor="#4B5563"
                                        />
                                    </View>

                                    <Text style={styles.addLabel}>Category</Text>
                                    <ScrollView horizontal directionalLockEnabled showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                                        <View style={styles.chipRow}>
                                            {CATEGORY_OPTIONS.map(cat => (
                                                <Pressable
                                                    key={cat}
                                                    style={[styles.chip, addCategory === cat && styles.chipActive]}
                                                    onPress={() => setAddCategory(cat)}
                                                >
                                                    <Text style={[styles.chipText, addCategory === cat && styles.chipTextActive]}>
                                                        {cat}
                                                    </Text>
                                                </Pressable>
                                            ))}
                                        </View>
                                    </ScrollView>


                                    {bankAccounts.length > 0 && (
                                        <>
                                            <Text style={styles.addLabel}>{translateUiString('Charged from')}</Text>
                                            <ScrollView horizontal directionalLockEnabled showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                                                <View style={styles.chipRow}>
                                                    <Pressable
                                                        style={[styles.chip, addSourceAccountId === null && styles.chipActive]}
                                                        onPress={() => setAddSourceAccountId(null)}
                                                    >
                                                        <Text style={[styles.chipText, addSourceAccountId === null && styles.chipTextActive]}>
                                                            {translateUiString('Not set')}
                                                        </Text>
                                                    </Pressable>
                                                    {bankAccounts.map((account) => {
                                                        const active = addSourceAccountId === account.id;
                                                        return (
                                                            <Pressable
                                                                key={account.id}
                                                                style={[styles.chip, active && styles.chipActive]}
                                                                onPress={() => setAddSourceAccountId(account.id)}
                                                            >
                                                                {active ? <Check size={12} color="#10B981" /> : null}
                                                                <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
                                                                    {accountDisplayLabel(account)}
                                                                </Text>
                                                            </Pressable>
                                                        );
                                                    })}
                                                </View>
                                            </ScrollView>
                                        </>
                                    )}

                                    <Text style={styles.addLabel}>Next Billing Date</Text>
                                    <Pressable
                                        style={styles.datePickerBtn}
                                        onPress={() => setShowAddDatePicker(!showAddDatePicker)}
                                    >
                                        <Calendar size={16} color="#10B981" />
                                        <Text style={styles.datePickerBtnText}>
                                            {addNextDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                                        </Text>
                                    </Pressable>
                                    {showAddDatePicker && (
                                        <View style={styles.datePickerContainer}>
                                            <DateTimePicker
                                                value={addNextDate}
                                                mode="date"
                                                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                                onChange={(_event: any, date?: Date) => {
                                                    if (Platform.OS === 'android') setShowAddDatePicker(false);
                                                    if (date) setAddNextDate(date);
                                                }}
                                                minimumDate={new Date()}
                                                themeVariant="dark"
                                            />
                                        </View>
                                    )}

                                    <Text style={styles.addLabel}>Billing Cycle</Text>
                                    <View style={styles.chipRow}>
                                        {CYCLE_OPTIONS.map(c => (
                                            <Pressable
                                                key={c}
                                                style={[styles.chip, addCycle === c && styles.chipActive]}
                                                onPress={() => setAddCycle(c)}
                                            >
                                                <Text style={[styles.chipText, addCycle === c && styles.chipTextActive]}>
                                                    {c.charAt(0).toUpperCase() + c.slice(1)}
                                                </Text>
                                            </Pressable>
                                        ))}
                                    </View>

                                    <View style={styles.trialCard}>
                                        <View style={styles.trialHeaderRow}>
                                            <View style={styles.trialHeaderLeft}>
                                                <Gift size={15} color="#10B981" />
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.trialTitle}>Free trial</Text>
                                                    <Text style={styles.trialHint}>Reminders 3 days and 1 day before it ends.</Text>
                                                </View>
                                            </View>
                                            <Switch
                                                value={addIsFreeTrial}
                                                onValueChange={setAddIsFreeTrial}
                                                trackColor={{ false: '#1F2937', true: '#10B981' }}
                                                thumbColor={Platform.OS === 'android' ? (addIsFreeTrial ? '#FFFFFF' : '#9CA3AF') : undefined}
                                            />
                                        </View>
                                        {addIsFreeTrial && (
                                            <>
                                                <Pressable
                                                    style={styles.trialDateBtn}
                                                    onPress={() => setShowAddTrialDatePicker(v => !v)}
                                                >
                                                    <Calendar size={14} color="#10B981" />
                                                    <Text style={styles.trialDateText}>
                                                        Trial ends {addTrialEndDate.toLocaleDateString('en-GB', {
                                                            day: 'numeric',
                                                            month: 'short',
                                                            year: 'numeric',
                                                        })}
                                                    </Text>
                                                </Pressable>
                                                {showAddTrialDatePicker && (
                                                    <View style={styles.trialDatePickerContainer}>
                                                        <DateTimePicker
                                                            value={addTrialEndDate}
                                                            mode="date"
                                                            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                                            onChange={(_event: any, date?: Date) => {
                                                                if (Platform.OS === 'android') setShowAddTrialDatePicker(false);
                                                                if (date) setAddTrialEndDate(date);
                                                            }}
                                                            minimumDate={new Date()}
                                                            themeVariant="dark"
                                                        />
                                                    </View>
                                                )}
                                            </>
                                        )}
                                    </View>

                                    {/* BNPL toggle */}
                                    <View style={styles.trialCard}>
                                        <View style={styles.trialHeaderRow}>
                                            <View style={styles.trialHeaderLeft}>
                                                <CreditCard color="#F59E0B" size={15} />
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.trialTitle}>{translateUiString('Buy Now, Pay Later')}</Text>
                                                    <Text style={styles.trialHint}>Klarna, Clearpay, Paidy, etc.</Text>
                                                </View>
                                            </View>
                                            <Switch
                                                value={addIsBnpl}
                                                onValueChange={setAddIsBnpl}
                                                trackColor={{ false: '#1F2937', true: '#F59E0B' }}
                                                thumbColor={Platform.OS === 'android' ? (addIsBnpl ? '#FFFFFF' : '#9CA3AF') : undefined}
                                            />
                                        </View>
                                        {addIsBnpl && (
                                            <>
                                                <TextInput
                                                    style={styles.addInput}
                                                    placeholder={translateUiString('BNPL provider (optional)')}
                                                    placeholderTextColor="#555555"
                                                    value={addBnplProvider}
                                                    onChangeText={setAddBnplProvider}
                                                    returnKeyType="next"
                                                    maxLength={40}
                                                />
                                                <TextInput
                                                    style={[styles.addInput, { marginTop: 8 }]}
                                                    placeholder={translateUiString('Number of payments (e.g. 4)')}
                                                    placeholderTextColor="#555555"
                                                    value={addBnplInstallments}
                                                    onChangeText={(t) => setAddBnplInstallments(t.replace(/[^0-9]/g, ''))}
                                                    keyboardType="number-pad"
                                                    returnKeyType="done"
                                                    maxLength={3}
                                                />
                                                {(() => {
                                                    const count = parseInt(addBnplInstallments, 10);
                                                    const per = parseMoneyInput(addAmount, currencyCode);
                                                    const ready = Number.isFinite(count) && count >= 1 && Number.isFinite(per) && per > 0;
                                                    const override = parseMoneyInput(addBnplTotal, currencyCode);
                                                    const hasOverride = Number.isFinite(override) && override > 0;
                                                    const total = ready ? resolveBnplTotal(per, count, hasOverride ? override : 0, currencyCode) : 0;
                                                    const extra = ready ? bnplExtraOverSimpleSum(per, count, total, currencyCode) : 0;
                                                    return (
                                                        <>
                                                            <TextInput
                                                                style={[styles.addInput, { marginTop: 8 }]}
                                                                placeholder={ready
                                                                    ? `${translateUiString('Total to repay')} (${currencySymbol}${planTotal(per, count, currencyCode).toFixed(2)})`
                                                                    : translateUiString('Total to repay — optional, if it includes interest')}
                                                                placeholderTextColor="#555555"
                                                                value={addBnplTotal}
                                                                onChangeText={setAddBnplTotal}
                                                                keyboardType="decimal-pad"
                                                                returnKeyType="done"
                                                            />
                                                            {ready ? (
                                                                <>
                                                                    <Text style={styles.bnplTotalText}>
                                                                        {count} × {currencySymbol}{per.toFixed(2)}{hasOverride ? ' → ' : ' = '}{currencySymbol}{total.toFixed(2)} {translateUiString('total')}
                                                                    </Text>
                                                                    {extra > 0 && (
                                                                        <Text style={styles.trialHint}>
                                                                            {translateUiString('Includes')} {currencySymbol}{extra.toFixed(2)} {translateUiString('in interest or fees')}
                                                                        </Text>
                                                                    )}
                                                                </>
                                                            ) : (
                                                                <Text style={styles.trialHint}>
                                                                    {translateUiString('We track each installment and remove this once the plan is paid off.')}
                                                                </Text>
                                                            )}
                                                        </>
                                                    );
                                                })()}
                                            </>
                                        )}
                                    </View>

                                    <View style={[styles.editActions, { marginTop: 20 }]}>
                                        <Pressable
                                            style={styles.editCancel}
                                            onPress={() => setModalMode('list')}
                                        >
                                            <Text style={styles.editCancelText}>Cancel</Text>
                                        </Pressable>
                                        <Pressable
                                            style={[styles.editSave, addSaving && styles.editSaveDisabled]}
                                            onPress={handleAddSubscription}
                                            disabled={addSaving}
                                        >
                                            {addSaving ? (
                                                <ActivityIndicator size="small" color="#000000" />
                                            ) : (
                                                <Text style={styles.editSaveText}>Add</Text>
                                            )}
                                        </Pressable>
                                    </View>
                                </ScrollView>
                            </KeyboardAvoidingView>
                        </>
                    )}
                </View>
            </Modal>
        </View>
    );
}

// Memoized: with onUpdate now stable (useDashboardData.refetch) and the rest
// primitive props, this 1450-line carousel stops reconciling on every dashboard
// re-render. NOTE: a changing `key` prop at the call site still forces a full
// remount — refresh via a refreshToken prop instead to get the full benefit.
export const SubscriptionCarousel = React.memo(SubscriptionCarouselBase);

const styles = StyleSheet.create({
    container: {
        marginBottom: 8,
    },
    keyboardAvoider: {
        flex: 1,
    },
    containerCompact: {
        marginBottom: 0,
        flex: 1,
    },
    loadingContainer: {
        height: 60,
        alignItems: 'center',
        justifyContent: 'center',
    },

    // ── Summary Card ──
    summaryRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        height: '100%',
    },
    summaryCard: {
        flex: 1,
        flexDirection: 'column',
        backgroundColor: 'transparent',
        padding: 20,
        height: '100%',
        justifyContent: 'flex-start',
        width: '100%',
    },
    summaryCardPressed: {
        opacity: 0.78,
    },
    summaryHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 16,
    },
    summaryTitle: {
        fontSize: 14,
        color: '#FFFFFF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    summaryAmount: {
        fontSize: 28,
        fontWeight: '700',
        color: '#FFFFFF',
        marginBottom: 4,
        fontFamily: 'Inter_700Bold',
    },
    summarySub: {
        fontSize: 12,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },

    // ── Sheet Modal ──
    sheetContainer: {
        flex: 1,
        backgroundColor: '#111827',
    },
    sheetHandle: {
        width: 36,
        height: 4,
        borderRadius: 2,
        backgroundColor: '#374151',
        alignSelf: 'center',
        marginTop: 12,
        marginBottom: 4,
    },
    sheetHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 20,
        paddingBottom: 18,
        borderBottomWidth: 1,
        borderBottomColor: '#1F2937',
    },
    sheetTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    sheetHeaderActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    sheetAddBtn: {
        width: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.2)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    sheetCloseBtn: {
        width: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#2D3748',
        alignItems: 'center',
        justifyContent: 'center',
    },

    // Total row
    sheetTotalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 18,
        borderBottomWidth: 1,
        borderBottomColor: '#1F2937',
    },
    sheetTotalLabel: {
        color: '#6B7280',
        fontSize: 11,
        fontFamily: 'Inter_500Medium',
        textTransform: 'uppercase',
        letterSpacing: 0.6,
        marginBottom: 4,
    },
    sheetTotalAmount: {
        color: '#10B981',
        fontSize: 26,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -0.5,
    },
    sheetTotalBadge: {
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        borderRadius: 20,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.2)',
    },
    sheetTotalBadgeText: {
        color: '#10B981',
        fontSize: 12,
        fontFamily: 'Inter_600SemiBold',
    },

    sheetScroll: {
        flex: 1,
    },
    sheetScrollContent: {
        padding: 16,
        paddingBottom: 100,
    },
    formContent: {
        padding: 20,
        paddingBottom: 40,
    },
    sheetList: {
        gap: 10,
    },

    // ── Subscription Row ──
    subRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#1A2332',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#243044',
    },
    subRowLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    subRowIcon: {
        width: 38,
        height: 38,
        borderRadius: 11,
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.15)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    subRowInfo: {
        justifyContent: 'center',
        flex: 1,
    },
    subRowName: {
        color: '#F3F4F6',
        fontSize: 15,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 4,
    },
    subMetaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        flexWrap: 'wrap',
    },
    accountPill: {
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        borderRadius: 5,
        paddingHorizontal: 6,
        paddingVertical: 1,
        maxWidth: 120,
    },
    accountPillText: {
        fontSize: 10,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    subMetaAsk: {
        color: '#10B981',
        fontSize: 11,
        fontFamily: 'Inter_600SemiBold',
    },
    subMetaText: {
        color: '#6B7280',
        fontSize: 11,
        fontFamily: 'Inter_400Regular',
    },
    metaDot: {
        width: 3,
        height: 3,
        borderRadius: 1.5,
        backgroundColor: '#374151',
    },
    urgentPill: {
        backgroundColor: 'rgba(239, 68, 68, 0.12)',
        borderRadius: 5,
        paddingHorizontal: 5,
        paddingVertical: 1,
    },
    urgentPillText: {
        fontSize: 10,
        color: '#EF4444',
        fontFamily: 'Inter_600SemiBold',
    },
    duePill: {
        backgroundColor: 'rgba(245, 158, 11, 0.12)',
        borderRadius: 5,
        paddingHorizontal: 5,
        paddingVertical: 1,
    },
    duePillText: {
        fontSize: 10,
        color: '#F59E0B',
        fontFamily: 'Inter_600SemiBold',
        textTransform: 'uppercase',
    },
    subRowRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    subRowAmount: {
        color: '#F9FAFB',
        fontSize: 15,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    subRowPerLabel: {
        color: '#6B7280',
        fontSize: 10,
        fontFamily: 'Inter_400Regular',
        marginTop: 1,
    },
    bnplBlock: {
        marginTop: 8,
        gap: 5,
    },
    bnplBadgeText: {
        color: '#F59E0B',
        fontSize: 11,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    bnplProgressTrack: {
        height: 5,
        borderRadius: 3,
        backgroundColor: 'rgba(245, 158, 11, 0.15)',
        overflow: 'hidden',
    },
    bnplProgressFill: {
        height: 5,
        borderRadius: 3,
        backgroundColor: '#F59E0B',
    },
    bnplProgressFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    bnplPaidText: {
        color: '#9CA3AF',
        fontSize: 11,
        fontFamily: 'Inter_400Regular',
        flexShrink: 1,
    },
    markPaidBtn: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 7,
        backgroundColor: 'rgba(245, 158, 11, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(245, 158, 11, 0.35)',
        marginLeft: 8,
    },
    markPaidText: {
        color: '#F59E0B',
        fontSize: 11,
        fontWeight: '700',
        fontFamily: 'Inter_600SemiBold',
    },
    bnplTotalText: {
        fontSize: 13,
        color: '#F59E0B',
        fontFamily: 'Inter_600SemiBold',
        marginTop: 8,
    },
    inlineDeleteBtn: {
        padding: 7,
        backgroundColor: 'rgba(239, 68, 68, 0.08)',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(239, 68, 68, 0.15)',
    },

    // ── Delete Button ──
    deleteBtn: {
        marginTop: 16,
        paddingVertical: 14,
        borderRadius: 12,
        backgroundColor: 'rgba(239, 68, 68, 0.08)',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(239, 68, 68, 0.15)',
    },
    deleteBtnText: {
        fontSize: 14,
        color: '#EF4444',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },

    // ── Empty State ──
    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 52,
        gap: 8,
    },
    emptyIconCircle: {
        width: 60,
        height: 60,
        borderRadius: 18,
        backgroundColor: 'rgba(16, 185, 129, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.15)',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 10,
    },
    emptyTitle: {
        fontSize: 16,
        color: '#F3F4F6',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    emptySub: {
        fontSize: 13,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        maxWidth: 220,
    },
    emptyAddBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 22,
        backgroundColor: '#10B981',
        paddingVertical: 13,
        paddingHorizontal: 24,
        borderRadius: 12,
    },
    emptyAddBtnText: {
        fontSize: 14,
        color: '#000000',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },

    // ── Form Fields ──
    editInputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1A2332',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#2D3748',
        marginBottom: 20,
    },
    editPrefix: {
        fontSize: 17,
        color: '#10B981',
        fontWeight: '600',
        paddingLeft: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    editInput: {
        flex: 1,
        fontSize: 17,
        color: '#F9FAFB',
        paddingVertical: 14,
        paddingHorizontal: 10,
        fontFamily: 'Inter_400Regular',
    },
    editActions: {
        flexDirection: 'row',
        gap: 10,
    },
    editCancel: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
        backgroundColor: '#1A2332',
        borderWidth: 1,
        borderColor: '#2D3748',
    },
    editCancelText: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
    },
    editSave: {
        flex: 1.5,
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
        backgroundColor: '#10B981',
    },
    editSaveDisabled: {
        opacity: 0.6,
    },
    editSaveText: {
        fontSize: 14,
        color: '#000000',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },

    addLabel: {
        fontSize: 11,
        color: '#6B7280',
        fontFamily: 'Inter_500Medium',
        marginBottom: 8,
        textTransform: 'uppercase',
        letterSpacing: 0.6,
    },
    addInput: {
        backgroundColor: '#1A2332',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#2D3748',
        paddingVertical: 14,
        paddingHorizontal: 14,
        fontSize: 16,
        color: '#F9FAFB',
        fontFamily: 'Inter_400Regular',
        marginBottom: 16,
    },

    // ── Date Picker ──
    datePickerBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#1A2332',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#2D3748',
        paddingVertical: 14,
        paddingHorizontal: 14,
        marginBottom: 16,
    },
    datePickerBtnText: {
        fontSize: 15,
        color: '#F9FAFB',
        fontFamily: 'Inter_400Regular',
    },
    datePickerContainer: {
        backgroundColor: '#1A2332',
        borderRadius: 12,
        marginBottom: 16,
        overflow: 'hidden',
    },

    // ── Chips ──
    chipScroll: {
        marginBottom: 16,
    },
    chipRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 16,
    },
    appChipRow: {
        marginTop: -6,
    },
    editHint: {
        fontSize: 13,
        lineHeight: 18,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginBottom: 10,
    },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 20,
        backgroundColor: '#1A2332',
        borderWidth: 1,
        borderColor: '#2D3748',
    },
    chipActive: {
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        borderColor: '#10B981',
    },
    chipText: {
        fontSize: 13,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
    },
    chipTextActive: {
        color: '#10B981',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },

    // ── Free Trial card ──
    trialCard: {
        backgroundColor: '#1A2332',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#243044',
        padding: 12,
        gap: 10,
        marginBottom: 8,
    },
    trialHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    trialHeaderLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
    },
    trialTitle: {
        fontSize: 14,
        color: '#F3F4F6',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    trialHint: {
        fontSize: 11,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    trialDateBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#0F1724',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#243044',
        paddingVertical: 11,
        paddingHorizontal: 12,
    },
    trialDateText: {
        fontSize: 13,
        color: '#E5E7EB',
        fontFamily: 'Inter_400Regular',
    },
    trialDatePickerContainer: {
        backgroundColor: '#0F1724',
        borderRadius: 10,
        overflow: 'hidden',
    },
});
