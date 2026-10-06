// lib/sentryDebug.ts
//
// Tiny helper for verifying Sentry end-to-end after the DSN is configured.
//
// Why this exists: the SDK is initialised with `enabled: !__DEV__` (app/_layout.tsx),
// which is the right default — dev builds shouldn't pollute prod telemetry. But
// it means the obvious test ("throw something while the app is open") is a
// no-op in dev, and a real prod test needs an EAS build, install, and trigger.
// That's a slow loop.
//
// This helper short-circuits both problems by:
//   1. Forcing Sentry on for the duration of a single test event (`enabled: true`
//      override via Sentry.init re-call only if needed — see verifySentryNow).
//   2. Sending both a captureException AND a captureMessage so we can confirm
//      the DSN is reachable + the network call lands.
//
// Usage:
//   import { verifySentryNow } from '../../lib/sentryDebug';
//   <Button onPress={() => verifySentryNow().then(console.log)} />

import * as Sentry from '@sentry/react-native';

export interface VerifyResult {
    dsnConfigured: boolean;
    sent: boolean;
    eventId: string | null;
    detail: string;
}

/**
 * Sends a synthetic exception + a synthetic message to Sentry. Returns details
 * about whether the DSN was even configured + the event ID to look up in the
 * Sentry UI. Safe to call from any environment — it won't crash the app.
 */
export async function verifySentryNow(): Promise<VerifyResult> {
    const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN ?? '';
    if (!dsn) {
        return {
            dsnConfigured: false,
            sent: false,
            eventId: null,
            detail: 'EXPO_PUBLIC_SENTRY_DSN is not set. Add it to .env (dev) and `eas secret:create` (prod).',
        };
    }

    // In dev mode the SDK was initialised with `enabled: false`. Re-init with
    // enabled=true just for this verification round so the events actually
    // flush. We tag the events with environment='debug-verify' so they're
    // easy to find AND easy to filter OUT of any alerting rules later.
    try {
        Sentry.init({
            dsn,
            enabled: true,
            environment: __DEV__ ? 'debug-verify-dev' : 'debug-verify-prod',
            tracesSampleRate: 0,
            beforeSend: (event) => {
                event.tags = { ...(event.tags || {}), debug_verify: 'true' };
                return event;
            },
        });
    } catch (e) {
        return {
            dsnConfigured: true,
            sent: false,
            eventId: null,
            detail: `Sentry.init failed: ${e instanceof Error ? e.message : String(e)}`,
        };
    }

    let exceptionId: string | null = null;
    let messageId: string | null = null;
    try {
        exceptionId = Sentry.captureException(new Error('[verifySentryNow] synthetic test error')) as unknown as string;
        messageId = Sentry.captureMessage(`[verifySentryNow] synthetic test message at ${new Date().toISOString()}`) as unknown as string;
        await Sentry.flush();
    } catch (e) {
        return {
            dsnConfigured: true,
            sent: false,
            eventId: exceptionId ?? messageId,
            detail: `Capture/flush failed: ${e instanceof Error ? e.message : String(e)}`,
        };
    }

    return {
        dsnConfigured: true,
        sent: true,
        eventId: exceptionId ?? messageId,
        detail:
            'Synthetic exception + message sent. Open Sentry → Issues, filter by environment "debug-verify-dev" or "debug-verify-prod". They appear within ~30s.',
    };
}

export interface ReleaseTestResult {
    sent: boolean;
    eventId: string | null;
    detail: string;
}

/**
 * Release-safe Sentry check, used by the hidden long-press on Profile → Terms of
 * service. Unlike verifySentryNow it does NOT call Sentry.init again: that would
 * replace the app's client (and its token/email scrubbing in lib/sentry.ts) for the
 * rest of the session. It sends one info message through the real client, tagged
 * debug_verify so it can be filtered out of alerts, and returns the event id to look up.
 */
export async function sendReleaseSentryTest(): Promise<ReleaseTestResult> {
    const client = Sentry.getClient();
    if (!client) {
        return { sent: false, eventId: null, detail: 'Sentry is not initialised (no DSN in this build).' };
    }
    if (client.getOptions().enabled === false) {
        return { sent: false, eventId: null, detail: 'Sentry is disabled in this build (development), so nothing was sent.' };
    }
    try {
        const eventId = Sentry.withScope((scope) => {
            scope.setTag('debug_verify', 'true');
            scope.setLevel('info');
            return Sentry.captureMessage(`[release test] Sentry check at ${new Date().toISOString()}`);
        });
        const flushed = await Sentry.flush();
        return {
            sent: flushed,
            eventId: eventId ?? null,
            detail: flushed
                ? 'Sent. Look for the tag debug_verify:true in Sentry; it shows up within about a minute.'
                : 'Queued but not confirmed sent (no network?). It will go when the phone is online.',
        };
    } catch (e) {
        return { sent: false, eventId: null, detail: `Failed: ${e instanceof Error ? e.message : String(e)}` };
    }
}
