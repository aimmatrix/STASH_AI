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

export function ShareCardNoir({ data, tr }: ShareCardProps): React.JSX.Element {
    const initial = data.displayName.charAt(0).toUpperCase();
    const handle = '@' + data.username;

    return (
        <LinearGradient
            colors={['#0D1620', '#0A1118', '#081209']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0.2, y: 1 }}
            style={styles.root}
        >
            {/* soft emerald glow behind identity block — real radial falloff */}
            <Svg width={307} height={307} style={styles.glow}>
                <Defs>
                    <RadialGradient id="noirGlow" cx="50%" cy="50%" r="50%">
                        <Stop offset="0%" stopColor={T.accent} stopOpacity={0.13} />
                        <Stop offset="45%" stopColor={T.accent} stopOpacity={0.05} />
                        <Stop offset="100%" stopColor={T.accent} stopOpacity={0} />
                    </RadialGradient>
                </Defs>
                <Circle cx={153.5} cy={153.5} r={153.5} fill="url(#noirGlow)" />
            </Svg>

            {/* Brand row */}
            <View style={styles.brandRow}>
                <Image
                    source={require('../../assets/images/logo-mark.png')}
                    style={styles.logo}
                />
                <Text style={styles.wordmark}>
                    STASH<Text style={styles.dot}>.</Text>
                </Text>
            </View>

            {/* Identity */}
            <View style={styles.identity}>
                {/* Avatar ring */}
                <View style={styles.avatarRing}>
                    {data.avatarUrl ? (
                        <Image
                            source={{ uri: data.avatarUrl }}
                            style={styles.avatar}
                        />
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

                <Text
                    style={styles.name}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                >
                    {data.displayName}
                </Text>

                <View style={styles.handleRow}>
                    <Text style={styles.handle}>{handle}</Text>
                    {data.isVerified && (
                        <View style={styles.tick}>
                            <Svg width={9} height={9} viewBox="0 0 24 24">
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

            {/* Stats */}
            <View style={styles.stats}>
                <View style={styles.stat}>
                    <Text style={styles.statLabel}>
                        {tr('Achievements').toUpperCase()}
                    </Text>
                    <Text style={styles.statValue} numberOfLines={1}>
                        {data.achievementsUnlocked}
                        <Text style={styles.statValueFaint}>
                            {'  / ' + data.achievementsTotal}
                        </Text>
                    </Text>
                </View>

                <View style={styles.stat}>
                    <Text style={styles.statLabel}>
                        {tr('Goals crushed').toUpperCase()}
                    </Text>
                    <Text style={[styles.statValue, styles.statValueGreen]} numberOfLines={1}>
                        {data.goalsCrushed}
                    </Text>
                </View>

                <View style={styles.stat}>
                    <Text style={styles.statLabel}>
                        {tr('Days saving').toUpperCase()}
                    </Text>
                    <Text style={styles.statValue} numberOfLines={1}>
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
                <Text style={styles.link} numberOfLines={1}>
                    {data.profileUrl}
                </Text>
            </View>
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    root: {
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        borderRadius: 0,
        overflow: 'hidden',
        flexDirection: 'column',
        paddingTop: 32,
        paddingHorizontal: 29,
        paddingBottom: 29,
    },
    glow: {
        position: 'absolute',
        top: 120,
        left: '50%',
        marginLeft: -154,
    },
    brandRow: {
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
        marginTop: 32,
    },
    avatarRing: {
        width: 132,
        height: 132,
        borderRadius: 66,
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.65)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatar: {
        width: 119,
        height: 119,
        borderRadius: 60,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarInitial: {
        fontFamily: T.fontBold,
        fontSize: 50,
        color: '#6EE7B7',
        letterSpacing: -1,
    },
    name: {
        marginTop: 17,
        fontFamily: T.fontDisplay,
        fontSize: 31,
        letterSpacing: -1.2,
        color: T.text,
    },
    handleRow: {
        marginTop: 6,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    handle: {
        fontFamily: T.fontSemi,
        fontSize: 15,
        letterSpacing: -0.2,
        color: T.accentBright,
    },
    tick: {
        width: 16,
        height: 16,
        borderRadius: 8,
        backgroundColor: T.accent,
        alignItems: 'center',
        justifyContent: 'center',
    },
    stats: {
        marginTop: 37,
        flexDirection: 'column',
        gap: 13,
    },
    stat: {
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        borderTopWidth: 1,
        borderTopColor: 'rgba(255,255,255,0.09)',
        paddingTop: 12,
    },
    statLabel: {
        fontFamily: T.fontSemi,
        fontSize: 10,
        letterSpacing: 2,
        color: '#94A3A6',
    },
    statValue: {
        fontFamily: T.fontDisplay,
        fontSize: 32,
        letterSpacing: -1,
        color: T.text,
        fontVariant: ['tabular-nums'],
    },
    statValueFaint: {
        fontFamily: T.fontSemi,
        fontSize: 13,
        color: T.textFaint,
        letterSpacing: 0,
    },
    statValueGreen: {
        color: T.accentBright,
    },
    footer: {
        marginTop: 'auto',
        flexDirection: 'column',
        gap: 10,
    },
    ctaPill: {
        alignSelf: 'flex-start',
        backgroundColor: T.accent,
        paddingVertical: 11,
        paddingHorizontal: 19,
        borderRadius: 20,
    },
    ctaText: {
        fontFamily: T.fontBold,
        fontSize: 13,
        letterSpacing: -0.2,
        color: T.accentDeep,
    },
    link: {
        fontFamily: T.fontSemi,
        fontSize: 11,
        letterSpacing: 0.2,
        color: '#7C8A87',
    },
});
