/**
 * components/chat/QueuedAskFooter.tsx
 *
 * The line under a queued question in the assistant thread (a ?ask= deep link,
 * "Get a fresh plan from Atlas", a starter chip) while it waits for the money
 * context: why it has not gone yet, plus "Retry" when the context failed and
 * "Keep as draft" to move the question into the composer instead.
 *
 * Every Text here carries an explicit colour. The app's Text has no default
 * colour, so a bare <Text> draws near-black on the dark chat background — which
 * is how this row shipped (2026-09-24): the status was unreadable and the two
 * actions did not look tappable. Status is muted; the actions are the accent
 * "interactive text" colour so they read as links.
 */

import { StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { accent, text } from '../../constants/designTokens';

interface QueuedAskFooterProps {
    offline: boolean;
    contextError: boolean;
    onRetry: () => void;
    onKeepDraft: () => void;
}

export function QueuedAskFooter({ offline, contextError, onRetry, onKeepDraft }: QueuedAskFooterProps) {
    return (
        <View style={styles.row} testID="queued-ask-footer">
            <Text style={styles.status} testID="queued-ask-status">
                {offline
                    ? 'Your question is queued until you reconnect.'
                    : contextError
                      ? 'Could not load your money details.'
                      : 'Preparing your question with your latest money details…'}
            </Text>
            <View style={styles.actions}>
                {contextError && (
                    <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={8} testID="queued-ask-retry">
                        <Text style={styles.action}>Retry</Text>
                    </Pressable>
                )}
                <Pressable accessibilityRole="button" onPress={onKeepDraft} hitSlop={8} testID="queued-ask-keep-draft">
                    <Text style={styles.action}>Keep as draft</Text>
                </Pressable>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        paddingVertical: 12,
        paddingHorizontal: 24,
        alignItems: 'center',
        gap: 4,
    },
    status: {
        fontSize: 13,
        lineHeight: 18,
        color: text.muted,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },
    actions: {
        flexDirection: 'row',
        gap: 24,
    },
    action: {
        fontSize: 13,
        lineHeight: 18,
        color: accent.light,
        fontFamily: 'Inter_600SemiBold',
        paddingVertical: 4,
    },
});
