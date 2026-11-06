/** @jsxImportSource stash-keep-colours */ // own artwork, the same on every theme
// "Member Pass" share card — private-banking membership ticket: card head with
// tier chip, identity row, perforation divider, decorative barcode + profile
// URL. Identity only: avatar, name, @handle, PRO/FOUNDER pills.

import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { CARD_HEIGHT, CARD_WIDTH, ShareCardProps, shareCardTokens } from './shareCardTypes';
import { ShareCardBadges } from './ShareCardBadges';
import { ShareCardWatermark } from './ShareCardWatermark';

const T = shareCardTokens;

// Deterministic barcode sequence (same as mockup HTML)
const BAR_SEQ = [3,1,2,1,4,1,1,2,3,1,2,4,1,1,3,2,1,1,4,2,1,3,1,2,1,1,4,1,2,3,1,2,1,4,1,1,3,1,2,1,4,2,1,3,1,1,2,1,4,1,2,3,1,1,2,4,1,3,1,2];

function buildBarcode() {
    const bars: { width: number; marginRight: number }[] = [];
    let totalWidth = 0;
    const maxWidth = 237; // card inner width: 293 - 2*28 = 237pt
    for (let i = 0; i < BAR_SEQ.length; i++) {
        const w = BAR_SEQ[i] * (3.4 / 3);
        const mr = BAR_SEQ[(i * 7) % BAR_SEQ.length] * (2.6 / 3);
        if (totalWidth + w + mr > maxWidth) break;
        bars.push({ width: w, marginRight: mr });
        totalWidth += w + mr;
    }
    return bars;
}

const BARS = buildBarcode();

