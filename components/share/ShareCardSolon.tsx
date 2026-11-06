/** @jsxImportSource stash-keep-colours */ // own artwork, the same on every theme
// components/share/ShareCardSolon.tsx
//
// The shareable card for a Solon verdict or a Roast Me reply — the artefact
// the whole character feature exists to produce. One 360x640 layout (exact
// 9:16) captured at 1080x1920 by react-native-view-shot, handed straight to
// Instagram Stories / Snapchat when they're installed (lib/storyShare) and to
// the OS share sheet otherwise.
//
// Same contract and the same capture trick as ShareProfileSheet: the card is
// rendered at its FULL 360x640 size inside a wrapper that scales it down with
// a transform, so the ref handed to captureRef still points at an unscaled
// node and the export never upsamples.
//
// The reply text is the user's own money, quoted verbatim: it is rendered with
// `translate={false}` and never reformatted, so "£41.20" stays "£41.20". Only
// the chrome (verdict pill, footer) is source-keyed UI copy.

import { LinearGradient } from 'expo-linear-gradient';
import * as Sharing from 'expo-sharing';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Dimensions, Platform, Share, StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { translateUiString } from '../../lib/i18n/translationStore';
import {
    SOLON_CHARACTER_META,
    SOLON_SHARE_BUTTON,
    SOLON_SHARE_CARD_FOOTER,
    SOLON_SHARE_CARD_VERDICT,
    type SolonCharacter,
} from '../../lib/solonCharacter';
import {
    isInstagramStoriesAvailable,
    isSnapchatAvailable,
    shareToInstagramStory,
    shareToSnapchat,
} from '../../lib/storyShare';
import { Pressable } from '../Pressable';
import { ScreenOverlay, useScreenOverlaySafeInsets } from '../ScreenOverlay';
import { SolonCharacterAvatar } from '../SolonCharacterAvatar';
import { hasCharacterArt } from '../solonAvatar/art';
import { Text } from '../Text';

export const SOLON_CARD_WIDTH = 360;
export const SOLON_CARD_HEIGHT = 640;
export const SOLON_EXPORT_WIDTH = 1080;
export const SOLON_EXPORT_HEIGHT = 1920;

/**
 * Longest quote the card carries. A roast is ~150 words (≈ 800 chars) and the
 * closing offer is the line the prompt works hardest for, so the cap has to
 * hold a whole roast; the type shrinks by length (quoteTypeFor) and
 * adjustsFontSizeToFit is the last resort, never an ellipsis mid-roast.
 */
export const SOLON_SHARE_QUOTE_MAX = 900;

/** Type size tiers so short verdicts are big and full roasts still fit. */
export function quoteTypeFor(length: number): { fontSize: number; lineHeight: number } {
    if (length <= 160) return { fontSize: 24, lineHeight: 32 };
    if (length <= 320) return { fontSize: 19, lineHeight: 26 };
    if (length <= 560) return { fontSize: 15.5, lineHeight: 21 };
    return { fontSize: 13.5, lineHeight: 18 };
}

export type SolonShareVerdict = 'go' | 'wait' | 'skip';
export type SolonShareTarget = 'instagram' | 'snapchat' | 'system';
export type SolonShareKind = 'roast' | 'verdict';

