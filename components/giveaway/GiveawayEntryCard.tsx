// components/giveaway/GiveawayEntryCard.tsx
//
// The contents of the back-to-school giveaway pop-up (docs/GIVEAWAY_BTS_2026.md).
// The dashboard renders this INSIDE <ScreenOverlay animationType="fade"> — this
// file owns the scrim + card, never a native Modal (dashboard freeze class).
//
// The only write it performs is `enterGiveaway`, which is idempotent server-side:
// the +2 entry points are awarded once, a second call only changes the colour.

import * as Haptics from 'expo-haptics';
import { Check } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, {
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withSpring,
} from 'react-native-reanimated';
import { accent, border, danger, radius, surface, text, type } from '../../constants/designTokens';
import { Analytics } from '../../lib/analytics';
import {
    enterGiveaway,
    GIVEAWAY_COLOUR_META,
    GIVEAWAY_COLOURS,
    type GiveawayColour,
    type GiveawayStatus,
} from '../../lib/giveaway';
import { translateUiString } from '../../lib/i18n/translationStore';
import { SPRING } from '../../lib/motion';
import { Pressable } from '../Pressable';
import { Text } from '../Text';

const t = translateUiString;

/** How long the "you're in" beat holds before the card hands back. */
const SUCCESS_MS = 900;

/** Colour names as plain literals so the i18n scanner can see them — a
 *  `t(meta.label)` call would never be picked up (source-keyed translations). */
function colourLabel(colour: GiveawayColour): string {
    switch (colour) {
        case 'silver': return t('Silver');
        case 'blush': return t('Blush');
        case 'indigo': return t('Indigo');
        case 'citrus': return t('Citrus');
        default: return colour;
    }
}

/** The server rejects with a bare code; the card never shows one raw. Anything
 *  we don't recognise falls through unchanged (it is already prose). */
function friendlyEnterError(message: string, minAge: number): string {
    if (message === 'underage') return t('The giveaway is open to ages {n}+.').replace('{n}', String(minAge));
    if (message === 'closed') return t('Entries have closed.');
    return message;
}

export interface GiveawayEntryCardProps {
    visible: boolean;
    status: GiveawayStatus | null;
    onEntered: (status: GiveawayStatus) => void;
    onDismiss: () => void;
}

/** A MacBook lid: rounded block, a thinner darker base bar under it. Both have
 *  explicit heights — a thin flex bar can fail to lay out on iOS Fabric. */
function Lid({ colour, selected }: { colour: GiveawayColour; selected: boolean }) {
    const meta = GIVEAWAY_COLOUR_META[colour];
    return (
        <View style={styles.lidWrap}>
            <View style={[styles.lid, { backgroundColor: meta.hex, borderColor: meta.rim }]}>
                {/* Highlight carries its own radii: overflow:hidden does not clip
                    absolutely-positioned children on iOS Fabric. */}
                <View style={styles.lidHighlight} pointerEvents="none" />
                {selected ? (
                    <View style={[styles.lidCheck, { backgroundColor: meta.rim }]}>
                        <Check size={14} color={meta.ink} strokeWidth={3} />
                    </View>
                ) : null}
            </View>
            <View style={[styles.lidBase, { backgroundColor: meta.rim }]} />
        </View>
    );
}

