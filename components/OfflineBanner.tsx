import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, DeviceEventEmitter, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from './Pressable';
import { translateUiString } from '../lib/i18n/translationStore';
import {
    AlertCircle,
    CheckCircle2,
    RefreshCw,
    WifiOff,
} from 'lucide-react-native';
import { Text } from './Text';
import { useNetwork } from '../context/NetworkContext';
import {
    OFFLINE_QUEUE_CHANGED_EVENT,
    OFFLINE_SYNC_STATUS_EVENT,
    type OfflineSyncStatus,
} from '../lib/offlineEvents';
import {
    deriveOfflineBannerState,
    reconcileSyncStatusWithPending,
} from '../lib/offlineBannerState';
import { flushQueueSafe } from '../lib/offlineQueue';
import { supabase } from '../lib/supabase';

// Comfortably past the tallest possible banner (Dynamic Island inset + two
// text lines) so the hide position is fully offscreen on every device.
const HIDDEN_Y = -140;
/** How long a "synced" confirmation stays up before clearing itself. */
const SUCCESS_DISMISS_MS = 2800;
/** Parked rows are a warning, so they linger longer than a success tick. */
const PARKED_DISMISS_MS = 6000;

export const OfflineBanner: React.FC = () => {
    const { isOnline, pendingCount, refreshPendingCount } = useNetwork();
    const insets = useSafeAreaInsets();
    const slideAnim = useState(() => new Animated.Value(HIDDEN_Y))[0];
    const [syncStatus, setSyncStatus] = useState<OfflineSyncStatus>({ phase: 'idle' });
    const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const failureHadPendingRef = useRef(false);
    const [retrying, setRetrying] = useState(false);
    // Unknown starts motionless so a reduce-motion user never sees a startup
    // slide before the asynchronous accessibility preference resolves.
    const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);

    const bannerState = deriveOfflineBannerState({
        isOnline,
        pendingCount,
        syncStatus,
        retrying,
    });
    const { phase, message, canRetry } = bannerState;
    const showBanner = phase !== 'hidden';

    useEffect(() => {
        const toValue = showBanner ? 0 : HIDDEN_Y;
        if (reduceMotion !== false) {
            slideAnim.stopAnimation();
            slideAnim.setValue(toValue);
            return;
        }
        const animation = Animated.timing(slideAnim, {
            toValue,
            duration: 300,
            useNativeDriver: true,
        });
        animation.start();
        return () => animation.stop();
    }, [reduceMotion, showBanner, slideAnim]);

    useEffect(() => {
        let mounted = true;
        AccessibilityInfo.isReduceMotionEnabled()
            .then((enabled) => {
                if (mounted) setReduceMotion(enabled);
            })
            .catch(() => {});
        const sub = AccessibilityInfo.addEventListener(
            'reduceMotionChanged',
            setReduceMotion,
        );
        return () => {
            mounted = false;
            sub?.remove?.();
        };
    }, []);

    // Keep pending count fresh after enqueue / flush without editing NetworkContext.
    useEffect(() => {
        const sub = DeviceEventEmitter.addListener(OFFLINE_QUEUE_CHANGED_EVENT, () => {
            void refreshPendingCount();
        });
        return () => sub.remove();
    }, [refreshPendingCount]);

    useEffect(() => {
        const sub = DeviceEventEmitter.addListener(
            OFFLINE_SYNC_STATUS_EVENT,
            (status: OfflineSyncStatus) => {
                if (dismissTimerRef.current) {
                    clearTimeout(dismissTimerRef.current);
                    dismissTimerRef.current = null;
                }
                setSyncStatus(status);
                // Both are terminal reports, so both time out rather than
                // sitting on screen. Parked gets longer — it is bad news and
                // there is no queue state left to re-surface it later.
                if (status.phase === 'success' || status.phase === 'parked') {
                    dismissTimerRef.current = setTimeout(() => {
                        setSyncStatus({ phase: 'idle' });
                        dismissTimerRef.current = null;
                    }, status.phase === 'parked' ? PARKED_DISMISS_MS : SUCCESS_DISMISS_MS);
                }
            },
        );
        return () => {
            sub.remove();
            if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
        };
    }, []);

    // A concurrent flush may clear the queue after a failure event. Do not let
    // stale "needs attention" state reappear when the next item is enqueued.
    useEffect(() => {
        const isFailure =
            syncStatus.phase === 'failure' || syncStatus.phase === 'partial';
        if (!isFailure) {
            failureHadPendingRef.current = false;
            return;
        }
        if (pendingCount > 0) {
            failureHadPendingRef.current = true;
            return;
        }
        // Only clear on a confirmed >0 → 0 transition. On cold start the
        // context can briefly report zero before its first AsyncStorage read.
        if (failureHadPendingRef.current) {
            failureHadPendingRef.current = false;
            const reconciled = reconcileSyncStatusWithPending(syncStatus, pendingCount);
            setSyncStatus(reconciled);
        }
    }, [pendingCount, syncStatus]);

    const onRetry = useCallback(async () => {
        if (retrying || !isOnline) return;
        setRetrying(true);
        try {
            // An explicit tap should try now — backoff exists to stop automatic
            // reconnect storms, not to make the user's own retry a no-op.
            const result = await flushQueueSafe(supabase, undefined, {
                ignoreBackoff: true,
            });
            // Another flush owns the lock. Its sync-status events remain the
            // source of truth; do not portray this tap as a completed retry.
            if (!result.started) return;
            await refreshPendingCount();
        } finally {
            setRetrying(false);
        }
    }, [isOnline, refreshPendingCount, retrying]);

    if (!showBanner) return null;

    const isSyncing =
        phase === 'syncing' || (phase === 'pending' && isOnline) || retrying;
    const isSuccess = phase === 'success';
    // Parked reads as a failure — it is one — but carries no retry affordance.
    const isFailure = phase === 'failure' || phase === 'parked';
    const accessibilityLabel = canRetry
        ? `${message}. ${translateUiString('Double tap to retry sync.')}`
        : message;

    const bannerStyle = isSuccess
        ? styles.bannerSuccess
        : isFailure
            ? styles.bannerFailure
            : isSyncing
                ? styles.bannerSyncing
                : styles.bannerOffline;
    const StatusIcon = isSuccess
        ? CheckCircle2
        : isFailure
            ? AlertCircle
            : isOnline
                ? RefreshCw
                : WifiOff;

    const content = (
        <View style={styles.row}>
            <StatusIcon
                size={15}
                color="#FFFFFF"
                strokeWidth={2.25}
                accessible={false}
                importantForAccessibility="no-hide-descendants"
            />
            <Text style={styles.text}>{message}</Text>
        </View>
    );

    return (
        <Animated.View
            style={[
                styles.banner,
                bannerStyle,
                // Real notch/Dynamic Island inset instead of the old hardcoded
                // paddingTop: 50, which floated on small devices and cramped
                // under tall status bars. +8 breathing room below the inset.
                { paddingTop: insets.top + 8 },
                { transform: [{ translateY: slideAnim }] },
            ]}
            accessible={!canRetry}
            accessibilityRole={canRetry ? undefined : 'summary'}
            accessibilityLiveRegion="polite"
            accessibilityLabel={canRetry ? undefined : accessibilityLabel}
        >
            {canRetry ? (
                <Pressable
                    onPress={onRetry}
                    accessibilityRole="button"
                    accessibilityLabel={accessibilityLabel}
                    accessibilityHint={translateUiString('Retries syncing offline expenses')}
                    hitSlop={8}
                >
                    {content}
                </Pressable>
            ) : (
                content
            )}
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    banner: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        paddingBottom: 10,
        paddingHorizontal: 16,
        alignItems: 'center',
        zIndex: 9999,
        elevation: 9999,
    },
    bannerOffline: {
        backgroundColor: '#EF4444',
    },
    bannerSyncing: {
        backgroundColor: '#F59E0B',
    },
    bannerSuccess: {
        backgroundColor: '#059669',
    },
    bannerFailure: {
        backgroundColor: '#DC2626',
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    text: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '600',
    },
});
