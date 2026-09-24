// Full-screen share-profile sheet. Shows the three story cards in a paging
// carousel, scales each 360x640 card down for preview, and captures the active
// one at story resolution via react-native-view-shot. Direct handoff buttons
// for Instagram Stories and Snapchat appear when those apps are installed
// (lib/storyShare); "Share card" always offers the generic OS share sheet,
// which also covers iMessage. Falls back to the existing text-only profile
// share as the secondary action.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Dimensions,
    Modal,
    StyleSheet,
    View,
} from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { Ghost, Instagram, X } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { CardDeck, type CardDeckItem } from '../ui/CardDeck';
import { ShareButton } from '../ui/ActionButtons';
import { track } from '../../lib/analytics';
import { shareInvite } from '../../lib/referral';
import {
    isInstagramStoriesAvailable,
    isSnapchatAvailable,
    shareToInstagramStory,
    shareToSnapchat,
} from '../../lib/storyShare';
import { translateUiString } from '../../lib/i18n/translationStore';
import {
    CARD_HEIGHT,
    CARD_WIDTH,
    EXPORT_HEIGHT,
    EXPORT_WIDTH,
    type ShareCardData,
    type ShareCardStyleId,
    shareCardTokens,
} from './shareCardTypes';
import { ShareCardNoir } from './ShareCardNoir';
import { ShareCardMemberPass } from './ShareCardMemberPass';
import { ShareCardAurora } from './ShareCardAurora';

interface Props {
    visible: boolean;
    onClose: () => void;
    data: ShareCardData;
    /** Username + nickname for the secondary text-only "share link" action. */
    username: string | null | undefined;
    nickname: string | null | undefined;
}

type ShareTarget = 'instagram' | 'snapchat' | 'system';

const STYLE_ORDER: ShareCardStyleId[] = ['noir', 'memberPass', 'aurora'];
const STYLE_LABEL: Record<ShareCardStyleId, string> = {
    noir: 'Noir',
    memberPass: 'Member pass',
    aurora: 'Poster',
};

