import { Stack, useRouter, type Href } from 'expo-router';
import { ArrowLeft, Check } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    CURRENCY_LIST,
    SUPPORTED_CURRENCIES,
    currencyMinorUnitFactor,
    type CurrencyCode,
} from '../constants/Currencies';
import {
    buildManualCreditCardPayload,
    parseMajorToMinor,
    sanitizeCardColor,
    type ManualCardNetwork,
} from '../lib/manualCreditCards';
import { safeGoBack } from '../lib/navigation';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { supabase } from '../lib/supabase';
import { BankCardArt } from './BankCardArt';
import { CardColorPicker } from './CardColorPicker';

const COLORS = {
    bg: '#111827',
    surface: '#1F2937',
    surfaceAlt: '#111111',
    border: '#374151',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    rose: '#EF4444',
};

const NETWORKS: { value: ManualCardNetwork; label: string }[] = [
    { value: 'visa', label: 'Visa' },
    { value: 'mastercard', label: 'Mastercard' },
    { value: 'amex', label: 'Amex' },
    { value: 'other', label: 'Other' },
];

type ManualCardRow = {
    id: string;
    user_id: string;
    connection_id: string;
    account_name: string | null;
    card_name: string | null;
    card_network: ManualCardNetwork | null;
    currency: CurrencyCode | string;
    balance_minor: number | null;
    credit_limit_minor: number | null;
    last_statement_balance_minor: number | null;
    last_statement_date: string | null;
    minimum_payment_minor: number | null;
    payment_due_date: string | null;
    apr: number | null;
    is_manual: boolean | null;
    card_color: string | null;
};

interface ManualCreditCardFormProps {
    mode: 'new' | 'edit';
    cardId?: string;
}

function minorToInput(minor: number | null | undefined, currency: CurrencyCode = 'GBP'): string {
    if (minor == null) return '';
    return String(minor / currencyMinorUnitFactor(currency));
}

function validCurrency(value: string | null | undefined): CurrencyCode {
    return value && value in SUPPORTED_CURRENCIES ? (value as CurrencyCode) : 'GBP';
}

