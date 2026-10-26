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
import { ArrowLeft, Bell, Calendar, ChevronRight, Clock, Plus, X } from 'lucide-react-native';
import { useMemo, useState, useEffect, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Alert, KeyboardAvoidingView, Modal, Platform, RefreshControl, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { formatBnplBadge } from '../lib/bnpl';
import { parseLocalDate } from '../utils/paydayLogic';
import { subscribeToSubscriptionChanges } from '../lib/subscriptionEvents';
import { SubscriptionEditSheet } from '../components/SubscriptionEditSheet';
import { supabase } from '../lib/supabase';
import { TextInput } from '../components/TextInput';
import { Text } from '../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    DEFAULT_OBLIGATION_LEAD_DAYS,
    ensureNotificationPermissionForObligations,
    OBLIGATION_LEAD_OPTIONS,
} from '../lib/obligationNotifications';
import { defaultDueDateForFrequency } from '../lib/obligationMath';
import {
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
import {
    BillsTimelineGroup,
    BillsTimelineItem,
    dueWithin,
    groupBillsTimeline,
    makeTimelineItem,
} from '../lib/billsTimeline';

const COLORS = {
    bg: '#0F172A',
    surface: '#1E293B',
    border: '#334155',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    rose: '#EF4444',
    amber: '#F2B35B',
    textFaint: '#6B778C',
};

type TimelineSource =
    | { type: 'subscription'; sub: Subscription }
    | { type: 'bill'; obligation: Obligation };

// Soft, stable tile colours so each row is recognisable at a glance.
const TILE_TINTS = [
    { bg: '#23324D', fg: '#8FB4F0' },
    { bg: '#1F3A2E', fg: '#7FD9AE' },
    { bg: '#3A2A44', fg: '#D9B3F0' },
    { bg: '#3D3220', fg: '#F2C77F' },
    { bg: '#3D2626', fg: '#F2A3A3' },
];
function tileTint(name: string) {
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return TILE_TINTS[h % TILE_TINTS.length];
}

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

    // ── One list, ordered by when the money leaves ───────────────────────────
    const timeline = useMemo(() => {
        const today = new Date();
        const items: BillsTimelineItem<TimelineSource>[] = [
            ...subscriptions.map(sub => makeTimelineItem<TimelineSource>({
                key: `sub-${sub.id}`,
                kind: 'subscription',
                name: subscriptionDisplayName(sub),
                amount: Number(sub.amount),
                currencyCode: sub.currency_code || displayCurrency,
                date: parseLocalDate(sub.next_billing_date),
                source: { type: 'subscription', sub },
            }, today)),
            ...obligations.filter(o => o.is_active).map(o => makeTimelineItem<TimelineSource>({
                key: `bill-${o.id}`,
                kind: 'bill',
                name: o.name,
                amount: o.total_amount,
                currencyCode: o.currency_code,
                date: parseLocalDate(o.next_due_date),
                source: { type: 'bill', obligation: o },
            }, today)),
        ];
        return { items, groups: groupBillsTimeline(items, today), today };
    }, [subscriptions, obligations, displayCurrency]);

    const leavingThisWeek = useMemo(
        () => dueWithin(timeline.items, 6, combinedCurrencyCode),
        [timeline.items, combinedCurrencyCode],
    );

    const groupTitle = (g: BillsTimelineGroup<TimelineSource>): string => {
        if (g.id === 'week') return translateUiString('This week');
        if (g.id === 'later-this-month') {
            const month = g.monthDate!.toLocaleDateString(undefined, { month: 'long' });
            return translateUiString('Later in {month}').replace('{month}', month);
        }
        const sameYear = g.monthDate!.getFullYear() === timeline.today.getFullYear();
        return g.monthDate!.toLocaleDateString(undefined, sameYear ? { month: 'long' } : { month: 'long', year: 'numeric' });
    };

    const handleAddPress = () => {
        Alert.alert(
            translateUiString('What are you adding?'),
            undefined,
            [
                { text: translateUiString('Subscription'), onPress: requestQuickSubscriptionOpen },
                { text: translateUiString('Bill'), onPress: openCreate },
                { text: translateUiString('Cancel'), style: 'cancel' },
            ],
        );
    };

    const renderTimelineRow = (item: BillsTimelineItem<TimelineSource>, isLast: boolean) => {
        const src = item.source;
        const sub = src.type === 'subscription' ? src.sub : null;
        const asksApp = !!sub && !!storeBillerToName(sub);
        const via = sub ? billedVia(sub) : null;
        const soon = item.days <= 6;
        const dateStr = item.date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
        let secondary: string;
        if (soon) {
            if (item.days < 0) secondary = `${-item.days} day${item.days === -1 ? '' : 's'} overdue`;
            else if (item.days === 0) secondary = translateUiString('Today');
            else if (item.days === 1) secondary = translateUiString('Tomorrow');
            else secondary = `In ${item.days} days`;
        } else if (sub) {
            secondary = sub.cycle.charAt(0).toUpperCase() + sub.cycle.slice(1);
        } else if (src.type === 'bill') {
            secondary = frequencyLabel(src.obligation.frequency);
        } else {
            secondary = '';
        }
        const tint = tileTint(item.name);
        return (
            <View key={item.key}>
                <Pressable
                    style={({ pressed }) => [styles.tlRow, pressed && { opacity: 0.72 }]}
                    onPress={() => {
                        if (src.type === 'subscription') setEditingSub(src.sub);
                        else openEdit(src.obligation);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.name}, ${fmtMoney(item.amount, item.currencyCode)}, ${dateStr}`}
                    accessibilityHint={translateUiString('Change the name, amount or date, or remove it')}
                    testID={sub ? 'obligations-sub-row' : 'obligations-bill-row'}
                >
                    <View style={[styles.tlTile, { backgroundColor: tint.bg }]}>
                        {sub ? (
                            <Text style={[styles.tlTileLetter, { color: tint.fg }]}>{item.name.charAt(0).toUpperCase()}</Text>
                        ) : (
                            <Calendar size={20} color={tint.fg} />
                        )}
                    </View>
                    <View style={styles.tlInfo}>
                        <Text style={styles.tlName} numberOfLines={1}>{item.name}</Text>
                        <Text style={[styles.tlMeta, soon && styles.tlMetaSoon]} numberOfLines={1}>
                            {dateStr} · {secondary}
                            {via ? ` · ${translateUiString('via {store}').replace('{store}', via)}` : ''}
                        </Text>
                        {asksApp ? (
                            <View style={styles.tlAsk}>
                                <Text style={styles.tlAskText}>{translateUiString('Which app is this?')}</Text>
                            </View>
                        ) : null}
                    </View>
                    <Text style={styles.tlAmount}>
                        {sub
                            ? formatMoneyAnyCurrency(item.amount, item.currencyCode)
                            : fmtMoney(item.amount, item.currencyCode)}
                    </Text>
                    <ChevronRight size={16} color={COLORS.textFaint} />
                </Pressable>
                {isLast ? null : <View style={styles.tlDivider} />}
            </View>
        );
    };

    const hasAnything = timeline.items.length > 0;
    const stillLoading = loading || subsLoading;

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

            <ScrollView
                contentContainerStyle={styles.list}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefreshAll} tintColor={COLORS.emerald} />}
                showsVerticalScrollIndicator={false}
            >
                {combinedMonthly > 0 ? (
                    <View style={styles.hero}>
                        <Text style={styles.heroLabel}>{translateUiString('Goes out every month')}</Text>
                        <Text style={styles.heroAmount}>{fmtMoney(combinedMonthly, combinedCurrencyCode)}</Text>
                        {leavingThisWeek > 0 ? (
                            <View style={styles.heroChip}>
                                <Clock size={16} color={COLORS.amber} />
                                <Text style={styles.heroChipText}>
                                    <Text style={styles.heroChipStrong}>{fmtMoney(leavingThisWeek, combinedCurrencyCode)}</Text>
                                    {' '}{translateUiString('leaves this week')}
                                </Text>
                            </View>
                        ) : null}
                    </View>
                ) : null}

                {error ? <Text style={styles.error}>{error}</Text> : null}

                {!hasAnything && !stillLoading ? (
                    <View style={styles.empty}>
                        <Text style={styles.emptyBody}>{translateUiString('Nothing here yet. Tap Add to start.')}</Text>
                    </View>
                ) : null}

                {timeline.groups.map(g => (
                    <View key={g.id} style={styles.tlSection}>
                        <Text style={[styles.tlSectionTitle, g.id === 'week' && styles.tlSectionTitleNow]}>{groupTitle(g)}</Text>
                        <View style={styles.tlCard}>
                            {g.items.map((it, i) => renderTimelineRow(it, i === g.items.length - 1))}
                        </View>
                    </View>
                ))}

                {bnplRows.length > 0 ? (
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
                ) : null}
            </ScrollView>

            {/* The one primary action: a fixed footer, never a floating "+". */}
            <View style={styles.footer}>
                <Pressable
                    onPress={handleAddPress}
                    style={styles.addBtn}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Add a bill or subscription')}
                >
                    <Plus size={18} color="#06231A" />
                    <Text style={styles.addBtnText}>{translateUiString('Add a bill or subscription')}</Text>
                </Pressable>
            </View>

            <ObligationEditorModal
                visible={editorOpen}
                form={form}
                submitting={submitting}
                remindersPersisted={remindersPersisted}
                onChange={setForm}
                onClose={close}
                onSave={handleSave}
                onDelete={() => {
                    const o = obligations.find(x => x.id === form.id);
                    if (!o) return;
                    close();
                    handleDelete(o);
                }}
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
    onDelete: () => void;
}

function ObligationEditorModal({
    visible,
    form,
    submitting,
    remindersPersisted,
    onChange,
    onClose,
    onSave,
    onDelete,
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
                {isEdit ? (
                    <Pressable
                        onPress={onDelete}
                        style={styles.deleteLink}
                        accessibilityRole="button"
                        accessibilityLabel="Delete this bill"
                    >
                        <Text style={styles.deleteLinkText}>Delete this bill</Text>
                    </Pressable>
                ) : null}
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
    },
    iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: COLORS.text, fontSize: 17, fontWeight: '600' },
    list: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 32, gap: 28 },
    error: { color: COLORS.rose, fontSize: 13 },
    empty: { alignItems: 'center', paddingVertical: 60 },
    emptyBody: { color: COLORS.textMuted, fontSize: 14, textAlign: 'center', paddingHorizontal: 24 },
    // ── Hero ──
    hero: { paddingHorizontal: 4, gap: 6 },
    heroLabel: { color: COLORS.textMuted, fontSize: 14, fontWeight: '500' },
    heroAmount: { color: COLORS.emerald, fontSize: 44, fontWeight: '800', letterSpacing: -1.5 },
    heroChip: {
        flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start',
        marginTop: 6, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14,
        backgroundColor: '#1A2336',
    },
    heroChipText: { color: '#D5DCE8', fontSize: 14 },
    heroChipStrong: { color: COLORS.text, fontWeight: '700' },
    // ── Grouped timeline ──
    tlSection: { gap: 10 },
    tlSectionTitle: { color: COLORS.textMuted, fontSize: 13, fontWeight: '700', marginHorizontal: 4 },
    tlSectionTitleNow: { color: COLORS.amber },
    tlCard: { backgroundColor: '#141C2E', borderRadius: 20, overflow: 'hidden' },
    tlRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16, minHeight: 64 },
    tlTile: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    tlTileLetter: { fontSize: 16, fontWeight: '800' },
    tlInfo: { flex: 1, minWidth: 0, gap: 3 },
    tlName: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
    tlMeta: { color: COLORS.textMuted, fontSize: 13 },
    tlMetaSoon: { color: COLORS.amber },
    tlAsk: {
        alignSelf: 'flex-start', marginTop: 4, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 10,
        backgroundColor: 'rgba(76, 195, 138, 0.14)',
    },
    tlAskText: { color: '#4CC38A', fontSize: 13, fontWeight: '700' },
    tlAmount: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
    tlDivider: { height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.08)', marginLeft: 72 },
    // ── Footer: the one primary action ──
    footer: {
        paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24,
        borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.08)',
        backgroundColor: COLORS.bg,
    },
    addBtn: {
        height: 54, borderRadius: 16, backgroundColor: '#4CC38A',
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    },
    addBtnText: { color: '#06231A', fontSize: 16, fontWeight: '800' },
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
    deleteLink: { alignSelf: 'center', paddingVertical: 14, paddingHorizontal: 20 },
    deleteLinkText: { color: COLORS.rose, fontSize: 14, fontWeight: '600' },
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
