// Centered date pill shown above the first message of each day (WhatsApp-style).
import { StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import { C, RADIUS } from './chatTokens';

export function DateDivider({ label }: { label: string }) {
    return (
        <View style={styles.row} pointerEvents="none">
            <View style={styles.pill}>
                <Text style={styles.text}>{label}</Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    row: { alignItems: 'center', marginVertical: 10 },
    pill: {
        backgroundColor: C.surfaceHigh,
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: RADIUS.pill,
    },
    text: {
        color: C.muted,
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.6,
    },
});
