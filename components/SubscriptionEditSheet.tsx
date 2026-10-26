// components/SubscriptionEditSheet.tsx
//
// Edit one subscription, from wherever it is listed.
//
// Bills & Subscriptions used to render its subscription rows as inert Views
// under a line of text telling the reader to go to the dashboard and find the
// same row there. This is the affordance that replaces it: tap the row you are
// already looking at and change it.
//
// Deliberately narrower than the dashboard carousel's editor: name, amount,
// cycle, next date, remove. Free-trial, BNPL and paying-account live on the
// carousel, and lib/subscriptionEdit.ts only writes the fields it is handed,
// so opening a subscription here can never blank out what this sheet does not
// show.

import DateTimePicker from '@react-native-community/datetimepicker';
import { Trash2, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { TextInput } from './TextInput';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { translateUiString } from '../lib/i18n/translationStore';
import { useAuth } from '../context/AuthContext';
import {
    removeSubscription,
    saveSubscriptionEdit,
    type SubscriptionCycle,
} from '../lib/subscriptionEdit';
import { subscriptionDisplayName, type Subscription } from '../lib/subscriptionDetector';
import { billedVia, STORE_BILLER_SUGGESTIONS, storeBillerToName } from '../lib/storeBilledSubscription';

const C = {
    bg: '#0F172A',
    surface: '#1E293B',
    border: '#334155',
    text: '#F9FAFB',
    muted: '#9CA3AF',
    emerald: '#10B981',
    rose: '#EF4444',
} as const;

const CYCLES: { key: SubscriptionCycle; label: string }[] = [
    { key: 'weekly', label: 'Weekly' },
    { key: 'biweekly', label: 'Bi-weekly' },
    { key: 'monthly', label: 'Monthly' },
    { key: 'yearly', label: 'Yearly' },
];

/**
 * next_billing_date is a DATE column, so it arrives as "2026-09-12".
 * `new Date()` would read that as UTC midnight and land on the previous day
 * for anyone west of UTC — the same shift that made rows read "Due today" a
 * day early. Build it in the device's timezone instead.
 */
function parseBillingDate(value: string | null | undefined): Date {
    if (!value) return new Date();
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (dateOnly) {
        return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
    }
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

interface SubscriptionEditSheetProps {
    visible: boolean;
    subscription: Subscription | null;
    currencySymbol: string;
    /** ISO code of `currencySymbol` (the user's display currency); used for rows with no `currency_code` of their own. Lets a 3-decimal currency (OMR) parse "1,234" correctly. */
    currencyCode?: string;
    onClose: () => void;
    /** Fired after a successful save or removal, so the host can reload. */
    onChanged?: () => void;
}

export function SubscriptionEditSheet({
    visible,
    subscription,
    currencySymbol,
    currencyCode,
    onClose,
    onChanged,
}: SubscriptionEditSheetProps) {
    const { user } = useAuth();
    const [merchant, setMerchant] = useState('');
    const [amount, setAmount] = useState('');
    const [cycle, setCycle] = useState<SubscriptionCycle>('monthly');
    const [nextDate, setNextDate] = useState<Date>(new Date());
    const [showPicker, setShowPicker] = useState(false);
    const [saving, setSaving] = useState(false);

    // "Apple" / "Google Play" / "PayPal" only names who took the money. Ask
    // which app it is instead of showing the biller as the name.
    const biller = storeBillerToName(subscription);
    const via = billedVia(subscription);
    const suggestions = biller ? STORE_BILLER_SUGGESTIONS[biller] : [];

    // Re-seed every time a row is opened — the sheet is mounted once and reused,
    // so without this the second subscription you tap shows the first one's values.
    useEffect(() => {
        if (!visible || !subscription) return;
        setMerchant(storeBillerToName(subscription) ? '' : subscriptionDisplayName(subscription));
        setAmount(String(subscription.amount ?? ''));
        setCycle(((subscription.cycle as SubscriptionCycle) || 'monthly'));
        setNextDate(parseBillingDate(subscription.next_billing_date));
        setShowPicker(false);
        setSaving(false);
    }, [visible, subscription]);

    const handleSave = async () => {
        if (!subscription || saving) return;
        setSaving(true);
        const result = await saveSubscriptionEdit(
            subscription.id!,
            {
                // Naming a store-billed row is optional: left blank, it stays "Apple".
                merchant: merchant.trim() || (biller ? subscriptionDisplayName(subscription) : merchant),
                amount: parseMoneyInput(amount, subscription.currency_code ?? currencyCode),
                cycle,
                nextBillingDate: nextDate,
                previous: { merchant: subscription.merchant, name: subscription.name },
            },
            { currencySymbol, accountLabel: subscription.source_account_name ?? null, userId: user?.id },
        );
        setSaving(false);
        if (!result.ok) {
            Alert.alert(translateUiString("Couldn't save"), translateUiString(result.message));
            return;
        }
        onChanged?.();
        onClose();
    };

    const handleRemove = () => {
        if (!subscription) return;
        const name = subscriptionDisplayName(subscription);
        Alert.alert(
            translateUiString('Remove subscription'),
            translateUiString('Remove {name}? This will not cancel it with the company.').replace('{name}', name),
            [
                { text: translateUiString('Keep'), style: 'cancel' },
                {
                    text: translateUiString('Remove'),
                    style: 'destructive',
                    onPress: async () => {
                        setSaving(true);
                        const result = await removeSubscription(subscription.id!);
                        setSaving(false);
                        if (!result.ok) {
                            Alert.alert(translateUiString("Couldn't remove"), translateUiString(result.message));
                            return;
                        }
                        onChanged?.();
                        onClose();
                    },
                },
            ],
        );
    };

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle={Platform.OS === 'web' ? undefined : 'pageSheet'}
            onRequestClose={onClose}
        >
            <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
                <View style={styles.header}>
                    <Pressable
                        onPress={onClose}
                        hitSlop={12}
                        style={styles.iconBtn}
                        accessibilityRole="button"
                        accessibilityLabel="Close"
                    >
                        <X size={22} color={C.text} />
                    </Pressable>
                    <Text style={styles.headerTitle}>{translateUiString('Edit subscription')}</Text>
                    <View style={styles.iconBtn} />
                </View>

                <KeyboardAvoidingView
                    style={styles.flex}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                        <View style={styles.field}>
                            <Text style={styles.label}>
                                {translateUiString(biller ? 'Which app is this?' : 'Name')}
                            </Text>
                            {biller ? (
                                <Text style={styles.hint}>
                                    {translateUiString('{store} charges for lots of apps. Name this one so you can spot paying twice.').replace('{store}', biller)}
                                </Text>
                            ) : null}
                            <TextInput
                                style={styles.input}
                                value={merchant}
                                onChangeText={setMerchant}
                                placeholder={biller ? translateUiString('e.g., iCloud+') : 'e.g., Spotify'}
                                placeholderTextColor={C.muted}
                                returnKeyType="next"
                                accessibilityLabel={translateUiString(biller ? 'Which app is this?' : 'Subscription name')}
                                testID="sub-edit-name"
                            />
                            {suggestions.length > 0 ? (
                                <View style={styles.chipRow}>
                                    {suggestions.map(app => {
                                        const active = merchant.trim() === app;
                                        return (
                                            <Pressable
                                                key={app}
                                                onPress={() => setMerchant(app)}
                                                style={[styles.chip, active && styles.chipActive]}
                                                accessibilityRole="button"
                                                accessibilityState={{ selected: active }}
                                                accessibilityLabel={app}
                                                testID={`sub-edit-app-${app}`}
                                            >
                                                <Text style={[styles.chipText, active && styles.chipTextActive]}>{app}</Text>
                                            </Pressable>
                                        );
                                    })}
                                </View>
                            ) : null}
                            {via ? (
                                <Text style={styles.hint}>
                                    {translateUiString('Charged through {store}').replace('{store}', via)}
                                </Text>
                            ) : null}
                        </View>

                        <View style={styles.field}>
                            <Text style={styles.label}>{translateUiString('Amount')}</Text>
                            <View style={styles.inputWithPrefix}>
                                <Text style={styles.prefix}>{currencySymbol}</Text>
                                <TextInput
                                    style={[styles.input, styles.inputFlush]}
                                    value={amount}
                                    onChangeText={setAmount}
                                    placeholder="0.00"
                                    placeholderTextColor={C.muted}
                                    keyboardType="decimal-pad"
                                    inputAccessoryViewButtonLabel="Done"
                                    accessibilityLabel="Amount"
                                    testID="sub-edit-amount"
                                />
                            </View>
                        </View>

                        <View style={styles.field}>
                            <Text style={styles.label}>{translateUiString('How often')}</Text>
                            <View style={styles.chipRow}>
                                {CYCLES.map(item => {
                                    const active = cycle === item.key;
                                    return (
                                        <Pressable
                                            key={item.key}
                                            onPress={() => setCycle(item.key)}
                                            style={[styles.chip, active && styles.chipActive]}
                                            accessibilityRole="button"
                                            accessibilityState={{ selected: active }}
                                            accessibilityLabel={item.label}
                                        >
                                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                                {translateUiString(item.label)}
                                            </Text>
                                        </Pressable>
                                    );
                                })}
                            </View>
                        </View>

                        <View style={styles.field}>
                            <Text style={styles.label}>{translateUiString('Next payment')}</Text>
                            <Pressable
                                onPress={() => setShowPicker(true)}
                                style={styles.dateBtn}
                                accessibilityRole="button"
                                accessibilityLabel="Change the next payment date"
                                testID="sub-edit-date"
                            >
                                <Text style={styles.dateText}>
                                    {nextDate.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}
                                </Text>
                            </Pressable>
                            {showPicker && (
                                <DateTimePicker
                                    value={nextDate}
                                    mode="date"
                                    display={Platform.OS === 'ios' ? 'inline' : 'default'}
                                    themeVariant="dark"
                                    onChange={(_event, picked) => {
                                        if (Platform.OS !== 'ios') setShowPicker(false);
                                        if (picked) setNextDate(picked);
                                    }}
                                />
                            )}
                        </View>

                        <Pressable
                            onPress={handleRemove}
                            style={styles.removeBtn}
                            disabled={saving}
                            accessibilityRole="button"
                            accessibilityLabel="Remove this subscription"
                            testID="sub-edit-remove"
                        >
                            <Trash2 size={15} color={C.rose} />
                            <Text style={styles.removeText}>{translateUiString('Remove subscription')}</Text>
                        </Pressable>
                    </ScrollView>

                    <View style={styles.footer}>
                        <Pressable
                            onPress={handleSave}
                            style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
                            disabled={saving}
                            accessibilityRole="button"
                            accessibilityLabel="Save changes"
                            testID="sub-edit-save"
                        >
                            {saving ? (
                                <ActivityIndicator color="#00130C" />
                            ) : (
                                <Text style={styles.saveText}>{translateUiString('Save changes')}</Text>
                            )}
                        </Pressable>
                    </View>
                </KeyboardAvoidingView>
            </SafeAreaView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    flex: { flex: 1 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: C.border,
    },
    headerTitle: { color: C.text, fontSize: 17, fontWeight: '700', fontFamily: 'Inter_700Bold' },
    iconBtn: { width: 32, alignItems: 'center', justifyContent: 'center' },
    content: { padding: 20, gap: 22, paddingBottom: 40 },
    field: { gap: 8 },
    label: { color: C.text, fontSize: 14, fontWeight: '600', fontFamily: 'Inter_600SemiBold', marginLeft: 2 },
    hint: { color: C.muted, fontSize: 13, lineHeight: 18, marginLeft: 2 },
    input: {
        backgroundColor: C.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: C.border,
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontSize: 16,
        color: C.text,
    },
    inputWithPrefix: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: C.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: C.border,
    },
    inputFlush: { flex: 1, borderWidth: 0, backgroundColor: 'transparent' },
    prefix: { color: C.emerald, fontSize: 16, fontWeight: '600', paddingLeft: 16, fontFamily: 'Inter_600SemiBold' },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: C.border,
        backgroundColor: C.surface,
    },
    chipActive: { backgroundColor: C.emerald, borderColor: C.emerald },
    chipText: { color: C.muted, fontSize: 13, fontWeight: '700', fontFamily: 'Inter_600SemiBold' },
    chipTextActive: { color: '#00130C' },
    dateBtn: {
        backgroundColor: C.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: C.border,
        paddingHorizontal: 16,
        paddingVertical: 14,
    },
    dateText: { color: C.text, fontSize: 16 },
    removeBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 14,
        marginTop: 4,
    },
    removeText: { color: C.rose, fontSize: 15, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    footer: {
        paddingHorizontal: 20,
        paddingTop: 12,
        paddingBottom: 20,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: C.border,
    },
    saveBtn: { backgroundColor: C.emerald, borderRadius: 12, paddingVertical: 16, alignItems: 'center' },
    saveBtnDisabled: { opacity: 0.7 },
    saveText: { color: '#00130C', fontSize: 16, fontWeight: '700', fontFamily: 'Inter_600SemiBold' },
});
