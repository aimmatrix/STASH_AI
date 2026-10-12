import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, DeviceEventEmitter, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from './Pressable';
import { translateUiString } from '../lib/i18n/translationStore';
import { NEEDS_ATTENTION_ROUTE } from '../lib/navigation';
import {
    AlertCircle,
    CheckCircle2,
    RefreshCw,
    WifiOff,
    X,
} from 'lucide-react-native';
import { Text } from './Text';
import { useNetwork } from '../context/NetworkContext';
import {
    OFFLINE_QUEUE_CHANGED_EVENT,
    OFFLINE_SYNC_STATUS_EVENT,
    type OfflineSyncStatus,
} from '../lib/offlineEvents';
import {
    PARKED_DISMISS_MS,
    SUCCESS_DISMISS_MS,
    deriveOfflineBannerState,
    isOfflineBannerDismissible,
    offlineBannerAutoHideMs,
    reconcileSyncStatusWithPending,
    shouldResurfaceOfflineBanner,
    type OfflineBannerDismissSnapshot,
    type OfflineBannerPhase,
} from '../lib/offlineBannerState';
import { flushQueueSafe } from '../lib/offlineQueue';
import { supabase } from '../lib/supabase';

/**
 * Sit just below the tab header (inset + title row) so the toast never eats
 * the STASH AI title or the calendar button. Stack screens use a similar
 * chrome height, so the same offset clears their back button.
 */
const BELOW_HEADER_OFFSET = 56;

const TONE: Record<
    Exclude<OfflineBannerPhase, 'hidden'>,
    { icon: string; border: string }
> = {
    offline: { icon: '#9CA3AF', border: '#374151' },
    pending: { icon: '#FBBF24', border: '#F59E0B55' },
    syncing: { icon: '#FBBF24', border: '#F59E0B66' },
    success: { icon: '#34D399', border: '#10B98155' },
    failure: { icon: '#F87171', border: '#EF444455' },
    parked: { icon: '#F87171', border: '#EF444455' },
};