export function ShareProfileSheet({ visible, onClose, data, username, nickname }: Props) {
    // The app's <Text> auto-translates its string children via translateUiString,
    // so display copy below is left as plain English source strings (already in
    // supplementalStrings). For non-Text surfaces — Alert bodies, accessibility
    // labels, and the cards' `tr` prop — translate explicitly with the same
    // source-keyed helper. (LanguageContext's typed t() only knows the small
    // StringKey union and would not resolve these strings.)
    const t = translateUiString;
    const tr = translateUiString;

    const { width: winW, height: winH } = Dimensions.get('window');

    const [activeIndex, setActiveIndex] = useState(0);
    const [capturing, setCapturing] = useState<ShareTarget | null>(null);
    const [instagramAvailable, setInstagramAvailable] = useState(false);
    const [snapchatAvailable, setSnapchatAvailable] = useState(false);

    // Probe for installed targets each time the sheet opens (cheap native calls).
    useEffect(() => {
        if (!visible) return;
        let active = true;
        void isInstagramStoriesAvailable().then((ok) => { if (active) setInstagramAvailable(ok); });
        void isSnapchatAvailable().then((ok) => { if (active) setSnapchatAvailable(ok); });
        return () => { active = false; };
    }, [visible]);

    // Refs to the full-size (unscaled) inner card views — captured for a crisp
    // story-resolution snapshot. transform:scale on the wrapper doesn't affect these.
    const cardRefs = useRef<(View | null)[]>([null, null, null]);

    // Deck geometry. The cap is deliberately below the width that would fill the
    // sheet: the fanned deck only reads as a deck if the neighbouring cards peek
    // past the active one, so the active card has to leave room at both edges.
    // Reserve vertical room for header + nav pill + CTAs.
    const chromeV = 360;
    const availH = Math.max(300, winH - chromeV);
    const availW = winW - 48;
    const scale = Math.min(availW / CARD_WIDTH, availH / CARD_HEIGHT, 0.55);
    const scaledW = CARD_WIDTH * scale;
    const scaledH = CARD_HEIGHT * scale;

    const activeStyleId = STYLE_ORDER[activeIndex];

    // Synchronous latch alongside the `capturing` state: state commits after the
    // frame, so two near-simultaneous taps on different buttons would both pass
    // a state-only guard and double-capture.
    const shareBusy = useRef(false);

    const handleShare = useCallback(async (target: ShareTarget) => {
        if (shareBusy.current) return;
        const node = cardRefs.current[activeIndex];
        if (!node) return;

        shareBusy.current = true;
        setCapturing(target);
        let uri: string;
        try {
            uri = await captureRef(node, {
                format: 'png',
                quality: 1,
                width: EXPORT_WIDTH,
                height: EXPORT_HEIGHT,
                result: 'tmpfile',
            });
        } catch {
            shareBusy.current = false;
            setCapturing(null);
            Alert.alert(t('Something went wrong'), t("Couldn't create your card. Please try again."));
            return;
        }

        const fileUri = uri.startsWith('file://') ? uri : `file://${uri}`;
        try {
            if (target === 'instagram' || target === 'snapchat') {
                const handedOff = target === 'instagram'
                    ? await shareToInstagramStory(fileUri)
                    : await shareToSnapchat(fileUri);
                if (handedOff) {
                    track('share_profile_card_shared', { style: activeStyleId, target });
                    return;
                }
                // App vanished between the availability probe and the tap, or the
                // scheme was refused — fall through to the system sheet.
            }
            await Sharing.shareAsync(fileUri, { mimeType: 'image/png', UTI: 'public.png' });
            track('share_profile_card_shared', { style: activeStyleId, target: 'system' });
        } catch {
            // A user dismissing the OS share sheet rejects here too — stay silent
            // rather than alarming them. Genuine share failures are rare and
            // indistinguishable from a cancel, so we don't surface an error.
        } finally {
            shareBusy.current = false;
            setCapturing(null);
        }
    }, [activeIndex, activeStyleId, t]);

    const handleShareLink = useCallback(() => {
        if (!username) {
            // The invite needs a username, asked for in a sheet at the app
            // root (lib/usernamePrompt), which iOS will not present over this
            // modal. Close this one first, then ask and share.
            onClose();
            setTimeout(() => { void shareInvite(username, nickname, 'share_card'); }, 450);
            return;
        }
        void shareInvite(username, nickname, 'share_card');
    }, [username, nickname, onClose]);

    // Each deck slide is the card rendered at full 360x640 and scaled down by a
    // transform, so the ref handed to captureRef still points at an unscaled
    // node — the deck's own rotate/scale transforms sit on ancestors and don't
    // affect the capture either.
    const deckItems = useMemo<CardDeckItem[]>(
        () => STYLE_ORDER.map((styleId, index) => ({
            key: styleId,
            title: t(STYLE_LABEL[styleId]),
            render: () => (
                <View style={{ width: scaledW, height: scaledH }}>
                    <View
                        style={{
                            position: 'absolute',
                            left: (scaledW - CARD_WIDTH) / 2,
                            top: (scaledH - CARD_HEIGHT) / 2,
                            width: CARD_WIDTH,
                            height: CARD_HEIGHT,
                            transform: [{ scale }],
                        }}
                    >
                        <View
                            ref={(r) => {
                                cardRefs.current[index] = r;
                            }}
                            collapsable={false}
                            style={styles.fullCard}
                        >
                            {styleId === 'noir' && <ShareCardNoir data={data} tr={tr} />}
                            {styleId === 'memberPass' && <ShareCardMemberPass data={data} tr={tr} />}
                            {styleId === 'aurora' && <ShareCardAurora data={data} tr={tr} />}
                        </View>
                    </View>
                </View>
            ),
        })),
        [data, tr, t, scaledW, scaledH, scale],
    );

    const hasDirectTargets = instagramAvailable || snapchatAvailable;

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <View style={styles.scrim}>
                <View style={[styles.panel, { paddingBottom: 24 }]}>
                    <View style={styles.headerRow}>
                        <View style={styles.headerText}>
                            <Text style={styles.title}>{t('Share your profile')}</Text>
                            <Text style={styles.subtitle}>{t('Pick a style, then share it anywhere')}</Text>
                        </View>
                        <Pressable
                            onPress={onClose}
                            hitSlop={12}
                            accessibilityRole="button"
                            accessibilityLabel="Close"
                            style={styles.closeBtn}
                        >
                            <X size={20} color={shareCardTokens.textMuted} />
                        </Pressable>
                    </View>

                    <View style={styles.deckWrap}>
                        <CardDeck
                            items={deckItems}
                            cardWidth={scaledW}
                            cardHeight={scaledH}
                            viewportWidth={winW}
                            activeIndex={activeIndex}
                            onActiveIndexChange={setActiveIndex}
                        />
                    </View>

                    {hasDirectTargets && (
                        <View style={styles.targetsRow}>
                            {instagramAvailable && (
                                <Pressable
                                    onPress={() => { void handleShare('instagram'); }}
                                    disabled={capturing !== null}
                                    accessibilityRole="button"
                                    accessibilityLabel="Share to Instagram story"
                                    style={({ pressed }) => [
                                        styles.targetBtn,
                                        pressed && { opacity: 0.8 },
                                        capturing !== null && { opacity: 0.6 },
                                    ]}
                                >
                                    {capturing === 'instagram' ? (
                                        <ActivityIndicator size="small" color={shareCardTokens.text} />
                                    ) : (
                                        <Instagram size={17} color={shareCardTokens.text} />
                                    )}
                                    <Text style={styles.targetBtnText}>Instagram</Text>
                                </Pressable>
                            )}
                            {snapchatAvailable && (
                                <Pressable
                                    onPress={() => { void handleShare('snapchat'); }}
                                    disabled={capturing !== null}
                                    accessibilityRole="button"
                                    accessibilityLabel="Share to Snapchat"
                                    style={({ pressed }) => [
                                        styles.targetBtn,
                                        pressed && { opacity: 0.8 },
                                        capturing !== null && { opacity: 0.6 },
                                    ]}
                                >
                                    {capturing === 'snapchat' ? (
                                        <ActivityIndicator size="small" color={shareCardTokens.text} />
                                    ) : (
                                        <Ghost size={17} color={shareCardTokens.text} />
                                    )}
                                    <Text style={styles.targetBtnText}>Snapchat</Text>
                                </Pressable>
                            )}
                        </View>
                    )}

                    <Pressable
                        onPress={() => { void handleShare('system'); }}
                        disabled={capturing !== null}
                        accessibilityRole="button"
                        accessibilityLabel={t('Share card')}
                        style={({ pressed }) => [
                            styles.primaryBtn,
                            hasDirectTargets && { marginTop: 10 },
                            pressed && { opacity: 0.85 },
                            capturing !== null && { opacity: 0.7 },
                        ]}
                    >
                        {capturing === 'system' ? (
                            <ActivityIndicator color={shareCardTokens.canvasDeep} />
                        ) : (
                            <Text style={styles.primaryBtnText}>{t('Share card')}</Text>
                        )}
                    </Pressable>

                    <View style={styles.secondaryRow}>
                        <ShareButton
                            onPress={handleShareLink}
                            label="Share link instead"
                            accessibilityLabel={t('Share link instead')}
                        />
                    </View>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    scrim: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
        justifyContent: 'flex-end',
    },
    panel: {
        backgroundColor: shareCardTokens.canvas,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        paddingTop: 20,
        paddingHorizontal: 20,
        maxHeight: '94%',
        borderTopWidth: 1,
        borderColor: shareCardTokens.surfaceBorder,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    headerText: {
        flex: 1,
        paddingRight: 12,
    },
    title: {
        fontSize: 20,
        color: shareCardTokens.text,
        fontFamily: shareCardTokens.fontBold,
    },
    subtitle: {
        fontSize: 13,
        color: shareCardTokens.textMuted,
        fontFamily: shareCardTokens.fontSemi,
        marginTop: 4,
    },
    closeBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: shareCardTokens.surface,
        borderWidth: 1,
        borderColor: shareCardTokens.surfaceBorder,
    },
    deckWrap: {
        // Counteract the panel's horizontal padding so the deck's viewport is
        // exactly the window width — slides are centred against `viewportWidth`,
        // and any mismatch would push the active card off centre.
        alignSelf: 'stretch',
        marginHorizontal: -20,
    },
    fullCard: {
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
    },
    targetsRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 18,
    },
    targetBtn: {
        flex: 1,
        height: 48,
        borderRadius: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: shareCardTokens.surface,
        borderWidth: 1,
        borderColor: shareCardTokens.surfaceBorder,
    },
    targetBtnText: {
        fontSize: 14,
        color: shareCardTokens.text,
        fontFamily: shareCardTokens.fontSemi,
    },
    primaryBtn: {
        marginTop: 18,
        height: 54,
        borderRadius: 16,
        backgroundColor: shareCardTokens.accent,
        alignItems: 'center',
        justifyContent: 'center',
    },
    primaryBtnText: {
        fontSize: 16,
        color: shareCardTokens.canvasDeep,
        fontFamily: shareCardTokens.fontBold,
    },
    secondaryRow: {
        marginTop: 12,
        alignItems: 'center',
    },
});
