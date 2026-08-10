/**
 * components/chat/MessageAvatar.tsx
 *
 * The 28pt gutter to the left of an incoming message. Only the row that starts a
 * sender's run draws anything — every following row in that run renders the same
 * width empty, so the bubbles stay on one left edge without a column of repeated
 * faces.
 *
 * `marginTop` matches the comp: the avatar hangs level with the top of the first
 * bubble, clearing the name/time line above it.
 */
import { Image, StyleSheet, View } from 'react-native';
import { Sparkles } from 'lucide-react-native';
import { Text } from '../Text';
import { C } from './chatTokens';
import { avatarColor, avatarInitial } from '../../lib/avatarColor';

export type AvatarPersona = 'atlas' | 'solon' | 'simulator';

const PERSONA_TINT: Record<AvatarPersona, { fg: string; bg: string }> = {
    // Opaque equivalents of the comp's 14%-alpha tints over the chat background —
    // rgba fills read washed-out and inconsistent over dark surfaces on iOS.
    atlas: { fg: C.aiAccent, bg: '#1F2A40' },
    solon: { fg: C.solonAccent, bg: '#2B2C21' },
    simulator: { fg: C.simAccent, bg: '#16323F' },
};

export function MessageAvatar({
    show,
    persona,
    seed,
    label,
    uri,
}: {
    /** false → an invisible spacer of the same width (a run continuation). */
    show: boolean;
    /** Set for an AI sender; renders the persona glyph instead of a face. */
    persona?: AvatarPersona | null;
    /** Stable seed for the colour (user id), so a member keeps one hue. */
    seed?: string;
    /** Display name — supplies the initial. */
    label?: string;
    uri?: string | null;
}) {
    if (!show) return <View style={styles.slot} />;

    if (persona) {
        const tint = PERSONA_TINT[persona];
        return (
            <View style={[styles.slot, styles.personaSlot]}>
                <View style={[styles.personaCircle, { backgroundColor: tint.bg }]}>
                    <Sparkles size={11} color={tint.fg} />
                </View>
            </View>
        );
    }

    return (
        <View style={styles.slot}>
            {uri ? (
                <Image
                    source={{ uri }}
                    style={styles.image}
                    accessibilityIgnoresInvertColors
                />
            ) : (
                <View style={[styles.fallback, { backgroundColor: avatarColor(seed || label || '?') }]}>
                    <Text style={styles.initial}>{avatarInitial(label || '?')}</Text>
                </View>
            )}
        </View>
    );
}

/** Width of the gutter, exported so the message column can budget for it. */
export const AVATAR_SLOT = 28;

const styles = StyleSheet.create({
    slot: {
        width: AVATAR_SLOT,
        height: AVATAR_SLOT,
        borderRadius: AVATAR_SLOT / 2,
        marginTop: 18,
        overflow: 'hidden',
    },
    image: { width: '100%', height: '100%' },
    fallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    initial: { color: '#fff', fontSize: 11, fontWeight: '700' },

    personaSlot: { alignItems: 'center', justifyContent: 'flex-start', overflow: 'visible' },
    personaCircle: {
        width: 20,
        height: 20,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