/** Trim to the card's budget on a word boundary; never mid-number. */
export function clampQuote(text: string, max: number = SOLON_SHARE_QUOTE_MAX): string {
    const clean = text.trim();
    if (clean.length <= max) return clean;
    const cut = clean.slice(0, max);
    const lastSpace = cut.lastIndexOf(' ');
    return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

const VERDICT_COLOR: Record<SolonShareVerdict, string> = {
    go: '#34D399',
    wait: '#FBBF24',
    skip: '#FB7185',
};

export interface ShareCardSolonProps {
    text: string;
    character: SolonCharacter;
    verdict?: SolonShareVerdict | null;
}

/** The character badge on the card; the old emoji circle was 108. */
const AVATAR_ART_SIZE = 112;

/** The card itself — fixed 360x640, no responsiveness by design. */
export function ShareCardSolon({ text, character, verdict }: ShareCardSolonProps): React.JSX.Element {
    const meta = SOLON_CHARACTER_META[character];
    return (
        <LinearGradient
            colors={['#101826', '#0B1220', '#07090C']}
            locations={[0, 0.52, 1]}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={styles.card}
        >
            <View style={styles.cardInner}>
                {hasCharacterArt(character) ? (
                    // The same character the user sees on the call, as a still badge.
                    <View style={styles.avatarArt}>
                        <SolonCharacterAvatar character={character} pose="idle" size={AVATAR_ART_SIZE} still />
                    </View>
                ) : (
                    <View style={styles.avatar}>
                        <Text style={styles.avatarEmoji} translate={false}>{meta.emoji}</Text>
                    </View>
                )}
                <Text style={styles.cardName}>{meta.name}</Text>

                {verdict ? (
                    <View style={[styles.verdictPill, { borderColor: VERDICT_COLOR[verdict] }]}>
                        <Text style={[styles.verdictText, { color: VERDICT_COLOR[verdict] }]}>
                            {SOLON_SHARE_CARD_VERDICT[verdict]}
                        </Text>
                    </View>
                ) : null}

                <View style={styles.quoteBlock}>
                    <View style={styles.quoteRule} />
                    {/* Verbatim: the user's own numbers, never re-rendered. */}
                    <Text
                        adjustsFontSizeToFit
                        minimumFontScale={0.7}
                        numberOfLines={18} style={[styles.quoteText, quoteTypeFor(clampQuote(text).length)]} translate={false}>
                        {clampQuote(text)}
                    </Text>
                </View>
            </View>

            <Text style={styles.cardFooter}>{SOLON_SHARE_CARD_FOOTER}</Text>
        </LinearGradient>
    );
}

export interface ShareSolonSheetProps {
    visible: boolean;
    onClose: () => void;
    text: string;
    character: SolonCharacter;
    verdict?: SolonShareVerdict | null;
    kind: SolonShareKind;
    /** Fired once a target actually accepted the image. */
    onShared?: (target: SolonShareTarget) => void;
}

export function ShareSolonSheet({
    visible,
    onClose,
    text,
    character,
    verdict,
    onShared,
}: ShareSolonSheetProps): React.JSX.Element {
    const insets = useScreenOverlaySafeInsets();
    const [capturing, setCapturing] = useState<SolonShareTarget | null>(null);
    const [instagramAvailable, setInstagramAvailable] = useState(false);
    const [snapchatAvailable, setSnapchatAvailable] = useState(false);

    // Probe installed targets on each open — both are cheap native canOpen calls
    // and both answer false on simulator/Android, which hides the buttons.
    useEffect(() => {
        if (!visible) return;
        let active = true;
        void isInstagramStoriesAvailable().then((ok) => { if (active) setInstagramAvailable(ok); });
        void isSnapchatAvailable().then((ok) => { if (active) setSnapchatAvailable(ok); });
        return () => { active = false; };
    }, [visible]);

    const cardRef = useRef<View | null>(null);
    // Synchronous twin of `capturing`: state commits after the frame, so two
    // near-simultaneous taps would both pass a state-only guard.
    const busy = useRef(false);

    const { width: winW, height: winH } = Dimensions.get('window');
    const availH = Math.max(240, winH - 320);
    const availW = winW - 80;
    const scale = Math.min(availW / SOLON_CARD_WIDTH, availH / SOLON_CARD_HEIGHT, 0.62);
    const scaledW = SOLON_CARD_WIDTH * scale;
    const scaledH = SOLON_CARD_HEIGHT * scale;

    const handleShare = useCallback(async (target: SolonShareTarget) => {
        if (busy.current) return;
        const node = cardRef.current;
        if (!node) return;

        busy.current = true;
        setCapturing(target);
        let uri: string;
        try {
            // JPEG: the 1080x1920 PNG came out at ~8 MB in the sim, which is
            // slow to hand to Instagram and pointless for a flat dark card.
            uri = await captureRef(node, {
                format: 'jpg',
                quality: 0.92,
                width: SOLON_EXPORT_WIDTH,
                height: SOLON_EXPORT_HEIGHT,
                result: 'tmpfile',
            });
        } catch {
            busy.current = false;
            setCapturing(null);
            Alert.alert(
                translateUiString('Something went wrong'),
                translateUiString("Couldn't create your card. Please try again."),
            );
            return;
        }

        const fileUri = uri.startsWith('file://') ? uri : `file://${uri}`;
        try {
            if (target === 'instagram' || target === 'snapchat') {
                const handedOff = target === 'instagram'
                    ? await shareToInstagramStory(fileUri)
                    : await shareToSnapchat(fileUri);
                if (handedOff) {
                    onShared?.(target);
                    return;
                }
                // The app vanished between the probe and the tap, or refused the
                // scheme — fall through to the system sheet rather than fail.
            }
            if (Platform.OS === 'ios') {
                // RN's Share reports dismissal on iOS; expo-sharing resolves on
                // dismiss too, which would count every cancel as a share.
                const result = await Share.share({ url: fileUri });
                if (result.action === Share.sharedAction) onShared?.('system');
            } else {
                await Sharing.shareAsync(fileUri, { mimeType: 'image/jpeg', UTI: 'public.jpeg' });
                onShared?.('system');
            }
        } catch {
            // A genuine failure of the OS sheet — stay silent.
        } finally {
            busy.current = false;
            setCapturing(null);
        }
    }, [onShared]);

    const hasDirectTargets = instagramAvailable || snapchatAvailable;

    return (
        <ScreenOverlay
            visible={visible}
            onRequestClose={onClose}
            animationType="fade"
            style={styles.overlay}
            testID="solon-share-sheet"
        >
            <Pressable
                style={styles.backdrop}
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Close')}
            />
            <View
                style={[styles.wrap, { paddingBottom: insets.bottom + 22, paddingTop: insets.top + 12 }]}
                pointerEvents="box-none"
            >
                {/* Full-size card scaled by a transform on the WRAPPER, so the
                    captured ref below stays unscaled (ShareProfileSheet's trick). */}
                <View style={{ width: scaledW, height: scaledH }}>
                    <View
                        style={{
                            position: 'absolute',
                            left: (scaledW - SOLON_CARD_WIDTH) / 2,
                            top: (scaledH - SOLON_CARD_HEIGHT) / 2,
                            width: SOLON_CARD_WIDTH,
                            height: SOLON_CARD_HEIGHT,
                            transform: [{ scale }],
                        }}
                    >
                        <View
                            ref={(r) => { cardRef.current = r; }}
                            collapsable={false}
                            style={styles.fullCard}
                        >
                            <ShareCardSolon text={text} character={character} verdict={verdict} />
                        </View>
                    </View>
                </View>

                {hasDirectTargets ? (
                    <View style={styles.targetsRow}>
                        {instagramAvailable ? (
                            <Pressable
                                onPress={() => { void handleShare('instagram'); }}
                                disabled={capturing !== null}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Share to Instagram story')}
                                style={[styles.targetBtn, capturing !== null ? styles.dim : null]}
                            >
                                {capturing === 'instagram'
                                    ? <ActivityIndicator size="small" color="#F4F7F5" />
                                    : <Text style={styles.targetBtnText} translate={false}>Instagram</Text>}
                            </Pressable>
                        ) : null}
                        {snapchatAvailable ? (
                            <Pressable
                                onPress={() => { void handleShare('snapchat'); }}
                                disabled={capturing !== null}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Share to Snapchat')}
                                style={[styles.targetBtn, capturing !== null ? styles.dim : null]}
                            >
                                {capturing === 'snapchat'
                                    ? <ActivityIndicator size="small" color="#F4F7F5" />
                                    : <Text style={styles.targetBtnText} translate={false}>Snapchat</Text>}
                            </Pressable>
                        ) : null}
                    </View>
                ) : null}

                <Pressable
                    onPress={() => { void handleShare('system'); }}
                    disabled={capturing !== null}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString(SOLON_SHARE_BUTTON)}
                    testID="solon-share-system"
                    style={[styles.primaryBtn, capturing !== null ? styles.dim : null]}
                >
                    {capturing === 'system'
                        ? <ActivityIndicator color="#0B1220" />
                        : <Text style={styles.primaryBtnText}>{SOLON_SHARE_BUTTON}</Text>}
                </Pressable>
            </View>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    overlay: {
        justifyContent: 'center',
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.82)',
    },
    wrap: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 20,
    },
    fullCard: {
        width: SOLON_CARD_WIDTH,
        height: SOLON_CARD_HEIGHT,
    },
    targetsRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 18,
        alignSelf: 'stretch',
    },
    targetBtn: {
        flex: 1,
        height: 48,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(255,255,255,0.07)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.09)',
    },
    targetBtnText: {
        fontSize: 14,
        color: '#F4F7F5',
        fontFamily: 'Inter_600SemiBold',
    },
    primaryBtn: {
        marginTop: 12,
        alignSelf: 'stretch',
        height: 54,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#10B981',
    },
    primaryBtnText: {
        fontSize: 16,
        color: '#07090C',
        fontFamily: 'Inter_700Bold',
    },
    dim: {
        opacity: 0.7,
    },

    // ── The card ──
    card: {
        width: SOLON_CARD_WIDTH,
        height: SOLON_CARD_HEIGHT,
        borderRadius: 28,
        overflow: 'hidden',
        paddingHorizontal: 34,
        paddingTop: 64,
        paddingBottom: 34,
        justifyContent: 'space-between',
    },
    cardInner: {
        alignItems: 'center',
    },
    avatar: {
        width: 108,
        height: 108,
        borderRadius: 54,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(255,255,255,0.06)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.10)',
    },
    avatarEmoji: {
        fontSize: 62,
        lineHeight: 74,
    },
    avatarArt: {
        width: AVATAR_ART_SIZE,
        height: AVATAR_ART_SIZE,
    },
    cardName: {
        marginTop: 18,
        fontSize: 26,
        lineHeight: 32,
        letterSpacing: -0.4,
        textAlign: 'center',
        color: '#F4F7F5',
        fontFamily: 'Inter_800ExtraBold',
    },
    verdictPill: {
        marginTop: 14,
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
    },
    verdictText: {
        fontSize: 12,
        letterSpacing: 1.2,
        fontFamily: 'Inter_700Bold',
    },
    quoteBlock: {
        marginTop: 28,
        alignSelf: 'stretch',
        paddingLeft: 16,
    },
    quoteRule: {
        position: 'absolute',
        left: 0,
        top: 4,
        bottom: 4,
        width: 3,
        borderRadius: 2,
        backgroundColor: '#34D399',
    },
    quoteText: {
        flexShrink: 1,
        fontSize: 21,
        lineHeight: 30,
        letterSpacing: -0.2,
        color: '#E8EDEB',
        fontFamily: 'Inter_600SemiBold',
    },
    cardFooter: {
        textAlign: 'center',
        fontSize: 12,
        letterSpacing: 0.2,
        color: '#7C8A88',
        fontFamily: 'Inter_600SemiBold',
    },
});

export default ShareCardSolon;
