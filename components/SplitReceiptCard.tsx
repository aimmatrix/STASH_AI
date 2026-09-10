// components/SplitReceiptCard.tsx
//
// The receipt block on the split-bill detail screen: every item row with WHO
// has it (name + qty chips), how much is still going spare, the Unassigned
// chip, and the organizer's Finalize / edit actions.
//
// Two modes:
//   * 'self'    — the bill's participants pick their own items. The viewer can
//                 edit their own picks; the creator can also finalize.
//   * 'creator' — a scanned bill where the creator assigned items. Nobody edits
//                 their own picks, but the creator can re-open the assignment
//                 screen.
// Both modes show the creator an "Edit who had what" button while the bill is
// still open AND not finalized — that route is the single place assignments are
// changed, and it is read-only once the shares are locked in.

import { Lock, Pencil } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { formatSplitAmount, type SplitBill } from '../lib/splitBill';
import { formatClaimQty, type ItemClaimants } from '../lib/splitBreakdown';
import type { SplitLineItem } from '../lib/splitMath';
import { translateUiString } from '../lib/i18n/translationStore';

const C = {
    bg: '#111827', surface: '#1F2937', border: '#374151',
    text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', amber: '#F59E0B',
};

export type SplitReceiptMode = 'self' | 'creator';

/**
 * "Alex ×2 · Sam ×0.33" — names are user data, so this string is rendered with
 * `translate={false}`; the qty marker is a symbol, not a word.
 */
function claimantLabel(claimants: ItemClaimants['claimants']): string {
    return claimants
        .map((c) => {
            const qty = formatClaimQty(c.qty);
            return qty ? `${c.name} ×${qty}` : c.name;
        })
        .join(' · ');
}

