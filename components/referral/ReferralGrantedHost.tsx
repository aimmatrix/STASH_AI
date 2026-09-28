import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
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
import { useProStatus } from '../../context/ProStatusContext';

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
    const [grantPayload, setGrantPayload] = useState<ReferralGrantedPayload | null>(null);
    const [grantVisible, setGrantVisible] = useState(false);
    const [failureBanner, setFailureBanner] = useState<string | null>(null);

    const showGrant = useCallback((payload: ReferralGrantedPayload) => {
        setGrantPayload(payload);
        setGrantVisible(true);
    }, []);

    const dismissGrant = useCallback(() => {
        setGrantVisible(false);
        setGrantPayload(null);
    }, []);

    const { openPaywall } = useProStatus();
    const startTrial = useCallback(() => {
        dismissGrant();
        openPaywall('referral');
    }, [dismissGrant, openPaywall]);

    useEffect(() => {
        let alive = true;

        void consumeUnseenReferralGrant().then((payload) => {
            if (alive && payload) showGrant(payload);
        });
        void consumeUnseenReferralFailure().then((reason) => {
            if (alive && reason) setFailureBanner(failureMessage(reason));
        });

        const unsubGranted = onReferralGranted((payload) => {
            if (alive) showGrant(payload);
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
            unsubGranted();
            unsubFailed();
        };
    }, [showGrant]);

    useEffect(() => {
        if (!failureBanner) return;
        const timer = setTimeout(() => setFailureBanner(null), 6000);
        return () => clearTimeout(timer);
    }, [failureBanner]);

    return (
        <>
            <ReferralGrantedModal
                visible={grantVisible}
                payload={grantPayload}
                onDismiss={dismissGrant}
                onStartTrial={startTrial}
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
