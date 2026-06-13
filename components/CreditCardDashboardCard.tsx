// components/CreditCardDashboardCard.tsx
//
// Dashboard entry point for credit-card tracking. Either:
//   - Shows the user's linked/manual credit-card accounts with a tap-to-detail
//     plus an "Add another card" CTA, or
//   - Shows an empty-state CTA prompting them to connect their first card.
//
// Manual tracking never asks for a card number; it records balance/limit/due
// metadata in the same bank_accounts shape as linked cards.

import { useRouter, type Href } from 'expo-router';
import { ChevronRight, CreditCard, Plus } from 'lucide-react-native';
import { memo } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useBankConnections } from '../hooks/useBankConnections';
import { isAnyCard, isCreditCard, isDebitCard, formatBalance } from '../lib/banking/trueLayer';

interface CreditCardDashboardCardProps {
    currencyCode?: string;
}

const C = {
    tileBg: '#1F2937',
    tileBorder: '#222222',
    tileBorderAccent: 'rgba(16, 185, 129, 0.28)',
    tileBorderHover: 'rgba(16, 185, 129, 0.45)',
    rowBg: '#111827',
    rowBorder: '#374151',
    emerald: '#10B981',
    emeraldSoft: 'rgba(16, 185, 129, 0.12)',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    textDim: '#6B7280',
    radius: 16,
} as const;

const WEB_INTERACTIVE: ViewStyle =
    Platform.OS === 'web'
        ? ({
              cursor: 'pointer',
              outlineStyle: 'none',
          } as unknown as ViewStyle)
        : {};

const WEB_TILE_PRESSABLE: ViewStyle =
    Platform.OS === 'web'
        ? ({
              ...WEB_INTERACTIVE,
              width: '100%',
              alignSelf: 'stretch',
          } as ViewStyle)
        : {};

const EMPTY_TILE_GLOW: ViewStyle =
    Platform.OS === 'web'
        ? ({
              boxShadow: '0 0 14px rgba(16, 185, 129, 0.14)',
          } as ViewStyle)
        : {
              shadowColor: C.emerald,
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0.08,
              shadowRadius: 10,
              elevation: 2,
          };

function tileShell(extra?: ViewStyle) {
    return [styles.tile, extra, EMPTY_TILE_GLOW] as ViewStyle[];
}

