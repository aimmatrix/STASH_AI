// components/dashboard/RemindersOffBanner.tsx
//
// The way back for someone who said "Don't Allow" to notifications: their
// daily reminder can't reach them, and only Settings can undo that. One
// quiet card on Home, one action (Open Settings), and an X that hides it for
// 14 days. Inline in the stack, never an overlay.
//
// Shows only when ALL hold:
//   - only Settings can turn notifications on: readNotificationAsk() says
//     'settings' (permission 'denied' and the OS won't ask again). Android 13+
//     reports a never-asked app, and one denied once, as 'denied' with
//     canAskAgain true. That is 'ask', and Home's notification pre-prompt
//     (same readNotificationAsk) asks them in the app instead, like a
//     never-asked iOS user. iOS reports canAskAgain false for every real
//     denial;
//   - the caller isn't hiding it (`hidden`: the pre-prompt is up, or the
//     account is in its quiet first days);
//   - the user hasn't turned the reminder off themselves (a stored
//     `enabled: false` means they don't want it, so there is nothing to fix);
//   - the 14-day "Hide for now" snooze has run out.
// Re-checked on every focus and whenever the app comes back to the
// foreground, so returning from Settings with notifications on hides it.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { BellOff } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as Notifications from 'expo-notifications';
import { AppState, Linking } from 'react-native';
import { QUIET, QuietNotice } from './QuietCard';
import { SlotCard } from './SlotCard';
import { Analytics } from '../../lib/analytics';
import { translateUiString } from '../../lib/i18n/translationStore';
import { loadLoggingReminder } from '../../lib/loggingReminder';
import {
    getNotificationPermissionState,
    type NotificationPermissionState,
} from '../../lib/notificationPermission';

export const REMINDERS_OFF_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

export function remindersOffHiddenUntilKey(userId: string): string {
    return `reminders-off-banner:hidden-until:v1:${userId}`;
}

async function readHiddenUntil(userId: string): Promise<number> {
    try {
        const raw = await AsyncStorage.getItem(remindersOffHiddenUntilKey(userId));
        const until = raw ? Number(raw) : 0;
        return Number.isFinite(until) ? until : 0;
    } catch {
        return 0;
    }
}

/**
 * What the app can do about notifications right now:
 *   'ask'      the OS dialog can still appear: 'none', 'quiet' (iOS
 *              provisional), or 'denied' while the OS says it can ask again
 *              (Android 13+ before the first answer, or after one "Don't allow");
 *   'settings' only Settings can turn them on ('denied', can't ask again);
 *   'on'       full permission, nothing to do.
 * Home's pre-prompt runs on 'ask' and this banner on 'settings'.
 */
export type NotificationAsk = 'ask' | 'settings' | 'on';

export function notificationAskOf(
    state: NotificationPermissionState,
    canAskAgain?: boolean | null,
): NotificationAsk {
    if (state === 'full') return 'on';
    if (state === 'denied') return canAskAgain === true ? 'ask' : 'settings';
    return 'ask';
}

/**
 * readNotificationAsk: the state from lib/notificationPermission, plus the OS's
 * canAskAgain when that state is 'denied'. An unreadable canAskAgain counts as
 * "can't ask" (what iOS reports for every denial). Never throws.
 */
export async function readNotificationAsk(): Promise<NotificationAsk> {
    let state: NotificationPermissionState = 'none';
    try {
        state = await getNotificationPermissionState();
    } catch {
        state = 'none';
    }
    if (state !== 'denied') return notificationAskOf(state);
    let canAskAgain: boolean | undefined;
    try {
        canAskAgain = (await Notifications.getPermissionsAsync())?.canAskAgain;
    } catch {
        canAskAgain = undefined;
    }
    return notificationAskOf(state, canAskAgain);
}

/**
 * Whether the banner is due for this user, ignoring the caller's `hidden`.
 * Never throws: any failure keeps the banner hidden.
 */
