/**
 * components/chat/ReplyFeedback.tsx
 *
 * A two-tap row under an AI reply: was this useful, yes or no.
 *
 * Deliberately tiny and quiet. It sits below the bubble at low contrast so it
 * reads as an affordance rather than a question the user owes an answer to —
 * a prominent "Rate this reply" on every message would make the chat feel like
 * a survey. Once tapped the row collapses to a one-line thank-you: there is
 * nothing more to say, and leaving both thumbs live invites second-guessing.
 *
 * The write is fire-and-forget (lib/aiFeedback.ts swallows failures). The UI
 * commits optimistically and only reverts if the write is refused, because a
 * lost rating matters far less than a thumb that doesn't respond to a tap.
 */

import { memo, useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ThumbsDown, ThumbsUp } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { C } from './chatTokens';
import { translateUiString } from '../../lib/i18n/translationStore';
import { submitAiFeedback, type AiFeedbackRating, type AiFeedbackSurface } from '../../lib/aiFeedback';

interface ReplyFeedbackProps {
    /** Which AI surface the rated reply came from. */
    surface: AiFeedbackSurface;
    /** chat_history row id when the reply was persisted, else the local message id. */
    replyRef: string;
    /** The reply text — first 500 chars are stored so a rating is reviewable. */
    replyExcerpt?: string | null;
}

function ReplyFeedbackImpl({ surface, replyRef, replyExcerpt }: ReplyFeedbackProps) {
    const [rating, setRating] = useState<AiFeedbackRating | null>(null);

    const rate = useCallback(
        (value: AiFeedbackRating) => {
            if (rating !== null) return;
            setRating(value);
            void Haptics.selectionAsync().catch(() => {});
            void submitAiFeedback({ surface, replyRef, rating: value, replyExcerpt }).then((ok) => {
                if (!ok) setRating(null);
            });
        },
        [rating, surface, replyRef, replyExcerpt],
    );

    if (rating !== null) {
        return (
            <View style={styles.row}>
                <Text style={styles.thanks}>{translateUiString('Thanks — noted.')}</Text>
            </View>
        );
    }

    return (
        <View style={styles.row}>
            <Pressable
                onPress={() => rate(1)}
                hitSlop={8}
                style={styles.button}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('This reply was helpful')}
            >
                <ThumbsUp size={13} color={C.mutedDim} />
            </Pressable>
            <Pressable
                onPress={() => rate(-1)}
                hitSlop={8}
                style={styles.button}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('This reply was not helpful')}
            >
                <ThumbsDown size={13} color={C.mutedDim} />
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginTop: 2,
        marginLeft: 4,
    },
    button: {
        paddingVertical: 4,
        paddingHorizontal: 6,
    },
    thanks: {
        color: C.mutedDim,
        fontSize: 11,
        paddingVertical: 4,
        paddingHorizontal: 2,
    },
});

export const ReplyFeedback = memo(ReplyFeedbackImpl);
export default ReplyFeedback;
