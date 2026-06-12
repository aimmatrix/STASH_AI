import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import {
    CARD_WIDTH,
    CARD_HEIGHT,
    ShareCardProps,
    shareCardTokens,
} from './shareCardTypes';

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
                    <Image
                        source={require('../../assets/images/logo-mark.png')}
                        style={styles.logo}
                    />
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
                {/* Line 1: avatar + "I'M SAVING" */}
                <View style={styles.heroLine}>
                    {data.avatarUrl ? (
                        <Image
                            source={{ uri: data.avatarUrl }}
                            style={styles.inlineAvatar}
                        />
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
                    <Text style={styles.heroText}>
                        {tr("I'm saving").toUpperCase()}
                    </Text>
                </View>

                {/* Line 2: SMARTER */}
                <View style={styles.heroLine}>
                    <Text style={styles.heroText}>
                        {tr('smarter').toUpperCase()}
                    </Text>
                </View>

                {/* Line 3: WITH STASH */}
                <View style={styles.heroLine}>
                    <Text style={styles.heroTextMuted}>
                        {tr('with').toUpperCase()}
                    </Text>
                    <Text style={styles.heroTextAccent}>{' STASH'}</Text>
                </View>

                {/* Name + verified */}
                <View style={styles.whoRow}>
                    <Text style={styles.whoName} numberOfLines={1} adjustsFontSizeToFit>
                        {data.displayName}
                    </Text>
                    {data.isVerified && (
                        <View style={styles.tick}>
                            <Svg width={8} height={8} viewBox="0 0 24 24">
                                <Path
                                    d="M4 12.5L9.5 18L20 6.5"
                                    stroke={T.accentDeep}
                                    strokeWidth={3.4}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    fill="none"
                                />
                            </Svg>
                        </View>
                    )}
                </View>
            </View>

            {/* Stats grid: 2 cells top, 1 wide below */}
            <View style={styles.statsGrid}>
                {/* Achievements cell */}
                <View style={styles.cell}>
                    <Text style={styles.cellNum} numberOfLines={1}>
                        {data.achievementsUnlocked}
                        <Text style={styles.cellNumFaint}>
                            {' / ' + data.achievementsTotal}
                        </Text>
                    </Text>
                    <Text style={styles.cellLabel}>
                        {tr('Achievements').toUpperCase()}
                    </Text>
                </View>

                {/* Goals crushed cell */}
                <View style={styles.cell}>
                    <Text style={[styles.cellNum, styles.cellNumGreen]} numberOfLines={1}>
                        {data.goalsCrushed}
                    </Text>
                    <Text style={styles.cellLabel}>
                        {tr('Goals crushed').toUpperCase()}
                    </Text>
                </View>

                {/* Days saving — wide cell */}
                <View style={[styles.cell, styles.cellWide]}>
                    <Text style={styles.cellLabel}>
                        {tr('Days saving').toUpperCase()}
                    </Text>
                    <Text style={styles.cellNum} numberOfLines={1}>
                        {data.daysSaving}
                    </Text>
                </View>
            </View>

            {/* Footer */}
            <View style={styles.footer}>
                <View style={styles.ctaPill}>
                    <Text style={styles.ctaText}>
                        {tr('Add me on Stash')}
                    </Text>
                </View>
                <Text style={styles.urlText} numberOfLines={1}>
                    {data.profileUrl}
                </Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        borderRadius: 0,
        overflow: 'hidden',
        backgroundColor: T.canvas,
        flexDirection: 'column',
        paddingTop: 33,
        paddingHorizontal: 29,
        paddingBottom: 31,
    },
    // Glow positions — size/falloff live in the Svg radial gradients above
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
        borderWidth: 1.5,
        borderColor: 'rgba(52,211,153,0.4)',
        paddingVertical: 6,
        paddingHorizontal: 11,
        borderRadius: 16,
    },
    handleChipText: {
        fontFamily: T.fontMonoBold,
        fontSize: 10,
        letterSpacing: 0.3,
        color: T.accentBright,
    },
    hero: {
        marginTop: 43,
    },
    heroLine: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 11,
    },
    heroText: {
        fontFamily: T.fontBlack,
        fontSize: 47,
        letterSpacing: -2,
        lineHeight: 49,
        color: T.text,
    },
    heroTextMuted: {
        fontFamily: T.fontBlack,
        fontSize: 47,
        letterSpacing: -2,
        lineHeight: 49,
        color: '#44514F',
    },
    heroTextAccent: {
        fontFamily: T.fontBlack,
        fontSize: 47,
        letterSpacing: -2,
        lineHeight: 49,
        color: T.accentBright,
    },
    inlineAvatar: {
        width: 47,
        height: 47,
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
    whoRow: {
        marginTop: 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
    },
    whoName: {
        fontFamily: T.fontBold,
        fontSize: 15,
        letterSpacing: -0.3,
        color: T.text,
        flexShrink: 1,
    },
    tick: {
        width: 14,
        height: 14,
        borderRadius: 7,
        backgroundColor: T.accent,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    statsGrid: {
        marginTop: 37,
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 9,
    },
    cell: {
        flex: 1,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.09)',
        backgroundColor: 'rgba(255,255,255,0.025)',
        borderRadius: 16,
        paddingVertical: 15,
        paddingHorizontal: 16,
    },
    cellWide: {
        flexBasis: '100%',
        flex: 0,
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'space-between',
    },
    cellNum: {
        fontFamily: T.fontDisplay,
        fontSize: 37,
        letterSpacing: -1.3,
        color: T.text,
        fontVariant: ['tabular-nums'],
    },
    cellNumFaint: {
        fontFamily: T.fontSemi,
        fontSize: 14,
        color: T.textFaint,
        letterSpacing: -0.3,
    },
    cellNumGreen: {
        color: T.accentBright,
    },
    cellLabel: {
        marginTop: 5,
        fontFamily: T.fontSemi,
        fontSize: 9,
        letterSpacing: 1.8,
        color: T.textMuted,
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
        marginLeft: 8,
        textAlign: 'right',
    },
});
