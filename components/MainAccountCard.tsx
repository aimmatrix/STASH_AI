import { useFocusEffect } from 'expo-router';
import { Building2, ChevronRight, Pencil } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, DeviceEventEmitter, StyleSheet, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { formatMoney } from '../constants/Currencies';
import { requestBalanceCheckInOpen } from '../lib/balanceCheckInEvents';
import { DASHBOARD_INVALIDATE_EVENT } from '../lib/offlineEvents';
import { supabase } from '../lib/supabase';
import { manualWalletFromProfile } from '../lib/walletMath';
import { getWalletDisplayName, useWalletDisplayName } from '../lib/walletName';
import { Pressable } from './Pressable';
import { Text } from './Text';

interface MainAccountCardProps {
    refreshing?: boolean;
    /**
     * Ask the HOST to open the naming sheet. The sheet is a ScreenOverlay, which
     * fills its parent — rendered here it would be boxed inside this card (and
     * this card is a FlatList header on app/connected-accounts.tsx), so the
     * screen owns it and mounts it at its own root.
     */
    onRequestName: () => void;
}

/** The existing wallet is the main account; naming it never adds a balance. */
export function MainAccountCard({ refreshing = false, onRequestName }: MainAccountCardProps) {
    const { user } = useAuth();
    const { currencyCode } = useCurrency();
    const savedName = useWalletDisplayName(user?.id);
    const name = getWalletDisplayName(savedName);
    const [snapshot, setSnapshot] = useState<{ userId: string; balance: number } | null>(null);
    const [error, setError] = useState(false);
    const balance = snapshot?.userId === user?.id ? snapshot?.balance : null;

    const load = useCallback(async () => {
        if (!user?.id) return;
        try {
            const { data, error: fetchError } = await supabase.from('profiles')
                .select('manual_wallet_balance, wallet_balance').eq('id', user.id).single();
            if (fetchError || !data) throw fetchError;
            setSnapshot({ userId: user.id, balance: manualWalletFromProfile(data) });
            setError(false);
        } catch {
            setError(true);
        }
    }, [user?.id]);

    useFocusEffect(useCallback(() => { void load(); }, [load]));
    useEffect(() => { if (refreshing) void load(); }, [refreshing, load]);
    // "Update balance" opens the same root-mounted sheet as Home's balance
    // row (the daily check-in), which sits over this screen without blurring
    // it, so the new balance arrives through the save's dashboard refresh.
    useEffect(() => {
        const sub = DeviceEventEmitter.addListener(DASHBOARD_INVALIDATE_EVENT, () => { void load(); });
        return () => sub.remove();
    }, [load]);

    return (
        <View style={styles.card}>
            <View style={styles.header}>
                <View style={styles.icon}><Building2 size={22} color="#34D399" /></View>
                <View style={styles.identity}>
                    <Text style={styles.eyebrow}>MAIN ACCOUNT</Text>
                    <Text translate={false} style={styles.name}>{name}</Text>
                </View>
                <Pressable onPress={onRequestName} style={styles.nameButton}
                    accessibilityRole="button" accessibilityLabel="Change main account name">
                    <Pencil size={17} color="#9CA3AF" />
                </Pressable>
            </View>
            {error ? (
                <Pressable onPress={() => void load()} accessibilityRole="button">
                    <Text style={styles.hint}>Couldn’t load your balance. Tap to retry.</Text>
                </Pressable>
            ) : balance == null ? <ActivityIndicator color="#34D399" style={styles.loading} /> : (
                <Text translate={false} style={styles.balance}>{formatMoney(balance, currencyCode)}</Text>
            )}
            <Text style={styles.hint}>Your everyday money. Update the balance when it changes.</Text>
            <View style={styles.actions}>
                {!savedName ? (
                    <Pressable style={styles.action} onPress={onRequestName} accessibilityRole="button">
                        <Text style={styles.actionText}>Choose your bank</Text>
                        <ChevronRight size={16} color="#34D399" />
                    </Pressable>
                ) : null}
                <Pressable style={[styles.action, balance == null && styles.disabled]}
                    disabled={balance == null || error} onPress={() => requestBalanceCheckInOpen('accounts')} accessibilityRole="button">
                    <Text style={styles.actionText}>Update balance</Text>
                    <ChevronRight size={16} color="#34D399" />
                </Pressable>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    card: { backgroundColor: '#172B2A', borderColor: '#285348', borderWidth: 1, borderRadius: 20, padding: 20, marginBottom: 20 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    icon: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#203F35', alignItems: 'center', justifyContent: 'center' },
    identity: { flex: 1, gap: 4 },
    eyebrow: { color: '#8FB3A6', fontSize: 10, letterSpacing: 1.4, fontFamily: 'Inter_600SemiBold' },
    name: { color: '#F9FAFB', fontSize: 18, fontFamily: 'Inter_600SemiBold' },
    nameButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    balance: { color: '#FFFFFF', fontSize: 32, fontFamily: 'Inter_700Bold', marginTop: 22, marginBottom: 8 },
    loading: { marginVertical: 22 },
    hint: { color: '#A2B6AF', fontSize: 13, lineHeight: 19 },
    actions: { marginTop: 16, borderTopColor: '#285348', borderTopWidth: 1 },
    action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, gap: 12 },
    actionText: { color: '#34D399', fontSize: 14, fontFamily: 'Inter_600SemiBold' },
    disabled: { opacity: 0.4 },
});
