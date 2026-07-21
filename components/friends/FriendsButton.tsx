/**
 * components/friends/FriendsButton.tsx
 *
 * The four button treatments the Friends redesign uses: emerald fill (primary
 * actions), hairline outline (Decline / Cancel / Retry), neutral fill (Try
 * again), and red fill (confirmed destructive).
 *
 * Two constraints shape this component:
 *  - On iOS Fabric (RN 0.81) a Pressable's own backgroundColor does not paint,
 *    so every fill lives on an inner View. This is the same workaround the
 *    previous Friends screen carried inline.
 *  - The design's press feedback is a springy scale-down. Pressable's `pressed`
 *    flag drives a transform rather than an opacity change so the emerald keeps
 *    its saturation while held.
 */

import { memo } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { F, PRESS_SCALE, RADIUS } from './friendsTokens';

export type FriendsButtonVariant = 'primary' | 'outline' | 'neutral' | 'danger';

const FILL: Record<FriendsButtonVariant, string> = {
    primary: F.accent,
    outline: 'transparent',
    neutral: F.surfaceToast,
    danger: F.dangerFill,
};

const LABEL: Record<FriendsButtonVariant, string> = {
    primary: F.onAccent,
    outline: F.textPrimary,
    neutral: F.textPrimary,
    danger: '#FFFFFF',
};

/** Icon tint matches the label, so callers can read it back for their glyph. */
export function friendsButtonIconColor(variant: FriendsButtonVariant): string {
    return LABEL[variant];
}

function FriendsButtonBase({
    label,
    onPress,
    variant = 'primary',
    height = 46,
    icon,
    busy = false,
    disabled = false,
    fullWidth = false,
    accessibilityLabel,
    style,
    testID,
}: {
    label: string;
    onPress: () => void;
    variant?: FriendsButtonVariant;
    /** Design uses 38 (inline add), 42 (accept/decline), 46-50 (CTAs). */
    height?: number;
    /** Rendered before the label. Tint it with friendsButtonIconColor(variant). */
    icon?: React.ReactNode;
    busy?: boolean;
    disabled?: boolean;
    /** Stretch to fill the parent row (accept/decline pairs, dialog buttons). */
    fullWidth?: boolean;
    accessibilityLabel?: string;
    style?: StyleProp<ViewStyle>;
    testID?: string;
}) {
    const isOff = disabled || busy;

    return (
        <Pressable
            onPress={onPress}
            disabled={isOff}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel ?? label}
            accessibilityState={{ disabled: isOff, busy }}
            testID={testID}
            style={({ pressed }) => [
                fullWidth ? styles.flex : styles.shrink,
                pressed && !isOff && { transform: [{ scale: PRESS_SCALE.button }] },
                style,
            ]}
        >
            <View
                style={[
                    styles.body,
                    {
                        height,
                        borderRadius: height >= 48 ? RADIUS.buttonLg : RADIUS.button,
                        backgroundColor: FILL[variant],
                    },
                    variant === 'outline' && styles.outline,
                    isOff && styles.off,
                ]}
            >
                {busy ? (
                    <ActivityIndicator size="small" color={LABEL[variant]} />
                ) : (
                    <>
                        {icon}
                        <Text
                            style={[
                                styles.label,
                                { color: LABEL[variant] },
                                // Outline + neutral read as secondary, so they sit a
                                // weight below the filled variants.
                                (variant === 'outline' || variant === 'neutral') && styles.labelSecondary,
                            ]}
                            numberOfLines={1}
                        >
                            {label}
                        </Text>
                    </>
                )}
            </View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    flex: { flex: 1 },
    shrink: { flexShrink: 0 },
    body: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        paddingHorizontal: 18,
    },
    outline: {
        borderWidth: 1.5,
        borderColor: F.borderStrong,
    },
    off: { opacity: 0.55 },
    label: {
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
        fontSize: 14.5,
        letterSpacing: 0.1,
    },
    labelSecondary: {
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
});

export const FriendsButton = memo(FriendsButtonBase);
