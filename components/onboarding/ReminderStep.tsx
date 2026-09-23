// components/onboarding/ReminderStep.tsx
//
// The last sign-up step (PLAN step 7, decision D14). On mount it asks iOS for
// QUIET (provisional) permission, which shows no pop-up, and schedules the
// daily 8:30pm reminder straight away, so every new account has one. The
// screen then offers one thing: "Allow notifications", the real OS prompt, so
// the reminder also shows on the lock screen. "Not now" keeps the quiet one.
//
// Nothing to offer (already full, or denied, which only Settings can undo)
// means the step finishes without rendering. Android has no quiet level: the
// state stays 'none' until "Allow" shows the Android 13 prompt. In 'none'
// nothing is scheduled yet, so the headline is an offer, not a promise.
//
// Deliberate departures from BUILD_SPEC §6 W4.6/W4.7 (recorded for W11):
//   - An anonymous session is treated like no user: the step finishes at once
//     and sets up nothing, because an anonymous id must never own a reminder
//     or a push token. It cannot happen in practice (PlanOnboardingFlow signs
//     the anonymous session out before the plan is saved to a real account).
//   - When the mount leaves the device able to deliver (quiet), the push token
//     is registered here. AuthContext registers at SIGNED_IN, which runs
//     before quiet permission exists, so without this a quiet user who taps
//     "Not now" has no push_tokens row until the next foreground and misses
//     lifecycle-push's d1_log.
//   - The headline says "every day" (the trigger is DAILY, and a sign-up after
//     20:30 gets its first reminder tomorrow) and is an offer in 'none'.
//   - app/(auth)/onboarding.tsx wraps this step in a top-edge-only
//     SafeAreaView: PlanFooter already pads the bottom inset.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { Analytics } from '../../lib/analytics';
import { DEFAULT_REMINDER, ensureDefaultLoggingReminder } from '../../lib/loggingReminder';
import {
    canDeliver,
    requestFullPermission,
    syncNotificationStateToProfile,
    type NotificationPermissionState,
} from '../../lib/notificationPermission';
import { recordPrepromptShown } from '../../lib/notificationPrePromptState';
import { registerPushToken } from '../../lib/notificationService';
import { Text } from '../Text';
import { PlanButton, PlanFooter } from './plan/ui/PlanFooter';
import { tf } from './plan/ui/format';
import { planStyles as p } from './plan/ui/planStyles';

export interface ReminderStepProps {
    onFinish(): void;
}

type Action = 'allow' | 'not_now' | 'skipped';

function trackStep(action: Action, state: NotificationPermissionState) {
    try {
        Analytics.onboardingReminderStep({ action, state });
    } catch {
        // analytics must never block finishing sign-up
    }
}

export function ReminderStep({ onFinish }: ReminderStepProps) {
    const { user } = useAuth();
    // An anonymous session never owns a reminder or a push token.
    const userId = user && user.is_anonymous !== true ? user.id : undefined;
    const [state, setState] = useState<NotificationPermissionState | null>(null);
    const [busy, setBusy] = useState(false);

    // The parent re-creates onFinish on every render; the step must still
    // finish exactly once.
    const onFinishRef = useRef(onFinish);
    onFinishRef.current = onFinish;
    const finished = useRef(false);
    const finish = useCallback(() => {
        if (finished.current) return;
        finished.current = true;
        onFinishRef.current();
    }, []);

    useEffect(() => {
        if (!userId) { finish(); return; }
        let alive = true;
        (async () => {
            // This screen is the notification ask; count it against the same
            // budget as Home's pre-prompt so the two never double up.
            await recordPrepromptShown();
            const s = await ensureDefaultLoggingReminder(userId, { askQuiet: true });
            // Quiet permission arrived after AuthContext's sign-in attempt, so
            // register now; lifecycle pushes read push_tokens.
            if (canDeliver(s)) void registerPushToken(userId).catch(() => {});
            if (!alive) return;
            if (s === 'full' || s === 'denied') {
                trackStep('skipped', s);
                finish();
                return;
            }
            setState(s);
        })().catch(() => {
            // Both calls above never throw; if one ever does, the blank
            // screen must not become a dead end.
            if (alive) finish();
        });
        return () => { alive = false; };
    }, [userId, finish]);

    const allow = useCallback(async () => {
        if (!userId || busy) return;
        setBusy(true);
        let s: NotificationPermissionState = state ?? 'none';
        try {
            s = await requestFullPermission();
            if (canDeliver(s)) {
                // A no-op restore when the quiet default is already stored;
                // schedules 20:30 for an Android user who just allowed.
                await ensureDefaultLoggingReminder(userId, { askQuiet: false });
                void registerPushToken(userId).catch(() => {});
            }
            void syncNotificationStateToProfile(userId);
        } catch {
            // Never trap the last sign-up step behind a permission error.
        }
        trackStep('allow', s);
        finish();
    }, [userId, busy, state, finish]);

    const notNow = useCallback(() => {
        if (busy) return;
        trackStep('not_now', state ?? 'none');
        finish();
    }, [busy, state, finish]);

    if (!userId || state === null) return <View style={styles.blank} />;

    const time = new Date(2000, 0, 1, DEFAULT_REMINDER.hour, DEFAULT_REMINDER.minute)
        .toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

    return (
        <View style={p.screen}>
            <ScrollView style={p.scroll} contentContainerStyle={p.scrollContent} showsVerticalScrollIndicator={false}>
                <View style={p.stack10}>
                    <Text style={p.h1} translate={false}>
                        {state === 'quiet'
                            ? tf('We’ll remind you every day at {time} to log what you spent.', { '{time}': time })
                            : tf('Want a reminder every day at {time}?', { '{time}': time })}
                    </Text>
                    <Text style={p.body16}>
                        {state === 'quiet'
                            ? 'Allow notifications so the reminder shows on your lock screen. You can change the time in Profile.'
                            : 'Allow notifications so we can remind you.'}
                    </Text>
                </View>
            </ScrollView>
            <PlanFooter>
                <PlanButton title="Allow notifications" onPress={() => void allow()} disabled={busy} />
                {busy ? null : <PlanButton title="Not now" onPress={notNow} variant="quiet" />}
            </PlanFooter>
        </View>
    );
}

const styles = StyleSheet.create({
    blank: { flex: 1, backgroundColor: '#0b1220' },
});

export default ReminderStep;