export default function SplitReceiptCard({
    bill,
    lineItems,
    claimants,
    unclaimedAmount,
    loading,
    isCreator,
    mode,
    finalizing,
    finalized,
    onFinalize,
    onEditMyPicks,
    onEditAssignments,
}: {
    bill: SplitBill;
    lineItems: SplitLineItem[];
    claimants: ItemClaimants[];
    unclaimedAmount: number;
    loading: boolean;
    isCreator: boolean;
    mode: SplitReceiptMode;
    finalizing: boolean;
    finalized: boolean;
    onFinalize: () => void;
    onEditMyPicks: () => void;
    onEditAssignments?: () => void;
}) {
    const itemRows = lineItems.filter((i) => i.kind === 'item');
    const claimantsByItem: Record<string, ItemClaimants> = {};
    for (const c of claimants) claimantsByItem[c.itemId] = c;

    const isSelf = mode === 'self';
    // A finalized bill's shares are what everyone was asked to pay — the assign
    // screen is read-only there and splitbill-assign 409s, so don't offer it.
    const canEditAssignments = isCreator && bill.status === 'open' && !finalized && !!onEditAssignments;

    return (
        <View style={styles.receiptCard}>
            <Text style={styles.receiptTitle}>{translateUiString('Receipt')}</Text>

            {loading && itemRows.length === 0 ? (
                <ActivityIndicator color={C.emerald} style={{ marginVertical: 12 }} />
            ) : itemRows.length === 0 ? (
                <Text style={styles.receiptEmpty}>{translateUiString('No items on this receipt yet.')}</Text>
            ) : (
                itemRows.map((it) => {
                    const row = claimantsByItem[it.id];
                    const claimed = row?.claimedQty ?? 0;
                    const remaining = row?.remainingQty ?? it.quantity;
                    const who = row ? claimantLabel(row.claimants) : '';
                    const fullyClaimed = claimed > 0 && remaining <= 0;
                    return (
                        <View key={it.id} style={styles.receiptRow}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.receiptItemName}>{it.name}</Text>
                                {!!who && (
                                    <Text style={styles.receiptClaimants} translate={false}>{who}</Text>
                                )}
                                <Text style={[styles.receiptItemMeta, fullyClaimed && { color: C.emerald }]}>
                                    {claimed <= 0
                                        ? translateUiString('Nobody yet')
                                        : fullyClaimed
                                          ? translateUiString('All claimed')
                                          // English literal with the remaining count interpolated.
                                          : `${remaining}/${it.quantity} ${translateUiString('left')}`}
                                </Text>
                            </View>
                            <Text style={styles.receiptItemPrice}>
                                {formatSplitAmount(it.lineTotal, bill.currency)}
                            </Text>
                        </View>
                    );
                })
            )}

            {unclaimedAmount > 0 && !finalized && (
                <View style={styles.unassignedChip}>
                    <Text style={styles.unassignedText}>
                        {translateUiString('Unassigned')} {formatSplitAmount(unclaimedAmount, bill.currency)}
                    </Text>
                </View>
            )}

            {isSelf && !finalized && (
                <Pressable
                    onPress={onEditMyPicks}
                    style={styles.editPicksBtn}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Edit my picks')}
                >
                    <Pencil size={14} color={C.emerald} />
                    <Text style={styles.editPicksText}>{translateUiString('Edit my picks')}</Text>
                </Pressable>
            )}

            {canEditAssignments && (
                <Pressable
                    onPress={onEditAssignments}
                    style={styles.editPicksBtn}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Edit who had what')}
                >
                    <Pencil size={14} color={C.emerald} />
                    <Text style={styles.editPicksText}>{translateUiString('Edit who had what')}</Text>
                </Pressable>
            )}

            {isSelf && isCreator && !finalized && (
                <Pressable
                    onPress={onFinalize}
                    disabled={finalizing}
                    style={[styles.finalizeBtn, finalizing && { opacity: 0.6 }]}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Finalize split')}
                >
                    {finalizing ? (
                        <ActivityIndicator size="small" color={C.bg} />
                    ) : (
                        <>
                            <Lock size={16} color={C.bg} />
                            <Text style={styles.finalizeText}>{translateUiString('Finalize split')}</Text>
                        </>
                    )}
                </Pressable>
            )}

            {/* Creator-mode bills are 'finalized' the moment they close, and
                "Shares are locked in." is the self-claim flow's own wording. */}
            {isSelf && finalized && (
                <Text style={styles.finalizedNote}>
                    {translateUiString('Shares are locked in.')}
                </Text>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    receiptCard: {
        backgroundColor: C.surface, borderRadius: 14, padding: 16,
        borderWidth: StyleSheet.hairlineWidth, borderColor: C.border, gap: 4,
    },
    receiptTitle: {
        color: C.muted, fontSize: 12, textTransform: 'uppercase',
        letterSpacing: 0.5, marginBottom: 4,
    },
    receiptEmpty: { color: C.muted, fontSize: 13, paddingVertical: 8 },
    receiptRow: {
        flexDirection: 'row', alignItems: 'center', gap: 8,
        paddingVertical: 8,
        borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border,
    },
    receiptItemName: { color: C.text, fontSize: 14, fontWeight: '500' },
    receiptClaimants: { color: C.text, fontSize: 12, marginTop: 2, fontWeight: '500' },
    receiptItemMeta: { color: C.muted, fontSize: 11, marginTop: 2 },
    receiptItemPrice: { color: C.text, fontSize: 14, fontWeight: '600' },
    unassignedChip: {
        alignSelf: 'flex-start', marginTop: 8,
        backgroundColor: 'rgba(245, 158, 11, 0.12)',
        borderColor: 'rgba(245, 158, 11, 0.35)', borderWidth: 1,
        borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6,
    },
    unassignedText: { color: C.amber, fontSize: 12, fontWeight: '600' },
    editPicksBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        marginTop: 12, paddingVertical: 10, borderRadius: 10,
        borderWidth: 1, borderColor: C.emerald,
    },
    editPicksText: { color: C.emerald, fontSize: 13, fontWeight: '600' },
    finalizeBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        marginTop: 10, paddingVertical: 12, borderRadius: 10,
        backgroundColor: C.emerald,
    },
    finalizeText: { color: C.bg, fontSize: 14, fontWeight: '700' },
    finalizedNote: { color: C.muted, fontSize: 12, marginTop: 10, fontStyle: 'italic' },
});
