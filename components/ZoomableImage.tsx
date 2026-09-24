/**
 * components/ZoomableImage.tsx
 *
 * A remote image shown whole (contain) inside its container, with the zoom
 * people expect from a photo viewer:
 *
 *  - Pinch between 1x and 4x around the fingers. Letting go below 1x eases
 *    back to 1x, centred; letting go above 4x settles at 4x.
 *  - Once zoomed in, a drag moves the image but never past its edges. At 1x a
 *    drag moves nothing.
 *  - Double-tap zooms to 2.5x on the tapped point, or back out to 1x.
 *
 * Built for payment screenshots (the split-bill proof viewer), so the image
 * box is treated as the container box: contain-mode letterboxing is dark on a
 * dark screen, and panning into it is harmless.
 */
import { Image, LayoutChangeEvent, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';

export interface ZoomableImageProps {
    /** Remote image URL (a Supabase signed URL). */
    uri: string;
    /** Fired once the image has loaded (the parent hides its spinner). */
    onLoad?: () => void;
    /** Fired if the image fails to load (the parent shows a retry). */
    onError?: () => void;
    accessibilityLabel?: string;
    /** Style for the outer container; it should normally be flex: 1. */
    style?: StyleProp<ViewStyle>;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
// How far a pinch may overshoot either limit before letting go eases it back.
const MIN_PINCH_SCALE = MIN_SCALE / 2;
const MAX_PINCH_SCALE = MAX_SCALE * 1.5;
const SETTLE = { duration: 220, easing: Easing.out(Easing.cubic) };

function clamp(value: number, min: number, max: number) {
    'worklet';
    return Math.min(Math.max(value, min), max);
}

/** Largest shift at `scale` that still leaves no gap at either edge. */
function edgeLimit(scale: number, length: number) {
    'worklet';
    return Math.max(0, ((scale - 1) * length) / 2);
}

export function ZoomableImage({
    uri,
    onLoad,
    onError,
    accessibilityLabel,
    style,
}: ZoomableImageProps) {
    // Measured from the container's centre: a point p of the unzoomed image
    // is drawn at translate + scale * p.
    const scale = useSharedValue(1);
    const translateX = useSharedValue(0);
    const translateY = useSharedValue(0);
    // The scale the image rests at or is easing towards. Drags read this, not
    // `scale`, so one can't pull the image off-centre while a zoom-out to 1x
    // is still animating.
    const targetScale = useSharedValue(1);
    const pinching = useSharedValue(false);
    const focalX = useSharedValue(0);
    const focalY = useSharedValue(0);
    const width = useSharedValue(0);
    const height = useSharedValue(0);

    const zoomTo = (target: number, x: number, y: number) => {
        'worklet';
        const maxX = edgeLimit(target, width.value);
        const maxY = edgeLimit(target, height.value);
        targetScale.value = target;
        scale.value = withTiming(target, SETTLE);
        translateX.value = withTiming(clamp(x, -maxX, maxX), SETTLE);
        translateY.value = withTiming(clamp(y, -maxY, maxY), SETTLE);
    };

    // Pinch only scales, about the fingers. Following the fingers is the
    // pan's job: RNGH re-bases pan translation when a finger lands or lifts,
    // while the pinch's focal point jumps (Android moves it one event before
    // the pointer count drops).
    const pinch = Gesture.Pinch()
        .onStart(() => {
            pinching.value = true;
        })
        .onChange((e) => {
            focalX.value = e.focalX - width.value / 2;
            focalY.value = e.focalY - height.value / 2;
            const next = clamp(scale.value * e.scaleChange, MIN_PINCH_SCALE, MAX_PINCH_SCALE);
            const ratio = next / scale.value;
            translateX.value = focalX.value - ratio * (focalX.value - translateX.value);
            translateY.value = focalY.value - ratio * (focalY.value - translateY.value);
            scale.value = next;
            targetScale.value = next;
        })
        .onEnd(() => {
            pinching.value = false;
            // Pivot on where the fingers last were: the end event's own focal
            // point is NaN once no finger is down.
            const target = clamp(scale.value, MIN_SCALE, MAX_SCALE);
            const ratio = target / scale.value;
            zoomTo(
                target,
                focalX.value - ratio * (focalX.value - translateX.value),
                focalY.value - ratio * (focalY.value - translateY.value),
            );
        });

    const pan = Gesture.Pan()
        // Android follows the first finger by default; iOS uses the average.
        .averageTouches(true)
        .onChange((e) => {
            if (targetScale.value <= MIN_SCALE) return;
            if (pinching.value) {
                // Free while two fingers are down; the pinch's release brings
                // the edges back in.
                translateX.value += e.changeX;
                translateY.value += e.changeY;
                return;
            }
            const s = Math.min(scale.value, targetScale.value);
            const maxX = edgeLimit(s, width.value);
            const maxY = edgeLimit(s, height.value);
            translateX.value = clamp(translateX.value + e.changeX, -maxX, maxX);
            translateY.value = clamp(translateY.value + e.changeY, -maxY, maxY);
        });

    const doubleTap = Gesture.Tap()
        .numberOfTaps(2)
        .onStart((e) => {
            if (targetScale.value > MIN_SCALE) {
                zoomTo(MIN_SCALE, 0, 0);
                return;
            }
            // Bring the tapped point to the centre; zoomTo's clamp stops it
            // short when the tap was near an edge.
            const pointX = (e.x - width.value / 2 - translateX.value) / scale.value;
            const pointY = (e.y - height.value / 2 - translateY.value) / scale.value;
            zoomTo(DOUBLE_TAP_SCALE, -pointX * DOUBLE_TAP_SCALE, -pointY * DOUBLE_TAP_SCALE);
        });

    // A pinch or a drag cancels a half-finished double tap. Pinch and pan run
    // together so two fingers can zoom and move at once.
    const gesture = Gesture.Race(doubleTap, Gesture.Simultaneous(pinch, pan));

    const zoomStyle = useAnimatedStyle(() => ({
        transform: [
            { translateX: translateX.value },
            { translateY: translateY.value },
            { scale: scale.value },
        ],
    }));

    const handleLayout = (e: LayoutChangeEvent) => {
        width.value = e.nativeEvent.layout.width;
        height.value = e.nativeEvent.layout.height;
    };

    // The detector wraps the untransformed container, so focal and tap
    // coordinates stay in container space whatever the zoom.
    return (
        <GestureDetector gesture={gesture}>
            <View style={[styles.container, style]} onLayout={handleLayout}>
                <Animated.View style={[styles.fill, zoomStyle]}>
                    <Image
                        source={{ uri }}
                        style={styles.fill}
                        resizeMode="contain"
                        onLoad={onLoad}
                        onError={onError}
                        accessible
                        accessibilityRole="image"
                        accessibilityLabel={accessibilityLabel}
                    />
                </Animated.View>
            </View>
        </GestureDetector>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, overflow: 'hidden' },
    fill: { flex: 1 },
});
