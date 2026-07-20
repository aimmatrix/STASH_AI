/**
 * components/friends/FriendsEmptyState.tsx
 *
 * One component covering the four full-bleed states the design documents:
 * "no friends yet" (accent), "no search matches" (neutral), "search failed"
 * (danger) and "you're offline" (neutral). They differ only in icon tone, tile
 * size and which button treatment the CTA uses.
 */

import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import { F } from './friendsTokens';
import { FriendsButton, type FriendsButtonVariant } from './FriendsButton';

export type EmptyStateTone = 'accent' | 'neutral' | 'danger';

const TILE_BG: Record<EmptyStateTone, string> = {
    accent: 'rgba(16,185,129,0.10)',
    neutral: F.surface,
    danger: 'rgba(248,113,113,0.10)',
};

/** Exposed so callers can tint the lucide glyph they pass in. */
export const EMPTY_STATE_ICON_COLOR: Record<EmptyStateTone, string> = {
    accent: F.accent,
    neutral: F.textQuaternary,
    danger: F.danger,
};

function FriendsEmptyStateBase({
    icon,
    tone = 'neutral',
    tileSize = 72,
    title,
    body,
    action,
    testID,
}: {
    /** A lucide glyph, tinted with EMPTY_STATE_ICON_COLOR[tone]. */
    icon: React.ReactNode;
    tone?: EmptyStateTone;
    /** 60 for inline search failures, 64 for no-match, 72 for full-screen states. */
    tileSize?: 60 | 64 | 72;
    title: string;
    body: string;
    action?: {
        label: string;
        onPress: () => void;
        variant?: FriendsButtonVariant;
        height?: number;
        icon?: React.ReactNode;
        accessibilityLabel?: string;
        testID?: string;
    };
    testID?: string;
}) {
    return (
        <View style={styles.wrap} testID={testID}>
            <View
                style={[
                    styles.tile,
                    {
                        width: tileSize,
                        height: tileSize,
                        // Radius tracks the tile so the squircle keeps its ratio.
                        borderRadius: Math.round(tileSize * 0.3),
                        backgroundColor: TILE_BG[tone],
                    },
                ]}
            >
                {icon}
            </View>

            {/* The title carries an interpolated query in the no-match case, so it
                is translated by the caller before it arrives here. */}
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.body}>{body}</Text>

            {action ? (
                <FriendsButton
                    label={action.label}
                    onPress={action.onPress}
                    variant={action.variant ?? 'primary'}
                    height={action.height ?? 48}
                    icon={action.icon}
                    accessibilityLabel={action.accessibilityLabel}
                    testID={action.testID}
                    style={styles.action}
                />
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        alignItems: 'center',
        paddingVertical: 28,
        paddingHorizontal: 20,
        gap: 9,
    },
    tile: {
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 4,
    },
    title: {
        color: F.textPrimary,
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
        fontSize: 18,
        textAlign: 'center',
    },
    body: {
        color: F.textSecondary,
        fontFamily: 'Inter_400Regular',
        fontSize: 14,
        lineHeight: 21,
        textAlign: 'center',
        maxWidth: 260,
    },
    action: { marginTop: 8 },
});

export const FriendsEmptyState = memo(FriendsEmptyStateBase);
