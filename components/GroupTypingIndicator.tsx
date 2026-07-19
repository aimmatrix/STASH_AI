// iMessage-style typing indicator for the group goal-chats.
//
// An incoming (left-aligned) chat bubble that pops in and shows three dots
// animating in a smooth, staggered wave — each dot fades up + lifts, offset from
// the next, looping. Runs entirely on the UI thread (Reanimated v4), so it stays
// at 60fps even while the chat list / realtime listener are busy. For a group it
// shows the lead typer's initials avatar plus a caption ("Alex is typing…").
//
// Rendered OUTSIDE the inverted message FlatList (above the composer), so no
// counter-flip is needed.
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { C } from './chat/chatTokens';
import Animated, {
    Easing,
    FadeIn,
    FadeOut,
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withRepeat,
    withSequence,
    withTiming,
} from 'react-native-reanimated';

type Typer = { id: string; name: string };

const STAGGER_MS = 150; // offset between each dot's cycle → the "wave"
const FADE_MS = 300; // fade up / fade down duration
const HOLD_MS = 300; // rest at the bottom before the dot fires again
const LIFT_PX = 4; // how far each dot rises at its peak

function initialsFor(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

function Dot({ index }: { index: number }) {
    const t = useSharedValue(0);

    useEffect(() => {
        t.value = withDelay(
            index * STAGGER_MS,
            withRepeat(
                withSequence(
                    withTiming(1, { duration: FADE_MS, easing: Easing.inOut(Easing.quad) }),
                    withTiming(0, { duration: FADE_MS, easing: Easing.inOut(Easing.quad) }),
                    withTiming(0, { duration: HOLD_MS }),
                ),
                -1,
                false,
            ),
        );
        // `t` is a stable shared value for this mount instance.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [index]);

    const style = useAnimatedStyle(() => ({
        opacity: 0.35 + t.value * 0.65,
        transform: [{ translateY: -LIFT_PX * t.value }],
    }));

    return <Animated.View style={[styles.dot, style]} />;
}

export function GroupTypingIndicator({
    typers,
    label,
}: {
    typers: Typer[];
    /** Caption beside the bubble, e.g. "Alex is typing…" / "Atlas is thinking…". */
    label?: string | null;
}) {
    const lead = typers && typers.length > 0 ? typers[0] : null;

    return (
        <Animated.View
            entering={FadeIn.duration(180)}
            exiting={FadeOut.duration(150)}
            style={styles.row}
            testID="typing-indicator"
        >
            {lead ? (
                <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{initialsFor(lead.name)}</Text>
                </View>
            ) : null}
            <View style={styles.bubble}>
                <Dot index={0} />
                <Dot index={1} />
                <Dot index={2} />
            </View>
            {label ? (
                <Text style={styles.caption} numberOfLines={1}>
                    {label}
                </Text>
            ) : null}
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 6,
        gap: 8,
    },
    avatar: {
        width: 24,
        height: 24,
        borderRadius: 12,
        // E5 — hand-rolled near-miss greys replaced with the closest existing
        // chatTokens palette entries (no new tokens added).
        backgroundColor: C.surfaceBright,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: {
        color: C.onSurface,
        fontSize: 10,
        fontWeight: '700',
    },
    bubble: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: C.surfaceHighest,
        borderRadius: 16,
        borderBottomLeftRadius: 5, // subtle iMessage-style tail on the incoming side
        paddingHorizontal: 13,
        paddingVertical: 11,
    },
    dot: {
        width: 7,
        height: 7,
        borderRadius: 3.5,
        backgroundColor: C.muted,
    },
    caption: {
        color: C.muted,
        fontSize: 12,
        flexShrink: 1,
    },
});
