// Shared Copy / Share / Delete buttons — one pill geometry and one motion
// language for those three actions everywhere in the app.
//
// Ported from a web (framer-motion + Tailwind) reference. Three things had to
// change on the way across:
//
//   * There is no hover on a phone. The reference morphs its icon on hover;
//     here the morph is driven by the action itself — Copy → Check once the
//     string is actually on the clipboard, Link → Send while the share sheet is
//     open. On touch that reads as confirmation rather than decoration, which
//     is the more useful signal anyway. Delete keeps its shake, fired on press
//     as a "this one is destructive" beat before the confirm dialog lands.
//
//   * `bg-white/[0.04]` / `border-white/5` over near-black become
//     `surface.subtle` / `border.hairline` from constants/designTokens — the
//     same barely-there glass, but on the app's navy ramp instead of a neutral
//     gray one. Red text goes to `danger.base`, the confirmed state to
//     `accent.light`, so the three buttons sit inside the app's palette.
//
//   * The reference is 36pt tall, which is under the 44pt touch minimum. The
//     visual height is kept and the difference made up with hitSlop.
//
// The painted styles live on an inner Animated.View rather than on Pressable's
// `style` callback — see components/Pressable.tsx for the RN 0.81 Fabric
// regression that makes function styles render transparent on first paint.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
    interpolateColor,
    type SharedValue,
    useAnimatedStyle,
    useSharedValue,
    withSequence,
    withSpring,
    withTiming,
} from 'react-native-reanimated';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Check, Copy, Link, Send, Trash2 } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { accent, border, danger, surface, text } from '../../constants/designTokens';
import { translateUiString } from '../../lib/i18n/translationStore';
import { MAX_FONT_SCALE } from '../fontScaleCap';

/** Matches the reference's `{ type: 'spring', stiffness: 600, damping: 25 }`. */
const MORPH_SPRING = { stiffness: 600, damping: 25, mass: 1 } as const;
/** Slightly softer, for the whole-button press scale (`whileTap: 0.96`). */
const PRESS_SPRING = { stiffness: 520, damping: 28, mass: 0.7 } as const;

/** How long the confirmed state (Check / "Copied") stays up before reverting. */
const CONFIRM_HOLD_MS = 1600;

const ICON_SIZE = 16;

type LucideIconType = typeof Copy;

// ---------------------------------------------------------------------------
// Icon that springs between two glyphs
// ---------------------------------------------------------------------------

interface MorphIconProps {
    Rest: LucideIconType;
    Active: LucideIconType;
    /** 0 = rest glyph showing, 1 = active glyph showing. */
    progress: SharedValue<number>;
    restColor: string;
    activeColor: string;
    size?: number;
}

/**
 * The web version swaps glyphs through `<AnimatePresence mode="popLayout">`,
 * where the outgoing icon shrinks to 0.5 as the incoming one grows from 0.5.
 * Both layers are mounted here and cross-scaled off one shared value, which is
 * the same visual result without mount/unmount churn on every tap.
 */
function MorphIcon({ Rest, Active, progress, restColor, activeColor, size = ICON_SIZE }: MorphIconProps) {
    const restStyle = useAnimatedStyle(() => ({
        opacity: 1 - progress.value,
        transform: [{ scale: 1 - 0.5 * progress.value }],
    }));
    const activeStyle = useAnimatedStyle(() => ({
        opacity: progress.value,
        transform: [{ scale: 0.5 + 0.5 * progress.value }],
    }));

    return (
        <View style={[styles.iconSlot, { width: size, height: size }]} pointerEvents="none">
            <Animated.View style={[styles.iconLayer, restStyle]}>
                <Rest size={size} color={restColor} />
            </Animated.View>
            <Animated.View style={[styles.iconLayer, activeStyle]}>
                <Active size={size} color={activeColor} />
            </Animated.View>
        </View>
    );
}

// ---------------------------------------------------------------------------
// Pill shell
// ---------------------------------------------------------------------------

export interface ActionButtonProps {
    onPress?: () => void;
    disabled?: boolean;
    /** Drop the label and render a square icon button — for tight list rows. */
    iconOnly?: boolean;
    /**
     * `bare` drops the pill chrome and leaves just the glyph and its motion.
     * Dense list rows already show a naked icon; wrapping thirty of them in a
     * bordered 36pt pill would read as noise, so those keep the interaction
     * (shake, haptic, press scale) without the container.
     */
    variant?: 'pill' | 'bare';
    /** Glyph size. Defaults to 16 to match the pill. */
    iconSize?: number;
    /** Overrides the default label ("Copy" / "Share" / "Delete"). */
    label?: string;
    /** Spoken label. Defaults to the visible label. */
    accessibilityLabel?: string;
    style?: StyleProp<ViewStyle>;
}

interface PillProps {
    onPress: () => void;
    disabled?: boolean;
    iconOnly?: boolean;
    bare?: boolean;
    accessibilityLabel: string;
    style?: StyleProp<ViewStyle>;
    children: React.ReactNode;
}

