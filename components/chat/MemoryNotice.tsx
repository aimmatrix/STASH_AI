/**
 * components/chat/MemoryNotice.tsx
 *
 * The one quiet line under an Atlas reply that says what happened to memory on
 * that turn. It exists ONLY for outcomes the server confirmed (lib/atlasMemory
 * memoryNoticeKind): a saved/updated/paid line is a receipt, never a promise.
 * The confirmed lines are tappable and open Profile -> Atlas memory, where the
 * user can review or delete; "Couldn't save" has nothing to open, so it is plain
 * text. Nothing here carries the memory text itself.
 */

import { StyleSheet, View } from 'react-native';
import { AlertCircle, Check, ChevronRight, PauseCircle } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { C } from './chatTokens';
import { translateUiString } from '../../lib/i18n/translationStore';
import type { MemoryNoticeKind } from '../../lib/atlasMemoryParse';

const COPY: Record<MemoryNoticeKind, string> = {
    saved: 'Saved to Atlas memory',
    updated: 'Atlas memory updated',
    paid: 'Marked as paid in Atlas memory',
    failed: "Couldn't save to Atlas memory",
    paused: 'Atlas memory is paused in this chat',
};

export function MemoryNotice({ kind, onPress }: { kind: MemoryNoticeKind; onPress?: () => void }) {
    const failed = kind === 'failed';
    const label = COPY[kind];
    const tint = failed ? C.danger : C.muted;
    const Icon = failed ? AlertCircle : kind === 'paused' ? PauseCircle : Check;
    const body = (
        <>
            <Icon size={13} color={tint} />
            <Text style={[styles.text, failed && styles.failedText]}>{label}</Text>
            {!failed && onPress ? <ChevronRight size={14} color={C.mutedDim} strokeWidth={2.5} /> : null}
        </>
    );
    if (failed || !onPress) {
        return <View style={styles.row} testID={`memory-notice-${kind}`}>{body}</View>;
    }
    return (
        <Pressable
            style={styles.row}
            onPress={onPress}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityHint={translateUiString('Opens Atlas memory in your profile')}
            testID={`memory-notice-${kind}`}
        >
            {body}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    // minHeight, never a fixed height: the line wraps at large text sizes.
    row: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, minHeight: 28, flexWrap: 'wrap' },
    text: { color: C.muted, fontSize: 12, flexShrink: 1 },
    failedText: { color: C.danger },
});
