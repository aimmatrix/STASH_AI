// components/giveaway/GiveawayEntryCard.tsx
//
// The contents of the back-to-school giveaway pop-up (docs/GIVEAWAY_BTS_2026.md).
// The dashboard renders this INSIDE <ScreenOverlay animationType="fade"> — this
// file owns the scrim + card, never a native Modal (dashboard freeze class).
//
// The only write it performs is `enterGiveaway`, which is idempotent server-side:
// the +2 entry points are awarded once, a second call only changes the colour.
//
// Visual: neo-design/EntryCard.dc.html — card with a top glow in the selected
// colour, an eyebrow + round close button header, the shared ColourPicker grid,
// and the emerald primary action.

import * as Haptics from 'expo-haptics';
import { Check } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withSpring,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { accent, danger, surface, text, type } from '../../constants/designTokens';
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
import { ColourPicker, colourLabel } from './ColourPicker';
import { Glow } from './Glow';
import { LID_GLOW } from './LidPhoto';
import { giveawayScheduleLine } from './scheduleLine';
import { Pressable } from '../Pressable';
import { Text } from '../Text';

const t = translateUiString;

/** How long the "you're in" beat holds before the card hands back. */
const SUCCESS_MS = 900;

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
    /** Opens the giveaway terms (app/giveaway/terms.tsx); the link is omitted when absent. */
    onTerms?: () => void;
}

export function GiveawayEntryCard({ visible, status, onEntered, onDismiss, onTerms }: GiveawayEntryCardProps) {
    const [picked, setPicked] = useState<GiveawayColour | null>(status?.colour ?? null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [entered, setEntered] = useState(false);
    const [cardSize, setCardSize] = useState({ width: 0, height: 0 });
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

    const handleCardLayout = useCallback((e: LayoutChangeEvent) => {
        const { width, height } = e.nativeEvent.layout;
        setCardSize({ width, height });
    }, []);

    // Never index GIVEAWAY_COLOUR_META with an unguarded server value: a colour
    // the client doesn't know about would crash the grid.
    const offered = (status?.colours ?? GIVEAWAY_COLOURS).filter((c) => c in GIVEAWAY_COLOUR_META);
    const colours = offered.length ? offered : GIVEAWAY_COLOURS;
    // No fabricated figure: if the server didn't say, the line just omits it.
    const points = status?.entry_points ?? null;
    const ageEligible = status?.age_eligible !== false;
    const glowColor = picked ? LID_GLOW[picked] : LID_GLOW.blush;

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
                testID="giveaway-scrim"
            />
            <View style={styles.card} onLayout={handleCardLayout}>
                {cardSize.width > 0 ? (
                    <Glow
                        color={glowColor}
                        width={cardSize.width}
                        height={cardSize.height}
                        cx={0.5}
                        cy={0.05}
                        r={160}
                        blur={60}
                    />
                ) : null}
                <View style={styles.content}>
                    <View style={styles.headerRow}>
                        <Text style={styles.eyebrow}>{t('Back to school')}</Text>
                        <Pressable
                            style={styles.close}
                            onPress={onDismiss}
                            hitSlop={10}
                            accessibilityRole="button"
                            accessibilityLabel={t('Close')}
                            testID="giveaway-close"
                        >
                            <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
                                <Path d="M6 6l12 12M18 6L6 18" stroke="#8493a8" strokeWidth={2.4} strokeLinecap="round" />
                            </Svg>
                        </Pressable>
                    </View>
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
                            {status ? (
                                <Text style={styles.deadline}>{giveawayScheduleLine(status)}</Text>
                            ) : null}

                            <View style={styles.grid}>
                                <ColourPicker
                                    colours={colours}
                                    selected={picked}
                                    onSelect={handlePick}
                                    photoHeight={92}
                                    compact
                                    disabled={busy}
                                />
                            </View>

                            <Text style={styles.consent}>{t('{n}+. By entering you accept the giveaway terms.').replace('{n}', String(status?.min_age ?? 16))}</Text>
                            {onTerms ? (
                                <Pressable onPress={onTerms} hitSlop={8} accessibilityRole="link" testID="giveaway-terms-link">
                                    <Text style={styles.termsLink}>{t('Giveaway terms')}</Text>
                                </Pressable>
                            ) : null}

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
        borderRadius: 22,
        borderWidth: 1,
        borderColor: 'rgba(148,163,184,0.12)',
        paddingTop: 20,
        paddingHorizontal: 18,
        paddingBottom: 16,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 24 },
        shadowOpacity: 0.55,
        shadowRadius: 40,
        elevation: 20,
    },
    content: {
        position: 'relative',
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    eyebrow: {
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 1.6,
        color: text.weekday,
        textTransform: 'uppercase',
    },
    close: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: 'rgba(148,163,184,0.07)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    headline: {
        fontSize: 22,
        lineHeight: 27,
        fontWeight: '700',
        letterSpacing: -0.4,
        color: text.bright,
        marginTop: 10,
    },
    body: {
        fontSize: 13.5,
        lineHeight: 19,
        color: text.secondary,
        marginTop: 6,
    },
    deadline: {
        fontSize: 12,
        lineHeight: 17,
        fontWeight: '600',
        color: accent.light,
        marginTop: 7,
    },
    grid: {
        marginTop: 16,
    },
    consent: {
        fontSize: 11,
        lineHeight: 16,
        color: text.muted,
        textAlign: 'center',
        marginTop: 14,
    },
    termsLink: {
        fontSize: 11,
        lineHeight: 16,
        color: accent.light,
        textAlign: 'center',
        marginTop: 4,
        textDecorationLine: 'underline',
    },
    primary: {
        height: 52,
        borderRadius: 14,
        backgroundColor: accent.base,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 10,
        shadowColor: accent.base,
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.55,
        shadowRadius: 28,
        elevation: 8,
    },
    primaryOff: {
        backgroundColor: surface.track,
        shadowOpacity: 0,
        elevation: 0,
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
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 4,
    },
    secondaryLabel: {
        fontSize: 13,
        fontWeight: '600',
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