function ActionPill({
    onPress,
    disabled,
    iconOnly,
    bare,
    accessibilityLabel,
    style,
    children,
}: PillProps) {
    const press = useSharedValue(0);

    // `bare` keeps the press scale but skips the fill tween — there is no fill
    // to tween, and animating backgroundColor from transparent would flash grey.
    const scaleStyle = useAnimatedStyle(() =>
        bare
            ? { transform: [{ scale: 1 - 0.06 * press.value }] }
            : {
                transform: [{ scale: 1 - 0.04 * press.value }],
                backgroundColor: interpolateColor(
                    press.value,
                    [0, 1],
                    [surface.subtle, 'rgba(148,163,184,0.13)'],
                ),
            });

    return (
        <Pressable
            onPress={onPress}
            onPressIn={() => { press.value = withSpring(1, PRESS_SPRING); }}
            onPressOut={() => { press.value = withSpring(0, PRESS_SPRING); }}
            disabled={disabled}
            hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            accessibilityState={{ disabled: !!disabled }}
            style={style}
        >
            <Animated.View
                style={[
                    bare ? styles.bare : styles.pill,
                    !bare && iconOnly && styles.pillIconOnly,
                    disabled && styles.pillDisabled,
                    scaleStyle,
                ]}
            >
                {children}
            </Animated.View>
        </Pressable>
    );
}

// ---------------------------------------------------------------------------
// Copy
// ---------------------------------------------------------------------------

export interface CopyButtonProps extends ActionButtonProps {
    /** String placed on the clipboard. */
    value: string | null | undefined;
    /** Label shown while the confirmed state is up. Defaults to "Copied". */
    copiedLabel?: string;
    /** Fired after the write succeeds — for analytics or a toast. */
    onCopied?: () => void;
}

/**
 * Copy → Check. The morph is the confirmation: no alert, no toast, the button
 * says what happened and reverts itself. Callers that still want a toast can
 * hang it off `onCopied`.
 */
export function CopyButton({
    value,
    label = 'Copy',
    copiedLabel = 'Copied',
    onCopied,
    onPress,
    disabled,
    iconOnly,
    accessibilityLabel,
    style,
}: CopyButtonProps) {
    const progress = useSharedValue(0);
    const [copied, setCopied] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => () => {
        if (timer.current) clearTimeout(timer.current);
    }, []);

    const handlePress = useCallback(() => {
        if (!value) return;
        void (async () => {
            try {
                await Clipboard.setStringAsync(value);
            } catch {
                // A clipboard write that fails leaves the button in its rest
                // state, which is the honest signal — don't claim "Copied".
                return;
            }
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            setCopied(true);
            progress.value = withSpring(1, MORPH_SPRING);
            onCopied?.();
            onPress?.();

            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => {
                setCopied(false);
                progress.value = withSpring(0, MORPH_SPRING);
            }, CONFIRM_HOLD_MS);
        })();
    }, [value, onCopied, onPress, progress]);

    const visibleLabel = copied ? copiedLabel : label;

    return (
        <ActionPill
            onPress={handlePress}
            disabled={disabled || !value}
            iconOnly={iconOnly}
            accessibilityLabel={accessibilityLabel ?? label}
            style={style}
        >
            <MorphIcon
                Rest={Copy}
                Active={Check}
                progress={progress}
                restColor={text.primary}
                activeColor={accent.light}
            />
            {!iconOnly && (
                <StaticMorphLabel
                    value={visibleLabel}
                    progress={progress}
                    restColor={text.primary}
                    activeColor={accent.light}
                />
            )}
        </ActionPill>
    );
}

// ---------------------------------------------------------------------------
// Share
// ---------------------------------------------------------------------------

export interface ShareButtonProps extends ActionButtonProps {
    /**
     * The share itself. If it returns a promise, the Send state holds until it
     * settles — so the button stays "in flight" for as long as the OS sheet or
     * the card capture is up.
     */
    onPress: () => void | Promise<unknown>;
}

/**
 * Link → Send. Held for the duration of the share so a slow capture (the
 * profile cards render at story resolution before the sheet opens) still reads
 * as "working" rather than as a dead tap.
 */
