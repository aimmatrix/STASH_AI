// app/enablebanking-connect.tsx
//
// Enable Banking "Connect a bank" screen (beta, behind isEnableBankingEnabled).
// Unlike TrueLayer's hosted picker, Enable Banking wants us to pick the bank
// first: choose a country → list its ASPSPs → tap one → run the consent flow.

import { Stack, useRouter, type Href } from 'expo-router';
import { ArrowLeft, Building2, Link as LinkIcon, Loader } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, StyleSheet, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../components/Text';
import { HOME_ROUTE, safeGoBack } from '../lib/navigation';
import {
    connectEnableBanking,
    listAspsps,
    syncEnableBanking,
    type EnableBankingAspsp,
} from '../lib/banking/enableBanking';
import { BankConnectError } from '../lib/banking/trueLayer';
import { openGlobalPaywall } from '../context/ProStatusContext';
import FeatureUnavailable from '../components/FeatureUnavailable';
import { isFeatureAvailable } from '../lib/featureGates';

const COLORS = {
    bg: '#111827',
    surface: '#1F2937',
    border: '#374151',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    rose: '#EF4444',
};

// Presentation-only country list (label + ISO code). Enable Banking covers 30
// EEA countries; this is a starter set including the sandbox-friendly ones.
const CONNECT_COUNTRIES: readonly { code: string; label: string }[] = [
    { code: 'GB', label: 'UK' },
    { code: 'FI', label: 'Finland' },
    { code: 'IE', label: 'Ireland' },
    { code: 'FR', label: 'France' },
    { code: 'DE', label: 'Germany' },
    { code: 'ES', label: 'Spain' },
    { code: 'IT', label: 'Italy' },
    { code: 'NL', label: 'Netherlands' },
    { code: 'SE', label: 'Sweden' },
    { code: 'LT', label: 'Lithuania' },
];

