import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import {
    CARD_WIDTH,
    CARD_HEIGHT,
    ShareCardProps,
    shareCardTokens,
} from './shareCardTypes';

const T = shareCardTokens;

// Deterministic barcode sequence (same as mockup HTML)
const BAR_SEQ = [3,1,2,1,4,1,1,2,3,1,2,4,1,1,3,2,1,1,4,2,1,3,1,2,1,1,4,1,2,3,1,2,1,4,1,1,3,1,2,1,4,2,1,3,1,1,2,1,4,1,2,3,1,1,2,4,1,3,1,2];

function buildBarcode() {
    const bars: Array<{ width: number; marginRight: number }> = [];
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
    const tierLabel = data.isPro
        ? tr('Pro').toUpperCase()
        : tr('Member').toUpperCase();
    const savingSince = tr('Saving since {date}').replace('{date}', data.memberSince);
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
                    <View style={styles.who}>
                        <View style={styles.nameRow}>
                            <Text
                                style={styles.name}
                                numberOfLines={1}
                                adjustsFontSizeToFit
                            >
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
                        <Text style={styles.handle} numberOfLines={1}>
                            {'@' + data.username}
                        </Text>
                        <Text style={styles.since} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                            {savingSince.toUpperCase()}
                        </Text>
                    </View>
                </View>

                {/* Perforation divider */}
                <View style={styles.perforation}>
                    {/* left notch */}
                    <View style={[styles.notch, styles.notchLeft]} />
                    {/* dashes */}
                    <View style={styles.dashes}>
                        {Array.from({ length: 32 }).map((_, i) => (
                            <View key={i} style={styles.dash} />
                        ))}
                    </View>
                    {/* right notch */}
                    <View style={[styles.notch, styles.notchRight]} />
                </View>

                {/* Ledger */}
                <View style={styles.ledger}>
                    <View style={styles.ledgerRow}>
                        <Text style={styles.ledgerKey}>
                            {tr('Achievements').toUpperCase()}
                        </Text>
                        <Text style={styles.ledgerValue} numberOfLines={1}>
                            {data.achievementsUnlocked}
                            <Text style={styles.ledgerValueFaint}>
                                {'  / ' + data.achievementsTotal}
                            </Text>
                        </Text>
                    </View>
                    <View style={[styles.ledgerRow, styles.ledgerRowBorder]}>
                        <Text style={styles.ledgerKey}>
                            {tr('Goals crushed').toUpperCase()}
                        </Text>
                        <Text style={[styles.ledgerValue, styles.ledgerValueGreen]} numberOfLines={1}>
                            {data.goalsCrushed}
                        </Text>
                    </View>
                    <View style={[styles.ledgerRow, styles.ledgerRowBorder]}>
                        <Text style={styles.ledgerKey}>
                            {tr('Days saving').toUpperCase()}
                        </Text>
                        <Text style={styles.ledgerValue} numberOfLines={1}>
                            {data.daysSaving}
                        </Text>
                    </View>
                </View>

                {/* Barcode */}
                <View style={styles.barcodeSection}>
                    <View style={styles.barcodeRow}>
                        {BARS.map((bar, i) => (
                            <View
                                key={i}
                                style={[
                                    styles.bar,
                                    { width: bar.width, marginRight: bar.marginRight },
                                ]}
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

                {/* Footer invite */}
                <View style={styles.inviteRow}>
                    <Text style={styles.inviteText}>{tr('Add me on Stash')}</Text>
                </View>
            </LinearGradient>
        </View>
    );
}

const CARD_W = 293;

const styles = StyleSheet.create({
    root: {
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        borderRadius: 0,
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
        paddingBottom: 25,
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
        marginTop: 32,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 17,
    },
    avatar: {
        width: 77,
        height: 77,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(110,231,183,0.25)',
    },
    avatarInitial: {
        fontFamily: T.fontBold,
        fontSize: 32,
        color: '#6EE7B7',
    },
    who: {
        flex: 1,
        flexDirection: 'column',
    },
    nameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        flexShrink: 1,
    },
    name: {
        fontFamily: T.fontDisplay,
        fontSize: 25,
        letterSpacing: -0.8,
        color: T.text,
        flexShrink: 1,
    },
    tick: {
        width: 15,
        height: 15,
        borderRadius: 8,
        backgroundColor: T.accent,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    handle: {
        marginTop: 5,
        fontFamily: T.fontMono,
        fontSize: 13,
        color: T.accentBright,
    },
    since: {
        marginTop: 7,
        fontFamily: T.fontSemi,
        fontSize: 9,
        letterSpacing: 1.5,
        color: '#707D7B',
    },
    perforation: {
        marginTop: 28,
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
    ledger: {
        marginTop: 27,
        flexDirection: 'column',
    },
    ledgerRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        paddingVertical: 13,
    },
    ledgerRowBorder: {
        borderTopWidth: 1,
        borderTopColor: 'rgba(255,255,255,0.07)',
    },
    ledgerKey: {
        fontFamily: T.fontSemi,
        fontSize: 10,
        letterSpacing: 2,
        color: T.textMuted,
    },
    ledgerValue: {
        fontFamily: T.fontMonoBold,
        fontSize: 21,
        letterSpacing: -0.3,
        color: T.text,
        fontVariant: ['tabular-nums'],
    },
    ledgerValueFaint: {
        fontFamily: T.fontMono,
        fontSize: 10,
        color: T.textFaint,
    },
    ledgerValueGreen: {
        color: T.accentBright,
    },
    barcodeSection: {
        marginTop: 24,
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
    },
    codeUrl: {
        fontFamily: T.fontMono,
        fontSize: 9,
        color: T.accentBright,
        flexShrink: 1,
        textAlign: 'right',
    },
    inviteRow: {
        marginTop: 16,
        alignItems: 'center',
    },
    inviteText: {
        fontFamily: T.fontSemi,
        fontSize: 11,
        letterSpacing: 0.2,
        color: '#93A09D',
        textAlign: 'center',
    },
});
