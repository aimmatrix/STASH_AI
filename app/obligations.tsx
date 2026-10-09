// app/obligations.tsx
//
// Bills & Obligations — recurring bills the user owes, plus the per-month
// sinking-fund contribution to be ready for each one. Backed by the
// obligations engine in supabase/migrations/create_obligations_engine.sql,
// which auto-creates a "<Name> Fund" pot for any long-cycle bill (quarterly,
// semi-annual, yearly) at INSERT time.
//
// Surface decisions:
//   • Top summary tile: total monthly contribution + count of urgent (≤30d).
//   • Each row: name + frequency + days-until-due + monthly-needed + pot link.
//   • Editor modal: name, total amount, frequency chip row, native date picker.
//   • Auto-pot suggestion is server-side via the AFTER-INSERT trigger; the
//     client just shows a confirmation toast that mentions the new pot name.

import DateTimePicker from '@react-native-community/datetimepicker';
import { Stack } from 'expo-router';
import { HOME_ROUTE, safeGoBack } from '../lib/navigation';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { currencyFractionDigits, formatMoneyAnyCurrency } from '../constants/Currencies';
import { AlertTriangle, ArrowLeft, Bell, Calendar, ChevronRight, CreditCard, Plus, X } from 'lucide-react-native';
import { useMemo, useState, useEffect, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Alert, FlatList, KeyboardAvoidingView, Modal, Platform, RefreshControl, StyleSheet, Switch, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { formatBnplBadge } from '../lib/bnpl';
import { parseLocalDate } from '../utils/paydayLogic';
import { subscribeToSubscriptionChanges } from '../lib/subscriptionEvents';
import { SubscriptionEditSheet } from '../components/SubscriptionEditSheet';
import { supabase } from '../lib/supabase';
import { TextInput } from '../components/TextInput';
import { Text } from '../components/Text';
import { DeleteButton } from '../components/ui/ActionButtons';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    DEFAULT_OBLIGATION_LEAD_DAYS,
    ensureNotificationPermissionForObligations,
    OBLIGATION_LEAD_OPTIONS,
} from '../lib/obligationNotifications';
import { defaultDueDateForFrequency } from '../lib/obligationMath';
import {
    daysUntil,
    frequencyLabel,
    Obligation,
    ObligationFrequency,
    useObligations,
} from '../hooks/useObligations';
import { useCurrency } from '../context/CurrencyContext';
import { translateUiString } from '../lib/i18n/translationStore';
import { hydrateSubscriptionSource, Subscription, subscriptionDisplayName } from '../lib/subscriptionDetector';
import { billedVia, storeBillerToName } from '../lib/storeBilledSubscription';
import { monthlyTotalInDisplayCurrency } from '../lib/subscriptionMath';
import { requestQuickSubscriptionOpen } from '../lib/quickSubscriptionEvents';
import { DEMO_SUBSCRIPTIONS, USE_DEMO_DATA } from '../lib/demoData';

const COLORS = {
    bg: '#0F172A',
    surface: '#1E293B',
    border: '#334155',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    rose: '#EF4444',
    amber: '#F59E0B',
};

const FREQUENCIES: { key: ObligationFrequency; label: string }[] = [
    { key: 'weekly',      label: 'Weekly' },
    { key: 'monthly',     label: 'Monthly' },
    { key: 'quarterly',   label: 'Quarterly' },
    { key: 'semi_annual', label: 'Every 6 mo' },
    { key: 'yearly',      label: 'Yearly' },
];

interface FormState {
    id?: string;
    name: string;
    amount: string;
    frequency: ObligationFrequency;
    dueDate: Date;
    isActive: boolean;
    remindersEnabled: boolean;
    reminderLeadDays: number[];
}

const EMPTY_FORM: FormState = {
    name: '',
    amount: '',
    frequency: 'yearly',
    dueDate: defaultDueDateForFrequency('yearly'),
    isActive: true,
    remindersEnabled: true,
    reminderLeadDays: [...DEFAULT_OBLIGATION_LEAD_DAYS],
};

function fmtDate(d: Date): string {
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function toIsoDate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function fmtMoney(n: number, code: string): string {
    const digits = currencyFractionDigits(code);
    try {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency: code, maximumFractionDigits: digits }).format(n);
    } catch {
        return `${code} ${n.toFixed(digits)}`;
    }
}

function daysCopy(days: number): string {
    if (days < 0) return `${-days} day${days === -1 ? '' : 's'} overdue`;
    if (days === 0) return 'Due today';
    if (days === 1) return 'Due tomorrow';
    if (days < 30) return `Due in ${days} days`;
    const months = Math.round(days / 30);
    return `Due in ~${months} mo`;
}

