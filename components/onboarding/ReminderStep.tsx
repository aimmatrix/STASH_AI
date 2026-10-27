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
// state stays 'none' until "Allow" shows the Android 13 prompt.
//
// Only an account that has just finished onboarding gets here with something
// to do (D4: accounts that were already onboarded keep the one-off check-in).
// PlanOnboardingFlow also completes through this step when savePlan finds the
// account already onboarded (a returning user who signed in on the save
// screen); it passes `planSaved = false` and the step finishes at once without
// asking or scheduling anything. So does an account that already has a
// reminder stored on this device: its choice stands, and Home's focus restore
// reschedules it. Account age plays no part: a half-onboarded account from
// weeks ago that finishes the plan now gets the reminder and the ask like a
// new one (it is also outside the lifecycle cohort's 18 days).
//
// The step counts against Home's pre-prompt budget only once the student
// answers it (Allow or Not now). An app killed on this step reopens on Home,
// which sets up the quiet reminder and can still offer the full ask once.
//
// Departures from BUILD_SPEC §6 W4.6/W4.7, listed for the W11 runbook and
// the user's sign-off:
//   - The two skips above (the spec runs the mount for every userId).
//   - An anonymous session is treated like no user: the step finishes at once
//     and sets up nothing, because an anonymous id must never own a reminder
//     or a push token. It cannot happen in practice (PlanOnboardingFlow signs
//     the anonymous session out before the plan is saved to a real account).
//   - When the mount leaves the device able to deliver (quiet), the push token
//     is registered here. AuthContext registers at SIGNED_IN, which runs
//     before quiet permission exists, so without this a quiet user who taps
//     "Not now" has no push_tokens row until the next foreground and misses
//     lifecycle-push's d1_log.
//   - app/(auth)/onboarding.tsx wraps this step in a top-edge-only
//     SafeAreaView: PlanFooter already pads the bottom inset.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { accent } from '../../constants/designTokens';
import { useAuth } from '../../context/AuthContext';
import { Analytics } from '../../lib/analytics';
import { DEFAULT_REMINDER, ensureDefaultLoggingReminder, loadLoggingReminder } from '../../lib/loggingReminder';
import {
    canDeliver,
    getNotificationPermissionState,
    requestFullPermission,
    syncNotificationStateToProfile,
    type NotificationPermissionState,
} from '../../lib/notificationPermission';
import { recordPrepromptShown } from '../../lib/notificationPrePromptState';
import { registerPushToken, scheduleTrialEndingReminder } from '../../lib/notificationService';
import { dayMonthLabel } from '../../lib/trialDates';
import { Text } from '../Text';
import { PlanButton, PlanFooter } from './plan/ui/PlanFooter';
import { tf } from './plan/ui/format';
import { planStyles as p } from './plan/ui/planStyles';

