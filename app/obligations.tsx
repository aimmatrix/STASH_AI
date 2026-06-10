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
import { currencyFractionDigits } from '../constants/Currencies';
import { AlertTriangle, ArrowLeft, Bell, Calendar, Crown, Plus, Trash2, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Alert, FlatList, Modal, Platform, Pressable, RefreshControl, StyleSheet, Switch, View } from 'react-native';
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
    daysUntil,
    frequencyLabel,
    Obligation,
    ObligationFrequency,
    useObligations,
} from '../hooks/useObligations';
import { useProStatus } from '../context/ProStatusContext';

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

    const { viewerIsPro, openPaywall } = useProStatus();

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
        // Creating a new obligation is Pro. Free users keep full read/edit access
        // to bills they already have (server RLS also blocks free INSERT), so the
        // "+ Add" door opens the shared paywall instead of the editor.
        if (!viewerIsPro) {
            openPaywall('obligations');
            return;
        }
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
        const amount = parseMoneyInput(form.amount);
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
                    <Pressable
                        onPress={() => handleDelete(item)}
                        hitSlop={10}
                        style={styles.deleteBtn}
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${item.name}`}
                    >
                        <Trash2 size={14} color={COLORS.rose} />
                    </Pressable>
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
                <Text style={styles.headerTitle}>Bills & Obligations</Text>
                <View style={styles.iconBtn} />
            </View>

            <FlatList
                data={obligations}
                keyExtractor={o => o.id}
                renderItem={renderItem}
                contentContainerStyle={styles.list}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refetch} tintColor={COLORS.emerald} />}
                ListHeaderComponent={
                    <View>
                        {summary && summary.total_monthly_needed > 0 ? (
                            <View style={styles.summaryCard}>
                                <Text style={styles.summaryLabel}>Total to set aside this month</Text>
                                <Text style={styles.summaryAmount}>{fmtMoney(summary.total_monthly_needed, summary.currency_code)}</Text>
                                <Text style={styles.summaryBody}>
                                    Across {summary.obligations.length} active bill{summary.obligations.length === 1 ? '' : 's'}
                                    {urgentCount > 0 ? ` · ${urgentCount} due in <30 days` : ''}.
                                </Text>
                            </View>
                        ) : null}
                        <View style={styles.intro}>
                            <Text style={styles.introBody}>
                                Track recurring bills (insurance, tax, MOT) and the monthly contribution to stay ready. Quarterly+ bills get an auto-created Sinking Fund pot.
                            </Text>
                            {error ? <Text style={styles.error}>{error}</Text> : null}
                        </View>
                    </View>
                }
                ListEmptyComponent={
                    !loading ? (
                        !viewerIsPro ? (
                            <View style={styles.lockHintCard}>
                                <View style={styles.lockHintIconRing}>
                                    <Crown size={20} color="#FBBF24" fill="#FBBF24" />
                                </View>
                                <Text style={styles.lockHintTitle}>Track recurring bills, reminders &amp; sinking funds — Pro</Text>
                                <Pressable
                                    onPress={() => openPaywall('obligations')}
                                    style={styles.lockHintBtn}
                                    accessibilityRole="button"
                                    accessibilityLabel="Upgrade to Stash Pro to track bills"
                                >
                                    <Crown size={14} color="#0F172A" fill="#0F172A" />
                                    <Text style={styles.lockHintBtnText}>Upgrade</Text>
                                </Pressable>
                            </View>
                        ) : (
                            <View style={styles.empty}>
                                <Text style={styles.emptyTitle}>No bills tracked</Text>
                                <Text style={styles.emptyBody}>Tap + to add a recurring bill — e.g. car insurance, MOT, council tax.</Text>
                            </View>
                        )
                    ) : null
                }
            />

            <Pressable
                onPress={openCreate}
                style={styles.fab}
                accessibilityRole="button"
                accessibilityLabel={viewerIsPro ? 'Add new bill' : 'Add new bill (Stash Pro)'}
            >
                <Plus size={24} color="#0F172A" />
                {!viewerIsPro ? (
                    <View style={styles.fabProBadge}>
                        <Crown size={11} color="#0F172A" fill="#0F172A" />
                    </View>
                ) : null}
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
    fabProBadge: {
        position: 'absolute', top: -2, right: -2,
        width: 22, height: 22, borderRadius: 11,
        backgroundColor: '#FBBF24',
        alignItems: 'center', justifyContent: 'center',
        borderWidth: 2, borderColor: COLORS.bg,
    },
    lockHintCard: {
        alignItems: 'center', gap: 12,
        marginTop: 24, padding: 24, borderRadius: 16,
        backgroundColor: '#1F2937',
        borderWidth: 1, borderColor: '#FBBF2440',
    },
    lockHintIconRing: {
        width: 48, height: 48, borderRadius: 24,
        alignItems: 'center', justifyContent: 'center',
        backgroundColor: 'rgba(251,191,36,0.10)',
        borderWidth: 1, borderColor: 'rgba(251,191,36,0.25)',
    },
    lockHintTitle: { color: COLORS.text, fontSize: 14, fontWeight: '600', textAlign: 'center', lineHeight: 20 },
    lockHintBtn: {
        flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2,
        backgroundColor: '#FBBF24', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12,
    },
    lockHintBtnText: { color: '#0F172A', fontSize: 14, fontWeight: '800' },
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
});