export function ManualCreditCardForm({ mode, cardId }: ManualCreditCardFormProps) {
    const router = useRouter();
    const isEdit = mode === 'edit';

    const goBack = useCallback(() => {
        safeGoBack('/connected-accounts' as Href);
    }, []);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [userId, setUserId] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);

    const [cardName, setCardName] = useState('');
    const [cardNetwork, setCardNetwork] = useState<ManualCardNetwork>('visa');
    const [balance, setBalance] = useState('');
    const [creditLimit, setCreditLimit] = useState('');
    const [apr, setApr] = useState('');
    const [statementBalance, setStatementBalance] = useState('');
    const [statementDate, setStatementDate] = useState('');
    const [minimumPayment, setMinimumPayment] = useState('');
    const [paymentDueDate, setPaymentDueDate] = useState('');
    const [currency, setCurrency] = useState<CurrencyCode>('GBP');
    const [cardColor, setCardColor] = useState<string | null>(null);

    const title = isEdit ? 'Edit Manual Card' : 'Track Card Manually';
    const submitLabel = isEdit ? 'Save details' : 'Save card';

    const currencyMeta = SUPPORTED_CURRENCIES[currency];

    const loadInitial = useCallback(async () => {
        setLoading(true);
        const { data: authData } = await supabase.auth.getUser();
        const user = authData.user;
        if (!user) {
            setLoading(false);
            Alert.alert('Sign in required', 'Please sign in to track a card.');
            goBack();
            return;
        }
        setUserId(user.id);

        const { data: profile } = await supabase
            .from('profiles')
            .select('currency_code')
            .eq('id', user.id)
            .maybeSingle();

        setCurrency(validCurrency(profile?.currency_code));

        if (isEdit && cardId) {
            const { data, error } = await supabase
                .from('bank_accounts')
                .select('id, user_id, connection_id, account_name, card_name, card_network, currency, balance_minor, credit_limit_minor, last_statement_balance_minor, last_statement_date, minimum_payment_minor, payment_due_date, apr, is_manual, card_color')
                .eq('id', cardId)
                .eq('user_id', user.id)
                .maybeSingle();

            if (error || !data || !(data as ManualCardRow).is_manual) {
                Alert.alert('Card not editable', 'Only manually tracked cards can be edited here.');
                goBack();
                return;
            }

            const card = data as ManualCardRow;
            const cardCurrency = validCurrency(card.currency);
            setCardName(card.card_name || card.account_name || '');
            setCardNetwork(card.card_network || 'other');
            setCurrency(cardCurrency);
            setBalance(minorToInput(card.balance_minor, cardCurrency));
            setCreditLimit(minorToInput(card.credit_limit_minor, cardCurrency));
            setApr(card.apr == null ? '' : String(card.apr));
            setStatementBalance(minorToInput(card.last_statement_balance_minor, cardCurrency));
            setStatementDate(card.last_statement_date || '');
            setMinimumPayment(minorToInput(card.minimum_payment_minor, cardCurrency));
            setPaymentDueDate(card.payment_due_date || '');
            setCardColor(sanitizeCardColor(card.card_color));
        }

        setLoading(false);
    }, [cardId, isEdit, goBack]);

    useEffect(() => {
        void loadInitial();
    }, [loadInitial]);

    const handleSave = async () => {
        if (!userId || saving) return;
        Keyboard.dismiss();
        setSaving(true);
        setSaveError(null);
        try {
            let connectionId = '';
            if (isEdit && cardId) {
                const { data } = await supabase
                    .from('bank_accounts')
                    .select('connection_id')
                    .eq('id', cardId)
                    .eq('user_id', userId)
                    .maybeSingle();
                connectionId = (data as { connection_id?: string } | null)?.connection_id || '';
            } else {
                const { data, error } = await supabase.rpc('ensure_manual_bank_connection', {
                    p_user_id: userId,
                });
                if (error || !data) {
                    throw new Error(error?.message || 'Could not prepare manual card tracking.');
                }
                connectionId = String(data);
            }

            const payload = buildManualCreditCardPayload({
                userId,
                connectionId,
                cardName,
                cardNetwork,
                balance,
                creditLimit,
                apr,
                statementBalance,
                statementDate,
                minimumPayment,
                paymentDueDate,
                currency,
                cardColor,
            });

            if (isEdit && cardId) {
                const { error } = await supabase
                    .from('bank_accounts')
                    .update({
                        account_name: payload.account_name,
                        card_name: payload.card_name,
                        card_network: payload.card_network,
                        currency: payload.currency,
                        balance_minor: payload.balance_minor,
                        credit_limit_minor: payload.credit_limit_minor,
                        available_credit_minor: payload.available_credit_minor,
                        last_statement_balance_minor: payload.last_statement_balance_minor,
                        last_statement_date: payload.last_statement_date,
                        minimum_payment_minor: payload.minimum_payment_minor,
                        payment_due_date: payload.payment_due_date,
                        apr: payload.apr,
                        last_balance_at: payload.last_balance_at,
                        is_manual: true,
                        card_color: payload.card_color,
                    })
                    .eq('id', cardId)
                    .eq('user_id', userId)
                    .eq('is_manual', true);

                if (error) throw new Error(error.message);
                // The home dashboard shows this account; realtime alone is not guaranteed.
                emitDashboardInvalidate('credit-card-updated');
                Alert.alert('Card updated', 'Your manual card details are up to date.');
                router.replace(`/credit-card/${cardId}` as Href);
                return;
            }

            const { data: inserted, error } = await supabase
                .from('bank_accounts')
                .insert(payload)
                .select('id')
                .single();

            if (error || !inserted) throw new Error(error?.message || 'Could not save card.');

            emitDashboardInvalidate('credit-card-created');
            Alert.alert('Card saved', 'Your card is now tracked in Stash.');
            router.replace(`/credit-card/${(inserted as { id: string }).id}` as Href);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Please check the details and try again.';
            setSaveError(msg);
            Alert.alert(
                isEdit ? 'Could not update card' : 'Could not save card',
                msg,
            );
        } finally {
            setSaving(false);
        }
    };

    const canSubmit = useMemo(
        () => {
            const balanceMinor = parseMajorToMinor(balance, currency);
            return cardName.trim().length > 0 && balanceMinor != null && balanceMinor > 0 && !saving;
        },
        [balance, cardName, currency, saving],
    );

    if (loading) {
        return (
            <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
                <Stack.Screen options={{ headerShown: false }} />
                <View style={styles.center}>
                    <ActivityIndicator color={COLORS.emerald} size="large" />
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable onPress={() => goBack()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back">
                    <ArrowLeft size={24} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>{title}</Text>
                <View style={{ width: 24 }} />
            </View>

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.keyboardAvoider}
            >
                <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    <BankCardArt
                        variant="credit"
                        network={cardNetwork}
                        customColor={cardColor}
                        name={cardName.trim() || 'Card name'}
                        footer={`•••• •••• •••• ${cardName.trim().slice(-4).padStart(4, '•').toUpperCase()}`}
                        badge="MANUAL"
                    />

                    <Field label="Card name" value={cardName} onChangeText={setCardName} placeholder="Barclaycard Platinum" />

                    <Text style={styles.label}>Card network</Text>
                    <View style={styles.chipRow}>
                        {NETWORKS.map(network => (
                            <Pressable
                                key={network.value}
                                onPress={() => setCardNetwork(network.value)}
                                style={[
                                    styles.chip,
                                    cardNetwork === network.value && styles.chipActive,
                                ]}
                            >
                                {cardNetwork === network.value ? <Check size={13} color="#00130C" /> : null}
                                <Text
                                    style={[
                                        styles.chipText,
                                        cardNetwork === network.value && styles.chipTextActive,
                                    ]}
                                >
                                    {network.label}
                                </Text>
                            </Pressable>
                        ))}
                    </View>

                    <Text style={styles.label}>Currency</Text>
                    <View style={styles.chipRow}>
                        {CURRENCY_LIST.map(item => (
                            <Pressable
                                key={item.code}
                                onPress={() => setCurrency(item.code)}
                                style={[styles.currencyChip, currency === item.code && styles.chipActive]}
                            >
                                <Text style={[styles.chipText, currency === item.code && styles.chipTextActive]}>
                                    {item.code}
                                </Text>
                            </Pressable>
                        ))}
                    </View>

                    <Field
                        label={`Balance owed (${currencyMeta.symbol})`}
                        value={balance}
                        onChangeText={setBalance}
                        placeholder="0.00"
                        keyboardType="decimal-pad"
                    />
                    <Field
                        label={`Credit limit (${currencyMeta.symbol})`}
                        value={creditLimit}
                        onChangeText={setCreditLimit}
                        placeholder="Optional"
                        keyboardType="decimal-pad"
                    />
                    <Field
                        label="APR (%)"
                        value={apr}
                        onChangeText={setApr}
                        placeholder="Optional"
                        keyboardType="decimal-pad"
                    />
                    <Field
                        label={`Statement balance (${currencyMeta.symbol})`}
                        value={statementBalance}
                        onChangeText={setStatementBalance}
                        placeholder="Optional"
                        keyboardType="decimal-pad"
                    />
                    <Field
                        label="Statement date"
                        value={statementDate}
                        onChangeText={setStatementDate}
                        placeholder="YYYY-MM-DD"
                        autoCapitalize="none"
                    />
                    <Field
                        label={`Minimum payment (${currencyMeta.symbol})`}
                        value={minimumPayment}
                        onChangeText={setMinimumPayment}
                        placeholder="Optional"
                        keyboardType="decimal-pad"
                    />
                    <Field
                        label="Payment due date"
                        value={paymentDueDate}
                        onChangeText={setPaymentDueDate}
                        placeholder="YYYY-MM-DD"
                        autoCapitalize="none"
                    />

                    <CardColorPicker value={cardColor} onChange={setCardColor} />

                    {saveError ? (
                        <View style={styles.errorBanner}>
                            <Text style={styles.errorBannerText}>{saveError}</Text>
                        </View>
                    ) : null}

                    <Pressable
                        style={[styles.submitBtn, !canSubmit && styles.submitBtnDisabled]}
                        onPress={handleSave}
                        disabled={!canSubmit}
                    >
                        {saving ? (
                            <ActivityIndicator color="#00130C" />
                        ) : (
                            <Text style={styles.submitText}>{submitLabel}</Text>
                        )}
                    </Pressable>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

interface FieldProps {
    label: string;
    value: string;
    onChangeText: (value: string) => void;
    placeholder?: string;
    keyboardType?: 'default' | 'decimal-pad';
    autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
}

function Field(props: FieldProps) {
    return (
        <View style={styles.field}>
            <Text style={styles.label}>{props.label}</Text>
            <TextInput
                value={props.value}
                onChangeText={props.onChangeText}
                placeholder={props.placeholder}
                placeholderTextColor="#6B7280"
                keyboardType={props.keyboardType ?? 'default'}
                autoCapitalize={props.autoCapitalize}
                style={styles.input}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.bg },
    keyboardAvoider: { flex: 1 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: COLORS.border,
    },
    headerTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
    content: { padding: 16, gap: 14, paddingBottom: 40 },
    hero: {
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 16,
        gap: 8,
    },
    heroIcon: {
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: '#10B9811A',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
    heroText: { color: COLORS.textMuted, fontSize: 13, lineHeight: 19 },
    field: { gap: 7 },
    label: { color: COLORS.text, fontSize: 13, fontWeight: '700' },
    input: {
        backgroundColor: COLORS.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: COLORS.border,
        paddingHorizontal: 14,
        paddingVertical: 13,
        color: COLORS.text,
        fontSize: 15,
    },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: COLORS.border,
        backgroundColor: COLORS.surface,
    },
    currencyChip: {
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: COLORS.border,
        backgroundColor: COLORS.surface,
    },
    chipActive: {
        backgroundColor: COLORS.emerald,
        borderColor: COLORS.emerald,
    },
    chipText: { color: COLORS.textMuted, fontSize: 13, fontWeight: '700' },
    chipTextActive: { color: '#00130C' },
    submitBtn: {
        marginTop: 8,
        backgroundColor: COLORS.emerald,
        borderRadius: 14,
        paddingVertical: 15,
        alignItems: 'center',
    },
    submitBtnDisabled: { opacity: 0.5 },
    submitText: { color: '#00130C', fontSize: 15, fontWeight: '800' },
    errorBanner: {
        backgroundColor: '#EF44441A',
        borderColor: COLORS.rose,
        borderWidth: 1,
        borderRadius: 12,
        padding: 12,
        marginTop: 4,
    },
    errorBannerText: { color: '#FCA5A5', fontSize: 13, lineHeight: 18 },
});
