/**
 * components/friends/FriendAvatar.tsx
 *
 * The rounded-square avatar tile used across the Friends surface: photo when
 * the profile has one, otherwise a deterministic colour tile with the initial.
 *
 * Replaces the three near-identical inline Avatars that previously lived in
 * app/(tabs)/friends.tsx, components/FriendPicker.tsx and
 * app/add-friend/[username].tsx — those were circles at a single size; the
 * redesign uses a squircle whose radius scales with the tile.
 */

import { memo } from 'react';
import { isWhiteTheme } from '../../lib/theme/applyTheme';
import { Image, StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import { avatarColor, avatarInitial } from '../../lib/avatarColor';
import { F } from './friendsTokens';

export type FriendAvatarSize = 40 | 42 | 44 | 46 | 52;

/** Tile size → corner radius and glyph size, matching the design's ratios. */
const METRICS: Record<FriendAvatarSize, { radius: number; font: number }> = {
    40: { radius: 13, font: 15 },
    42: { radius: 13, font: 16 },
    44: { radius: 14, font: 17 },
    46: { radius: 15, font: 18 },
    52: { radius: 17, font: 20 },
};

function FriendAvatarBase({
    username,
    avatarUrl,
    size = 46,
}: {
    /** Seed for the fallback colour + initial. Pass the @username, not the display name. */
    username: string;
    avatarUrl?: string | null;
    size?: FriendAvatarSize;
}) {
    const { radius, font } = METRICS[size];
    const box = { width: size, height: size, borderRadius: radius };

    if (avatarUrl) {
        return (
            <Image
                source={{ uri: avatarUrl }}
                style={[styles.tile, box]}
                accessibilityIgnoresInvertColors
            />
        );
    }

    return (
        <View style={[styles.tile, box, { backgroundColor: isWhiteTheme() ? `${avatarColor(username)}29` : avatarColor(username) }]}>
            {/* Initials are derived from user data, not authored copy — opt out
                of the source-string translation layer. */}
            <Text style={[styles.initial, { fontSize: font }, isWhiteTheme() && { color: avatarColor(username) }]} translate={false}>
                {avatarInitial(username)}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    tile: {
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        // Photos are cropped to fill the squircle rather than letterboxed.
        overflow: 'hidden',
    },
    initial: {
        color: F.onAccent,
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
        // Kill the default line-height so the glyph optically centres in the tile.
        includeFontPadding: false,
        textAlignVertical: 'center',
    },
});

export const FriendAvatar = memo(FriendAvatarBase);
