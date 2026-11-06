/** @jsxImportSource stash-keep-colours */ // own artwork, the same on every theme
import { LinearGradient } from 'expo-linear-gradient';
import { Check, Coffee, Sparkles } from 'lucide-react-native';
import React from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Text } from '../../../Text';
import type { PlanGoal } from '../types';
import { GoalArtwork } from './GoalArtwork';

interface Props {
    goal: PlanGoal;
    index: number;
    width: number;
    scrollX: SharedValue<number>;
    reducedMotion: boolean;
    active: boolean;
}

const SCENES = {
    last: { caption: 'Room for the little things', note: 'A plan that works for you', tint: '#204D40' },
    aside: { caption: 'A little now. A lovely later.', note: 'A space for future you', tint: '#3E4930' },
    control: { caption: 'Hello, breathing room.', note: 'Everything in its place', tint: '#3D3B59' },
};

/** Finger-driven depth, with a gentle idle float only on the visible page. */
export function GoalIllustration({ goal, index, width, scrollX, reducedMotion, active }: Props) {
    const clock = useSharedValue(0);
    React.useEffect(() => {
        const animate = (foreground: boolean) => {
            cancelAnimation(clock);
            clock.value = 0;
            if (active && foreground && !reducedMotion) clock.value = withRepeat(withTiming(Math.PI * 2, {
                duration: 6800, easing: Easing.linear,
            }), -1, false);
        };
        animate(AppState.currentState === 'active');
        const subscription = AppState.addEventListener('change', state => animate(state === 'active'));
        return () => { subscription.remove(); cancelAnimation(clock); };
    }, [active, clock, reducedMotion]);
    const cardStyle = useAnimatedStyle(() => {
        const offset = Math.max(-1, Math.min(1, scrollX.value / width - index));
        return {
            opacity: reducedMotion ? 1 : 1 - Math.abs(offset) * 0.3,
            transform: [
                { translateX: reducedMotion ? 0 : offset * 38 },
                { translateY: reducedMotion ? 0 : Math.sin(clock.value) * 6 },
                // Keep SVG on a flat compositing plane: iOS can split translucent
                // SVG layers into dark triangles under perspective/rotateY.
                // Opposing parallax, skew and scale still give finger-driven depth.
                { skewY: `${reducedMotion ? 0 : offset * -3}deg` },
                { rotateZ: `${reducedMotion ? 0 : Math.sin(clock.value) * 2 + offset * 8}deg` },
                { scale: reducedMotion ? 1 : 1 - Math.abs(offset) * 0.1 },
            ],
        };
    });
    const floatingStyle = useAnimatedStyle(() => ({
        transform: [
            { translateX: reducedMotion ? 0 : Math.max(-1, Math.min(1, scrollX.value / width - index)) * -28 },
            { translateY: reducedMotion ? 0 : -Math.sin(clock.value) * 5 },
            { rotate: `${reducedMotion ? 0 : Math.sin(clock.value) * -3}deg` },
        ],
    }));
    const shadowStyle = useAnimatedStyle(() => ({
        opacity: reducedMotion ? 0.25 : 0.25 - Math.sin(clock.value) * 0.05,
        transform: [{ scaleX: reducedMotion ? 1 : 1 - Math.sin(clock.value) * 0.06 }],
    }));
    const scene = SCENES[goal];
    const sceneWidth = Math.min(width, 390);

    return (
        <View style={[styles.page, { width }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={[styles.scene, { width: sceneWidth, transform: [{ scale: Math.min(1, width / 360) }] }]}>
                <LinearGradient colors={[scene.tint, '#101D25']} style={styles.halo} />
                <View style={styles.orbit} />
                <View style={styles.orbitInner} />
                <Animated.View style={[styles.ground, shadowStyle]} />
                <View style={styles.note}><View style={styles.noteDot} /><Text allowFontScaling={false} style={styles.noteText}>{scene.note}</Text></View>
                <Animated.View style={[styles.artwork, cardStyle]}>
                    <GoalArtwork goal={goal} />
                </Animated.View>
                <Animated.View style={[styles.satellite, floatingStyle]}>
                    <LinearGradient colors={goal === 'control' ? ['#E6DFFF', '#A59CD1'] : ['#FFF1BD', '#D8B766']} style={styles.satelliteFace}>
                        {goal === 'last' ? <Coffee size={23} color="#786037" strokeWidth={1.8} /> : <Sparkles size={23} color={goal === 'control' ? '#66568B' : '#786037'} strokeWidth={1.8} />}
                    </LinearGradient>
                </Animated.View>
                <Animated.View style={[styles.badge, floatingStyle]}>
                    <View style={styles.check}><Check size={12} color="#A4EDC6" strokeWidth={3} /></View>
                    <Text allowFontScaling={false} style={styles.badgeText}>{scene.caption}</Text>
                </Animated.View>
                <View style={styles.spark} /><View style={styles.sparkSmall} />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    page: { height: 280, alignItems: 'center', justifyContent: 'center' },
    scene: { height: 280, alignItems: 'center', justifyContent: 'center' },
    halo: { position: 'absolute', width: 244, height: 244, borderRadius: 122, opacity: 0.65 },
    orbit: { position: 'absolute', width: 318, height: 205, borderWidth: 1, borderColor: 'rgba(174,213,190,0.10)', borderRadius: 160, transform: [{ rotate: '-25deg' }] },
    orbitInner: { position: 'absolute', width: 278, height: 250, borderWidth: 1, borderColor: 'rgba(174,213,190,0.05)', borderRadius: 140, transform: [{ rotate: '25deg' }] },
    ground: { position: 'absolute', bottom: 22, width: 188, height: 15, borderRadius: 100, backgroundColor: '#000' },
    artwork: { width: 320, height: 260, marginTop: 5 },
    note: { position: 'absolute', top: 8, left: 30, flexDirection: 'row', alignItems: 'center', gap: 6, transform: [{ rotate: '-5deg' }] },
    noteDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#A9D5BC' },
    noteText: { fontSize: 10, fontWeight: '500', color: '#A9C4B7' },
    satellite: { position: 'absolute', right: 26, top: 39, width: 51, height: 54, borderRadius: 18, backgroundColor: '#746443', transform: [{ rotate: '14deg' }], shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 12, shadowOffset: { width: 0, height: 8 } },
    satelliteFace: { height: 49, borderRadius: 17, borderWidth: 1, borderColor: '#F5E6B5', alignItems: 'center', justifyContent: 'center' },
    badge: { position: 'absolute', bottom: 5, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: '#203B34', borderWidth: 1, borderColor: '#3D5B4E', borderRadius: 16, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 6 } },
    check: { width: 21, height: 21, borderRadius: 11, backgroundColor: '#315D47', alignItems: 'center', justifyContent: 'center' },
    badgeText: { color: '#DDEDE0', fontSize: 11, fontWeight: '600' },
    spark: { position: 'absolute', width: 8, height: 8, borderRadius: 2, backgroundColor: '#D8BF85', left: 35, top: 117, transform: [{ rotate: '24deg' }] },
    sparkSmall: { position: 'absolute', width: 5, height: 5, borderRadius: 3, backgroundColor: '#97C9B4', right: 32, bottom: 64 },
});
