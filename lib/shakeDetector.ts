import { AppState, AppStateStatus, Platform } from 'react-native';
import { Accelerometer } from 'expo-sensors';
import * as Haptics from 'expo-haptics';

// ── Tuning (2026-09-09 rewrite) ──────────────────────────────────────────────
//
// The previous detector thresholded RAW magnitude (gravity included) at 1.7G
// and counted any 3 readings above it inside 700 ms. Two problems:
//   1. Direction-dependent: with 1G of gravity baked in, a vertical shake only
//      needed 0.7G of effort while a sideways shake needed ~1.4G.
//   2. Bump-prone: one hard impact (phone dropped on a table) rings across
//      3+ samples at 20 Hz and counted as a full gesture.
// A shake is a BACK-AND-FORTH motion, so we now strip gravity with a low-pass
// filter and count only peaks that reverse direction on the same axis.

// Accelerometer sample interval (ms). 20 Hz catches a ~4 Hz shake cleanly.
export const SAMPLE_INTERVAL_MS = 50;
// Low-pass weight for the gravity estimate. τ ≈ dt·α/(1−α) ≈ 450 ms at 20 Hz —
// slow enough that a 4 Hz shake mostly passes through as linear acceleration.
const GRAVITY_ALPHA = 0.9;
// Linear (gravity-removed) magnitude a sample must exceed to count as a peak (G).
export const PEAK_THRESHOLD_G = 1.1;
// Alternating-direction peaks required for one gesture. "Shake 3 times".
export const REQUIRED_PEAKS = 3;
// All REQUIRED_PEAKS must land inside this window (ms).
export const GESTURE_WINDOW_MS = 700;
// Ignore further gestures for this long after one fires.
export const COOLDOWN_MS = 2500;
// Ignore motion for this long after the app returns to the foreground — picking
// the phone up and unlocking it is not a shake.
export const RESUME_GUARD_MS = 800;

export type Vec3 = { x: number; y: number; z: number };
type Axis = 'x' | 'y' | 'z';

/**
 * Pure shake recognizer — feed it accelerometer samples (in G) with a
 * timestamp and it returns `true` on the sample that completes a gesture.
 * Kept free of React Native imports so it can be unit-tested with synthetic
 * motion traces.
 */
export function createShakeRecognizer() {
    let gravity: Vec3 | null = null;
    let peakTimes: number[] = [];
    let peakAxis: Axis | null = null;
    let lastPeakSign = 0;
    let lastFiredAt = -Infinity;
    let guardUntil = -Infinity;

    function resetGesture() {
        peakTimes = [];
        peakAxis = null;
        lastPeakSign = 0;
    }

    return {
        /** Forget gesture state and the gravity estimate (e.g. after a resume). */
        reset(guardMs = 0, now = Date.now()) {
            gravity = null;
            resetGesture();
            guardUntil = now + guardMs;
        },

        /** Returns true when this sample completes a shake gesture. */
        feed(sample: Vec3, now = Date.now()): boolean {
            if (!gravity) {
                // First sample after (re)start: assume it's mostly gravity so the
                // very first reading can't register as a 1G "peak".
                gravity = { ...sample };
                return false;
            }
            gravity = {
                x: GRAVITY_ALPHA * gravity.x + (1 - GRAVITY_ALPHA) * sample.x,
                y: GRAVITY_ALPHA * gravity.y + (1 - GRAVITY_ALPHA) * sample.y,
                z: GRAVITY_ALPHA * gravity.z + (1 - GRAVITY_ALPHA) * sample.z,
            };
            if (now < guardUntil) return false;

            const lin: Vec3 = { x: sample.x - gravity.x, y: sample.y - gravity.y, z: sample.z - gravity.z };
            const magnitude = Math.sqrt(lin.x * lin.x + lin.y * lin.y + lin.z * lin.z);
            if (magnitude < PEAK_THRESHOLD_G) return false;

            // Drop peaks that fell out of the window; if the window emptied,
            // the next peak starts a fresh gesture on its own dominant axis.
            peakTimes = peakTimes.filter((t) => now - t < GESTURE_WINDOW_MS);
            if (peakTimes.length === 0) resetGesture();

            const ax = Math.abs(lin.x), ay = Math.abs(lin.y), az = Math.abs(lin.z);
            const dominant: Axis = ax >= ay && ax >= az ? 'x' : ay >= az ? 'y' : 'z';
            const axis = peakAxis ?? dominant;
            const along = lin[axis];
            // The motion must still be mostly along the gesture's axis…
            if (Math.abs(along) < PEAK_THRESHOLD_G * 0.6) return false;
            const sign = along > 0 ? 1 : -1;
            // …and each counted peak must REVERSE the previous one. Same-sign
            // samples are the same peak still ringing, not a new shake.
            if (sign === lastPeakSign) return false;

            peakAxis = axis;
            lastPeakSign = sign;
            peakTimes.push(now);
            if (peakTimes.length < REQUIRED_PEAKS) return false;

            resetGesture();
            if (now - lastFiredAt < COOLDOWN_MS) return false;
            lastFiredAt = now;
            return true;
        },
    };
}

type ShakeCallback = () => void;

const recognizer = createShakeRecognizer();
const listeners = new Set<ShakeCallback>();
let sensorSubscription: ReturnType<typeof Accelerometer.addListener> | null = null;
let appStateSubscription: ReturnType<typeof AppState.addEventListener> | null = null;
let running = false;

function handleAcceleration(sample: Vec3) {
    if (!recognizer.feed(sample)) return;
    // Acknowledge the gesture before the sheet animates in so it feels caught.
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    listeners.forEach((cb) => cb());
}

function attachSensor() {
    if (sensorSubscription) return;
    recognizer.reset(RESUME_GUARD_MS);
    Accelerometer.setUpdateInterval(SAMPLE_INTERVAL_MS);
    sensorSubscription = Accelerometer.addListener(handleAcceleration);
}

function detachSensor() {
    sensorSubscription?.remove();
    sensorSubscription = null;
}

// Foreground-only. The app has no background execution mode, so the JS thread
// (and with it this listener) is suspended within seconds of backgrounding —
// the old "shake in the background → notification" path never actually ran on
// iOS. Releasing the sensor while inactive also stops the 20 Hz stream from
// costing battery for nothing.
function handleAppStateChange(nextState: AppStateStatus) {
    if (!running) return;
    if (nextState === 'active') attachSensor();
    else detachSensor();
}

/**
 * Start listening for shake gestures. Safe to call multiple times.
 */
export function startShakeDetector(): void {
    if (Platform.OS === 'web') return;
    if (running) return;
    running = true;
    appStateSubscription = AppState.addEventListener('change', handleAppStateChange);
    if (AppState.currentState === 'active') attachSensor();
}

/**
 * Stop listening for shake gestures and clear all listeners.
 */
export function stopShakeDetector(): void {
    running = false;
    detachSensor();
    appStateSubscription?.remove();
    appStateSubscription = null;
    listeners.clear();
    recognizer.reset();
}

/**
 * Register a callback to be called when a shake is detected.
 * Returns an unsubscribe function.
 */
export function onShake(callback: ShakeCallback): () => void {
    listeners.add(callback);
    return () => listeners.delete(callback);
}
