// components/summer/SummerPhotocard.tsx
//
// The Summer Challenge share card, per design screen 9: the verified proof
// photo framed in the emerald card, points + challenge line, STASH·AI mark.
// Generated after EVERY approved challenge — each share is a watermarked ad.
// `gold` is the weekly-winner edition (same layout, gold frame + accents);
// the result screen always renders standard, the winner flow passes gold.
//
// Capture idiom follows components/share/ShareProfileSheet.tsx: render at the
// logical card size inside a collapsable={false} wrapper the caller owns,
// captureRef at CARD_EXPORT_* for a crisp raster.

import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { accent, mark, moneyFont, text } from '../../constants/designTokens';
import { translateUiString } from '../../lib/i18n/translationStore';
import { Text } from '../Text';

const t = translateUiString;

// 4:5 portrait — feed-friendly on every network the card lands in.
export const CARD_LOGICAL_WIDTH = 320;
export const CARD_LOGICAL_HEIGHT = 400;
export const CARD_EXPORT_WIDTH = 1080;
export const CARD_EXPORT_HEIGHT = 1350;

const GOLD = mark.goal; // #fbbf24 — same token the task list uses for points

export interface SummerPhotocardProps {
    photoUri: string;
    /** Points that actually counted for this shot. */
    points: number;
    /** AI confidence 0–100 shown in the verified chip. */
    confidence: number;
    /** Challenge title, e.g. "Selfie at a street market". */
    title: string;
    /** Weekly-winner edition. */
    gold?: boolean;
}

export function SummerPhotocard({ photoUri, points, confidence, title, gold }: SummerPhotocardProps) {
    const frameColors = gold
        ? (['#2b230b', '#0b1220'] as const)
        : (['#0e2b22', '#0b1220'] as const);
    const accentColor = gold ? GOLD : accent.light;

    return (
        <LinearGradient
            colors={frameColors}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.6, y: 1 }}
            style={[styles.card, gold ? styles.cardGold : styles.cardStandard]}
        >
            <View style={styles.photoWrap}>
                <Image source={{ uri: photoUri }} style={styles.photo} resizeMode="cover" />
                <View style={[styles.vChip, gold && styles.vChipGold]}>
                    <Text style={[styles.vChipText, { color: accentColor }]}>
                        ✓ {confidence}% {t('verified')}
                    </Text>
                </View>
                {gold ? (
                    <View style={[styles.vChip, styles.winnerChip]}>
                        <Text style={[styles.vChipText, { color: GOLD }]}>🏆 {t('Weekly winner')}</Text>
                    </View>
                ) : null}
            </View>
            <View style={styles.foot}>
                <View style={styles.footLeft}>
                    <Text style={[styles.ptsLine, { color: accentColor }]}>+{points} {t('pts')}</Text>
                    <Text style={styles.chLine} numberOfLines={1}>{title}</Text>
                </View>
                <Text style={styles.brand}>
                    STASH<Text style={[styles.brand, { color: accentColor }]}>·AI</Text>
                </Text>
            </View>
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    card: {
        width: CARD_LOGICAL_WIDTH,
        height: CARD_LOGICAL_HEIGHT,
        borderRadius: 18,
        borderWidth: 1,
        padding: 14,
        overflow: 'hidden',
    },
    cardStandard: { borderColor: 'rgba(16,185,129,0.20)' },
    cardGold: { borderColor: 'rgba(251,191,36,0.35)' },

    photoWrap: {
        flex: 1,
        borderRadius: 12,
        overflow: 'hidden',
        backgroundColor: '#0d1728',
    },
    photo: { width: '100%', height: '100%' },
    vChip: {
        position: 'absolute',
        top: 8,
        left: 8,
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 4,
        backgroundColor: 'rgba(7,20,16,0.80)',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.20)',
    },
    vChipGold: { backgroundColor: 'rgba(24,18,4,0.80)', borderColor: 'rgba(251,191,36,0.25)' },
    winnerChip: {
        left: undefined,
        right: 8,
        backgroundColor: 'rgba(24,18,4,0.80)',
        borderColor: 'rgba(251,191,36,0.25)',
    },
    vChipText: { fontSize: 10, fontWeight: '600' },

    foot: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        marginTop: 12,
        gap: 10,
    },
    footLeft: { flex: 1, minWidth: 0 },
    ptsLine: { fontFamily: moneyFont, fontSize: 17 },
    chLine: { color: text.secondary, fontSize: 10.5, marginTop: 2 },
    brand: { color: text.secondary, fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
});