/**
 * Days until a subscription billing date (mirrors SubscriptionCarousel logic).
 *
 * subscriptions.next_billing_date is a DATE column, so PostgREST hands us
 * "2026-09-12". `new Date()` reads that as UTC midnight, which is the previous
 * day for every user west of UTC — a subscription billing tomorrow rendered as
 * "Due today". parseLocalDate builds it in the device's own timezone.
 */
function getDaysUntilBilling(dateStr: string): number {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const target = parseLocalDate(dateStr);
    const targetDay = new Date(target.getFullYear(), target.getMonth(), target.getDate());
    return Math.ceil((targetDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export default function ObligationsScreen() {
    const {
        obligations,
        summary,
        loading,
        refreshing,
        error,
        refetch,
        createObligation,
        updateObligation,
        deleteObligation,
        remindersPersisted,
    } = useObligations();

    const { currencyCode: displayCurrency, currencySymbol } = useCurrency();

    // ── Subscriptions (reuse same fetch as SubscriptionCarousel) ─────────────
    const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
    const [subsLoading, setSubsLoading] = useState(true);

    const fetchSubscriptions = useCallback(async () => {
        if (__DEV__ && USE_DEMO_DATA) {
            setSubscriptions(DEMO_SUBSCRIPTIONS);
            setSubsLoading(false);
            return;
        }
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            const { data, error: fetchError } = await supabase
                .from('subscriptions')
                .select('*')
                .eq('user_id', user.id)
                .eq('is_active', true)
                .order('next_billing_date', { ascending: true });
            if (!fetchError && data) {
                setSubscriptions((data as Record<string, unknown>[]).map(hydrateSubscriptionSource));
            }
        } catch {
            // best-effort
        } finally {
            setSubsLoading(false);
        }
    }, []);

    const [bnplRows, setBnplRows] = useState<{ id: string; name: string; next_due_date: string | null; bnpl_provider: string | null; currency_code: string | null }[]>([]);
    const fetchBnpl = useCallback(async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const { data } = await supabase
            .from('recurring_payments')
            .select('id, name, next_due_date, bnpl_provider, currency_code')
            .eq('user_id', user.id)
            .eq('is_bnpl', true);
        if (data) setBnplRows(data);
    }, []);
    useEffect(() => { void fetchBnpl(); }, [fetchBnpl]);

    useEffect(() => {
        fetchSubscriptions();
    }, [fetchSubscriptions]);

    // Same refresh contract as components/SubscriptionCarousel.tsx: re-read on
    // the shared change event and whenever the screen comes back into focus.
    // Without it a subscription added anywhere else never appears here.
    useEffect(() => subscribeToSubscriptionChanges(() => {
        void fetchSubscriptions();
        void fetchBnpl();
    }), [fetchSubscriptions, fetchBnpl]);

    useFocusEffect(useCallback(() => {
        void fetchSubscriptions();
        void fetchBnpl();
    }, [fetchSubscriptions, fetchBnpl]));

    // ── Combined "Committed monthly" total ───────────────────────────────────
    // Two separate tables — subscriptions + obligations. A merchant appearing
    // in both would double-count (known MVP limitation — acceptable for now).
    const subsMonthlyTotal = useMemo(
        () => monthlyTotalInDisplayCurrency(subscriptions, displayCurrency),
        [subscriptions, displayCurrency],
    );
    const billsMonthlyTotal = summary?.total_monthly_needed ?? 0;
    // Use obligations currency_code if available; fall back to display currency.
    const combinedCurrencyCode = summary?.currency_code ?? displayCurrency;
    const combinedMonthly = subsMonthlyTotal + billsMonthlyTotal;

    // BNPL rows from recurring_payments (Feature H-B)

    const handleRefreshAll = useCallback(() => {
        refetch();
        void fetchSubscriptions();
        void fetchBnpl();
    }, [refetch, fetchSubscriptions, fetchBnpl]);

    const [editingSub, setEditingSub] = useState<Subscription | null>(null);
    const [editorOpen, setEditorOpen] = useState(false);
    const [form, setForm] = useState<FormState>(EMPTY_FORM);
    const [submitting, setSubmitting] = useState(false);

    // Map obligation.id → server-computed monthly_needed / is_urgent so each
    // list row can show those without re-doing the date math in JS.
    const summaryById = useMemo(() => {
        const map = new Map<string, { monthly_needed: number; is_urgent: boolean }>();
        if (summary?.obligations) {
            for (const r of summary.obligations) {
                map.set(r.id, { monthly_needed: r.monthly_needed, is_urgent: r.is_urgent });
            }
        }
        return map;
    }, [summary]);

    const urgentCount = useMemo(
        () => (summary?.obligations ?? []).filter(r => r.is_urgent).length,
        [summary],
    );

    const openCreate = () => {
        // Feature I: adding a bill is now FREE — paywall removed.
        // Server RLS was already permissive for INSERT on obligations.
        setForm(EMPTY_FORM);
        setEditorOpen(true);
    };

    const openEdit = (o: Obligation) => {
        setForm({
            id: o.id,
            name: o.name,
            amount: String(o.total_amount),
            frequency: o.frequency,
            dueDate: new Date(o.next_due_date),
            isActive: o.is_active,
            remindersEnabled: o.reminders_enabled,
            reminderLeadDays: [...o.reminder_lead_days],
        });
        setEditorOpen(true);
    };

    const close = () => {
        setEditorOpen(false);
        setForm(EMPTY_FORM);
    };

    const handleSave = async () => {
        const name = form.name.trim();
        // An existing bill's amount is in the bill's own currency; a new one is in the display currency.
        const amountCurrency = (form.id ? obligations.find(o => o.id === form.id)?.currency_code : null) ?? displayCurrency;
        const amount = parseMoneyInput(form.amount, amountCurrency);
        if (!name) { Alert.alert('Name required', 'Give this bill a name.'); return; }
        if (!(amount > 0)) { Alert.alert('Invalid amount', 'Total amount must be greater than zero.'); return; }
        if (form.remindersEnabled && form.reminderLeadDays.length === 0) {
            Alert.alert('Pick a reminder', 'Choose at least one reminder time.');
            return;
        }

        setSubmitting(true);
        try {
            const dueIso = toIsoDate(form.dueDate);
            if (form.id) {
                const ok = await updateObligation(form.id, {
                    name,
                    total_amount: amount,
                    frequency: form.frequency,
                    next_due_date: dueIso,
                    is_active: form.isActive,
                    reminders_enabled: form.remindersEnabled,
                    reminder_lead_days: form.reminderLeadDays,
                });
                if (!ok) return;
                Alert.alert('Saved', 'Your bill has been updated.');
            } else {
                const created = await createObligation({
                    name,
                    currency_code: displayCurrency,
                    total_amount: amount,
                    frequency: form.frequency,
                    next_due_date: dueIso,
                    is_active: true,
                    reminders_enabled: form.remindersEnabled,
                    reminder_lead_days: form.reminderLeadDays,
                });
                if (!created) return;
                // The server-side trigger auto-creates a Sinking Fund pot for
                // long-cycle obligations. Surface that to the user so the new
                // pot doesn't appear "out of nowhere" on the dashboard.
                if (['quarterly','semi_annual','yearly'].includes(form.frequency)) {
                    Alert.alert(
                        'Bill added — sinking fund pot created',
                        `We created a "${name} Fund" pot. Stash money there each month so you're ready when the bill arrives.`,
                    );
                } else {
                    Alert.alert('Bill added', 'Tracking this on your dashboard.');
                }
            }
            close();
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = (o: Obligation) => {
        Alert.alert(
            'Delete bill?',
            `Stop tracking "${o.name}"?\n\nIts linked pot${o.pot_name ? ` ("${o.pot_name}")` : ''} stays — delete that separately if you no longer need it.`,
            [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete', style: 'destructive', onPress: async () => { await deleteObligation(o.id); } },
            ],
        );
    };

    const renderItem = ({ item }: { item: Obligation }) => {
        const meta = summaryById.get(item.id);
        const days = daysUntil(item.next_due_date);
        const urgent = meta?.is_urgent ?? false;
        const monthly = meta?.monthly_needed ?? 0;
        return (
            <Pressable
                onPress={() => openEdit(item)}
                style={[styles.row, !item.is_active && styles.rowInactive]}
                accessibilityRole="button"
                accessibilityLabel={`Edit obligation ${item.name}`}
            >
                <View style={styles.rowHeader}>
                    <Text style={styles.rowName} numberOfLines={1}>{item.name}</Text>
                    <View style={styles.rowHeaderBadges}>
                        {item.reminders_enabled ? (
                            <View style={styles.reminderPill} accessibilityLabel="Reminders on">
                                <Bell size={11} color={COLORS.emerald} />
                            </View>
                        ) : null}
                        {urgent ? (
                            <View style={styles.urgentPill}>
                                <AlertTriangle size={11} color={COLORS.amber} />
                                <Text style={styles.urgentText}>Soon</Text>
                            </View>
                        ) : null}
                    </View>
                </View>
                <View style={styles.rowMetaLine}>
                    <Calendar size={12} color={COLORS.textMuted} />
                    <Text style={styles.rowMetaText}>
                        {daysCopy(days)} · {frequencyLabel(item.frequency)} · {fmtMoney(item.total_amount, item.currency_code)}
                    </Text>
                </View>
                <View style={styles.rowFooter}>
                    <Text style={styles.rowMonthly}>
                        Set aside <Text style={styles.rowMonthlyAmount}>{fmtMoney(monthly, item.currency_code)}</Text>/mo
                    </Text>
                    {item.pot_name ? (
                        <Text style={styles.rowPot} numberOfLines={1}>→ 🏦 {item.pot_name}</Text>
                    ) : null}
                    <DeleteButton
                        onPress={() => handleDelete(item)}
                        variant="bare"
                        iconSize={14}
                        style={styles.deleteBtn}
                        accessibilityLabel={`Delete ${item.name}`}
                    />
                </View>
            </Pressable>
        );
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable onPress={() => safeGoBack(HOME_ROUTE)} hitSlop={10} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Go back">
                    <ArrowLeft size={22} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>{translateUiString('Bills & Subscriptions')}</Text>
                <View style={styles.iconBtn} />
            </View>

            <FlatList
                data={obligations}
                keyExtractor={o => o.id}
                renderItem={renderItem}
                contentContainerStyle={styles.list}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefreshAll} tintColor={COLORS.emerald} />}
                showsVerticalScrollIndicator={false}
                ListHeaderComponent={
                    <>
                        {combinedMonthly > 0 ? (
                            <View style={styles.summaryCard}>
                                <Text style={styles.summaryLabel}>{translateUiString('Committed monthly')}</Text>
                                <Text style={styles.summaryAmount}>{fmtMoney(combinedMonthly, combinedCurrencyCode)}</Text>
                                <Text style={styles.summaryBody}>
                                    {subscriptions.length > 0 ? `${subscriptions.length} subscription${subscriptions.length === 1 ? '' : 's'}` : ''}
                                    {subscriptions.length > 0 && (summary?.obligations.length ?? 0) > 0 ? ' · ' : ''}
                                    {(summary?.obligations.length ?? 0) > 0 ? `${summary!.obligations.length} bill${summary!.obligations.length === 1 ? '' : 's'}` : ''}
                                    {urgentCount > 0 ? ` · ${urgentCount} due soon` : ''}
                                </Text>
                            </View>
                        ) : null}

                        {error ? <Text style={styles.error}>{error}</Text> : null}

                        <View style={styles.sectionHeader}>
                            <CreditCard size={14} color={COLORS.emerald} />
                            <Text style={styles.sectionTitle}>{translateUiString('Subscriptions')}</Text>
                            <Pressable
                                onPress={requestQuickSubscriptionOpen}
                                style={styles.sectionAddBtn}
                                hitSlop={10}
                                accessibilityRole="button"
                                accessibilityLabel="Add subscription"
                            >
                                <Plus size={14} color={COLORS.emerald} />
                            </Pressable>
                        </View>

                        {subsLoading ? null : subscriptions.length === 0 ? (
                            <View style={styles.sectionEmpty}>
                                <Text style={styles.sectionEmptyText}>No subscriptions tracked yet.</Text>
                                <Pressable
                                    onPress={requestQuickSubscriptionOpen}
                                    style={styles.sectionEmptyBtn}
                                    accessibilityRole="button"
                                    accessibilityLabel="Add your first subscription"
                                >
                                    <Plus size={13} color={COLORS.emerald} />
                                    <Text style={styles.sectionEmptyBtnText}>Add subscription</Text>
                                </Pressable>
                            </View>
                        ) : (
                            <View>
                                {subscriptions.map(sub => {
                                    const daysUntilBilling = getDaysUntilBilling(sub.next_billing_date);
                                    const isUrgent = daysUntilBilling > 0 && daysUntilBilling <= 5;
                                    const isDue = daysUntilBilling <= 0;
                                    const cycleLabel = sub.cycle.charAt(0).toUpperCase() + sub.cycle.slice(1);
                                    const dateLabel = isDue
                                        ? 'Due today'
                                        : daysUntilBilling === 1
                                            ? 'Tomorrow'
                                            : parseLocalDate(sub.next_billing_date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
                                    return (
                                        <Pressable
                                            key={sub.id}
                                            style={({ pressed }) => [styles.subRow, pressed && { opacity: 0.72 }]}
                                            onPress={() => setEditingSub(sub)}
                                            accessibilityRole="button"
                                            accessibilityLabel="Edit subscription"
                                            accessibilityHint="Change the name, amount or date, or remove it"
                                            testID="obligations-sub-row"
                                        >
                                            <View style={styles.subRowInfo}>
                                                <Text style={styles.subRowName} numberOfLines={1}>{subscriptionDisplayName(sub)}</Text>
                                                <View style={styles.subRowMeta}>
                                                    {storeBillerToName(sub) ? (
                                                        <Text style={styles.subRowAsk}>{translateUiString('Which app is this?')}</Text>
                                                    ) : (
                                                        <Text style={styles.subRowMetaText}>{cycleLabel}</Text>
                                                    )}
                                                    <View style={styles.metaDot} />
                                                    <Text style={[styles.subRowMetaText, isUrgent && styles.subRowMetaUrgent, isDue && styles.subRowMetaDue]}>{dateLabel}</Text>
                                                    {billedVia(sub) ? (
                                                        <>
                                                            <View style={styles.metaDot} />
                                                            <Text style={styles.subRowMetaText} numberOfLines={1}>
                                                                {translateUiString('via {store}').replace('{store}', billedVia(sub)!)}
                                                            </Text>
                                                        </>
                                                    ) : null}
                                                </View>
                                            </View>
                                            <Text style={styles.subRowAmount}>
                                                {formatMoneyAnyCurrency(Number(sub.amount), sub.currency_code || displayCurrency)}
                                            </Text>
                                            <ChevronRight size={16} color={COLORS.textMuted} />
                                        </Pressable>
                                    );
                                })}
                                <Text style={styles.subsManageHint}>{translateUiString('Tap a subscription to change or remove it.')}</Text>
                            </View>
                        )}

                        <View style={styles.sectionHeader}>
                            <Calendar size={14} color={COLORS.amber} />
                            <Text style={styles.sectionTitle}>{translateUiString('Bills')}</Text>
                            <Pressable
                                onPress={openCreate}
                                style={styles.sectionAddBtn}
                                hitSlop={10}
                                accessibilityRole="button"
                                accessibilityLabel="Add new bill"
                            >
                                <Plus size={14} color={COLORS.amber} />
                            </Pressable>
                        </View>

                        <View style={styles.intro}>
                            <Text style={styles.introBody}>
                                Track recurring bills (insurance, tax, MOT) and the monthly contribution to stay ready. Quarterly+ bills get an auto-created Sinking Fund pot.
                            </Text>
                        </View>
                    </>
                }
                ListEmptyComponent={
                    !loading ? (
                        <View style={styles.empty}>
                            <Text style={styles.emptyTitle}>No bills tracked</Text>
                            <Text style={styles.emptyBody}>Tap + to add a recurring bill — e.g. car insurance, MOT, council tax.</Text>
                        </View>
                    ) : null
                }
                ListFooterComponent={
                    bnplRows.length > 0 ? (
                        <View style={styles.bnplSection}>
                            <Text style={styles.bnplSectionTitle}>{translateUiString('Buy Now, Pay Later')}</Text>
                            {bnplRows.map(row => (
                                <View key={row.id} style={styles.bnplRow}>
                                    <View style={styles.bnplBadge}>
                                        <Text style={styles.bnplBadgeText}>{formatBnplBadge(row.bnpl_provider)}</Text>
                                    </View>
                                    <Text style={styles.bnplName} numberOfLines={1}>{row.name}</Text>
                                    {row.next_due_date ? (
                                        <Text style={styles.bnplDue}>Due {new Date(row.next_due_date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</Text>
                                    ) : null}
                                </View>
                            ))}
                        </View>
                    ) : null
                }
            />

            {/* FAB — Add bill (free, no Pro badge) */}
            <Pressable
                onPress={openCreate}
                style={styles.fab}
                accessibilityRole="button"
                accessibilityLabel="Add new bill"
            >
                <Plus size={24} color="#0F172A" />
            </Pressable>

            <ObligationEditorModal
                visible={editorOpen}
                form={form}
                submitting={submitting}
                remindersPersisted={remindersPersisted}
                onChange={setForm}
                onClose={close}
                onSave={handleSave}
            />

            {/* Editing a subscription from the row the user is already looking at.
                It writes through lib/subscriptionEdit.ts, which broadcasts on the
                shared change event — so the list here and the dashboard carousel
                both reload without either knowing about the other. */}
            <SubscriptionEditSheet
                visible={editingSub != null}
                subscription={editingSub}
                currencySymbol={currencySymbol}
                currencyCode={displayCurrency}
                onClose={() => setEditingSub(null)}
                onChanged={handleRefreshAll}
            />
        </SafeAreaView>
    );
}

// ─── Editor modal ────────────────────────────────────────────────────────────

interface ObligationEditorModalProps {
    visible: boolean;
    form: FormState;
    submitting: boolean;
    remindersPersisted: boolean;
    onChange: (f: FormState) => void;
    onClose: () => void;
    onSave: () => void;
}

function ObligationEditorModal({
    visible,
    form,
    submitting,
    remindersPersisted,
    onChange,
    onClose,
    onSave,
}: ObligationEditorModalProps) {
    const isEdit = !!form.id;
    const [datePickerOpen, setDatePickerOpen] = useState(false);

    const toggleReminders = async (enabled: boolean) => {
        if (enabled && Platform.OS !== 'web') {
            const granted = await ensureNotificationPermissionForObligations();
            if (!granted) {
                Alert.alert(
                    'Notifications off',
                    'Enable notifications in Settings to get bill reminders.',
                );
                return;
            }
        }
        onChange({ ...form, remindersEnabled: enabled });
    };

    const toggleLeadDay = (days: number) => {
        const selected = form.reminderLeadDays.includes(days);
        const next = selected
            ? form.reminderLeadDays.filter(d => d !== days)
            : [...form.reminderLeadDays, days].sort((a, b) => b - a);
        onChange({ ...form, reminderLeadDays: next });
    };

    return (
        <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
            <SafeAreaView style={styles.container} edges={['top']}>
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    style={styles.keyboardView}
                >
                <View style={styles.header}>
                    <Pressable onPress={onClose} hitSlop={10} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Close editor">
                        <X size={22} color={COLORS.text} />
                    </Pressable>
                    <Text style={styles.headerTitle}>{isEdit ? 'Edit bill' : 'New bill'}</Text>
                    <View style={styles.iconBtn} />
                </View>

                <View style={styles.formBody}>
                    <Text style={styles.label}>Name</Text>
                    <TextInput
                        style={styles.input}
                        value={form.name}
                        onChangeText={name => onChange({ ...form, name })}
                        placeholder="Car insurance"
                        placeholderTextColor={COLORS.textMuted}
                        autoCapitalize="words"
                    />

                    <Text style={[styles.label, styles.labelMt]}>Total amount</Text>
                    <TextInput
                        style={styles.input}
                        value={form.amount}
                        onChangeText={amount => onChange({ ...form, amount })}
                        placeholder="600.00"
                        placeholderTextColor={COLORS.textMuted}
                        keyboardType="decimal-pad"
                    />
                    <Text style={styles.helper}>
                        The full amount for each billing cycle — e.g. £240 every month, or £600 once a year.
                    </Text>

                    <Text style={[styles.label, styles.labelMt]}>Frequency</Text>
                    <View style={styles.chipRow}>
                        {FREQUENCIES.map(f => {
                            const selected = f.key === form.frequency;
                            return (
                                <Pressable
                                    key={f.key}
                                    onPress={() => onChange({
                                        ...form,
                                        frequency: f.key,
                                        ...(!form.id ? { dueDate: defaultDueDateForFrequency(f.key) } : {}),
                                    })}
                                    style={[styles.chip, selected && styles.chipSelected]}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Set frequency ${f.label}`}
                                >
                                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{f.label}</Text>
                                </Pressable>
                            );
                        })}
                    </View>

                    <Text style={[styles.label, styles.labelMt]}>Next due date</Text>
                    <Pressable
                        onPress={() => setDatePickerOpen(true)}
                        style={[styles.input, styles.dateBtn]}
                        accessibilityRole="button"
                        accessibilityLabel={`Pick due date (currently ${fmtDate(form.dueDate)})`}
                    >
                        <Calendar size={16} color={COLORS.textMuted} />
                        <Text style={styles.dateBtnText}>{fmtDate(form.dueDate)}</Text>
                    </Pressable>
                    {datePickerOpen && (
                        <View style={styles.datePickerWrap}>
                            <DateTimePicker
                                value={form.dueDate}
                                mode="date"
                                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                onChange={(_event, date) => {
                                    if (Platform.OS === 'android') setDatePickerOpen(false);
                                    if (date) onChange({ ...form, dueDate: date });
                                }}
                                minimumDate={new Date()}
                                themeVariant="dark"
                            />
                            {Platform.OS === 'ios' && (
                                <Pressable
                                    onPress={() => setDatePickerOpen(false)}
                                    style={styles.datePickerDone}
                                    accessibilityRole="button"
                                    accessibilityLabel="Confirm date"
                                >
                                    <Text style={styles.datePickerDoneText}>Done</Text>
                                </Pressable>
                            )}
                        </View>
                    )}

                    <View style={styles.reminderSection}>
                        <View style={styles.reminderHeaderRow}>
                            <View style={styles.reminderHeaderLeft}>
                                <Bell size={16} color={COLORS.emerald} />
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.label}>Payment reminders</Text>
                                    <Text style={styles.helper}>Notify before the due date (9:00 AM local).</Text>
                                </View>
                            </View>
                            <Switch
                                value={form.remindersEnabled}
                                onValueChange={toggleReminders}
                                trackColor={{ false: '#1F2937', true: '#10B981' }}
                                thumbColor={Platform.OS === 'android'
                                    ? (form.remindersEnabled ? '#FFFFFF' : '#9CA3AF')
                                    : undefined}
                            />
                        </View>
                        {form.remindersEnabled ? (
                            <>
                                {!remindersPersisted ? (
                                    <Text style={styles.helper}>
                                        Reminder settings are saved on this device until the database update is applied.
                                    </Text>
                                ) : null}
                                <View style={[styles.chipRow, styles.reminderChipRow]}>
                                {OBLIGATION_LEAD_OPTIONS.map(opt => {
                                    const selected = form.reminderLeadDays.includes(opt.days);
                                    return (
                                        <Pressable
                                            key={opt.days}
                                            onPress={() => toggleLeadDay(opt.days)}
                                            style={[styles.chip, selected && styles.chipSelected]}
                                            accessibilityRole="button"
                                            accessibilityLabel={`Reminder ${opt.label}`}
                                            accessibilityState={{ selected }}
                                        >
                                            <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                                                {opt.label}
                                            </Text>
                                        </Pressable>
                                    );
                                })}
                                </View>
                            </>
                        ) : null}
                    </View>
                </View>

                <Pressable
                    onPress={onSave}
                    disabled={submitting}
                    style={[styles.saveBtn, submitting && { opacity: 0.6 }]}
                    accessibilityRole="button"
                    accessibilityLabel="Save bill"
                >
                    <Text style={styles.saveBtnText}>{submitting ? 'Saving…' : (isEdit ? 'Save changes' : 'Create bill')}</Text>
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
    iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: COLORS.text, fontSize: 17, fontWeight: '600' },
    list: { padding: 16, paddingBottom: 100 },
    intro: { marginBottom: 16 },
    introBody: { color: COLORS.textMuted, fontSize: 13, lineHeight: 18 },
    error: { color: COLORS.rose, fontSize: 13, marginTop: 8 },
    summaryCard: {
        marginBottom: 16, padding: 16, borderRadius: 12,
        backgroundColor: 'rgba(16, 185, 129, 0.10)',
        borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.35)',
    },
    summaryLabel: { color: COLORS.textMuted, fontSize: 12, marginBottom: 4 },
    summaryAmount: { color: COLORS.emerald, fontSize: 28, fontWeight: '700', marginBottom: 6 },
    summaryBody: { color: COLORS.textMuted, fontSize: 12, lineHeight: 16 },
    empty: { alignItems: 'center', paddingVertical: 60 },
    emptyTitle: { color: COLORS.text, fontSize: 16, fontWeight: '600', marginBottom: 6 },
    emptyBody: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center', paddingHorizontal: 24 },
    row: {
        backgroundColor: COLORS.surface, borderRadius: 12, padding: 14,
        marginBottom: 10, borderWidth: 1, borderColor: COLORS.border,
    },
    rowInactive: { opacity: 0.55 },
    rowHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
    rowHeaderBadges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    rowName: { color: COLORS.text, fontSize: 15, fontWeight: '600', flex: 1, marginRight: 8 },
    reminderPill: {
        width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
        backgroundColor: 'rgba(16, 185, 129, 0.15)',
    },
    urgentPill: {
        flexDirection: 'row', alignItems: 'center', gap: 4,
        paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10,
        backgroundColor: 'rgba(245, 158, 11, 0.15)',
    },
    urgentText: { color: COLORS.amber, fontSize: 11, fontWeight: '600' },
    rowMetaLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
    rowMetaText: { color: COLORS.textMuted, fontSize: 12, flex: 1 },
    rowFooter: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    rowMonthly: { color: COLORS.text, fontSize: 13, flex: 1 },
    rowMonthlyAmount: { color: COLORS.emerald, fontWeight: '600' },
    rowPot: { color: COLORS.textMuted, fontSize: 12 },
    deleteBtn: { padding: 4 },
    fab: {
        position: 'absolute', right: 20, bottom: 32,
        width: 56, height: 56, borderRadius: 28,
        backgroundColor: COLORS.emerald,
        alignItems: 'center', justifyContent: 'center',
        shadowColor: '#000', shadowOpacity: 0.3, shadowOffset: { width: 0, height: 4 }, shadowRadius: 8,
        elevation: 6,
    },
    // ── Section headers (Subscriptions / Bills / BNPL) ──
    sectionHeader: {
        flexDirection: 'row', alignItems: 'center', gap: 8,
        marginTop: 20, marginBottom: 10,
    },
    sectionTitle: {
        color: COLORS.text, fontSize: 13, fontWeight: '700',
        letterSpacing: 0.5, textTransform: 'uppercase', flex: 1,
    },
    sectionAddBtn: {
        width: 28, height: 28, borderRadius: 8,
        alignItems: 'center', justifyContent: 'center',
        backgroundColor: 'rgba(16, 185, 129, 0.10)',
        borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.25)',
    },
    sectionEmpty: { alignItems: 'flex-start', paddingVertical: 8, gap: 10 },
    sectionEmptyText: { color: COLORS.textMuted, fontSize: 13 },
    sectionEmptyBtn: {
        flexDirection: 'row', alignItems: 'center', gap: 6,
        paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8,
        backgroundColor: 'rgba(16, 185, 129, 0.10)',
        borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.25)',
    },
    sectionEmptyBtnText: { color: COLORS.emerald, fontSize: 13, fontWeight: '600' },
    // ── Subscription row (read-only list inside unified screen) ──
    subRow: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: COLORS.surface, borderRadius: 12, padding: 12,
        marginBottom: 8, borderWidth: 1, borderColor: COLORS.border,
    },
    subRowInfo: { flex: 1, gap: 4 },
    subRowName: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
    subRowMeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    subRowMetaText: { color: COLORS.textMuted, fontSize: 12 },
    subRowAsk: { color: COLORS.emerald, fontSize: 12, fontWeight: '600' },
    subRowMetaUrgent: { color: COLORS.rose, fontWeight: '600' },
    subRowMetaDue: { color: COLORS.amber, fontWeight: '600' },
    metaDot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: COLORS.border },
    subRowAmount: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
    subsManageHint: {
        color: COLORS.textMuted, fontSize: 11, fontStyle: 'italic',
        marginTop: 4, marginBottom: 4,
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
    dateBtn: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    dateBtnText: { color: COLORS.text, fontSize: 15 },
    datePickerWrap: { marginTop: 8 },
    datePickerDone: { alignSelf: 'flex-end', paddingHorizontal: 12, paddingVertical: 6 },
    datePickerDoneText: { color: COLORS.emerald, fontSize: 14, fontWeight: '600' },
    reminderSection: { marginTop: 18 },
    reminderHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    reminderHeaderLeft: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    reminderChipRow: { marginTop: 10 },
    saveBtn: {
        margin: 16, padding: 16, borderRadius: 12,
        backgroundColor: COLORS.emerald, alignItems: 'center', justifyContent: 'center',
    },
    saveBtnText: { color: '#0F172A', fontSize: 16, fontWeight: '700' },
    bnplSection: {
        marginHorizontal: 16, marginTop: 12, marginBottom: 4,
        backgroundColor: '#1E293B', borderRadius: 12, padding: 12, gap: 8,
        borderWidth: 1, borderColor: '#F59E0B30',
    },
    bnplSectionTitle: {
        fontSize: 12, fontWeight: '700', color: '#F59E0B',
        letterSpacing: 0.5, textTransform: 'uppercase',
        marginBottom: 4,
    },
    bnplRow: {
        flexDirection: 'row', alignItems: 'center', gap: 8,
    },
    bnplBadge: {
        backgroundColor: '#F59E0B20', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3,
        borderWidth: 1, borderColor: '#F59E0B40',
    },
    bnplBadgeText: {
        fontSize: 11, fontWeight: '700', color: '#F59E0B',
        letterSpacing: 0.3,
    },
    bnplName: {
        flex: 1, fontSize: 13, color: COLORS.text,
    },
    bnplDue: {
        fontSize: 12, color: COLORS.textMuted,
    },
});