export const OfflineBanner: React.FC = () => {
    const { isOnline, pendingCount, refreshPendingCount } = useNetwork();
    const insets = useSafeAreaInsets();
    const [syncStatus, setSyncStatus] = useState<OfflineSyncStatus>({ phase: 'idle' });
    const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const autoHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const failureHadPendingRef = useRef(false);
    const dismissedRef = useRef<OfflineBannerDismissSnapshot | null>(null);
    const [userHidden, setUserHidden] = useState(false);
    const [retrying, setRetrying] = useState(false);
    const [screenReader, setScreenReader] = useState(false);

    const bannerState = deriveOfflineBannerState({
        isOnline,
        pendingCount,
        syncStatus,
        retrying,
    });
    const { phase, message, canRetry } = bannerState;
    const showBanner = phase !== 'hidden';
    const canDismiss = isOfflineBannerDismissible(phase);
    const visible = showBanner && !userHidden;

    const hideToast = useCallback(() => {
        if (autoHideTimerRef.current) {
            clearTimeout(autoHideTimerRef.current);
            autoHideTimerRef.current = null;
        }
        dismissedRef.current = { phase, pendingCount, isOnline };
        setUserHidden(true);
    }, [isOnline, pendingCount, phase]);

    useEffect(() => {
        if (phase === 'hidden') {
            dismissedRef.current = null;
            setUserHidden(false);
            return;
        }
        if (!userHidden || !dismissedRef.current) return;
        if (
            shouldResurfaceOfflineBanner({
                dismissed: dismissedRef.current,
                nextPhase: phase,
                nextPending: pendingCount,
                nextOnline: isOnline,
            })
        ) {
            dismissedRef.current = null;
            setUserHidden(false);
        }
    }, [isOnline, pendingCount, phase, userHidden]);

    useEffect(() => {
        if (!visible) {
            if (autoHideTimerRef.current) {
                clearTimeout(autoHideTimerRef.current);
                autoHideTimerRef.current = null;
            }
            return;
        }
        // VoiceOver / TalkBack users need time to reach the toast — don't
        // snatch an informational notice away mid-swipe.
        if (screenReader) return;
        const ms = offlineBannerAutoHideMs(phase, isOnline);
        if (ms == null) return;
        if (autoHideTimerRef.current) clearTimeout(autoHideTimerRef.current);
        autoHideTimerRef.current = setTimeout(() => {
            autoHideTimerRef.current = null;
            hideToast();
        }, ms);
        return () => {
            if (autoHideTimerRef.current) {
                clearTimeout(autoHideTimerRef.current);
                autoHideTimerRef.current = null;
            }
        };
    }, [hideToast, isOnline, phase, screenReader, visible]);

    useEffect(() => {
        let alive = true;
        AccessibilityInfo.isScreenReaderEnabled()
            .then((enabled) => {
                if (alive) setScreenReader(enabled);
            })
            .catch(() => {});
        const readerSub = AccessibilityInfo.addEventListener(
            'screenReaderChanged',
            setScreenReader,
        );
        return () => {
            alive = false;
            readerSub?.remove?.();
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
            if (autoHideTimerRef.current) clearTimeout(autoHideTimerRef.current);
        };
    }, []);

    // A concurrent flush may clear the queue after a failure event. Do not let
    // stale "needs attention" state reappear when the next item is enqueued.
    useEffect(() => {
        const isFailureStatus =
            syncStatus.phase === 'failure' || syncStatus.phase === 'partial';
        if (!isFailureStatus) {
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
                trigger: 'banner_retry',
            });
            // Another flush owns the lock. Its sync-status events remain the
            // source of truth; do not portray this tap as a completed retry.
            if (!result.started) return;
            await refreshPendingCount();
        } finally {
            setRetrying(false);
        }
    }, [isOnline, refreshPendingCount, retrying]);

    const onDismiss = useCallback(() => {
        if (phase === 'success' || phase === 'parked') {
            if (dismissTimerRef.current) {
                clearTimeout(dismissTimerRef.current);
                dismissTimerRef.current = null;
            }
            setSyncStatus({ phase: 'idle' });
            return;
        }
        hideToast();
    }, [hideToast, phase]);

    const onOpenParked = useCallback(() => {
        if (dismissTimerRef.current) {
            clearTimeout(dismissTimerRef.current);
            dismissTimerRef.current = null;
        }
        setSyncStatus({ phase: 'idle' });
        router.push(NEEDS_ATTENTION_ROUTE);
    }, []);

    const onBannerPress = useCallback(() => {
        if (phase === 'parked') {
            onOpenParked();
            return;
        }
        if (canRetry) {
            void onRetry();
            return;
        }
        if (canDismiss) onDismiss();
    }, [canDismiss, canRetry, onDismiss, onOpenParked, onRetry, phase]);

    if (!visible) return null;

    const isSuccess = phase === 'success';
    // Parked reads as a failure — it is one — but carries no retry affordance.
    const isFailure = phase === 'failure' || phase === 'parked';
    const isTappable = canRetry || canDismiss;
    const tone = TONE[phase];
    const accessibilityLabel = canRetry
        ? `${message}. ${translateUiString('Double tap to retry sync.')}`
        : message;
    const accessibilityHint = phase === 'parked'
        ? translateUiString('Tap to view')
        : canRetry
            ? translateUiString('Retries syncing offline expenses')
            : translateUiString('Dismiss');

    const StatusIcon = isSuccess
        ? CheckCircle2
        : isFailure
            ? AlertCircle
            : isOnline
                ? RefreshCw
                : WifiOff;

    const body = (
        <>
            <StatusIcon
                size={16}
                color={tone.icon}
                strokeWidth={2.25}
                accessible={false}
                importantForAccessibility="no-hide-descendants"
            />
            <Text style={styles.text} numberOfLines={2}>
                {message}
            </Text>
        </>
    );

    return (
        <View
            pointerEvents="box-none"
            style={[styles.wrap, { top: insets.top + BELOW_HEADER_OFFSET }]}
            accessible={!isTappable}
            accessibilityRole={isTappable ? undefined : 'summary'}
            accessibilityLiveRegion="polite"
            accessibilityLabel={isTappable ? undefined : accessibilityLabel}
            testID="offline-banner"
        >
            <View style={[styles.card, { borderColor: tone.border }]}>
                {isTappable ? (
                    <Pressable
                        onPress={onBannerPress}
                        accessibilityRole="button"
                        accessibilityLabel={accessibilityLabel}
                        accessibilityHint={accessibilityHint}
                        style={styles.row}
                        hitSlop={4}
                    >
                        {body}
                    </Pressable>
                ) : (
                    <View style={styles.row}>{body}</View>
                )}
                {canDismiss ? (
                    <Pressable
                        onPress={onDismiss}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Dismiss')}
                        hitSlop={12}
                        style={styles.dismissBtn}
                        testID="offline-banner-dismiss"
                    >
                        <X size={16} color="#9CA3AF" strokeWidth={2.25} />
                    </Pressable>
                ) : null}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    wrap: {
        position: 'absolute',
        left: 16,
        right: 16,
        zIndex: 9999,
        elevation: 9999,
    },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#1F2937',
        borderRadius: 14,
        borderWidth: 1,
        paddingLeft: 14,
        paddingRight: 8,
        paddingVertical: 11,
        shadowColor: '#000000',
        shadowOpacity: 0.35,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
        elevation: 8,
    },
    row: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        minWidth: 0,
    },
    text: {
        flex: 1,
        color: '#F9FAFB',
        fontSize: 13,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    dismissBtn: {
        padding: 6,
        flexShrink: 0,
    },
});
