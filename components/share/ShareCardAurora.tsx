/** @jsxImportSource stash-keep-colours */ // own artwork, the same on every theme
// "Aurora" share card — typography-led poster: "I'M SAVING SMARTER WITH STASH"
// with the avatar inline at type height, soft corner glows. Identity only:
// avatar, name, @handle, PRO/FOUNDER pills.

import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { CARD_HEIGHT, CARD_WIDTH, ShareCardProps, shareCardTokens } from './shareCardTypes';
import { ShareCardBadges } from './ShareCardBadges';
import { ShareCardWatermark } from './ShareCardWatermark';

const T = shareCardTokens;

export function ShareCardAurora({ data, tr }: ShareCardProps): React.JSX.Element {
    const initial = data.displayName.charAt(0).toUpperCase();
    const handle = '@' + data.username;

    return (
        <View style={styles.root}>
            {/* Aurora glows — real radial falloff; pulled in from mockup offscreen values */}
            <Svg width={280} height={280} style={styles.aurora1}>
                <Defs>
                    <RadialGradient id="auroraTR" cx="50%" cy="50%" r="50%">
                        <Stop offset="0%" stopColor={T.accent} stopOpacity={0.18} />
                        <Stop offset="45%" stopColor="#0D9488" stopOpacity={0.07} />
                        <Stop offset="100%" stopColor={T.accent} stopOpacity={0} />
                    </RadialGradient>
                </Defs>
                <Circle cx={140} cy={140} r={140} fill="url(#auroraTR)" />
            </Svg>
            <Svg width={260} height={260} style={styles.aurora2}>
                <Defs>
                    <RadialGradient id="auroraBL" cx="50%" cy="50%" r="50%">
                        <Stop offset="0%" stopColor={T.accent} stopOpacity={0.07} />
                        <Stop offset="100%" stopColor={T.accent} stopOpacity={0} />
                    </RadialGradient>
                </Defs>
                <Circle cx={130} cy={130} r={130} fill="url(#auroraBL)" />
            </Svg>

            {/* Brand row */}
            <View style={styles.brandRow}>
                <View style={styles.brandLeft}>
                    <Image source={require('../../assets/images/logo-mark.png')} style={styles.logo} />
                    <Text style={styles.wordmark}>STASH</Text>
                </View>
                <View style={styles.handleChip}>
                    <Text style={styles.handleChipText} numberOfLines={1}>
                        {handle}
                    </Text>
                </View>
            </View>

            {/* Hero typography block */}
            <View style={styles.hero}>
                <View style={styles.heroLine}>
                    {data.avatarUrl ? (
                        <Image source={{ uri: data.avatarUrl }} style={styles.inlineAvatar} />
                    ) : (
                        <LinearGradient
                            colors={['#134E3A', '#0E3D2E', '#0B2B21']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={styles.inlineAvatar}
                        >
                            <Text style={styles.inlineAvatarInitial}>{initial}</Text>
                        </LinearGradient>
                    )}
                    <Text style={styles.heroText}>{tr("I'm saving").toUpperCase()}</Text>
                </View>

                <View style={styles.heroLine}>
                    <Text style={styles.heroText}>{tr('smarter').toUpperCase()}</Text>
                </View>

                <View style={styles.heroLine}>
                    <Text style={styles.heroTextMuted}>{tr('with').toUpperCase()}</Text>
                    <Text style={styles.heroTextAccent}>{' STASH'}</Text>
                </View>

                {/* Name + badges */}
                <View style={styles.whoRow}>
                    <Text style={styles.whoName} numberOfLines={1} adjustsFontSizeToFit>
                        {data.displayName}
                    </Text>
                </View>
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
                <Text style={styles.urlText} numberOfLines={1}>
                    {data.profileUrl}
                </Text>
            </View>
            <ShareCardWatermark style={styles.watermark} />
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        overflow: 'hidden',
        backgroundColor: T.canvas,
        flexDirection: 'column',
        paddingTop: 33,
        paddingHorizontal: 29,
        paddingBottom: 31,
    },
    aurora1: {
        position: 'absolute',
        top: -60,
        right: -70,
    },
    aurora2: {
        position: 'absolute',
        bottom: -80,
        left: -80,
    },
    brandRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    brandLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
    },
    logo: {
        width: 27,
        height: 27,
        borderRadius: 7,
    },
    wordmark: {
        fontFamily: T.fontDisplay,
        fontSize: 12,
        letterSpacing: 4,
        color: T.text,
    },
    handleChip: {
        borderWidth: 1,
        borderColor: 'rgba(52,211,153,0.4)',
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 16,
        maxWidth: 170,
    },
    handleChipText: {
        fontFamily: T.fontMonoBold,
        fontSize: 10,
        letterSpacing: 0.3,
        color: T.accentBright,
    },
    hero: {
        marginTop: 96,
    },
    heroLine: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 11,
    },
    inlineAvatar: {
        width: 48,
        height: 48,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: 'rgba(52,211,153,0.55)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    inlineAvatarInitial: {
        fontFamily: T.fontBold,
        fontSize: 20,
        color: '#6EE7B7',
    },
    heroText: {
        fontFamily: T.fontBlack,
        fontSize: 47,
        lineHeight: 49,
        letterSpacing: -2,
        color: T.text,
    },
    heroTextMuted: {
        fontFamily: T.fontBlack,
        fontSize: 47,
        lineHeight: 49,
        letterSpacing: -2,
        color: '#44514F',
    },
    heroTextAccent: {
        fontFamily: T.fontBlack,
        fontSize: 47,
        lineHeight: 49,
        letterSpacing: -2,
        color: T.accentBright,
    },
    whoRow: {
        marginTop: 26,
        flexDirection: 'row',
        alignItems: 'center',
    },
    whoName: {
        fontFamily: T.fontBold,
        fontSize: 16,
        letterSpacing: -0.3,
        color: T.text,
        maxWidth: 280,
    },
    badges: {
        marginTop: 12,
        flexDirection: 'row',
    },
    footer: {
        marginTop: 'auto',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    ctaPill: {
        backgroundColor: T.accent,
        paddingVertical: 11,
        paddingHorizontal: 17,
        borderRadius: 19,
    },
    ctaText: {
        fontFamily: T.fontBold,
        fontSize: 12,
        color: T.accentDeep,
    },
    urlText: {
        fontFamily: T.fontMono,
        fontSize: 9,
        color: '#707D7B',
        flexShrink: 1,
        marginLeft: 12,
        textAlign: 'right',
    },
    watermark: {
        marginTop: 10,
        textAlign: 'right',
    },
});