export function ShareButton({
    onPress,
    label = 'Share',
    disabled,
    iconOnly,
    accessibilityLabel,
    style,
}: ShareButtonProps) {
    const progress = useSharedValue(0);
    // Synchronous latch rather than state: a state flag commits after the frame,
    // so two fast taps would both pass the guard and fire two shares. Nothing
    // here needs a re-render — the icon runs off a shared value.
    const busy = useRef(false);
    const alive = useRef(true);

    useEffect(() => () => { alive.current = false; }, []);

    const handlePress = useCallback(() => {
        if (busy.current) return;
        busy.current = true;
        progress.value = withSpring(1, MORPH_SPRING);
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

        void Promise.resolve(onPress())
            .catch(() => {
                // Dismissing the OS share sheet rejects here too, and is
                // indistinguishable from a genuine failure — stay silent and
                // let the caller surface anything it cares about.
            })
            .finally(() => {
                busy.current = false;
                if (!alive.current) return;
                progress.value = withSpring(0, MORPH_SPRING);
            });
    }, [onPress, progress]);

    return (
        <ActionPill
            onPress={handlePress}
            disabled={disabled}
            iconOnly={iconOnly}
            accessibilityLabel={accessibilityLabel ?? label}
            style={style}
        >
            <MorphIcon
                Rest={Link}
                Active={Send}
                progress={progress}
                restColor={text.primary}
                activeColor={accent.light}
            />
            {!iconOnly && (
                <StaticMorphLabel
                    value={label}
                    progress={progress}
                    restColor={text.primary}
                    activeColor={accent.light}
                />
            )}
        </ActionPill>
    );
}

// ---------------------------------------------------------------------------
// Delete
// ---------------------------------------------------------------------------

/**
 * Trash2 with the reference's shake. The shake fires on press, immediately
 * before whatever confirmation the caller puts up — it is a warning beat, not a
 * completion one, so it deliberately does not wait for the dialog's outcome.
 */
export function DeleteButton({
    onPress,
    label = 'Delete',
    disabled,
    busy,
    iconOnly,
    variant = 'pill',
    iconSize = ICON_SIZE,
    color = danger.base,
    accessibilityLabel,
    style,
}: ActionButtonProps & {
    /** Swap the glyph for a spinner while the delete is in flight. */
    busy?: boolean;
    /**
     * Glyph/label colour. Defaults to danger red. Rows that *remove a draft
     * entry* rather than delete saved data (an unsaved split participant, a
     * journal block) deliberately pass a muted colour — red there would
     * over-state what the tap does.
     */
    color?: string;
}) {
    const bare = variant === 'bare';
    const rotate = useSharedValue(0);
    const lift = useSharedValue(0);

    const iconStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: lift.value }, { rotate: `${rotate.value}deg` }],
    }));

    const handlePress = useCallback(() => {
        // [0,-10,10,-10,0] over 400ms, matching the reference's keyframes.
        rotate.value = withSequence(
            withTiming(-10, { duration: 100 }),
            withTiming(10, { duration: 100 }),
            withTiming(-10, { duration: 100 }),
            withTiming(0, { duration: 100 }),
        );
        lift.value = withSequence(
            withTiming(-2, { duration: 100 }),
            withTiming(0, { duration: 100 }),
            withTiming(-2, { duration: 100 }),
            withTiming(0, { duration: 100 }),
        );
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        onPress?.();
    }, [onPress, rotate, lift]);

    return (
        <ActionPill
            onPress={handlePress}
            disabled={disabled || busy}
            iconOnly={iconOnly || bare}
            bare={bare}
            accessibilityLabel={accessibilityLabel ?? label}
            style={style}
        >
            <View style={[styles.iconSlot, { width: iconSize, height: iconSize }]}>
                {busy ? (
                    <ActivityIndicator size="small" color={color} />
                ) : (
                    <Animated.View style={[styles.iconLayer, iconStyle]}>
                        <Trash2 size={iconSize} color={color} />
                    </Animated.View>
                )}
            </View>
            {!iconOnly && !bare && (
                <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color }]} numberOfLines={1}>
                    {translateUiString(label)}
                </Animated.Text>
            )}
        </ActionPill>
    );
}

// ---------------------------------------------------------------------------

/**
 * Label whose colour animates with the icon while its text is swapped by the
 * caller. Kept separate from `MorphLabel` so the string change is a plain
 * re-render and the colour stays on the UI thread.
 */
function StaticMorphLabel({
    value,
    progress,
    restColor,
    activeColor,
}: {
    value: string;
    progress: SharedValue<number>;
    restColor: string;
    activeColor: string;
}) {
    const colorStyle = useAnimatedStyle(() => ({
        color: interpolateColor(progress.value, [0, 1], [restColor, activeColor]),
    }));
    return (
        <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, colorStyle]} numberOfLines={1}>
            {translateUiString(value)}
        </Animated.Text>
    );
}

const styles = StyleSheet.create({
    pill: {
        height: 36,
        paddingHorizontal: 18,
        // The reference's rounded-[40px] on a 36pt control is just a pill.
        borderRadius: 18,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: border.hairline,
        backgroundColor: surface.subtle,
    },
    pillIconOnly: {
        width: 36,
        paddingHorizontal: 0,
    },
    bare: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    pillDisabled: {
        opacity: 0.45,
    },
    iconSlot: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    iconLayer: {
        ...StyleSheet.absoluteFillObject,
        alignItems: 'center',
        justifyContent: 'center',
    },
    label: {
        marginLeft: 10,
        fontSize: 13,
        fontWeight: '500',
        letterSpacing: -0.1,
    },
});
