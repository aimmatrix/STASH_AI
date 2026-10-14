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
import { translateUiString } from '../../lib/i18n/translationStore';
import type { AutoAskStatus } from '../../lib/atlasAutoAsk';

interface QueuedAskFooterProps {
    /** From statusFor(): which waiting state the queued ask is in. */
    status: AutoAskStatus;
    /** The money-details fetch itself failed (vs. merely being slow). */
    contextError: boolean;
    onRetry: () => void;
    onKeepDraft: () => void;
}

/** Existing English sources (already translated); never template literals. */
export function queuedAskStatusText(status: AutoAskStatus, contextError: boolean): string {
    switch (status) {
        case 'offline':
            return 'Your question is queued until you reconnect.';
        case 'context_error':
            return contextError
                ? 'Could not load your money details.'
                : 'Still loading your money details. Try again in a moment.';
        case 'stuck':
            return 'Still loading your money details. Try again in a moment.';
        default:
            return 'Preparing your question with your latest money details…';
    }
}

export function QueuedAskFooter({ status, contextError, onRetry, onKeepDraft }: QueuedAskFooterProps) {
    // 'sending' / 'idle' have no footer: the question is going out.
    if (status === 'sending' || status === 'idle') return null;
    const canRetry = status === 'context_error' || status === 'stuck';
    return (
        <View style={styles.row} testID="queued-ask-footer">
            <Text
                style={styles.status}
                testID="queued-ask-status"
                accessibilityRole="text"
                accessibilityLiveRegion="polite"
            >
                {queuedAskStatusText(status, contextError)}
            </Text>
            <View style={styles.actions}>
                {canRetry && (
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Retry')}
                        onPress={onRetry}
                        hitSlop={8}
                        testID="queued-ask-retry"
                    >
                        <Text style={styles.action}>Retry</Text>
                    </Pressable>
                )}
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Keep as draft')}
                    onPress={onKeepDraft}
                    hitSlop={8}
                    testID="queued-ask-keep-draft"
                >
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
