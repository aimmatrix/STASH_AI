/** @jsxImportSource stash-keep-colours */ // own artwork, the same on every theme
// "Emerald Noir" share card — avatar-led identity card on a deep charcoal-green
// gradient with a soft radial glow. Identity only: avatar, name, @handle,
// PRO/FOUNDER pills, CTA + profile URL.

import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { CARD_HEIGHT, CARD_WIDTH, ShareCardProps, shareCardTokens } from './shareCardTypes';
import { ShareCardBadges } from './ShareCardBadges';
import { ShareCardWatermark } from './ShareCardWatermark';

const T = shareCardTokens;

export function ShareCardNoir({ data, tr }: ShareCardProps): React.JSX.Element {
    const initial = data.displayName.charAt(0).toUpperCase();

    return (
        <LinearGradient
            colors={['#0D1620', '#0A1118', '#081209']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0.2, y: 1 }}
            style={styles.root}
        >
            {/* soft emerald glow behind the identity block — real radial falloff */}
            <Svg width={340} height={340} style={styles.glow}>
                <Defs>
                    <RadialGradient id="noirGlow" cx="50%" cy="50%" r="50%">
                        <Stop offset="0%" stopColor={T.accent} stopOpacity={0.13} />
                        <Stop offset="45%" stopColor={T.accent} stopOpacity={0.05} />
                        <Stop offset="100%" stopColor={T.accent} stopOpacity={0} />
                    </RadialGradient>
                </Defs>
                <Circle cx={170} cy={170} r={170} fill="url(#noirGlow)" />
            </Svg>

            {/* Brand row */}
            <View style={styles.brandRow}>
                <Image source={require('../../assets/images/logo-mark.png')} style={styles.logo} />
                <Text style={styles.wordmark}>
                    STASH<Text style={styles.dot}>.</Text>
                </Text>
            </View>

            {/* Identity — centered, generous */}
            <View style={styles.identity}>
                <View style={styles.avatarRing}>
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
                </View>

                <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit>
                    {data.displayName}
                </Text>
                <Text style={styles.handle} numberOfLines={1}>
                    {'@' + data.username}
                </Text>

                {(data.isPro || data.isVerified) && (
                    <View style={styles.badges}>
                        <ShareCardBadges isPro={data.isPro} isVerified={data.isVerified} />
                    </View>
                )}
            </View>

            {/* Footer */}
            <View style={styles.footer}>
                <View style={styles.ctaPill}>
                    <Text style={styles.ctaText}>{tr('Add me on Stash')}</Text>
                </View>
                <Text style={styles.link} numberOfLines={1}>
                    {data.profileUrl}
                </Text>
                <ShareCardWatermark style={styles.watermark} />
            </View>
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    root: {
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        overflow: 'hidden',
        flexDirection: 'column',
        alignItems: 'center',
        paddingTop: 32,
        paddingHorizontal: 29,
        paddingBottom: 29,
    },
    glow: {
        position: 'absolute',
        top: 130,
        left: '50%',
        marginLeft: -170,
    },
    brandRow: {
        alignSelf: 'stretch',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
    },
    logo: {
        width: 28,
        height: 28,
        borderRadius: 7,
    },
    wordmark: {
        fontFamily: T.fontDisplay,
        fontSize: 13,
        letterSpacing: 5,
        color: T.text,
    },
    dot: {
        color: T.accent,
    },
    identity: {
        alignItems: 'center',
        marginTop: 92,
    },
    avatarRing: {
        width: 172,
        height: 172,
        borderRadius: 86,
        borderWidth: 1.5,
        borderColor: 'rgba(16,185,129,0.65)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatar: {
        width: 156,
        height: 156,
        borderRadius: 78,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarInitial: {
        fontFamily: T.fontBold,
        fontSize: 64,
        color: '#6EE7B7',
        letterSpacing: -1,
    },
    name: {
        marginTop: 28,
        fontFamily: T.fontDisplay,
        fontSize: 36,
        letterSpacing: -1.2,
        color: T.text,
        maxWidth: 300,
    },
    handle: {
        marginTop: 8,
        fontFamily: T.fontSemi,
        fontSize: 17,
        letterSpacing: -0.2,
        color: T.accentBright,
        maxWidth: 300,
    },
    badges: {
        marginTop: 18,
    },
    footer: {
        marginTop: 'auto',
        alignItems: 'center',
        gap: 12,
    },
    ctaPill: {
        backgroundColor: T.accent,
        paddingVertical: 12,
        paddingHorizontal: 21,
        borderRadius: 22,
    },
    ctaText: {
        fontFamily: T.fontBold,
        fontSize: 14,
        letterSpacing: -0.2,
        color: T.accentDeep,
    },
    link: {
        fontFamily: T.fontSemi,
        fontSize: 11,
        letterSpacing: 0.2,
        color: '#7C8A87',
        maxWidth: 300,
    },
    watermark: {
        marginTop: 2,
    },
});
