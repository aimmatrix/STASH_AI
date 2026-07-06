import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, MoreVertical } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Alert, ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BankCardArt } from '../../components/BankCardArt';
import { CardColorPicker } from '../../components/CardColorPicker';
import { formatBalance } from '../../lib/banking/trueLayer';
import { sanitizeCardColor } from '../../lib/manualCreditCards';
import { safeGoBack } from '../../lib/navigation';
import { supabase } from '../../lib/supabase';
import { confirmAction } from '../../lib/webConfirm';

const COLORS = {
    bg: '#111827',
    surface: '#1F2937',
    border: '#263445',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    rose: '#EF4444',
};

interface BankAccountRow {
    id: string;
    user_id: string;
    account_name: string | null;
    account_type: string | null;
    currency: string;
    balance_minor: number | null;
    card_color: string | null;
    is_manual: boolean | null;
    bank_connections?: { institution_name: string | null } | null;
}

export default function BankAccountDetailScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [account, setAccount] = useState<BankAccountRow | null>(null);

    const load = useCallback(async () => {
        if (!id) return;
        const { data, error } = await supabase
            .from('bank_accounts')
            .select(
                'id, user_id, account_name, account_type, currency, balance_minor, card_color, is_manual, bank_connections ( institution_name )',
            )
            .eq('id', id)
            .maybeSingle();
        if (error || !data) {
            safeGoBack('/connected-accounts');
            return;
        }
        setAccount(data as unknown as BankAccountRow);
        setLoading(false);
    }, [id]);

    useEffect(() => {
        void load();
    }, [load]);

    const updateColor = async (next: string | null) => {
        if (!account || saving) return;
        const sanitized = sanitizeCardColor(next);
        setSaving(true);
        setAccount({ ...account, card_color: sanitized });
        const { error } = await supabase
            .from('bank_accounts')
            .update({ card_color: sanitized })
            .eq('id', account.id);
        if (error) {
            setAccount({ ...account, card_color: account.card_color });
        }
        setSaving(false);
    };

    const deleteAccount = useCallback(() => {
        if (!account) return;
        const acct = account;
        confirmAction(
            'Delete manual account',
            'Delete this manually tracked bank account? This removes the account row from Stash.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        const { error: deleteErr } = await supabase
                            .from('bank_accounts')
                            .delete()
                            .eq('id', acct.id)
                            .eq('is_manual', true);
                        if (deleteErr) Alert.alert('Delete failed', deleteErr.message);
                        else router.back();
                    },
                },
            ],
        );
    }, [account, router]);

    const openHeaderMenu = useCallback(() => {
        if (!account || !account.is_manual) return;
        Alert.alert('Account', undefined, [
            {
                text: 'Delete manual account',
                style: 'destructive',
                onPress: deleteAccount,
            },
            { text: 'Cancel', style: 'cancel' },
        ]);
    }, [account, deleteAccount]);

    if (loading || !account) {
        return (
            <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
                <Stack.Screen options={{ headerShown: false }} />
                <View style={styles.center}>
                    <ActivityIndicator color={COLORS.emerald} size="large" />
                </View>
            </SafeAreaView>
        );
    }

    const institution = account.bank_connections?.institution_name ?? null;
    const balance = formatBalance(account.balance_minor, account.currency);
    const accountTypeLabel =
        account.account_type === 'SAVINGS' ? 'Savings' : 'Current';

    return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable onPress={() => safeGoBack('/connected-accounts')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back">
                    <ArrowLeft size={24} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Account</Text>
                {account.is_manual ? (
                    <Pressable onPress={openHeaderMenu} hitSlop={12} accessibilityRole="button" accessibilityLabel="Account options">
                        <MoreVertical size={22} color={COLORS.text} />
                    </Pressable>
                ) : (
                    <View style={{ width: 24 }} />
                )}
            </View>

            <ScrollView contentContainerStyle={styles.content}>
                <BankCardArt
                    variant="debit"
                    customColor={account.card_color}
                    name={account.account_name ?? 'Bank account'}
                    subtitle={institution ?? undefined}
                    footer={account.account_type === 'SAVINGS' ? 'SAVINGS' : 'CURRENT'}
                    badge={account.is_manual ? 'MANUAL' : undefined}
                />

                <View style={styles.row}>
                    <Text style={styles.rowLabel}>Balance</Text>
                    <Text style={styles.rowValue}>{balance}</Text>
                </View>
                <View style={styles.row}>
                    <Text style={styles.rowLabel}>Type</Text>
                    <Text style={styles.rowValue}>{accountTypeLabel}</Text>
                </View>

                <CardColorPicker value={account.card_color} onChange={updateColor} />

                {account.is_manual ? (
                    <View style={styles.actionsBlock}>
                        <Pressable style={styles.actionRow} onPress={deleteAccount}>
                            <Text style={[styles.actionText, { color: COLORS.rose }]}>Delete manual account</Text>
                        </Pressable>
                    </View>
                ) : null}
            </ScrollView>
        </SafeAreaView>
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
    content: { padding: 20, gap: 18, paddingBottom: 48 },
    row: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: COLORS.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: COLORS.border,
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    rowLabel: { color: COLORS.textMuted, fontSize: 13, fontFamily: 'Inter_500Medium' },
    rowValue: { color: COLORS.text, fontSize: 15, fontWeight: '700', fontFamily: 'Inter_600SemiBold' },
    actionsBlock: {
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: COLORS.border,
        overflow: 'hidden',
    },
    actionRow: {
        paddingVertical: 14,
        paddingHorizontal: 16,
    },
    actionText: { color: COLORS.text, fontSize: 15, fontWeight: '500' },
});