export function ShareCardMemberPass({ data, tr }: ShareCardProps): React.JSX.Element {
    const initial = data.displayName.charAt(0).toUpperCase();
    const tierLabel = data.isPro ? tr('Pro').toUpperCase() : tr('Member').toUpperCase();
    const codeLeft = ('@' + data.username).toUpperCase();

    return (
        // Page background
        <View style={styles.root}>
            {/* Centered card */}
            <LinearGradient
                colors={['#121A22', '#0D141B', '#0C1410']}
                start={{ x: 0, y: 0 }}
                end={{ x: 0.15, y: 1 }}
                style={styles.card}
            >
                {/* Card head */}
                <View style={styles.cardHead}>
                    <View style={styles.cardHeadLeft}>
                        <Image
                            source={require('../../assets/images/logo-mark.png')}
                            style={styles.logo}
                        />
                        <Text style={styles.cardTitle}>STASH</Text>
                    </View>
                    <View style={styles.tierChip}>
                        <Text style={styles.tierText}>{tierLabel}</Text>
                    </View>
                </View>

                {/* Member row */}
                <View style={styles.memberRow}>
                    {data.avatarUrl ? (
                        <Image source={{ uri: data.avatarUrl }} style={styles.avatar} />
                    ) : (
                        <LinearGradient
                            colors={['#134E3A', '#0E3D2E', '#0B2B21']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={styles.avatar}
                        >
                            <Text style={styles.avatarInitial}>{initial}</Text>
                        </LinearGradient>
                    )}
                    <View style={styles.who}>
                        <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit>
                            {data.displayName}
                        </Text>
                        <Text style={styles.handle} numberOfLines={1}>
                            {'@' + data.username}
                        </Text>
                    </View>
                </View>

                {/* Badge row */}
                {(data.isPro || data.isVerified) && (
                    <View style={styles.badges}>
                        <ShareCardBadges isPro={data.isPro} isVerified={data.isVerified} />
                    </View>
                )}

                {/* Perforation divider */}
                <View style={styles.perforation}>
                    <View style={[styles.notch, styles.notchLeft]} />
                    <View style={styles.dashes}>
                        {Array.from({ length: 32 }).map((_, i) => (
                            <View key={i} style={styles.dash} />
                        ))}
                    </View>
                    <View style={[styles.notch, styles.notchRight]} />
                </View>

                {/* Barcode */}
                <View style={styles.barcodeSection}>
                    <View style={styles.barcodeRow}>
                        {BARS.map((bar, i) => (
                            <View
                                key={i}
                                style={[styles.bar, { width: bar.width, marginRight: bar.marginRight }]}
                            />
                        ))}
                    </View>
                    <View style={styles.codeLine}>
                        <Text style={styles.codeText} numberOfLines={1}>
                            {codeLeft}
                        </Text>
                        <Text style={styles.codeUrl} numberOfLines={1}>
                            {data.profileUrl}
                        </Text>
                    </View>
                </View>
            </LinearGradient>

            {/* Footer invite — on the page, below the card */}
            <Text style={styles.inviteText}>{tr('Add me on Stash')}</Text>
            <ShareCardWatermark style={styles.watermark} />
        </View>
    );
}

const CARD_W = 293;

const styles = StyleSheet.create({
    root: {
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        overflow: 'hidden',
        backgroundColor: T.canvasDeep,
        alignItems: 'center',
        justifyContent: 'center',
    },
    card: {
        width: CARD_W,
        borderRadius: 21,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.09)',
        paddingTop: 29,
        paddingHorizontal: 27,
        paddingBottom: 27,
        overflow: 'hidden',
    },
    cardHead: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    cardHeadLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    logo: {
        width: 23,
        height: 23,
        borderRadius: 6,
    },
    cardTitle: {
        fontFamily: T.fontBold,
        fontSize: 10,
        letterSpacing: 3,
        color: '#E8EDEB',
    },
    tierChip: {
        borderWidth: 1.5,
        borderColor: 'rgba(52,211,153,0.45)',
        paddingVertical: 5,
        paddingHorizontal: 9,
        borderRadius: 13,
    },
    tierText: {
        fontFamily: T.fontMonoBold,
        fontSize: 8,
        letterSpacing: 2,
        color: T.accentBright,
    },
    memberRow: {
        marginTop: 34,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 17,
    },
    avatar: {
        width: 84,
        height: 84,
        borderRadius: 21,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(110,231,183,0.25)',
    },
    avatarInitial: {
        fontFamily: T.fontBold,
        fontSize: 34,
        color: '#6EE7B7',
    },
    who: {
        flex: 1,
        flexDirection: 'column',
    },
    name: {
        fontFamily: T.fontDisplay,
        fontSize: 26,
        letterSpacing: -0.8,
        color: T.text,
    },
    handle: {
        marginTop: 6,
        fontFamily: T.fontMono,
        fontSize: 13,
        color: T.accentBright,
    },
    badges: {
        marginTop: 18,
    },
    perforation: {
        marginTop: 26,
        height: 15,
        flexDirection: 'row',
        alignItems: 'center',
        position: 'relative',
    },
    notch: {
        position: 'absolute',
        width: 15,
        height: 15,
        borderRadius: 8,
        backgroundColor: T.canvasDeep,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.09)',
        top: 0,
    },
    notchLeft: {
        left: -34,
    },
    notchRight: {
        right: -34,
    },
    dashes: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    dash: {
        width: 6,
        height: 2,
        backgroundColor: 'rgba(255,255,255,0.22)',
    },
    barcodeSection: {
        marginTop: 26,
        flexDirection: 'column',
        gap: 9,
    },
    barcodeRow: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        height: 32,
        overflow: 'hidden',
    },
    bar: {
        height: 32,
        backgroundColor: '#E8EDEB',
        opacity: 0.92,
    },
    codeLine: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    codeText: {
        fontFamily: T.fontMono,
        fontSize: 9,
        letterSpacing: 2,
        color: '#707D7B',
        flexShrink: 1,
        marginRight: 10,
    },
    codeUrl: {
        fontFamily: T.fontMono,
        fontSize: 9,
        color: T.accentBright,
        flexShrink: 1,
        textAlign: 'right',
    },
    inviteText: {
        position: 'absolute',
        bottom: 36,
        fontFamily: T.fontSemi,
        fontSize: 12,
        letterSpacing: 0.2,
        color: '#93A09D',
        textAlign: 'center',
    },
    watermark: {
        position: 'absolute',
        bottom: 16,
        textAlign: 'center',
    },
});
