// components/summer/TaskBurst.tsx
//
// The eight-piece radial pop that fires on a task row the moment its proof is
// approved. Deliberately not ConfettiOverlay: that is a full-screen falling
// curtain for a whole-screen win (a completed goal), and firing it for one of
// four daily tasks would spend the app's biggest celebration on its smallest.

import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

const DURATION_MS = 950;

/** Direction, colour and spin per piece — the design's eight fixed vectors. */
const PIECES = [
    { dx: 30, dy: -34, rotate: 280, color: '#fbbf24', delay: 0 },
    { dx: 46, dy: -8, rotate: -220, color: '#34d399', delay: 30 },
    { dx: 34, dy: 26, rotate: 340, color: '#f2f0ea', delay: 60 },
    { dx: 6, dy: 40, rotate: -160, color: '#fbbf24', delay: 20 },
    { dx: -28, dy: 30, rotate: 260, color: '#10b981', delay: 50 },
    { dx: -44, dy: -4, rotate: -300, color: '#fbbf24', delay: 80 },
    { dx: -26, dy: -36, rotate: 200, color: '#34d399', delay: 40 },
    { dx: 2, dy: -48, rotate: -260, color: '#f2f0ea', delay: 70 },
] as const;

/**
 * Renders nothing until `active` flips true, then plays once. The caller owns
 * the reset — it should clear `active` after ~1.1s so a later approval on the
 * same row can fire again.
 */
export function TaskBurst({ active, reduceMotion }: { active: boolean; reduceMotion?: boolean }) {
    const progress = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (!active || reduceMotion) return;
        progress.setValue(0);
        const anim = Animated.timing(progress, {
            toValue: 1,
            duration: DURATION_MS,
            easing: Easing.bezier(0.15, 0.7, 0.4, 1),
            useNativeDriver: true,
        });
        anim.start();
        return () => anim.stop();
    }, [active, reduceMotion, progress]);

    if (!active || reduceMotion) return null;

    return (
        <View style={styles.anchor} pointerEvents="none">
            {PIECES.map((p, i) => {
                // Each piece starts after its delay, so the window it animates
                // over is the tail of the shared 0→1 progress value.
                const start = p.delay / DURATION_MS;
                const range = [0, start, 1];
                return (
                    <Animated.View
                        key={i}
                        style={[
                            styles.piece,
                            {
                                backgroundColor: p.color,
                                opacity: progress.interpolate({ inputRange: range, outputRange: [1, 1, 0] }),
                                transform: [
                                    { translateX: progress.interpolate({ inputRange: range, outputRange: [0, 0, p.dx] }) },
                                    { translateY: progress.interpolate({ inputRange: range, outputRange: [0, 0, p.dy] }) },
                                    {
                                        rotate: progress.interpolate({
                                            inputRange: range,
                                            outputRange: ['0deg', '0deg', `${p.rotate}deg`],
                                        }),
                                    },
                                ],
                            },
                        ]}
                    />
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    anchor: { position: 'absolute', right: 32, top: '50%', zIndex: 3 },
    piece: { position: 'absolute', width: 6, height: 9, borderRadius: 1.5 },
});
