// components/CreditCardDashboardCard.tsx
//
// Dashboard entry point for credit-card tracking. Either:
//   - Shows the user's linked credit-card accounts with a tap-to-detail
//     plus an "Add another card" CTA, or
//   - Shows an empty-state CTA prompting them to connect their first card.
//
// All linking flows through TrueLayer Open Banking via the existing
// /connected-accounts screen — we don't have a manual "punch in a card
// number" path, and shouldn't (PCI scope creep).

import { useRouter, type Href } from 'expo-router';
import { ChevronRight, CreditCard, Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useBankConnections } from '../hooks/useBankConnections';
import { isCreditCard, formatBalance } from '../lib/banking/trueLayer';

interface CreditCardDashboardCardProps {
    currencyCode?: string;
}

export function CreditCardDashboardCard({ currencyCode }: CreditCardDashboardCardProps) {
    const router = useRouter();
    const { accounts, loading } = useBankConnections();

    const cardAccounts = (accounts ?? []).filter(isCreditCard);

    if (loading) return null;

    // ── Empty state: no cards linked yet ────────────────────────────────
    if (cardAccounts.length === 0) {
        return (
            <Pressable
                onPress={() => router.push('/connected-accounts' as Href)}
                style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
                accessibilityRole="button"
                accessibilityLabel="Add a credit card to track"
            >
                <View style={styles.iconWrap}>
                    <CreditCard size={20} color="#10B981" strokeWidth={1.7} />
                </View>
                <View style={styles.body}>
                    <Text style={styles.title}>Add a credit card</Text>
                    <Text style={styles.subtitle}>
                        Track balances, utilization, and payment dates. We never see your card number — your bank handles login.
                    </Text>
                </View>
                <ChevronRight size={16} color="#6B7280" />
            </Pressable>
        );
    }

    // ── Connected state: list cards + "Add another" CTA ─────────────────
    return (
        <View style={styles.cardConnected}>
            <View style={styles.connectedHeader}>
                <View style={styles.iconWrap}>
                    <CreditCard size={18} color="#10B981" strokeWidth={1.7} />
                </View>
                <Text style={styles.connectedTitle}>Credit cards</Text>
                <Pressable
                    onPress={() => router.push('/connected-accounts' as Href)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Add another card"
                >
                    <View style={styles.addBtn}>
                        <Plus size={12} color="#10B981" />
                        <Text style={styles.addBtnText}>Add card</Text>
                    </View>
                </Pressable>
            </View>

            <View style={styles.cardList}>
                {cardAccounts.map((a) => {
                    const balanceMinor = a.balance_minor;
                    const display = formatBalance(balanceMinor, a.currency || currencyCode || 'GBP');
                    return (
                        <Pressable
                            key={a.id}
                            onPress={() => router.push(`/credit-card/${a.id}` as Href)}
                            style={({ pressed }) => [styles.cardRow, pressed && styles.cardPressed]}
                            accessibilityRole="button"
                            accessibilityLabel={`View ${a.account_name ?? 'credit card'}`}
                        >
                            <Text style={styles.cardName} numberOfLines={1}>
                                {a.account_name ?? 'Credit card'}
                            </Text>
                            <Text style={styles.cardBalance}>{display}</Text>
                            <ChevronRight size={14} color="#6B7280" />
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#1F2937',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#263445',
        padding: 14,
    },
    cardPressed: { opacity: 0.85 },
    iconWrap: {
        width: 36, height: 36, borderRadius: 18,
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        alignItems: 'center', justifyContent: 'center',
    },
    body: { flex: 1 },
    title: {
        color: '#F9FAFB',
        fontSize: 14,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    subtitle: {
        color: '#9CA3AF',
        fontSize: 12,
        lineHeight: 16,
        marginTop: 2,
        fontFamily: 'Inter_400Regular',
    },
    cardConnected: {
        backgroundColor: '#1F2937',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#263445',
        padding: 14,
        gap: 12,
    },
    connectedHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    connectedTitle: {
        flex: 1,
        color: '#F9FAFB',
        fontSize: 14,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    addBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 12,
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.3)',
    },
    addBtnText: {
        color: '#10B981',
        fontSize: 11,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    cardList: { gap: 8 },
    cardRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        backgroundColor: '#111827',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#1F2937',
    },
    cardName: {
        flex: 1,
        color: '#F9FAFB',
        fontSize: 13,
        fontWeight: '500',
        fontFamily: 'Inter_500Medium',
    },
    cardBalance: {
        color: '#E5E7EB',
        fontSize: 13,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});
