/**
 * components/chat/MemoryFocusChip.tsx
 *
 * "About: <fact>" above the composer after "Discuss with Atlas" on a memory.
 * It never sends anything by itself: the user types the question, and while the
 * chip is shown each turn carries focus_memory_id. The x removes it.
 */

import { StyleSheet, View } from 'react-native';
import { X } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { C } from './chatTokens';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';

export function MemoryFocusChip({ fact, onClear }: { fact: string; onClear: () => void }) {
    return (
        <View style={styles.wrap} testID="memory-focus-chip">
            <Text style={styles.text} numberOfLines={2} translate={false}>
                {fillTokens(translateUiString('About: {fact}'), { '{fact}': fact })}
            </Text>
            <Pressable
                onPress={onClear}
                hitSlop={10}
                style={styles.clear}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Stop talking about this memory')}
                testID="memory-focus-clear"
            >
                <X size={16} color={C.muted} />
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginHorizontal: 16,
        marginBottom: 6,
        paddingLeft: 12,
        borderRadius: 12,
        backgroundColor: C.surface1,
        borderWidth: 1,
        borderColor: C.hairline,
        minHeight: 40,
    },
    text: { flex: 1, color: C.onSurface, fontSize: 13, paddingVertical: 8 },
    clear: { width: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
});
