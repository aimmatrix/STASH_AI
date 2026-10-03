// components/onboarding/plan/ui/SwipeDeck.tsx
//
// One card you can swipe, and the two round buttons that do the same thing.
//
// Right is yes and left is no, whatever the language: the drag is physical, so
// the buttons keep their physical order too (a mirrored RTL row is flipped
// back). The card follows the finger, tilts a little, and a YES / NO stamp
// fades in as it nears the edge. Past a quarter of the screen width (or a fast
// flick) it flies off and `onAnswer` fires; short of that it springs back.
//
// The ✕ and ✓ buttons are not an extra: they are how this is used with
// VoiceOver, a switch, or a mouse. They run the same commit as a swipe.
//
// Gesture work follows components/SwipeToReply.tsx (react-native-gesture-handler
// + Reanimated; the one GestureHandlerRootView lives in app/_layout.tsx).
// Reduce Motion: no fling, the answer is just recorded and the next card shows.

import * as Haptics from 'expo-haptics';
import { Check, X } from 'lucide-react-native';
import React from 'react';
import { I18nManager, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
    Extrapolation,
    interpolate,
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withSpring,
    withTiming,
} from 'react-native-reanimated';
import { accent, border, surface, type as typeToken } from '../../../../constants/designTokens';
import { SPRING } from '../../../../lib/motion';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { translateUiString } from '../../../../lib/i18n/translationStore';
import { useReducedMotion } from './useReducedMotion';
const NO_TEXT = '#cbd5e1';

/** How far the card must travel, as a share of the screen width, to count as an answer. */
const THRESHOLD_SHARE = 0.25;
/** A flick faster than this (px/s) counts when the card has also moved a little. */
const FLICK_VELOCITY = 900;
const FLICK_MIN_TRAVEL = 40;
const FLING_MS = 200;
const ENTER_MS = 160;
const BUTTON_SIZE = 64;

function haptic() {
    try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    } catch {
        // Haptics unavailable (simulator, some Android): the answer still counts.
    }
}

export interface SwipeDeckProps {
    /** Changes with every card; resets the card's position. */
    cardKey: string;
    /** The card face. */
    children: React.ReactNode;
    onAnswer: (yes: boolean, method?: 'swipe' | 'button') => void;
    /**
     * A YES needs one more answer before the card is done (a due date): the
     * card stays where it is, `onAnswer(true)` is the cue to ask, and the card
     * only goes once the flow records the answer and shows the next card.
     */
    holdOnYes?: boolean;
    /** Rich habit-card presentation; older saved flows keep their layout. */
    polished?: boolean;
    accentColor?: string;
    artwork?: React.ReactNode;
}