export function GiveawayEntryCard({ visible, status, onEntered, onDismiss }: GiveawayEntryCardProps) {
    const [picked, setPicked] = useState<GiveawayColour | null>(status?.colour ?? null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [entered, setEntered] = useState(false);
    const reduceMotion = useReducedMotion();
    const pop = useSharedValue(0);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

    // Reset when the overlay closes, so a re-open never starts on a stale error
    // or a spent success beat.
    useEffect(() => {
        if (visible) return;
        setBusy(false);
        setError(null);
        setEntered(false);
        pop.value = 0;
    }, [visible, pop]);

    const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));

    const handlePick = useCallback((colour: GiveawayColour) => {
        Haptics.selectionAsync().catch(() => {});
        setError(null);
        setPicked(colour);
    }, []);

    const handleEnter = useCallback(async () => {
        if (!picked || busy) return;
        setBusy(true);
        setError(null);
        try {
            const next = await enterGiveaway(picked);
            Analytics.giveawayEntered({ colour: picked, first_time: !status?.entered });
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            setEntered(true);
            pop.value = reduceMotion ? 1 : withSpring(1, SPRING.bouncy);
            timerRef.current = setTimeout(() => onEntered(next), SUCCESS_MS);
        } catch (e) {
            setError(
                e instanceof Error && e.message
                    ? friendlyEnterError(e.message, status?.min_age ?? 16)
                    : t('Something went wrong'),
            );
        } finally {
            setBusy(false);
        }
    }, [picked, busy, status?.entered, status?.min_age, reduceMotion, pop, onEntered]);

    // Never index GIVEAWAY_COLOUR_META with an unguarded server value: a colour
    // the client doesn't know about would crash the grid.
    const offered = (status?.colours ?? GIVEAWAY_COLOURS).filter((c) => c in GIVEAWAY_COLOUR_META);
    const colours = offered.length ? offered : GIVEAWAY_COLOURS;
    // No fabricated figure: if the server didn't say, the line just omits it.
    const points = status?.entry_points ?? null;
    const ageEligible = status?.age_eligible !== false;

    if (entered) {
        return (
            <View style={styles.root}>
                <View style={styles.scrim} pointerEvents="none" />
                <View style={styles.card}>
                    <Animated.View style={[styles.successRing, popStyle]}>
                        <Check size={30} color={accent.onAccent} strokeWidth={3} />
                    </Animated.View>
                    <Text style={styles.successText} testID="giveaway-success">
                        {points != null
                            ? t("You're in — {n} points").replace('{n}', String(points))
                            : t("You're in")}
                    </Text>
                </View>
            </View>
        );
    }

    return (
        <View style={styles.root}>
            <Pressable
                style={styles.scrim}
                onPress={onDismiss}
                accessibilityLabel={t('Close')}
                testID="giveaway-scrim"
            />
            <View style={styles.card}>
                <Text style={styles.eyebrow}>{t('Back to school')}</Text>
                <Text style={styles.headline}>{t("You're in the MacBook Neo giveaway")}</Text>

                {/* The age rule is the one exclusion ever surfaced (docs/GIVEAWAY_BTS_2026.md):
                    a calm line instead of a picker they cannot use. */}
                {!ageEligible ? (
                    <Text style={styles.body} testID="giveaway-age-gate">
                        {t('The giveaway is open to ages {n}+.').replace('{n}', String(status?.min_age ?? 16))}
                    </Text>
                ) : (
                    <>
                        <Text style={styles.body}>
                            {t("Pick the colour you'd want. Every day you log a spend is a ticket.")}
                        </Text>

                        <View style={styles.grid}>
                            {colours.map((colour) => {
                                const selected = picked === colour;
                                return (
                                    <Pressable
                                        key={colour}
                                        style={[styles.swatch, selected && styles.swatchSelected]}
                                        onPress={() => handlePick(colour)}
                                        disabled={busy}
                                        accessibilityRole="radio"
                                        accessibilityState={{ selected }}
                                        accessibilityLabel={colourLabel(colour)}
                                        testID={`giveaway-swatch-${colour}`}
                                    >
                                        <Lid colour={colour} selected={selected} />
                                        <Text style={[styles.swatchLabel, selected && styles.swatchLabelOn]}>
                                            {colourLabel(colour)}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>

                        <Text style={styles.consent}>{t('16+. By entering you accept the giveaway terms.')}</Text>

                        <Pressable
                            style={[styles.primary, (!picked || busy) && styles.primaryOff]}
                            onPress={handleEnter}
                            disabled={!picked || busy}
                            accessibilityRole="button"
                            testID="giveaway-enter"
                        >
                            {busy ? (
                                <ActivityIndicator color={accent.onAccent} />
                            ) : (
                                <Text style={styles.primaryLabel}>
                                    {picked
                                        ? t('Enter with {colour}').replace('{colour}', colourLabel(picked))
                                        : t('Choose a colour')}
                                </Text>
                            )}
                        </Pressable>

                        {error ? (
                            <Text style={styles.error} testID="giveaway-error">{error}</Text>
                        ) : null}
                    </>
                )}

                <Pressable
                    style={styles.secondary}
                    onPress={onDismiss}
                    accessibilityRole="button"
                    testID="giveaway-later"
                >
                    <Text style={styles.secondaryLabel}>{t('Maybe later')}</Text>
                </Pressable>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 24,
    },
    scrim: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(3,7,15,0.72)',
    },
    card: {
        width: '100%',
        maxWidth: 380,
        backgroundColor: surface.card,
        borderRadius: radius.panel,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: border.hairline,
        paddingHorizontal: 24,
        paddingVertical: 26,
    },
    eyebrow: {
        ...type.meta,
        color: text.muted,
        letterSpacing: 1.1,
        textTransform: 'uppercase',
        marginBottom: 8,
    },
    headline: {
        ...type.display,
        fontSize: 24,
        lineHeight: 30,
        color: text.bright,
    },
    body: {
        ...type.body,
        color: text.secondary,
        marginTop: 10,
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        marginTop: 22,
    },
    swatch: {
        width: '48%',
        alignItems: 'center',
        paddingVertical: 12,
        marginBottom: 10,
        borderRadius: radius.control,
        borderWidth: 2,
        borderColor: 'transparent',
        backgroundColor: surface.subtle,
    },
    swatchSelected: {
        borderColor: accent.base,
        backgroundColor: accent.wash,
    },
    swatchLabel: {
        ...type.label,
        color: text.secondary,
        marginTop: 10,
    },
    swatchLabelOn: {
        color: text.primary,
    },
    lidWrap: {
        alignItems: 'center',
    },
    lid: {
        width: 92,
        height: 54,
        borderRadius: 10,
        borderWidth: StyleSheet.hairlineWidth,
        alignItems: 'center',
        justifyContent: 'center',
    },
    lidHighlight: {
        position: 'absolute',
        top: 3,
        left: 6,
        right: 6,
        height: 12,
        borderRadius: 8,
        backgroundColor: 'rgba(255,255,255,0.18)',
    },
    lidCheck: {
        width: 24,
        height: 24,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    lidBase: {
        width: 104,
        height: 6,
        borderRadius: 3,
        marginTop: 3,
    },
    consent: {
        ...type.meta,
        color: text.muted,
        marginTop: 6,
        marginBottom: 18,
    },
    primary: {
        height: 52,
        borderRadius: radius.control,
        backgroundColor: accent.base,
        alignItems: 'center',
        justifyContent: 'center',
    },
    primaryOff: {
        backgroundColor: surface.track,
    },
    primaryLabel: {
        ...type.button,
        color: accent.onAccent,
    },
    error: {
        ...type.label,
        color: danger.base,
        marginTop: 10,
        textAlign: 'center',
    },
    secondary: {
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 4,
    },
    secondaryLabel: {
        ...type.label,
        color: text.muted,
    },
    successRing: {
        alignSelf: 'center',
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: accent.base,
        alignItems: 'center',
        justifyContent: 'center',
    },
    successText: {
        ...type.button,
        color: text.bright,
        textAlign: 'center',
        marginTop: 16,
    },
});

export default GiveawayEntryCard;
