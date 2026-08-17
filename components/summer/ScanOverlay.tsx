// components/summer/ScanOverlay.tsx
//
// The verification sweep over the proof photo while summer-submit deliberates:
// an emerald beam ping-pongs across the shot inside four pulsing corner
// brackets. Pure theatre — the upload/verdict round-trip it decorates is owned
// by result.tsx — but it turns a dead network wait into a legible "the AI is
// looking at this" moment. Reduce Motion keeps the scrim and brackets, drops
// the movement.

import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { accent } from '../../constants/designTokens';

const BEAM_H = 76;
const SWEEP_MS = 1400;
const BRACKET = 22;

export function ScanOverlay({ height }: { height: number }) {
    const reduceMotion = useReducedMotion();
    const sweep = useRef(new Animated.Value(0)).current;
    const pulse = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (reduceMotion) return;
        const sweepLoop = Animated.loop(
            Animated.sequence([
                Animated.timing(sweep, { toValue: 1, duration: SWEEP_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
                Animated.timing(sweep, { toValue: 0, duration: SWEEP_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
            ]),
        );
        const pulseLoop = Animated.loop(
            Animated.sequence([
                Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
                Animated.timing(pulse, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            ]),
        );
        sweepLoop.start();
        pulseLoop.start();
        return () => {
            sweepLoop.stop();
            pulseLoop.stop();
        };
    }, [sweep, pulse, reduceMotion]);

    const bracketOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] });
    const translateY = sweep.interpolate({ inputRange: [0, 1], outputRange: [-BEAM_H, height] });

    return (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <View style={styles.scrim} />
            {!reduceMotion ? (
                <Animated.View style={[styles.beam, { transform: [{ translateY }] }]}>
                    <LinearGradient
                        colors={['rgba(52,211,153,0)', 'rgba(52,211,153,0.30)', 'rgba(52,211,153,0)']}
                        style={StyleSheet.absoluteFill}
                    />
                    <View style={styles.beamCore} />
                </Animated.View>
            ) : null}
            <Animated.View style={[styles.bracket, styles.tl, !reduceMotion && { opacity: bracketOpacity }]} />
            <Animated.View style={[styles.bracket, styles.tr, !reduceMotion && { opacity: bracketOpacity }]} />
            <Animated.View style={[styles.bracket, styles.bl, !reduceMotion && { opacity: bracketOpacity }]} />
            <Animated.View style={[styles.bracket, styles.br, !reduceMotion && { opacity: bracketOpacity }]} />
        </View>
    );
}

const styles = StyleSheet.create({
    scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(11,18,32,0.22)' },
    beam: { position: 'absolute', left: 0, right: 0, height: BEAM_H },
    beamCore: {
        position: 'absolute', left: 0, right: 0, top: BEAM_H / 2 - 1, height: 2,
        backgroundColor: 'rgba(52,211,153,0.85)',
    },
    bracket: { position: 'absolute', width: BRACKET, height: BRACKET, borderColor: accent.light },
    tl: { top: 10, left: 10, borderTopWidth: 2, borderLeftWidth: 2, borderTopLeftRadius: 8 },
    tr: { top: 10, right: 10, borderTopWidth: 2, borderRightWidth: 2, borderTopRightRadius: 8 },
    bl: { bottom: 10, left: 10, borderBottomWidth: 2, borderLeftWidth: 2, borderBottomLeftRadius: 8 },
    br: { bottom: 10, right: 10, borderBottomWidth: 2, borderRightWidth: 2, borderBottomRightRadius: 8 },
});