export function SwipeDeck({ cardKey, children, onAnswer, holdOnYes = false, polished = false, accentColor = accent.light, artwork }: SwipeDeckProps) {
    const reduceMotion = useReducedMotion();
    const { width } = useWindowDimensions();
    const threshold = width * THRESHOLD_SHARE;
    const translateX = useSharedValue(0);
    const opacity = useSharedValue(1);
    const committed = React.useRef(false);
    const locked = useSharedValue(false);
    const keyRef = React.useRef(cardKey); keyRef.current = cardKey;
    const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
    const answerRef = React.useRef(onAnswer);
    answerRef.current = onAnswer;

    // A new card starts centred, and fades in rather than popping.
    React.useLayoutEffect(() => {
        if (timer.current) clearTimeout(timer.current);
        committed.current = false;
        locked.value = false;
        translateX.value = 0;
        if (reduceMotion) { opacity.value = 1; return; }
        opacity.value = 0;
        opacity.value = withTiming(1, { duration: ENTER_MS });
    }, [cardKey, reduceMotion, translateX, opacity, locked]);

    React.useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

    const commit = React.useCallback((yes: boolean, method: 'swipe' | 'button' = 'button') => {
        if (committed.current) return;
        haptic();
        if (holdOnYes && yes) {
            answerRef.current(yes, method);
            translateX.value = reduceMotion ? 0 : withSpring(0, SPRING.smooth);
            return;
        }
        committed.current = true;
        locked.value = true;
        const answeredKey = cardKey;
        if (reduceMotion) { answerRef.current(yes, method); return; }
        translateX.value = withTiming((yes ? 1 : -1) * width * 1.2, { duration: FLING_MS });
        timer.current = setTimeout(() => {
            if (keyRef.current !== answeredKey) return;
            // Hidden before the next card's content lands, so the old card
            // never flashes back to the middle.
            opacity.value = 0;
            answerRef.current(yes, method);
        }, FLING_MS);
    }, [reduceMotion, holdOnYes, translateX, opacity, width, locked, cardKey]);

    const pan = Gesture.Pan()
        // Horizontal-dominant motion only, so a vertical scroll of the page
        // behind it is never stolen. Both bounds are needed: a card goes either way.
        .activeOffsetX([-10, 10])
        .failOffsetY([-24, 24])
        .onUpdate((e) => {
            if (!locked.value && !reduceMotion) translateX.value = e.translationX;
        })
        .onEnd((e) => {
            if (locked.value) return;
            const far = Math.abs(e.translationX) >= threshold;
            const flick = Math.abs(e.velocityX) >= FLICK_VELOCITY && Math.abs(e.translationX) >= FLICK_MIN_TRAVEL;
            if (far || flick) {
                runOnJS(commit)(far ? e.translationX > 0 : e.velocityX > 0, 'swipe');
            } else {
                translateX.value = reduceMotion ? 0 : withSpring(0, SPRING.smooth);
            }
        });

    const cardStyle = useAnimatedStyle(() => ({
        opacity: opacity.value,
        transform: [
            // Flat layers with opposing parallax avoid iOS SVG compositing
            // artifacts while giving the illustrated deck depth as it moves.
            { skewY: `${polished ? interpolate(translateX.value, [-width, 0, width], [3, 0, -3], Extrapolation.CLAMP) : 0}deg` },
            { translateX: translateX.value },
            { rotate: `${interpolate(translateX.value, [-width, 0, width], [-14, 0, 14], Extrapolation.CLAMP)}deg` },
        ],
    }));
    const artStyle = useAnimatedStyle(() => ({ transform: [
        { translateX: interpolate(translateX.value, [-width, width], [24, -24], Extrapolation.CLAMP) },
        { rotate: `${interpolate(translateX.value, [-width, width], [6, -6], Extrapolation.CLAMP)}deg` },
    ] }));
    const stackStyle = useAnimatedStyle(() => ({ transform: [
        { scale: interpolate(Math.abs(translateX.value), [0, threshold], [0.94, 0.98], Extrapolation.CLAMP) },
        { translateY: interpolate(Math.abs(translateX.value), [0, threshold], [14, 5], Extrapolation.CLAMP) },
    ] }));
    const yesStyle = useAnimatedStyle(() => ({
        opacity: interpolate(translateX.value, [0, threshold], [0, 1], Extrapolation.CLAMP),
    }));
    const noStyle = useAnimatedStyle(() => ({
        opacity: interpolate(translateX.value, [-threshold, 0], [1, 0], Extrapolation.CLAMP),
    }));

    return (
        <View style={styles.wrap}>
            <View style={styles.stage}>
            {polished && <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.deepCard} />}
            <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.backCard, polished && styles.backCardPolished, polished && stackStyle]} />
            <GestureDetector gesture={pan}>
                <Animated.View style={[styles.card, polished && styles.cardPolished, polished && { borderTopColor: accentColor + '80' }, cardStyle]}>
                    {polished && <View pointerEvents="none" style={[styles.cardLip, { backgroundColor: accentColor + '40' }]} />}
                    {artwork && <Animated.View style={artStyle}>{artwork}</Animated.View>}
                    {children}
                    {polished && <><Animated.View pointerEvents="none" style={[styles.answerEdge, { borderColor: accent.light }, yesStyle]} /><Animated.View pointerEvents="none" style={[styles.answerEdge, { borderColor: '#CFB9AD' }, noStyle]} /></>}
                    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.stamp, styles.stampYes, yesStyle]}>
                        <Text style={[styles.stampText, { color: accent.light }]}>Yes</Text>
                    </Animated.View>
                    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.stamp, styles.stampNo, noStyle]}>
                        <Text style={[styles.stampText, { color: NO_TEXT }]}>No</Text>
                    </Animated.View>
                </Animated.View>
            </GestureDetector>
            </View>

            <View style={[styles.buttons, I18nManager.isRTL && styles.buttonsPhysical]}>
                <Pressable
                    ph-label="onboarding.swipe-no"
                    style={[styles.round, styles.roundNo, polished && styles.answerButton]}
                    onPress={() => commit(false)}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('No')}
                >
                    <X size={polished ? 21 : 28} color={NO_TEXT} strokeWidth={2.5} />
                    {polished && <Text style={[styles.answerLabel, { color: NO_TEXT }]}>No</Text>}
                </Pressable>
                <Pressable
                    ph-label="onboarding.swipe-yes"
                    style={[styles.round, styles.roundYes, polished && styles.answerButton, polished && styles.answerYes]}
                    onPress={() => commit(true)}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Yes')}
                >
                    <Check size={polished ? 21 : 28} color={accent.onAccent} strokeWidth={2.5} />
                    {polished && <Text style={[styles.answerLabel, { color: accent.onAccent }]}>Yes</Text>}
                </Pressable>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { gap: 30 },
    stage: { position: 'relative' },
    deepCard: { position: 'absolute', top: 20, bottom: -17, left: 19, right: 19, backgroundColor: '#152B2C', borderWidth: 1, borderColor: '#314845', borderRadius: 30, transform: [{ rotate: '3deg' }] },
    backCardPolished: { top: 0, bottom: -3, height: 'auto', start: 0, end: 0, backgroundColor: '#203537', borderColor: '#3B5350', borderRadius: 30 },
    cardPolished: { backgroundColor: '#1A2C32', borderColor: '#3B5153', borderBottomWidth: 5, borderBottomColor: '#102228', borderRadius: 30, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 14, shadowOpacity: 0.28, shadowRadius: 24, shadowOffset: { width: 0, height: 16 } },
    cardLip: { height: 3, width: 44, borderRadius: 2, alignSelf: 'center', marginBottom: 2 },
    answerEdge: { ...StyleSheet.absoluteFillObject, borderRadius: 30, borderWidth: 2 },
    answerButton: { flex: 1, width: 'auto', height: 'auto', minHeight: 60, borderRadius: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 9, paddingVertical: 14, paddingHorizontal: 12 },
    answerYes: { borderColor: '#2AC99B', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 5 } },
    answerLabel: { fontSize: 17, lineHeight: 23, fontWeight: '700', flexShrink: 1 },
    backCard: { position: 'absolute', top: 10, start: 8, end: 8, height: 320, borderRadius: 24, backgroundColor: '#101c30', borderWidth: 1, borderColor: border.hairline, transform: [{ rotate: '-3deg' }] },
    card: {
        backgroundColor: '#16213a',
        borderWidth: 1,
        borderColor: border.hairline,
        borderRadius: 24,
        paddingVertical: 24,
        paddingHorizontal: 24,
        minHeight: 320,
        shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 18, shadowOffset: { width: 0, height: 14 },
        justifyContent: 'center',
    },
    stamp: {
        position: 'absolute',
        top: 16,
        borderWidth: 3,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 2,
    },
    stampYes: { backgroundColor: '#163A2E', start: 16, borderColor: accent.light, transform: [{ rotate: '-10deg' }] },
    stampNo: { backgroundColor: '#33343A', end: 16, borderColor: NO_TEXT, transform: [{ rotate: '10deg' }] },
    stampText: { ...typeToken.button, fontSize: 20, lineHeight: 28, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1 },
    buttons: { flexDirection: 'row', justifyContent: 'center', gap: 18 },
    // A mirrored (RTL) row would put the ✕ on the right; the swipe is still right = yes.
    buttonsPhysical: { flexDirection: 'row-reverse' },
    round: {
        width: BUTTON_SIZE,
        height: BUTTON_SIZE,
        borderRadius: BUTTON_SIZE / 2,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
    },
    roundNo: { backgroundColor: surface.card, borderColor: 'rgba(148,163,184,0.35)' },
    roundYes: { backgroundColor: accent.base, borderColor: accent.base },
});

export default SwipeDeck;
