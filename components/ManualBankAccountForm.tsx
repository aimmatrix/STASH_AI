import { Stack, useRouter, type Href } from 'expo-router';
import { ArrowLeft, Check } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, StyleSheet, View } from 'react-native';
import { KeyboardSafeScroll } from './KeyboardSafeScroll';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    CURRENCY_LIST,
    SUPPORTED_CURRENCIES,
    type CurrencyCode,
} from '../constants/Currencies';
import {
    buildManualBankAccountPayload,
    parseMajorToMinor,
    parseOverdraftEar,
    type ManualBankAccountType,
} from '../lib/manualBankAccounts';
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

const ACCOUNT_TYPES: { value: ManualBankAccountType; label: string }[] = [
    { value: 'TRANSACTION', label: 'Current / checking' },
    { value: 'SAVINGS', label: 'Savings' },
];

function validCurrency(value: string | null | undefined): CurrencyCode {
    return value && value in SUPPORTED_CURRENCIES ? (value as CurrencyCode) : 'GBP';
}

interface ManualBankAccountFormProps {
    mode: 'new';
}

export function ManualBankAccountForm({ mode }: ManualBankAccountFormProps) {
    const router = useRouter();

    const goBack = useCallback(() => {
        // Previously called `goBack()` here which caused infinite recursion
        // → "Maximum call stack size exceeded" the moment the screen mounted
        // when the navigation stack was empty (e.g. opened via deep-link).
        // Use router.back() when there's history; otherwise fall back to a
        // hard replace so the user always lands somewhere safe.
        if (router.canGoBack()) {
            router.back();
        } else {
            router.replace('/connected-accounts' as Href);
        }
    }, [router]);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [userId, setUserId] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);

    const [bankName, setBankName] = useState('');
    const [accountName, setAccountName] = useState('');
    const [accountType, setAccountType] = useState<ManualBankAccountType>('TRANSACTION');
    const [balance, setBalance] = useState('');
    const [currency, setCurrency] = useState<CurrencyCode>('GBP');
    const [overdraftLimit, setOverdraftLimit] = useState('');
    const [overdraftEar, setOverdraftEar] = useState('');
    const [cardColor, setCardColor] = useState<string | null>(null);

    const institutionDisplayName = bankName.trim();

    const loadInitial = useCallback(async () => {
        setLoading(true);
        const { data: authData } = await supabase.auth.getUser();
        const user = authData.user;
        if (!user) {
            setLoading(false);
            Alert.alert('Sign in required', 'Please sign in to track an account.');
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

        setLoading(false);
    }, [goBack]);

    useEffect(() => {
        void loadInitial();
    }, [loadInitial]);

    const handleSave = async () => {
        if (!userId || saving || mode !== 'new') return;
        Keyboard.dismiss();
        setSaving(true);
        setSaveError(null);
        try {
            if (!institutionDisplayName) {
                throw new Error('Please enter your bank name.');
            }

            const { data: connId, error: rpcErr } = await supabase.rpc(
                'ensure_manual_bank_connection_for_institution',
                {
                    p_user_id: userId,
                    p_institution_name: institutionDisplayName,
                },
            );

            if (rpcErr || connId == null) {
                throw new Error(rpcErr?.message || 'Could not prepare manual bank tracking.');
            }

            const payload = buildManualBankAccountPayload({
                userId,
                connectionId: String(connId),
                accountLabel: accountName.trim() || (accountType === 'SAVINGS' ? 'Savings' : 'Current account'),
                institutionDisplayName,
                accountType,
                balance,
                currency,
                cardColor,
                overdraftLimit,
                overdraftEar,
            });

            const { data: inserted, error } = await supabase
                .from('bank_accounts')
                .insert(payload)
                .select('id')
                .single();

            if (error || !inserted) throw new Error(error?.message || 'Could not save account.');

            // The home dashboard shows this account; realtime alone is not guaranteed.
            emitDashboardInvalidate('bank-account-created');
            Alert.alert('Account saved', 'Your bank balance is now tracked in Stash.');
            router.replace('/connected-accounts' as Href);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Please check the details and try again.';
            setSaveError(msg);
            Alert.alert('Could not save account', msg);
        } finally {
            setSaving(false);
        }
    };

    // Both overdraft fields are optional: blank is always fine. Non-blank but
    // unparseable/out-of-range blocks submit (with the hint below the field)
    // rather than silently saving NULL over what the user typed.
    const overdraftLimitOk = useMemo(() => {
        if (accountType !== 'TRANSACTION' || !overdraftLimit.trim()) return true;
        const minor = parseMajorToMinor(overdraftLimit, currency);
        return minor != null && minor >= 0;
    }, [accountType, overdraftLimit, currency]);

    const overdraftEarOk = useMemo(() => {
        if (accountType !== 'TRANSACTION' || !overdraftEar.trim()) return true;
        return parseOverdraftEar(overdraftEar) != null;
    }, [accountType, overdraftEar]);

    const canSubmit = useMemo(() => {
        const balMinor = parseMajorToMinor(balance, currency);
        const bankOk = bankName.trim().length > 0;
        return (
            bankOk && balMinor != null && balMinor >= 0
            && overdraftLimitOk && overdraftEarOk && !saving
        );
    }, [balance, bankName, currency, overdraftEarOk, overdraftLimitOk, saving]);

    const currencyMeta = SUPPORTED_CURRENCIES[currency];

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
                <Text style={styles.headerTitle}>Add another account</Text>
                <View style={{ width: 24 }} />
            </View>

            <KeyboardSafeScroll contentContainerStyle={styles.content}>
                    <Text style={styles.heroText}>Track a separate balance alongside your main account.</Text>
                    <View style={styles.previewWrap}>
                        <BankCardArt
                            variant="debit"
                            customColor={cardColor}
                            name={accountName.trim() || 'Account label'}
                            subtitle={bankName.trim() || 'Bank name'}
                            footer={accountType === 'SAVINGS' ? 'SAVINGS' : 'CURRENT'}
                            badge="MANUAL"
                        />
                    </View>

                    <Field
                        label="Bank name"
                        value={bankName}
                        onChangeText={setBankName}
                        placeholder="e.g. Halifax, Monzo, First Direct"
                    />

                    <Field
                        label="Account label (optional)"
                        value={accountName}
                        onChangeText={setAccountName}
                        placeholder='e.g. "Joint Current"'
                    />

                    <Text style={styles.label}>Account type</Text>
                    <View style={styles.chipRow}>
                        {ACCOUNT_TYPES.map(t => (
                            <Pressable
                                key={t.value}
                                onPress={() => setAccountType(t.value)}
                                style={[styles.chip, accountType === t.value && styles.chipActive]}
                            >
                                {accountType === t.value ? <Check size={13} color="#00130C" /> : null}
                                <Text style={[styles.chipText, accountType === t.value && styles.chipTextActive]}>
                                    {t.label}
                                </Text>
                            </Pressable>
                        ))}
                    </View>

                    <Field label="Starting balance" value={balance} onChangeText={setBalance} placeholder="0.00" keyboard="decimal-pad" />

                    {accountType === 'TRANSACTION' ? (
                        <>
                            <Field
                                label="Overdraft limit (optional)"
                                value={overdraftLimit}
                                onChangeText={setOverdraftLimit}
                                placeholder="0.00"
                                keyboard="decimal-pad"
                                hint={overdraftLimitOk ? null : 'Enter an overdraft limit of 0 or more.'}
                            />
                            <Field
                                label="Overdraft interest rate % EAR (optional)"
                                value={overdraftEar}
                                onChangeText={setOverdraftEar}
                                placeholder="e.g. 39.9"
                                keyboard="decimal-pad"
                                hint={overdraftEarOk ? null : 'Enter a rate between 0 and 100.'}
                            />
                        </>
                    ) : null}

                    <Text style={styles.label}>Currency</Text>
                    <View style={styles.chipRow}>
                        {CURRENCY_LIST.map(item => (
                            <Pressable
                                key={item.code}
                                onPress={() => setCurrency(item.code)}
                                style={[styles.chip, currency === item.code && styles.chipActive]}
                            >
                                {currency === item.code ? <Check size={13} color="#00130C" /> : null}
                                <Text style={[styles.chipText, currency === item.code && styles.chipTextActive]}>
                                    {item.code}
                                </Text>
                            </Pressable>
                        ))}
                    </View>

                    <CardColorPicker value={cardColor} onChange={setCardColor} />

                    {saveError ? <Text style={styles.saveError}>{saveError}</Text> : null}

                    <Pressable
                        style={[styles.submitBtn, (!canSubmit || saving) && styles.submitDisabled]}
                        onPress={() => void handleSave()}
                        disabled={!canSubmit || saving}
                    >
                        {saving ? (
                            <ActivityIndicator color="#000" />
                        ) : (
                            <Text style={styles.submitBtnText}>Save account ({currencyMeta.symbol})</Text>
                        )}
                    </Pressable>
            </KeyboardSafeScroll>
        </SafeAreaView>
    );
}

