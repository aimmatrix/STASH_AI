import { AppState, AppStateStatus } from 'react-native';
import { Accelerometer } from 'expo-sensors';
import * as Notifications from 'expo-notifications';

// Acceleration magnitude threshold to classify as a shake (in G — 1G = 9.8 m/s²)
const SHAKE_THRESHOLD = 1.8;
// Minimum ms between consecutive shake triggers (debounce)
const SHAKE_COOLDOWN_MS = 1200;
// Longer cooldown for background notifications to avoid spam
const BACKGROUND_COOLDOWN_MS = 5000;

type ShakeCallback = () => void;

let lastShakeAt = 0;
let lastBackgroundShakeAt = 0;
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
    // Subtract gravity (device at rest reads ~1G on one axis)
    const magnitude = Math.sqrt(x * x + y * y + z * z);

    if (magnitude > SHAKE_THRESHOLD) {
        const now = Date.now();
        if (now - lastShakeAt > SHAKE_COOLDOWN_MS) {
            lastShakeAt = now;
            if (isAppActive) {
                // App is in foreground — trigger the in-app modal
                listeners.forEach((cb) => cb());
            } else {
                // App is in background — send a notification
                sendQuickExpenseNotification();
            }
        }
    }
}

function handleAppStateChange(nextState: AppStateStatus) {
    isAppActive = nextState === 'active';
}

/**
 * Start listening for shake gestures. Safe to call multiple times.
 */
export function startShakeDetector(): void {
    if (subscription) return; // already running
    Accelerometer.setUpdateInterval(100); // 10 Hz — enough to catch a shake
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
}

/**
 * Register a callback to be called when a shake is detected.
 * Returns an unsubscribe function.
 */
export function onShake(callback: ShakeCallback): () => void {
    listeners.add(callback);
    return () => listeners.delete(callback);
}