function EnableBankingConnectScreenInner() {
    const router = useRouter();
    const [country, setCountry] = useState<string>('GB');
    const [aspsps, setAspsps] = useState<EnableBankingAspsp[]>([]);
    const [loading, setLoading] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [connectingName, setConnectingName] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setLoading(true);
            setLoadError(null);
            try {
                const list = await listAspsps(country);
                if (!cancelled) setAspsps(list);
            } catch (err) {
                if (cancelled) return;
                if (err instanceof BankConnectError && err.code === 'pro_required') {
                    setLoadError('Bank linking is a Pro feature.');
                } else {
                    setLoadError(err instanceof Error ? err.message : 'Failed to load banks.');
                }
                setAspsps([]);
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [country]);

    const handleConnect = async (aspsp: EnableBankingAspsp) => {
        if (connectingName) return;
        setConnectingName(aspsp.name);
        try {
            const result = await connectEnableBanking({ name: aspsp.name, country });
            await syncEnableBanking(result.connectionId).catch((err) => {
                console.error('[enablebanking-connect] post-connect sync failed', err);
            });
            Alert.alert(
                'Bank Connected',
                `${result.institutionName} successfully linked. Your balances are syncing now.`,
                [{ text: 'Done', onPress: () => router.replace('/connected-accounts') }],
            );
        } catch (err) {
            console.error('[enablebanking-connect] connect failed', err);
            if (err instanceof BankConnectError) {
                if (err.code === 'cancelled') {
                    if (/whitelist|REDIRECT/i.test(err.message)) Alert.alert('Connection Cancelled', err.message);
                } else if (err.code === 'pro_required') {
                    Alert.alert('Pro Required', 'Bank linking is a Pro feature. Upgrade to connect your accounts.', [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Upgrade', onPress: () => { if (!openGlobalPaywall('bank_linking')) router.push('/upgrade' as Href); } },
                    ]);
                } else {
                    Alert.alert('Connection Failed', err.message);
                }
            } else {
                const msg = err instanceof Error ? err.message : String(err);
                Alert.alert('Connection Failed', msg && msg.length < 400 ? msg : 'An unexpected error occurred.');
            }
        } finally {
            setConnectingName(null);
        }
    };

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack(HOME_ROUTE)}
                    hitSlop={12}
                    style={styles.backBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                >
                    <ArrowLeft size={22} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Connect a bank</Text>
                <View style={styles.backBtn} />
            </View>

            <View style={styles.countrySection}>
                <Text style={styles.countryLabel}>Bank's country</Text>
                <FlatList
                    horizontal
                    data={CONNECT_COUNTRIES}
                    keyExtractor={(c) => c.code}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.countryRow}
                    renderItem={({ item }) => (
                        <Pressable
                            onPress={() => setCountry(item.code)}
                            style={[styles.countryChip, country === item.code && styles.countryChipActive]}
                            accessibilityRole="button"
                            accessibilityState={{ selected: country === item.code }}
                            accessibilityLabel={`Select ${item.label}`}
                        >
                            <Text style={[styles.countryChipText, country === item.code && styles.countryChipTextActive]}>
                                {item.code}
                            </Text>
                        </Pressable>
                    )}
                />
            </View>

            <FlatList
                data={aspsps}
                keyExtractor={(a) => `${a.name}:${a.country}`}
                contentContainerStyle={styles.listContent}
                ListEmptyComponent={
                    <View style={styles.emptyState}>
                        {loading ? (
                            <>
                                <ActivityIndicator color={COLORS.emerald} />
                                <Text style={styles.emptyBody}>Loading banks in {country}…</Text>
                            </>
                        ) : loadError ? (
                            <>
                                <Building2 size={40} color={COLORS.textMuted} />
                                <Text style={styles.emptyTitle}>Couldn't load banks</Text>
                                <Text style={styles.emptyBody}>{loadError}</Text>
                            </>
                        ) : (
                            <>
                                <Building2 size={40} color={COLORS.textMuted} />
                                <Text style={styles.emptyTitle}>No banks found</Text>
                                <Text style={styles.emptyBody}>No Enable Banking coverage for {country} yet. Try another country.</Text>
                            </>
                        )}
                    </View>
                }
                renderItem={({ item }) => {
                    const isConnecting = connectingName === item.name;
                    return (
                        <Pressable
                            onPress={() => handleConnect(item)}
                            disabled={!!connectingName}
                            style={[styles.bankRow, isConnecting && { opacity: 0.6 }]}
                            accessibilityRole="button"
                            accessibilityLabel={`Connect ${item.name}`}
                        >
                            <Building2 size={20} color={COLORS.emerald} />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.bankName}>{item.name}</Text>
                                {item.psu_types?.length ? (
                                    <Text style={styles.bankMeta}>{item.psu_types.join(' · ')}</Text>
                                ) : null}
                            </View>
                            {isConnecting ? <Loader size={18} color={COLORS.emerald} /> : <LinkIcon size={18} color={COLORS.textMuted} />}
                        </Pressable>
                    );
                }}
                ListFooterComponent={
                    aspsps.length ? (
                        <Text style={styles.securityFooter}>
                            🔒 Read-only access via Enable Banking (PSD2). We never see your bank password.
                        </Text>
                    ) : null
                }
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.bg },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
    backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: COLORS.text, fontSize: 18, fontWeight: '600' },
    countrySection: { paddingHorizontal: 16, paddingBottom: 8 },
    countryLabel: { color: COLORS.textMuted, fontSize: 13, marginBottom: 8 },
    countryRow: { gap: 8, paddingRight: 16 },
    countryChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
    countryChipActive: { backgroundColor: COLORS.emerald, borderColor: COLORS.emerald },
    countryChipText: { color: COLORS.textMuted, fontSize: 13, fontWeight: '600' },
    countryChipTextActive: { color: COLORS.bg },
    listContent: { padding: 16, gap: 10 },
    bankRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 14, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
    bankName: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
    bankMeta: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
    emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 64, gap: 12 },
    emptyTitle: { color: COLORS.text, fontSize: 16, fontWeight: '600' },
    emptyBody: { color: COLORS.textMuted, fontSize: 14, textAlign: 'center', maxWidth: 300 },
    securityFooter: { color: COLORS.textMuted, fontSize: 12, textAlign: 'center', marginTop: 16, paddingHorizontal: 8 },
});

// Open Banking is hidden (PLAN Decision 3, 22 Sep 2026). Deep links, stale
// provider redirects and old pushes land on FeatureUnavailable instead of a
// connect flow no UK bank can finish. The gate lives in this hook-free wrapper
// so the inner screen never returns early around its hooks.
export default function EnableBankingConnectScreen() {
    if (!isFeatureAvailable('openBanking')) return <FeatureUnavailable />;
    return <EnableBankingConnectScreenInner />;
}