function Field(props: {
    label: string;
    value: string;
    onChangeText: (t: string) => void;
    placeholder: string;
    keyboard?: 'default' | 'decimal-pad';
    hint?: string | null;
}) {
    const { label, value, onChangeText, placeholder, keyboard = 'default', hint = null } = props;
    return (
        <View style={{ gap: 8 }}>
            <Text style={styles.label}>{label}</Text>
            <TextInput
                style={styles.input}
                value={value}
                onChangeText={onChangeText}
                placeholder={placeholder}
                placeholderTextColor="#6B7280"
                keyboardType={keyboard}
                // Bank and account names are proper nouns: autocorrect turned
                // "Revolut" into "Revolution", so it no longer matched the main account.
                autoCorrect={false}
            />
            {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.bg },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    headerTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: COLORS.text,
        fontFamily: 'Inter_700Bold',
    },
    content: { padding: 20, gap: 16, paddingBottom: 48 },
    previewWrap: { marginBottom: 4 },
    hero: {
        backgroundColor: COLORS.surface,
        borderRadius: 14,
        padding: 16,
        gap: 8,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    heroIcon: {
        width: 40,
        height: 40,
        borderRadius: 10,
        backgroundColor: `${COLORS.emerald}22`,
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: COLORS.text,
        fontFamily: 'Inter_700Bold',
    },
    heroText: {
        fontSize: 14,
        color: COLORS.textMuted,
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
    label: {
        fontSize: 13,
        fontWeight: '600',
        color: COLORS.text,
        fontFamily: 'Inter_600SemiBold',
    },
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 20,
        backgroundColor: COLORS.surfaceAlt,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    chipActive: {
        backgroundColor: COLORS.emerald,
        borderColor: COLORS.emerald,
    },
    chipText: {
        fontSize: 13,
        color: COLORS.textMuted,
        fontFamily: 'Inter_500Medium',
    },
    chipTextActive: {
        color: '#00130C',
        fontFamily: 'Inter_600SemiBold',
    },
    input: {
        backgroundColor: COLORS.surfaceAlt,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: COLORS.border,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 16,
        color: COLORS.text,
        fontFamily: 'Inter_400Regular',
    },
    saveError: { color: COLORS.rose, fontSize: 13 },
    fieldHint: { color: COLORS.rose, fontSize: 12, fontFamily: 'Inter_500Medium' },
    submitBtn: {
        backgroundColor: COLORS.emerald,
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 8,
    },
    submitDisabled: { opacity: 0.45 },
    submitBtnText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
});
