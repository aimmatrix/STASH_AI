import { AppState, AppStateStatus, Platform } from 'react-native';
import { Accelerometer } from 'expo-sensors';
import * as Notifications from 'expo-notifications';

// Per-spike magnitude threshold (G — 1G = 9.8 m/s²). Retuned 2026-04-21: 3 spikes ≥ 1.7G within 700ms at 20 Hz sampling to reduce accidental triggers.
const SHAKE_THRESHOLD = 1.7;
// Number of qualifying spikes required within the window
const REQUIRED_SPIKES = 3;
// Time window in which REQUIRED_SPIKES must all occur (ms)
const SHAKE_WINDOW_MS = 700;
// Minimum gap between counted spikes — avoids counting multiple readings of the same peak
const MIN_SPIKE_GAP_MS = 50;
// Cooldown after a foreground trigger fires
const SHAKE_COOLDOWN_MS = 2500;
// Cooldown after a background notification fires
const BACKGROUND_COOLDOWN_MS = 8000;
// How long to ignore shakes after the app returns to foreground (phone-pickup guard)
const RESUME_GUARD_MS = 800;

type ShakeCallback = () => void;

let lastShakeAt = 0;
let lastBackgroundShakeAt = 0;
let recentSpikeTimes: number[] = [];
let resumeGuardUntil = 0;
let subscription: ReturnType<typeof Accelerometer.addListener> | null = null;
let appStateSubscription: ReturnType<typeof AppState.addEventListener> | null = null;
let isAppActive = AppState.currentState === 'active';
const listeners = new Set<ShakeCallback>();

/** Send a local notification when the user shakes the phone outside the app */
async function sendQuickExpenseNotification() {
    const now = Date.now();
    if (now - lastBackgroundShakeAt < BACKGROUND_COOLDOWN_MS) return;
    lastBackgroundShakeAt = now;

    try {
        await Notifications.scheduleNotificationAsync({
            content: {
                title: '💰 Quick Expense',
                body: 'Tap to log an expense',
                data: { action: 'quick_expense' },
                sound: 'default',
                categoryIdentifier: 'quick_expense',
            },
            trigger: null, // immediate
        });
    } catch {
        // Non-fatal — notification permissions may not be granted
    }
}

function handleAcceleration({ x, y, z }: { x: number; y: number; z: number }) {
    const magnitude = Math.sqrt(x * x + y * y + z * z);
    const now = Date.now();

    // Skip during the post-resume guard window to prevent phone-pickup false triggers
    if (now < resumeGuardUntil) return;

    if (magnitude > SHAKE_THRESHOLD) {
        // Prune spikes outside the detection window
        recentSpikeTimes = recentSpikeTimes.filter(t => now - t < SHAKE_WINDOW_MS);

        // Avoid double-counting the same peak (accelerometer fires at 10 Hz)
        const lastSpike = recentSpikeTimes[recentSpikeTimes.length - 1];
        if (!lastSpike || now - lastSpike >= MIN_SPIKE_GAP_MS) {
            recentSpikeTimes.push(now);
        }

        if (recentSpikeTimes.length >= REQUIRED_SPIKES) {
            recentSpikeTimes = []; // reset window after a qualifying gesture

            if (isAppActive) {
                if (now - lastShakeAt > SHAKE_COOLDOWN_MS) {
                    lastShakeAt = now;
                    listeners.forEach((cb) => cb());
                }
            } else {
                // Background — fire notification (best-effort; OS may suspend accelerometer)
                sendQuickExpenseNotification();
            }
        }
    }
}

function handleAppStateChange(nextState: AppStateStatus) {
    const wasActive = isAppActive;
    isAppActive = nextState === 'active';

    if (!wasActive && isAppActive) {
        // Returning to foreground — clear spike history and ignore motion briefly
        // so picking up the phone doesn't count as a shake
        resumeGuardUntil = Date.now() + RESUME_GUARD_MS;
        recentSpikeTimes = [];
    }
}

/**
 * Start listening for shake gestures. Safe to call multiple times.
 */
export function startShakeDetector(): void {
    if (Platform.OS === 'web') return;
    if (subscription) return; // already running
    Accelerometer.setUpdateInterval(50); // 20 Hz — faster sampling catches short shake bursts
    subscription = Accelerometer.addListener(handleAcceleration);
    appStateSubscription = AppState.addEventListener('change', handleAppStateChange);
    isAppActive = AppState.currentState === 'active';
}

/**
 * Stop listening for shake gestures and clear all listeners.
 */
export function stopShakeDetector(): void {
    subscription?.remove();
    subscription = null;
    appStateSubscription?.remove();
    appStateSubscription = null;
    listeners.clear();
    recentSpikeTimes = [];
}

/**
 * Register a callback to be called when a shake is detected.
 * Returns an unsubscribe function.
 */
export function onShake(callback: ShakeCallback): () => void {
    listeners.add(callback);
    return () => listeners.delete(callback);
}
