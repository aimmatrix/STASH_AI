// Renders a message body with any currency amounts picked out.
//
// The comp emphasises money by TYPEFACE (mono-bold), not colour — a bubble that
// mentions £2,480, £60 and £320 stays readable, where three mint spans read as
// three separate alerts. `amountColor` is therefore optional: leave it unset and
// the figure inherits the body colour, which is what every chat bubble wants.
import { StyleProp, TextStyle } from 'react-native';
import { Text } from '../Text';
import { parseAmountSegments } from '../../lib/chatAmounts';
import { MONO } from './chatTokens';

export function AmountText({
    text,
    style,
    amountColor,
    extraSymbol,
}: {
    text: string;
    style?: StyleProp<TextStyle>;
    /** Omit to inherit the body colour (default). Set only to tint a figure. */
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
            {segments.map((run, i) =>
                run.isAmount ? (
                    <Text
                        key={i}
                        style={[
                            { fontFamily: MONO, letterSpacing: -0.3 },
                            amountColor ? { color: amountColor } : null,
                        ]}
                    >
                        {run.text}
                    </Text>
                ) : (
                    <Text key={i}>{run.text}</Text>
                ),
            )}
        </Text>
    );
}
