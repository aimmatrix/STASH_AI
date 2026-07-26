// lib/solon/callForegroundService.ts
//
// Keeps a Solon voice call alive on Android after the user leaves the app.
//
// iOS needs nothing here: UIBackgroundModes:["audio"] plus a PlayAndRecord
// session is enough for both playback and capture to continue. Android is
// stricter — since Android 11 the microphone goes silent for any process that
// isn't in the foreground, so a backgrounded call would keep "listening" to a
// dead stream forever. A foreground service with type `microphone` is the only
// supported way to keep capturing, and from Android 14 it must ALSO be declared
// in the manifest (see plugins/withSolonCallForegroundService.js).
//
// The service exists purely to hold that privilege. The call loop itself still
// runs on the normal JS thread — the "task" below is an inert promise that we
// resolve on stop, not a polling loop, so it costs nothing while it waits.
//
// Every entry point is failure-tolerant on purpose: if the service can't start
// (permission refused, OEM restriction, library missing), the call must carry
// on exactly as it does today — foreground-only — rather than dying at the
// point the user backgrounds it.

import { Platform } from 'react-native';

import { translateUiString } from '../i18n/translationStore';

/** Deep link fired when the user taps the ongoing-call notification. */
const CALL_LINKING_URI = 'stashai://solon-call';

let resolveKeepAlive: (() => void) | null = null;
let starting: Promise<boolean> | null = null;
let running = false;

/**
 * The library is Android-only in practice and is a native module, so it is
 * required lazily. On a platform or build where it isn't linked, this returns
 * null and every call below degrades to a no-op instead of throwing at import
 * time (which would take the whole call screen down).
 */
function loadBackgroundService(): typeof import('react-native-background-actions').default | null {
    if (Platform.OS !== 'android') return null;
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('react-native-background-actions').default;
    } catch {
        return null;
    }
}

/** Inert keep-alive: stays pending until stopCallForegroundService resolves it. */
async function keepAliveTask(): Promise<void> {
    await new Promise<void>((resolve) => {
        resolveKeepAlive = resolve;
    });
}

/**
 * Start the ongoing-call foreground service. Idempotent, never throws.
 * Returns true when the service is actually running (Android only).
 */
export async function startCallForegroundService(): Promise<boolean> {
    if (Platform.OS !== 'android') return false;
    if (running) return true;
    if (starting) return starting;

    starting = (async () => {
        const BackgroundService = loadBackgroundService();
        if (!BackgroundService) return false;
        try {
            await BackgroundService.start(keepAliveTask, {
                taskName: 'SolonCall',
                taskTitle: translateUiString('Call with Solon'),
                taskDesc: translateUiString('Tap to return to your call'),
                taskIcon: { name: 'ic_launcher', type: 'mipmap' },
                color: '#10B981',
                linkingURI: CALL_LINKING_URI,
                // The whole point: without this the runtime request is for a
                // plain dataSync service and the mic stays muted.
                foregroundServiceType: ['microphone'],
            });
            running = true;
            return true;
        } catch {
            // Degrade to foreground-only calling rather than failing the call.
            resolveKeepAlive = null;
            running = false;
            return false;
        }
    })();

    try {
        return await starting;
    } finally {
        starting = null;
    }
}

/**
 * Stop the service and release the keep-alive task. Idempotent, never throws —
 * safe to call from call teardown and from an unmount cleanup in the same exit.
 */
export async function stopCallForegroundService(): Promise<void> {
    if (Platform.OS !== 'android') return;
    // Resolve first so the task promise settles even if stop() below throws;
    // otherwise a failed stop would strand the task pending forever and the
    // next call's start() would find a task already registered.
    resolveKeepAlive?.();
    resolveKeepAlive = null;
    if (!running && !starting) return;
    running = false;
    const BackgroundService = loadBackgroundService();
    if (!BackgroundService) return;
    try {
        await BackgroundService.stop();
    } catch {
        // Best-effort — a failed stop must never block hanging up.
    }
}

/** True while the ongoing-call service is held (Android only). */
export function isCallForegroundServiceRunning(): boolean {
    return running;
}

/**
 * Whether the call loop can actually keep running once the app is backgrounded.
 *
 * `backgroundAudioSupported` (from solonCall's probe) is necessary but NOT
 * sufficient on Android. The probe only asks expo-av whether it will accept
 * staysActiveInBackground — iOS rejects that without UIBackgroundModes:["audio"],
 * which is what makes the probe meaningful there. Android accepts it
 * unconditionally, so the probe comes back true on every Android build even
 * though the OS will still mute the microphone the moment the process leaves the
 * foreground. Holding the audio session is not the same as being allowed to
 * record.
 *
 * So on Android the honest answer is "only while we hold the microphone
 * foreground service". Without it we must keep the original pause-and-resume
 * behaviour, or the call would sit in `listening` against a dead input stream
 * until the no-speech tally quietly hung up on the user.
 */
export function canContinueCallInBackground(backgroundAudioSupported: boolean): boolean {
    if (!backgroundAudioSupported) return false;
    if (Platform.OS === 'android') return running;
    return true;
}
