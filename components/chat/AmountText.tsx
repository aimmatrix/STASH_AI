// Renders a message body with any currency amounts highlighted inline.
import { StyleProp, TextStyle } from 'react-native';
import { Text } from '../Text';
import { parseAmountSegments } from '../../lib/chatAmounts';
import { C } from './chatTokens';

export function AmountText({
    text,
    style,
    amountColor = C.mint,
    extraSymbol,
}: {
    text: string;
    style?: StyleProp<TextStyle>;
    amountColor?: string;
    extraSymbol?: string;
}) {
    const segments = parseAmountSegments(text, extraSymbol);

    // Fast path: no amounts → plain text (keeps the common case allocation-free).
    if (segments.length === 1 && !segments[0].isAmount) {
        return <Text style={style}>{text}</Text>;
    }

    return (
        <Text style={style}>
            {segments.map((seg, i) =>
                seg.isAmount ? (
                    <Text key={i} style={{ color: amountColor, fontWeight: '700' }}>
                        {seg.text}
                    </Text>
                ) : (
                    <Text key={i}>{seg.text}</Text>
                ),
            )}
        </Text>
    );
}
