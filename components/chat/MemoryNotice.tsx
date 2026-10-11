/**
 * components/chat/MemoryNotice.tsx
 *
 * The one quiet line under an Atlas reply that says what happened to memory on
 * that turn. It exists ONLY for outcomes the server confirmed (lib/atlasMemory
 * memoryNoticeKind): a saved/updated/paid line is a receipt, never a promise.
 * The confirmed lines are tappable and open Profile -> Atlas memory, where the
 * user can review or delete; "Couldn't save" has nothing to open, so it is plain
 * text. "Atlas memory is full" is tappable too: Profile is where the user makes
 * room. One line per reply, however many things were saved. Nothing here
 * carries the memory text itself.
 */

import { StyleSheet, View } from 'react-native';
import { AlertCircle, Check, ChevronRight, PauseCircle } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { C } from './chatTokens';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import type { MemoryNoticeKind } from '../../lib/atlasMemoryParse';

const COPY: Record<MemoryNoticeKind, string> = {
    saved: 'Saved to Atlas memory',
    updated: 'Atlas memory updated',
    paid: 'Marked as paid in Atlas memory',
    changed: 'Updated in Atlas memory',
    full: 'Atlas memory is full',
    failed: "Couldn't save to Atlas memory",
    paused: 'Atlas memory is paused in this chat',
};

// Several things saved in one reply: still ONE line.
const SAVED_MANY = 'Saved {count} things to Atlas memory';

export function MemoryNotice({ kind, count, onPress }: {
    kind: MemoryNoticeKind;
    /** How many things were saved (only read for kind 'saved'; 1 or missing = the single-save line). */
    count?: number;
    onPress?: () => void;
}) {
    const failed = kind === 'failed';
    const label = kind === 'saved' && count != null && count > 1
        ? fillTokens(translateUiString(SAVED_MANY), { '{count}': String(count) })
        : translateUiString(COPY[kind]);
    const tint = failed ? C.danger : C.muted;
    const Icon = failed || kind === 'full' ? AlertCircle : kind === 'paused' ? PauseCircle : Check;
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