function CreditCardDashboardCardBase({ currencyCode }: CreditCardDashboardCardProps) {
    const router = useRouter();
    const { accounts, loading } = useBankConnections();

    // Surface both credit and debit cards in the dashboard CARDS tile. Both
    // are "things on a card" from the user's POV; the detail screen handles
    // the credit-vs-debit distinction.
    const cardAccounts = (accounts ?? []).filter(isAnyCard);

    if (loading) return null;

    // ── Empty state: no cards linked yet ────────────────────────────────
    if (cardAccounts.length === 0) {
        return (
            <Pressable
                onPress={() => router.push('/connected-accounts' as Href)}
                style={({ pressed, hovered }) => [
                    WEB_TILE_PRESSABLE,
                    pressed && styles.pressed,
                    Platform.OS === 'web' && hovered && styles.tileHovered,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Add a card to track"
            >
                <View style={tileShell(styles.tileEmpty)}>
                    <View style={styles.header}>
                        <View style={styles.iconWrap}>
                            <CreditCard size={18} color={C.emerald} strokeWidth={2} />
                        </View>
                        <Text style={styles.sectionLabel}>CARDS</Text>
                        <ChevronRight size={18} color={C.textDim} strokeWidth={2} />
                    </View>

                    <View style={styles.emptyBody}>
                        <Text style={styles.emptyTitle}>Add a card</Text>
                        <Text style={styles.emptySubtitle}>
                            Track balances, utilization, and payment dates. Link your bank or enter details manually.
                        </Text>
                    </View>

                    <View style={styles.emptyCtaRow}>
                        <View style={styles.emptyCtaPill}>
                            <Plus size={14} color={C.emerald} strokeWidth={2.5} />
                            <Text style={styles.emptyCtaText}>Get started</Text>
                        </View>
                    </View>
                </View>
            </Pressable>
        );
    }

    // ── Connected state: list cards + "Add another" CTA ─────────────────
    return (
        <View style={tileShell(styles.tileConnected)}>
            <View style={styles.header}>
                <View style={styles.iconWrap}>
                    <CreditCard size={18} color={C.emerald} strokeWidth={2} />
                </View>
                <Text style={styles.sectionLabel}>CARDS</Text>
                <Pressable
                    onPress={() => router.push('/connected-accounts' as Href)}
                    hitSlop={8}
                    style={({ pressed, hovered }) => [
                        WEB_INTERACTIVE,
                        pressed && styles.pressed,
                        Platform.OS === 'web' && hovered && styles.addBtnHovered,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Add another card"
                >
                    <View style={styles.addBtn}>
                        <Plus size={12} color={C.emerald} strokeWidth={2.5} />
                        <Text style={styles.addBtnText}>Add card</Text>
                    </View>
                </Pressable>
            </View>

            <View style={styles.cardList}>
                {cardAccounts.map((a, index) => {
                    const balanceMinor = a.balance_minor;
                    const display = formatBalance(balanceMinor, a.currency || currencyCode || 'GBP');
                    const isDebit = isDebitCard(a);
                    const route = isDebit
                        ? `/debit-card/${a.id}`
                        : `/credit-card/${a.id}`;
                    const cardKindLabel = isDebit ? 'debit card' : 'credit card';
                    return (
                        <Pressable
                            key={a.id}
                            onPress={() => router.push(route as Href)}
                            style={({ pressed, hovered }) => [
                                WEB_TILE_PRESSABLE,
                                styles.cardRow,
                                index > 0 && styles.cardRowSpaced,
                                pressed && styles.pressed,
                                Platform.OS === 'web' && hovered && styles.cardRowHovered,
                            ]}
                            accessibilityRole="button"
                            accessibilityLabel={`View ${a.account_name ?? cardKindLabel}`}
                        >
                            <Text style={styles.cardName} numberOfLines={1}>
                                {a.account_name ?? (isDebit ? 'Debit card' : 'Credit card')}
                            </Text>
                            <Text style={styles.cardBalance}>{display}</Text>
                            <ChevronRight size={14} color={C.textDim} />
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );
}

// Memoized: receives only a primitive `currencyCode` (stable from context), so
// it no longer re-renders when the dashboard root reconciles on every tick.
export const CreditCardDashboardCard = memo(CreditCardDashboardCardBase);

const styles = StyleSheet.create({
    tile: {
        alignSelf: 'stretch',
        width: '100%',
        backgroundColor: C.tileBg,
        borderRadius: C.radius,
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: C.tileBorder,
        padding: 16,
        marginTop: 20,
        marginBottom: 20,
        overflow: 'hidden',
        ...(Platform.OS === 'web'
            ? ({ boxSizing: 'border-box' } as ViewStyle)
            : null),
    },
    tileEmpty: {
        borderColor: C.tileBorderAccent,
    },
    tileHovered: {
        borderColor: C.tileBorderHover,
    },
    tileConnected: {
        paddingBottom: 14,
    },
    pressed: {
        opacity: 0.88,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
    },
    iconWrap: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: C.emeraldSoft,
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: C.tileBorderAccent,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
    },
    sectionLabel: {
        flex: 1,
        fontSize: 12,
        fontWeight: '700',
        color: C.text,
        letterSpacing: 0.6,
        fontFamily: 'Inter_700Bold',
    },
    emptyBody: {
        marginBottom: 14,
    },
    emptyTitle: {
        color: C.text,
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    emptySubtitle: {
        color: C.textMuted,
        fontSize: 13,
        lineHeight: 18,
        marginTop: 6,
        fontFamily: 'Inter_400Regular',
    },
    emptyCtaRow: {
        flexDirection: 'row',
    },
    emptyCtaPill: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: C.emeraldSoft,
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: C.tileBorderAccent,
    },
    emptyCtaText: {
        color: C.emerald,
        fontSize: 13,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginLeft: 6,
    },
    addBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: C.emeraldSoft,
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: C.tileBorderAccent,
    },
    addBtnHovered: {
        borderColor: C.tileBorderHover,
    },
    addBtnText: {
        color: C.emerald,
        fontSize: 11,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginLeft: 4,
    },
    cardList: {},
    cardRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 11,
        backgroundColor: C.rowBg,
        borderRadius: 12,
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: C.rowBorder,
    },
    cardRowSpaced: {
        marginTop: 8,
    },
    cardRowHovered: {
        borderColor: C.tileBorderAccent,
        backgroundColor: '#151c27',
    },
    cardName: {
        flex: 1,
        color: C.text,
        fontSize: 13,
        fontWeight: '500',
        fontFamily: 'Inter_500Medium',
        marginRight: 12,
    },
    cardBalance: {
        color: '#E5E7EB',
        fontSize: 13,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginRight: 8,
    },
});