export async function isRemindersOffBannerDue(userId: string, now: number = Date.now()): Promise<boolean> {
    try {
        if (!userId) return false;
        // Only a denial that Settings alone can undo (see the header).
        if ((await readNotificationAsk()) !== 'settings') return false;
        const reminder = await loadLoggingReminder(userId);
        if (reminder?.enabled === false) return false;
        return now >= (await readHiddenUntil(userId));
    } catch {
        return false;
    }
}

export interface RemindersOffBannerProps {
    userId: string;
    /** True wins: the banner stays hidden whatever the checks say. */
    hidden?: boolean;
    /** Focused Home: draw the slot card (outlined button, X) instead of the banner. */
    focused?: boolean;
    /** Focused Home: the slot gives the card its place. False keeps the card
     *  mounted (the slot measures it) but records no "shown" event. */
    active?: boolean;
    /** Focused Home: called after the X, so the slot stays empty this visit. */
    onDismiss?: () => void;
}

export function RemindersOffBanner({ userId, hidden = false, focused = false, active = true, onDismiss }: RemindersOffBannerProps) {
    const [due, setDue] = useState(false);
    // A slower check must never overwrite a newer one (account switch, focus
    // then foreground in quick succession).
    const genRef = useRef(0);

    const check = useCallback(async () => {
        const gen = ++genRef.current;
        const next = await isRemindersOffBannerDue(userId);
        if (gen === genRef.current) setDue(next);
    }, [userId]);

    // A different account starts hidden until its own check lands.
    useEffect(() => {
        setDue(false);
        void check();
        return () => { genRef.current += 1; };
    }, [check]);

    useFocusEffect(useCallback(() => { void check(); }, [check]));

    useEffect(() => {
        const sub = AppState.addEventListener('change', (status) => {
            if (status === 'active') void check();
        });
        return () => sub.remove();
    }, [check]);

    const visible = due && !hidden;

    // Once per time it becomes visible, not once per render or re-check.
    const counted = visible && active;
    useEffect(() => {
        if (counted) Analytics.remindersOffBannerShown();
    }, [counted]);

    const handleOpenSettings = useCallback(() => {
        Analytics.remindersOffBannerTapped({ action: 'settings' });
        void Linking.openSettings().catch(() => {});
    }, []);

    const handleHide = useCallback(() => {
        Analytics.remindersOffBannerTapped({ action: 'hide' });
        genRef.current += 1; // drop any in-flight check that would re-show it
        setDue(false);
        AsyncStorage.setItem(
            remindersOffHiddenUntilKey(userId),
            String(Date.now() + REMINDERS_OFF_SNOOZE_MS),
        ).catch(() => {});
        onDismiss?.();
    }, [userId, onDismiss]);

    if (!visible) return null;

    if (focused) {
        return (
            <SlotCard
                title="Reminders are off"
                detail="Turn them on in Settings so Stash can remind you to log."
                actions={[{
                    label: 'Open Settings',
                    onPress: handleOpenSettings,
                    phLabel: 'home.slot-reminders-off',
                    testID: 'reminders-off-banner-settings',
                }]}
                onDismiss={handleHide}
                dismissLabel={translateUiString('Hide for now')}
                dismissPhLabel="home.slot-reminders-off-dismiss"
                testID="reminders-off-banner"
                dismissTestID="reminders-off-banner-hide"
            />
        );
    }

    return (
        <QuietNotice
            icon={BellOff}
            iconColor={QUIET.warn}
            title="Reminders are off"
            detail="Turn them on in Settings so Stash can remind you to log."
            action="Open Settings"
            onPress={handleOpenSettings}
            onDismiss={handleHide}
            dismissLabel={translateUiString('Hide for now')}
            testID="reminders-off-banner"
            pressTestID="reminders-off-banner-settings"
            dismissTestID="reminders-off-banner-hide"
        />
    );
}

export default RemindersOffBanner;
