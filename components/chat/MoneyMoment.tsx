/**
 * components/chat/MoneyMoment.tsx
 *
 * A contribution, rendered inline in the goal chat as a centred card.
 *
 * This is the thing that makes a *goal* chat different from a group chat: when
 * someone moves money into the pot, the room sees it in the timeline instead of
 * having to be told. The card is derived from goal_contributions on the client —
 * there is no system-message row and no migration behind it.
 *
 * A withdrawal renders as the same card ("<name> withdrew −£20") in a warmer
 * tint, so the group sees money leave the pot as plainly as it sees money arrive.
 *
 * `potLine` is only ever passed for the most recent contribution, where the pot
 * total is known exactly (goals.current_amount). Reconstructing a *historical*
 * running total would mean replaying withdrawals too (goal_withdrawals), and a
 * money figure that is subtly wrong is worse than one that is absent.
 */
import { StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import { C, MONO } from './chatTokens';

/** Out-flow tint. Opaque for the same reason as the mint coin background. */
const OUT = '#F59E8B';
const OUT_COIN_BG = '#3A1F1B';

export function MoneyMoment({
    who,
    amount,
    potLine,
    symbol,
    kind = 'added',
}: {
    /** Display name of the contributor, already resolved. */
    who: string;
    /** Which way the money moved. Defaults to a deposit. */
    kind?: 'added' | 'withdrew';
    /** Formatted contribution, e.g. "£20". */
    amount: string;
    /** e.g. "Pot now £2,480 · 41% funded". Omitted for older contributions. */
    potLine?: string | null;
    /** Currency glyph for the leading coin. */
    symbol: string;
}) {
    const withdrew = kind === 'withdrew';
    return (
        <View style={styles.row}>
            <View
                style={styles.card}
                accessibilityRole="text"
                accessibilityLabel={`${who} ${kind} ${amount}${potLine ? `. ${potLine}` : ''}`}
                testID="money-moment"
            >
                <View style={[styles.coin, withdrew && { backgroundColor: OUT_COIN_BG }]}>
                    <Text
                        style={[styles.coinGlyph, withdrew && { color: OUT }]}
                        numberOfLines={1}
                    >
                        {symbol}
                    </Text>
                </View>
                <View style={styles.textCol}>
                    <View style={styles.headline}>
                        <Text style={styles.who} numberOfLines={1}>
                            {who} {kind}
                        </Text>
                        <Text style={[styles.amount, withdrew && { color: OUT }]}>
                            {withdrew ? `−${amount}` : amount}
                        </Text>
                    </View>
                    {potLine ? <Text style={styles.pot}>{potLine}</Text> : null}
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    row: { alignItems: 'center', paddingTop: 16, paddingBottom: 14 },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        maxWidth: '92%',
        backgroundColor: C.surface1,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: C.hairline,
        borderRadius: 14,
        paddingLeft: 13,
        paddingRight: 16,
        paddingVertical: 11,
    },
    coin: {
        width: 30,
        height: 30,
        borderRadius: 15,
        // Opaque mint tint — an rgba fill washes out over dark surfaces on iOS.
        backgroundColor: '#123528',
        alignItems: 'center',
        justifyContent: 'center',
    },
    coinGlyph: { fontFamily: MONO, fontSize: 14, color: C.mint },
    textCol: { flexShrink: 1, minWidth: 0 },
    headline: { flexDirection: 'row', alignItems: 'baseline', gap: 7 },
    who: { color: C.muted, fontSize: 13, fontWeight: '600', flexShrink: 1 },
    amount: {
        fontFamily: MONO,
        fontSize: 22,
        lineHeight: 24,
        letterSpacing: -0.6,
        color: C.mint,
    },
    pot: { color: C.mutedDim, fontSize: 11, marginTop: 3 },
});
