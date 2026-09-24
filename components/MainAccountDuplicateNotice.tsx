import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { currencyMinorUnitFactor, formatMoneyAnyCurrency } from '../constants/Currencies';
import type { BankAccount, BankConnection } from '../lib/banking/trueLayer';
import { fillTokens, translateUiString as t } from '../lib/i18n/translationStore';
import { likelyMainAccountCopies } from '../lib/mainAccountDuplicates';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { supabase } from '../lib/supabase';
import { useWalletDisplayName } from '../lib/walletName';
import { confirmAction } from '../lib/webConfirm';
import { Pressable } from './Pressable';
import { Text } from './Text';

const dismissedKey = (userId: string) => `main_account_copy_dismissed_${userId}`;

interface Props {
    accounts: readonly BankAccount[];
    connections: readonly BankConnection[];
}

/**
 * Asks about a manual account at the same bank as the named main account,
 * which Total Balance would otherwise count twice (lib/mainAccountDuplicates.ts).
 */
export function MainAccountDuplicateNotice({ accounts, connections }: Props) {
    const { user } = useAuth();
    const userId = user?.id;
    const mainName = useWalletDisplayName(userId);
    const [dismissed, setDismissed] = useState<{ userId: string; ids: string[] } | null>(null);
    const [removingId, setRemovingId] = useState<string | null>(null);

    useEffect(() => {
        if (!userId) return;
        let cancelled = false;
        void (async () => {
            let ids: string[] = [];
            try {
                const parsed: unknown = JSON.parse((await AsyncStorage.getItem(dismissedKey(userId))) ?? '[]');
                if (Array.isArray(parsed)) ids = parsed.filter((id): id is string => typeof id === 'string');
            } catch { /* unreadable storage: ask again rather than hide a double count */ }
            if (!cancelled) setDismissed({ userId, ids });
        })();
        return () => { cancelled = true; };
    }, [userId]);

    // Wait for the saved answers so a dismissed question never flashes up.
    if (!userId || dismissed?.userId !== userId) return null;
    const copyIds = likelyMainAccountCopies(mainName, accounts, connections).filter(id => !dismissed.ids.includes(id));
    if (copyIds.length === 0) return null;

    const keep = (id: string) => {
        const ids = [...dismissed.ids, id];
        setDismissed({ userId, ids });
        AsyncStorage.setItem(dismissedKey(userId), JSON.stringify(ids)).catch(() => {});
    };

    const remove = (account: BankAccount, amount: string) => {
        const name = account.account_name ?? '';
        confirmAction(
            fillTokens(t('Remove {account}?'), { '{account}': name }),
            fillTokens(t('Your main account stays as it is. Your total goes down by {amount}.'), { '{amount}': amount }),
            [
                { text: 'Keep it', style: 'cancel' },
                {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: async () => {
                        setRemovingId(account.id);
                        try {
                            // Only the account row: clients can't write bank_connections
                            // (20260827120000), and the accounts screen hides the manual
                            // bank once nothing is left under it. Transactions on the
                            // account stay; they just lose the link (ON DELETE SET NULL).
                            const { error } = await supabase.from('bank_accounts').delete().eq('id', account.id).eq('user_id', userId);
                            if (error) {
                                Alert.alert('Remove failed', error.message);
                                return;
                            }
                            // The dashboard total and this screen's list both reload on it:
                            // a DELETE never reaches their user_id-filtered realtime channels.
                            emitDashboardInvalidate('main-account-copy-removed');
                        } finally {
                            setRemovingId(null);
                        }
                    },
                },
            ],
        );
    };

    return <>
        {copyIds.map(id => {
            const account = accounts.find(a => a.id === id);
            if (!account) return null;
            const currency = account.currency || 'GBP';
            const amount = formatMoneyAnyCurrency((account.balance_minor ?? 0) / currencyMinorUnitFactor(currency), currency);
            const busy = removingId === id;
            return <View key={id} style={styles.card}>
                <Text translate={false} style={styles.body}>
                    {fillTokens(t('{account} may be your main account counted twice. It adds {amount} to your total.'), {
                        '{account}': account.account_name ?? '', '{amount}': amount,
                    })}
                </Text>
                <View style={styles.actions}>
                    <Pressable accessibilityRole="button" disabled={busy} onPress={() => remove(account, amount)}
                        style={({ pressed }) => [styles.button, styles.remove, (busy || pressed) && styles.dim]}>
                        <Text style={[styles.buttonText, styles.removeText]}>Remove it</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" disabled={busy} onPress={() => keep(id)}
                        style={({ pressed }) => [styles.button, (busy || pressed) && styles.dim]}>
                        <Text style={styles.buttonText}>It's a different account</Text>
                    </Pressable>
                </View>
            </View>;
        })}
    </>;
}

const styles = StyleSheet.create({
    card: { backgroundColor: 'rgba(245,158,11,0.08)', borderColor: 'rgba(245,158,11,0.35)', borderWidth: 1, borderRadius: 16, padding: 16, gap: 14, marginBottom: 20 },
    body: { color: '#F3F4F6', fontSize: 14, lineHeight: 21 },
    // Side by side, wrapping to a stack when a language or text size needs the room.
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    button: { flexGrow: 1, flexBasis: 120, minHeight: 44, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: '#374151', alignItems: 'center', justifyContent: 'center' },
    remove: { borderColor: 'rgba(239,68,68,0.45)' },
    buttonText: { color: '#E5E7EB', fontSize: 14, fontFamily: 'Inter_600SemiBold', textAlign: 'center' },
    removeText: { color: '#F87171' },
    dim: { opacity: 0.6 },
});
