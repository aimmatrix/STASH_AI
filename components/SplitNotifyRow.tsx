// components/SplitNotifyRow.tsx
//
// "Get a notification when people pay · Turn on", on an open split bill.
//
// The proof, paid and confirmed pushes are all sent, but a phone that never
// answered the OS prompt shows none of them (a reinstall resets it, and the
// dashboard's one-off ask is easy to wave away at a moment it means nothing).
// On an open bill the reason is obvious, so this is where we ask.
//
// Shown while the phone can't put a banner on screen but could still be asked:
// never asked ('none', which includes Android's not-yet-asked "denied"), or
// iOS quiet delivery ('quiet' — arrives silently in Notification Centre, which
// is its own kind of "I never saw it"). One real answer and it is gone for
// good: a "no" is respected, and Profile → Notifications is the way back.

import { Bell } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';

import { track } from '../lib/analytics';
import { translateUiString } from '../lib/i18n/translationStore';
import {
    getNotificationPermissionState,
    requestFullPermission,
    type NotificationPermissionState,
} from '../lib/notificationPermission';
import { registerPushToken, supportsLocalNotifications } from '../lib/notificationService';
import { Pressable } from './Pressable';
import { Text } from './Text';

interface Props {
    userId: string;
    /** 'owed': others owe the viewer. 'owing': the viewer waits on the organiser. */
    role: 'owed' | 'owing';
}

const ASKABLE: NotificationPermissionState[] = ['none', 'quiet'];

export function SplitNotifyRow({ userId, role }: Props) {
    const [state, setState] = useState<NotificationPermissionState | null>(null);
    const [asking, setAsking] = useState(false);

    useEffect(() => {
        if (!supportsLocalNotifications()) return;
        let alive = true;
        const check = () => {
            getNotificationPermissionState()
                .then((s) => { if (alive) setState(s); })
                .catch(() => {});
        };
        check();
        // Turning notifications on in Settings happens outside the app.
        const sub = AppState.addEventListener('change', (next) => {
            if (next === 'active') check();
        });
        return () => {
            alive = false;
            sub.remove();
        };
    }, []);

    const turnOn = useCallback(async () => {
        setAsking(true);
        const result = await requestFullPermission();
        try { track('notif_permission_result', { status: result, source: 'split_bill' }); } catch { /* best-effort */ }
        setState(result);
        setAsking(false);
        // Register now, not at the next cold start, so the very next payment on
        // this bill reaches the phone. In the background: the row is already
        // gone, and registration can take a retry.
        if (result === 'full') registerPushToken(userId).catch(() => {});
    }, [userId]);

    if (!state || !ASKABLE.includes(state)) return null;

    const label = translateUiString(
        role === 'owed'
            ? 'Get a notification when people pay'
            : 'Get a notification when your payment is confirmed',
    );

    return (
        <Pressable
            style={[styles.row, asking && styles.rowBusy]}
            onPress={turnOn}
            disabled={asking}
            accessibilityRole="button"
            accessibilityLabel={`${label}. ${translateUiString('Turn on')}`}
        >
            <Bell size={16} color="#10B981" />
            <Text style={styles.text} translate={false}>{label}</Text>
            <Text style={styles.cta}>{translateUiString('Turn on')}</Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row', alignItems: 'center', gap: 10,
        paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12,
        backgroundColor: '#1F2937', borderWidth: StyleSheet.hairlineWidth, borderColor: '#374151',
    },
    rowBusy: { opacity: 0.6 },
    text: { flex: 1, color: '#F9FAFB', fontSize: 13, fontWeight: '500' },
    cta: { color: '#10B981', fontSize: 13, fontWeight: '700' },
});
