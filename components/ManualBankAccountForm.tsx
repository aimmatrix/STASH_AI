import { Stack, useRouter, type Href } from 'expo-router';
import { ArrowLeft, Building2, Check } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Keyboard,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    CURRENCY_LIST,
    SUPPORTED_CURRENCIES,
    type CurrencyCode,
} from '../constants/Currencies';
import {
    buildManualBankAccountPayload,
    parseMajorToMinor,
    type ManualBankAccountType,
} from '../lib/manualBankAccounts';
import { supabase } from '../lib/supabase';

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

export const MANUAL_BANK_BRANDS = [
    'Halifax',
    'Barclays',
    'Monzo',
    'Lloyds',
    'NatWest',
    'Santander',
    'HSBC',
    'RBS',
    'Nationwide',
    'Starling',
    'Other',
] as const;

export type ManualBankBrand = (typeof MANUAL_BANK_BRANDS)[number];

const ACCOUNT_TYPES: Array<{ value: ManualBankAccountType; label: string }> = [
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

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [userId, setUserId] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);

    const [brand, setBrand] = useState<ManualBankBrand>('Halifax');
    const [otherBrandName, setOtherBrandName] = useState('');
    const [accountName, setAccountName] = useState('');
    const [accountType, setAccountType] = useState<ManualBankAccountType>('TRANSACTION');
    const [balance, setBalance] = useState('');
    const [currency, setCurrency] = useState<CurrencyCode>('GBP');

    const institutionDisplayName = brand === 'Other' ? otherBrandName.trim() : brand;

    const loadInitial = useCallback(async () => {
        setLoading(true);
        const { data: authData } = await supabase.auth.getUser();
        const user = authData.user;
        if (!user) {
            setLoading(false);
            Alert.alert('Sign in required', 'Please sign in to track an account.');
            router.back();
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
    }, [router]);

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
                accountLabel: accountName,
                institutionDisplayName,
                accountType,
                balance,
                currency,
            });

            const { data: inserted, error } = await supabase
                .from('bank_accounts')
                .insert(payload)
                .select('id')
                .single();

            if (error || !inserted) throw new Error(error?.message || 'Could not save account.');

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

    const canSubmit = useMemo(() => {
        const balMinor = parseMajorToMinor(balance);
        const nameOk = accountName.trim().length > 0;
        const brandOk = brand !== 'Other' || otherBrandName.trim().length > 0;
        return nameOk && brandOk && balMinor != null && balMinor >= 0 && !saving;
    }, [accountName, balance, brand, otherBrandName, saving]);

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
                <Pressable onPress={() => router.back()} hitSlop={12}>
                    <ArrowLeft size={24} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Track bank manually</Text>
                <View style={{ width: 24 }} />
            </View>

            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                <View style={styles.hero}>
                    <View style={styles.heroIcon}>
                        <Building2 size={22} color={COLORS.emerald} />
                    </View>
                    <Text style={styles.heroTitle}>Manual balance</Text>
                    <Text style={styles.heroText}>
                        Add a UK bank account you manage outside Open Banking. Great for savings pots or a second bank.
                    </Text>
                </View>

                <Text style={styles.label}>Bank</Text>
                <View style={styles.chipWrap}>
                    {MANUAL_BANK_BRANDS.map(b => (
                        <Pressable
                            key={b}
                            onPress={() => setBrand(b)}
                            style={[styles.chip, brand === b && styles.chipActive]}
                        >
                            {brand === b ? <Check size={13} color="#00130C" /> : null}
                            <Text style={[styles.chipText, brand === b && styles.chipTextActive]}>{b}</Text>
                        </Pressable>
                    ))}
                </View>

                {brand === 'Other' ? (
                    <Field
                        label="Bank name"
                        value={otherBrandName}
                        onChangeText={setOtherBrandName}
                        placeholder="e.g. First Direct"
                    />
                ) : null}

                <Field
                    label="Account label"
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
            </ScrollView>
        </SafeAreaView>
    );
}

function Field(props: {
    label: string;
    value: string;
    onChangeText: (t: string) => void;
    placeholder: string;
    keyboard?: 'default' | 'decimal-pad';
}) {
    const { label, value, onChangeText, placeholder, keyboard = 'default' } = props;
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
            />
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
