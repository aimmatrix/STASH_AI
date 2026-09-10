// components/SplitParticipantItems.tsx
//
// The per-person item breakdown under a participant row on the split-bill
// detail screen: exactly which items they picked, what each line costs them,
// and their slice of tax/service (minus any discount).
//
// Deliberately dumb — every number arrives pre-computed by lib/splitBreakdown
// and lib/splitMath so this file never does money math.

import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { formatSplitAmountIsolated } from '../lib/splitBill';
import { formatClaimQty, type ParticipantLine } from '../lib/splitBreakdown';
import { translateUiString } from '../lib/i18n/translationStore';

const C = {
    border: '#374151', text: '#F9FAFB', muted: '#9CA3AF', amber: '#F59E0B',
};

export type SplitParticipantEmptyState = 'not_picked' | 'no_items' | null;

export default function SplitParticipantItems({
    lines,
    extrasShare,
    currency,
    emptyState,
}: {
    lines: ParticipantLine[];
    /** taxShare + serviceShare − discountShare. Negative is legal (discounts). */
    extrasShare: number;
    currency: string;
    emptyState: SplitParticipantEmptyState;
}) {
    const hasLines = lines.length > 0;
    const showExtras = extrasShare !== 0;
    const showEmpty = !hasLines && !!emptyState;
    if (!hasLines && !showExtras && !showEmpty) return null;

    return (
        <View style={styles.wrap}>
            {lines.map((line) => {
                const qty = formatClaimQty(line.qty);
                return (
                    <View key={line.itemId} style={styles.row}>
                        {/* Item names are user data — never machine-translated. */}
                        <Text style={styles.name} translate={false} numberOfLines={2}>
                            {qty ? `${qty}× ${line.name}` : line.name}
                        </Text>
                        <Text style={styles.amount} translate={false}>
                            {formatSplitAmountIsolated(line.amount, currency)}
                        </Text>
                    </View>
                );
            })}

            {showExtras && (
                <View style={styles.row}>
                    <Text style={styles.extrasName}>{translateUiString('Tax & service share')}</Text>
                    <Text style={styles.extrasAmount} translate={false}>
                        {formatSplitAmountIsolated(extrasShare, currency)}
                    </Text>
                </View>
            )}

            {showEmpty && (
                emptyState === 'not_picked' ? (
                    <View style={styles.notPickedPill}>
                        <Text style={styles.notPickedText}>{translateUiString("Hasn't picked yet")}</Text>
                    </View>
                ) : (
                    <Text style={styles.noItems}>{translateUiString('No items assigned')}</Text>
                )
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        marginTop: 8, paddingTop: 8, gap: 2,
        borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border,
    },
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    name: { color: C.text, fontSize: 13, flex: 1 },
    amount: { color: C.text, fontSize: 13, fontWeight: '600' },
    extrasName: { color: C.muted, fontSize: 12, flex: 1, marginTop: 2 },
    extrasAmount: { color: C.muted, fontSize: 12, marginTop: 2 },
    notPickedPill: {
        alignSelf: 'flex-start',
        backgroundColor: 'rgba(245, 158, 11, 0.12)',
        borderColor: 'rgba(245, 158, 11, 0.35)', borderWidth: 1,
        borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4,
    },
    notPickedText: { color: C.amber, fontSize: 12, fontWeight: '600' },
    noItems: { color: C.muted, fontSize: 12, fontStyle: 'italic' },
});
