import { useEffect, useState } from 'react';
import { loadProOffer } from '../../lib/proOfferLoad';
import type { ProOffer } from '../../lib/proOfferCopy';
import { proOfferCopy } from '../../lib/proOfferCopy';
import { Gift, X } from 'lucide-react-native';
import { ActivityIndicator, Alert, Linking, Platform, StyleSheet, View } from 'react-native';
import { ScreenOverlay } from '../ScreenOverlay';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';
import type { ReferralGrantedPayload } from '../../lib/referral';
import { buildOfferCodeRedeemUrl, referralOfferEnabled } from '../../lib/referralOffer';

interface Props {
    visible: boolean;
    payload: ReferralGrantedPayload | null;
    onDismiss: () => void;
    /** Trial invitation only: open the paywall on the store free trial (Android, or iOS with no offer code). */
    onStartTrial?: () => void;
    /** iOS trial invitation: the App Store redemption sheet was opened. */
    onOfferCodeOpened?: () => boolean | void | Promise<boolean | void>;
    offerLoading?: boolean;
    redemptionEnded?: boolean;
    onOfferCodeFailed?: () => void;
}

function formatProUntil(iso: string): string {
    try {
        return new Date(iso).toLocaleDateString(undefined, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
        });
    } catch {
        return iso;
    }
}

export function ReferralGrantedModal({ visible, payload, onDismiss, onStartTrial, onOfferCodeOpened, onOfferCodeFailed, offerLoading = false, redemptionEnded = false }: Props) {
    const [androidOffer, setAndroidOffer] = useState<ProOffer | null>(null);
    useEffect(() => {
        setAndroidOffer(null);
        if (!visible || payload?.kind !== 'trial' || Platform.OS !== 'android') return;
        let alive = true;
        // Fresh, account-specific read of the same default package and free
        // phase as the paywall. Unknown/loading/failed reads promise no trial.
        void loadProOffer().then(offer => {
            if (alive) setAndroidOffer(offer);
        }).catch(() => {});
        return () => { alive = false; };
    }, [visible, payload]);
    if (!payload) return null;

    // Since 2026-09-28 the referee's reward is the store free trial (card up
    // front, nothing charged until it ends), not server-granted Pro.
    const isTrial = payload.kind === 'trial';
    const androidInvitation = isTrial && Platform.OS === 'android';
    const androidCopy = proOfferCopy(androidOffer);
    const title = androidInvitation || redemptionEnded
        ? translateUiString("Thanks for joining with a friend's invite!")
        : payload.kind === 'trial'
        ? translateUiString('Your friend sent you a free week of Pro 🎁')
        : translateUiString("You've unlocked {days} days of Pro 🎉 — until {date}")
            .replace('{days}', String(payload.rewardDays))
            .replace('{date}', formatProUntil(payload.proUntil));
    const body = redemptionEnded
        ? translateUiString('Your friend gets their Pro days once you log your first expense.')
        : androidInvitation
        ? androidOffer?.trialDays
            ? androidCopy.priceLine
            : translateUiString('Your friend gets their Pro days once you log your first expense.')
        : payload.kind === 'trial'
        ? translateUiString("Start your {days}-day free trial. You won't be charged until it ends, and you can cancel any time before then.")
            .replace('{days}', String(payload.trialDays))
        : translateUiString('Your friend gets their Pro days once you log your first expense.');
    const primaryLabel = redemptionEnded ? translateUiString('View Pro plans') : androidInvitation
        ? androidOffer?.trialDays ? androidCopy.cta : translateUiString('View Pro plans')
        : isTrial ? translateUiString('Start my free week') : translateUiString('Awesome');
    // iOS: the free week is an App Store offer code, redeemed in Apple's own
    // sheet. Everywhere else (Android, or no code configured) it is the paywall.
    const redeemUrl = isTrial && !redemptionEnded && referralOfferEnabled(Platform.OS) ? buildOfferCodeRedeemUrl() : null;
    const openOfferCode = async () => {
        if (!redeemUrl) return;
        if (offerLoading || await onOfferCodeOpened?.() === false) return;
        Linking.openURL(redeemUrl).catch(() => {
            onOfferCodeFailed?.();
            Alert.alert(
                translateUiString("Couldn't open the App Store"),
                translateUiString('Please try again to redeem your free week.'),
                [
                    { text: translateUiString('Cancel'), style: 'cancel' },
                    { text: translateUiString('Try again'), onPress: openOfferCode },
                ],
            );
        });
    };
    const onPrimary = redeemUrl ? openOfferCode : isTrial && onStartTrial ? onStartTrial : onDismiss;

    return (
        <ScreenOverlay visible={visible} animationType="fade" onRequestClose={onDismiss}>
            <View style={styles.backdrop}>
                <View style={styles.card}>
                    <Pressable
                        style={styles.close}
                        onPress={onDismiss}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Dismiss')}
                        hitSlop={12}
                    >
                        <X size={18} color="#AAAAAA" />
                    </Pressable>

                    <View style={styles.iconWrap}>
                        <Gift size={28} color="#10B981" />
                    </View>

                    <Text style={styles.title}>{title}</Text>
                    <Text style={styles.body}>{body}</Text>

                    <Pressable
                        style={styles.primaryBtn}
                        onPress={onPrimary}
                        disabled={!!redeemUrl && offerLoading}
                        accessibilityState={{ disabled: !!redeemUrl && offerLoading, busy: !!redeemUrl && offerLoading }}
                        accessibilityRole="button"
                        accessibilityLabel={primaryLabel}
                    >
                        {!!redeemUrl && offerLoading ? <ActivityIndicator color="#000000" /> : null}
                        <Text style={styles.primaryBtnText}>{primaryLabel}</Text>
                    </Pressable>
                </View>
            </View>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.75)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    card: {
        width: '100%',
        maxWidth: 380,
        backgroundColor: '#0a0a0a',
        borderRadius: 20,
        padding: 24,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    close: {
        position: 'absolute',
        top: 12,
        right: 12,
        padding: 4,
        zIndex: 1,
    },
    iconWrap: {
        alignSelf: 'flex-start',
        backgroundColor: '#10B98115',
        padding: 12,
        borderRadius: 14,
        marginBottom: 16,
    },
    title: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        marginBottom: 8,
        fontFamily: 'Inter_700Bold',
    },
    body: {
        fontFamily: 'Inter_400Regular',
        fontSize: 14,
        color: '#AAAAAA',
        marginBottom: 20,
        lineHeight: 20,
    },
    primaryBtn: {
        backgroundColor: '#10B981',
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
    },
    primaryBtnText: {
        fontFamily: 'Inter_700Bold',
        color: '#000000',
        fontSize: 15,
        fontWeight: '700',
    },
});
