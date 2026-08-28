import { useEffect, useMemo, useRef } from 'react';
import { Animated, Dimensions, Easing, Platform, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

const COLORS = ['#10B981', '#F59E0B', '#EF4444', '#3B82F6', '#A855F7', '#EC4899', '#22D3EE', '#F472B6'];
const PIECE_COUNT = 60;

interface Piece {
    color: string;
    left: number;
    delay: number;
    duration: number;
    size: number;
    rotateFrom: string;
    rotateTo: string;
    drift: number;
}

interface ConfettiOverlayProps {
    /** When true, the burst plays. Set false to pause/hide. */
    active: boolean;
}

/**
 * Lightweight confetti curtain — ~60 colored squares fall from the top
 * with randomized speed, rotation, and horizontal drift. Pure RN Animated
 * (no native driver dep on web), so it works everywhere without a library.
 *
 * Self-gates on Reduce Motion so every caller inherits the check, and reads it
 * as a live subscription (not a one-shot mount-time query) — the setting can be
 * toggled from Control Center while a screen is already mounted.
 */
export function ConfettiOverlay({ active }: ConfettiOverlayProps) {
    const { width, height } = Dimensions.get('window');
    const reduceMotion = useReducedMotion();

    const pieces = useMemo<Piece[]>(() => {
        const out: Piece[] = [];
        for (let i = 0; i < PIECE_COUNT; i++) {
            out.push({
                color: COLORS[i % COLORS.length],
                left: Math.random() * width,
                delay: Math.random() * 400,
                duration: 1800 + Math.random() * 1600,
                size: 6 + Math.random() * 8,
                rotateFrom: `${Math.floor(Math.random() * 360)}deg`,
                rotateTo: `${Math.floor(Math.random() * 720) + 360}deg`,
                drift: (Math.random() - 0.5) * 120,
            });
        }
        return out;
    }, [width]);

    if (!active || reduceMotion) return null;

    return (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {pieces.map((p, i) => (
                <FallingPiece key={i} piece={p} screenHeight={height} />
            ))}
        </View>
    );
}

function FallingPiece({ piece, screenHeight }: { piece: Piece; screenHeight: number }) {
    const progress = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        const anim = Animated.timing(progress, {
            toValue: 1,
            duration: piece.duration,
            delay: piece.delay,
            easing: Easing.bezier(0.25, 0.65, 0.45, 1),
            // Only transform (translateX/Y, rotate) and opacity are animated — all
            // native-driver compatible. Static left/size/color live on the non-animated
            // style, so we can run the whole burst off the JS thread on native.
            useNativeDriver: Platform.OS !== 'web',
        });
        anim.start();
        return () => anim.stop();
    }, [progress, piece.delay, piece.duration]);

    const translateY = progress.interpolate({
        inputRange: [0, 1],
        outputRange: [-40, screenHeight + 60],
    });
    const translateX = progress.interpolate({
        inputRange: [0, 1],
        outputRange: [0, piece.drift],
    });
    const rotate = progress.interpolate({
        inputRange: [0, 1],
        outputRange: [piece.rotateFrom, piece.rotateTo],
    });
    const opacity = progress.interpolate({
        inputRange: [0, 0.1, 0.9, 1],
        outputRange: [0, 1, 1, 0],
    });

    return (
        <Animated.View
            style={[
                styles.piece,
                {
                    width: piece.size,
                    height: piece.size * 0.6,
                    backgroundColor: piece.color,
                    left: piece.left,
                    transform: [{ translateY }, { translateX }, { rotate }],
                    opacity,
                },
            ]}
        />
    );
}

const styles = StyleSheet.create({
    piece: {
        position: 'absolute',
        top: 0,
        borderRadius: 1.5,
    },
});
