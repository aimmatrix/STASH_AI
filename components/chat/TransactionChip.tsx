// Small pill surfacing the headline currency figure from an AI reply, e.g.
// "-£150" (mint = saving/neutral) or "+£200" (amber = added cost).
import { StyleSheet, View } from 'react-native';
import { TrendingDown, TrendingUp } from 'lucide-react-native';
import { Text } from '../Text';
import { C, RADIUS } from './chatTokens';
import type { HeadlineAmount } from '../../lib/chatAmounts';

export function TransactionChip({ amount }: { amount: HeadlineAmount }) {
    const mint = amount.tone === 'mint';
    const color = mint ? C.mint : C.amber;
    const Icon = mint ? TrendingDown : TrendingUp;
    return (
        <View
            style={[
                styles.chip,
                {
                    // Opaque fills — rgba tints wash out over the bubble on iOS.
                    backgroundColor: mint ? '#123528' : '#3A2E12',
                    borderColor: `${color}55`,
                },
            ]}
            testID="transaction-chip"
        >
            <Icon size={12} color={color} />
            <Text style={[styles.text, { color }]}>{amount.display}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    chip: {
        flexDirection: 'row',
        alignSelf: 'flex-start',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: RADIUS.pill,
        borderWidth: 1,
        marginTop: 8,
    },
    text: { fontSize: 13, fontWeight: '700' },
});
