import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import {
    consumeUnseenReferralFailure,
    consumeUnseenReferralGrant,
    onReferralFailed,
    onReferralGranted,
    type ReferralFailureReason,
    type ReferralGrantedPayload,
} from '../../lib/referral';
import { translateUiString } from '../../lib/i18n/translationStore';
import { ReferralGrantedModal } from './ReferralGrantedModal';
import { clearPendingRedemption, savePendingRedemption } from '../../lib/pendingReferralRedemption';
import { watchOfferCodeRedemption } from '../../lib/referralOfferRedeem';
import { useAccess } from '../../context/accessValue';
import { useAuth } from '../../context/AuthContext';
import { useProStatus } from '../../context/ProStatusContext';
import { referralHeldForPilot } from '../../lib/access/homePromptHolds';

function failureMessage(reason: ReferralFailureReason): string {
    switch (reason) {
        case 'not_eligible':
            return translateUiString('This invite can only be used on a new account.');
        case 'invalid':
        default:
            return translateUiString("That code isn't valid.");
    }
}

/**
 * Headless host: subscribes to live grant events and replays any unseen
 * grant/failure flags from AsyncStorage (e.g. grant fired on another screen).
 * Mount once near the app root — profile.tsx is the deferred surfacing point.
 */
export function ReferralGrantedHost() {
    const { user, isLoading } = useAuth();
    // The free-Pro pilot gives 14 days with no card; this host's invitation is a 7-day,
    // card-backed trial. While the pilot is in play (or its phase is still being read) the
    // second offer would contradict the first, so it is not shown and not consumed (O-G08).
    // "In play" means the free Pro is coming or running: the first read, a start that is
    // pending or armed, an eligible or not-started member, active or ending soon. Once the
    // free Pro has EXPIRED (nothing left to contradict) the invitation is released.
    const access = useAccess();
    const pilotInPlay = referralHeldForPilot(access);
    const [grantPayload, setGrantPayload] = useState<ReferralGrantedPayload | null>(null);
    const [grantVisible, setGrantVisible] = useState(false);
    const [redemptionEnded, setRedemptionEnded] = useState(false);
    // True from the moment the App Store redemption sheet is opened until it is
    // resolved. A Pro status that turns true inside this window is the free week
    // THIS invitation just started (the card is about to close with it), not an
    // account that was already Pro.
    const [redeemInFlight, setRedeemInFlight] = useState(false);
    const [failureBanner, setFailureBanner] = useState<string | null>(null);

    const showGrant = useCallback((payload: ReferralGrantedPayload) => {
        if (isLoading || !user?.id || payload.userId !== user.id || pilotInPlay) return false;
        setRedemptionEnded(false);
        setGrantPayload(payload);
        setGrantVisible(true);
        return true;
    }, [user?.id, isLoading, pilotInPlay]);

    const dismissGrant = useCallback(() => {
        setGrantVisible(false);
        setGrantPayload(null);
        setRedeemInFlight(false);
    }, []);

    const { openPaywall, refreshProStatus, viewerIsPro, proStatusLoading } = useProStatus();
    const startTrial = useCallback(() => {
        dismissGrant();
        openPaywall('referral');
    }, [dismissGrant, openPaywall]);

    // iOS: the free week is redeemed in Apple's sheet outside the app. When the
    // user comes back, re-check the subscription on a bounded schedule and run
    // the same follow-ups a paywall purchase does (trial reminder, Pro welcome).
    // A user who was already Pro is not celebrated.
    const currentUser = useRef(user?.id);
    currentUser.current = user?.id;
    const awaitingRedeem = useRef(false);
    const wasProAtOpen = useRef(false);
    const cancelWatch = useRef<(() => void) | null>(null);
    const refreshRef = useRef(refreshProStatus);
    refreshRef.current = refreshProStatus;
    const offerCodeOpened = useCallback(async () => {
        if (proStatusLoading || !user?.id || grantPayload?.kind !== 'trial' || grantPayload.userId !== user.id) return false;
        try { await savePendingRedemption(user.id, viewerIsPro); } catch { /* running return still works */ }
        if (currentUser.current !== user.id) { await clearPendingRedemption(user.id); return false; }
        cancelWatch.current?.();
        cancelWatch.current = null;
        awaitingRedeem.current = true;
        setRedeemInFlight(true);
        wasProAtOpen.current = viewerIsPro;
        // Keep the invitation available if Apple cancels/rejects redemption.
        // Only a confirmed trial or an explicit dismiss consumes the action.
        return true;
    }, [proStatusLoading, viewerIsPro, user?.id, grantPayload]);

    const offerCodeFailed = useCallback(() => {
        if (user?.id) void clearPendingRedemption(user.id);
        awaitingRedeem.current = false;
        setRedeemInFlight(false);
        cancelWatch.current?.();
        cancelWatch.current = null;
    }, [user?.id]);

    useEffect(() => {
        const sub = AppState.addEventListener('change', (state) => {
            if (state !== 'active' || !awaitingRedeem.current) return;
            awaitingRedeem.current = false;
            if (wasProAtOpen.current) {
                if (user?.id) void clearPendingRedemption(user.id);
                dismissGrant(); refreshRef.current(); return;
            }
            cancelWatch.current?.();
            cancelWatch.current = watchOfferCodeRedemption(() => {
                if (user?.id) void clearPendingRedemption(user.id);
                dismissGrant();
                refreshRef.current();
            }, user?.id, () => {
                // Keep the ten-minute flag for a cold retry if receipt sync was slow/offline.
                setRedemptionEnded(true);
                setRedeemInFlight(false);
                refreshRef.current();
            });
        });
        return () => {
            sub.remove();
            awaitingRedeem.current = false;
            cancelWatch.current?.();
            cancelWatch.current = null;
        };
    }, [dismissGrant, user?.id]);

    useEffect(() => {
        if (isLoading || !user?.id || pilotInPlay) return;
        let alive = true;

        const replay = () => {
            void consumeUnseenReferralGrant(user.id, () => alive && currentUser.current === user.id).then((payload) => {
                if (alive && payload) showGrant(payload);
            });
        };
        replay();
        const retry = AppState.addEventListener('change', state => { if (state === 'active') replay(); });
        void consumeUnseenReferralFailure().then((reason) => {
            if (alive && reason) setFailureBanner(failureMessage(reason));
        });

        const unsubGranted = onReferralGranted((payload) => {
            return alive ? showGrant(payload) : false;
        });
        // Live path: a redemption that resolves as a terminal failure WHILE this
        // host is already mounted (e.g. activation fires mid-session on the
        // profile tab) is told immediately, instead of waiting for the next
        // mount to replay the persisted unseen-failure flag.
        const unsubFailed = onReferralFailed(({ reason }) => {
            if (alive) setFailureBanner(failureMessage(reason));
        });

        return () => {
            alive = false;
            retry.remove();
            unsubGranted();
            unsubFailed();
        };
    }, [showGrant, isLoading, user?.id, pilotInPlay]);

    useEffect(() => {
        if (!failureBanner) return;
        const timer = setTimeout(() => setFailureBanner(null), 6000);
        return () => clearTimeout(timer);
    }, [failureBanner]);

    return (
        <>
            <ReferralGrantedModal
                visible={grantVisible}
                payload={grantPayload && grantPayload.userId !== user?.id ? null : grantPayload}
                onDismiss={dismissGrant}
                onStartTrial={startTrial}
                onOfferCodeOpened={offerCodeOpened}
                onOfferCodeFailed={offerCodeFailed}
                offerLoading={proStatusLoading}
                redemptionEnded={redemptionEnded}
                viewerIsPro={!proStatusLoading && viewerIsPro && !redeemInFlight}
            />
            {failureBanner ? (
                <View style={styles.failureBanner} pointerEvents="none">
                    <Text style={styles.failureText}>{failureBanner}</Text>
                </View>
            ) : null}
        </>
    );
}

const styles = StyleSheet.create({
    failureBanner: {
        position: 'absolute',
        bottom: 100,
        left: 16,
        right: 16,
        backgroundColor: '#374151',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderWidth: 1,
        borderColor: '#4B5563',
        zIndex: 9999,
    },
    failureText: {
        color: '#E5E7EB',
        fontSize: 13,
        textAlign: 'center',
    },
});