export interface ReminderStepProps {
    /** savePlan's answer: false = the account was already onboarded, nothing to set up. */
    planSaved: boolean;
    /**
     * A free trial the offer step just started. The screen says Pro is on and
     * until when, and the "2 days left" push is scheduled as soon as the
     * device can deliver it (the offer step's own attempt is a no-op without
     * permission, which this step is the first to ask for).
     */
    trial?: { days: number | null; endsAt: string | null } | null;
    /** botOnboarding: the bot's name from sign-up, so the question is the bot's ("Want Bix to remind you…"). Copy only. */
    botName?: string | null;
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

export function ReminderStep({ planSaved, trial = null, onFinish, botName = null }: ReminderStepProps) {
    const { user } = useAuth();
    // An anonymous session never owns a reminder or a push token.
    const userId = user && user.is_anonymous !== true ? user.id : undefined;
    const [state, setState] = useState<NotificationPermissionState | null>(null);
    const [busy, setBusy] = useState(false);

    // Idempotent (one notification id) and a no-op without permission, so it
    // is safe to call at every point the device may have become able to
    // deliver. Read through a ref so the mount effect never re-runs for it.
    const trialRef = useRef(trial);
    trialRef.current = trial;
    const scheduleTrial = useCallback(() => {
        const t = trialRef.current;
        if (t) void scheduleTrialEndingReminder({ trialDays: t.days }).catch(() => {});
    }, []);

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
            // Nothing to set up: an account that was already onboarded (D4),
            // or one whose reminder choice is already stored on this device.
            const alreadySet = !planSaved
                || (await loadLoggingReminder(userId).catch(() => null)) !== null;
            if (alreadySet) {
                const current = await getNotificationPermissionState();
                if (canDeliver(current)) scheduleTrial();
                if (!alive) return;
                trackStep('skipped', current);
                finish();
                return;
            }
            const s = await ensureDefaultLoggingReminder(userId, { askQuiet: true });
            // Quiet permission arrived after AuthContext's sign-in attempt, so
            // register now; lifecycle pushes read push_tokens.
            if (canDeliver(s)) {
                void registerPushToken(userId).catch(() => {});
                scheduleTrial();
            }
            if (!alive) return;
            if (s === 'full' || s === 'denied') {
                trackStep('skipped', s);
                finish();
                return;
            }
            setState(s);
        })().catch(() => {
            // None of the calls above throw; if one ever does, the blank
            // screen must not become a dead end.
            if (alive) finish();
        });
        return () => { alive = false; };
    }, [userId, planSaved, finish, scheduleTrial]);

    const allow = useCallback(async () => {
        if (!userId || busy) return;
        setBusy(true);
        let s: NotificationPermissionState = state ?? 'none';
        try {
            // This screen is the notification ask; once answered it counts
            // against Home's pre-prompt budget so the two never double up.
            await recordPrepromptShown();
            s = await requestFullPermission();
            if (canDeliver(s)) {
                // A no-op restore when the quiet default is already stored;
                // schedules 20:30 for an Android user who just allowed.
                await ensureDefaultLoggingReminder(userId, { askQuiet: false });
                void registerPushToken(userId).catch(() => {});
                scheduleTrial();
            }
            void syncNotificationStateToProfile(userId);
        } catch {
            // Never trap the last sign-up step behind a permission error.
        }
        trackStep('allow', s);
        finish();
    }, [userId, busy, state, finish, scheduleTrial]);

    const notNow = useCallback(() => {
        if (busy) return;
        trackStep('not_now', state ?? 'none');
        void recordPrepromptShown().catch(() => {});
        finish();
    }, [busy, state, finish]);

    if (!userId || state === null) return <View style={styles.blank} />;

    const time = new Date(2000, 0, 1, DEFAULT_REMINDER.hour, DEFAULT_REMINDER.minute)
        .toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

    return (
        <View style={p.screen}>
            <ScrollView style={p.scroll} contentContainerStyle={p.scrollContent} showsVerticalScrollIndicator={false}>
                {trial ? (
                    <View style={[p.panel, styles.proOn]}>
                        <View style={styles.proOnIcon}>
                            <Check size={16} color={accent.light} strokeWidth={3} />
                        </View>
                        <View style={p.rowFill}>
                            <Text style={p.bodyStrong}>Pro is on</Text>
                            {trial.endsAt && Number.isFinite(Date.parse(trial.endsAt)) ? (
                                <Text style={p.label} translate={false}>
                                    {tf('Free until {date}', { '{date}': dayMonthLabel(new Date(trial.endsAt)) })}
                                </Text>
                            ) : null}
                        </View>
                    </View>
                ) : null}
                <View style={p.stack10}>
                    <Text style={p.h1} translate={false}>
                        {state === 'quiet'
                            // Quiet permission: the reminder is already scheduled.
                            ? (botName
                                ? tf('{name} will remind you at {time} to log today.', { '{name}': botName, '{time}': time })
                                : tf('We’ll remind you at {time} to log today.', { '{time}': time }))
                            // Nothing can be delivered yet, so nothing is scheduled.
                            : (botName
                                ? tf('Want {name} to remind you at {time} to log today?', { '{name}': botName, '{time}': time })
                                : tf('Want a reminder at {time} to log today?', { '{time}': time }))}
                    </Text>
                    <Text style={p.body16}>
                        {state === 'quiet'
                            ? 'Allow notifications so the reminder shows on your lock screen. You can change the time in Profile.'
                            : 'Allow notifications so we can remind you.'}
                    </Text>
                    {trial ? (
                        <Text style={p.body16}>
                            {state === 'quiet'
                                // Quiet permission delivers: the push is already scheduled.
                                ? 'We’ll also tell you 2 days before your free trial ends.'
                                : 'Allow notifications and we’ll also tell you 2 days before your free trial ends.'}
                        </Text>
                    ) : null}
                </View>
            </ScrollView>
            <PlanFooter>
                <PlanButton ph-label="onboarding.notif-allow" title="Allow notifications" onPress={() => void allow()} disabled={busy} />
                {busy ? null : <PlanButton ph-label="onboarding.notif-skip" title="Not now" onPress={notNow} variant="quiet" />}
            </PlanFooter>
        </View>
    );
}

const styles = StyleSheet.create({
    blank: { flex: 1, backgroundColor: '#0b1220' },
    proOn: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
    proOnIcon: {
        width: 32, height: 32, borderRadius: 16,
        backgroundColor: accent.washStrong,
        alignItems: 'center', justifyContent: 'center',
    },
});

export default ReminderStep;
