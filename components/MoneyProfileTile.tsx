// components/MoneyProfileTile.tsx
//
// Compact dashboard tile for the Money Profile (replaces the big card). Matches
// the "Your money" grid tiles (dark, 47% width). Everyone can see the headline
// score; the personality breakdown remains a Pro feature.

import React, { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Brain, ChevronRight, LockKeyhole } from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useProStatus } from '../context/ProStatusContext';
import {
    archetypeMeta,
    fetchFinancialPersonality,
    fetchMoneyFormScorePreview,
    MONEY_FORM_BAND_META,
    moneyFormBand,
    type FinancialPersonality,
} from '../lib/financialPersonality';
import { translateUiString } from '../lib/i18n/translationStore';

interface Props {
    onPress: () => void;
}

export const MoneyProfileTile = React.memo(function MoneyProfileTile({ onPress }: Props) {
    const { viewerIsPro, openPaywall } = useProStatus();
    const [profile, setProfile] = useState<FinancialPersonality | null>(null);
    const [previewScore, setPreviewScore] = useState<number | null>(null);
    const mounted = useRef(true);

    useFocusEffect(useCallback(() => {
        mounted.current = true;
        if (viewerIsPro) {
            setPreviewScore(null);
            fetchFinancialPersonality().then((b) => {
                if (mounted.current) setProfile(b?.personality ?? null);
            });
        } else {
            setProfile(null);
            fetchMoneyFormScorePreview().then((preview) => {
                if (mounted.current) setPreviewScore(preview?.score ?? null);
            });
        }
        return () => { mounted.current = false; };
    }, [viewerIsPro]));

    const hasProfile = profile && profile.archetype !== 'getting_started';
    const meta = hasProfile ? archetypeMeta(profile.archetype) : null;
    const score = hasProfile ? profile.money_form_score : previewScore;
    const band = MONEY_FORM_BAND_META[moneyFormBand(score)];
    const accessibilityLabel = score != null
        ? `${translateUiString('Money Profile')}. ${translateUiString('Money Form score')} ${score} / 100, ${translateUiString(band.label)}.${meta ? ` ${translateUiString(meta.label)}.` : ''}${viewerIsPro ? '' : ` ${translateUiString('Unlock with Pro')}.`}`
        : translateUiString('Money Profile');
    const handlePress = viewerIsPro ? onPress : () => openPaywall('moneyPersonality');

    return (
        <Pressable
            style={({ pressed }) => [styles.tile, pressed && { opacity: 0.9 }]}
            onPress={handlePress}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
        >
            <View style={styles.header}>
                <Brain color="#10B981" size={24} strokeWidth={1.5} />
                <Text style={styles.title}>Money Profile</Text>
                {viewerIsPro
                    ? <ChevronRight size={12} color="#4B5563" style={styles.trailingIcon} />
                    : <LockKeyhole size={13} color="#FBBF24" style={styles.trailingIcon} />}
            </View>
            {meta && score != null ? (
                <>
                    <View style={styles.scoreRow}>
                        <Text style={styles.score}>{score}</Text>
                        <View style={styles.bandWrap}>
                            <View style={[styles.bandDot, { backgroundColor: band.color }]} />
                            <Text style={[styles.band, { color: band.color }]}>{band.label}</Text>
                        </View>
                    </View>
                    <Text style={styles.archetype} numberOfLines={1}>{meta.emoji} {meta.label}</Text>
                </>
            ) : score != null ? (
                <>
                    <View style={styles.scoreRow}>
                        <Text style={styles.score}>{score}</Text>
                        <View style={styles.bandWrap}>
                            <View style={[styles.bandDot, { backgroundColor: band.color }]} />
                            <Text style={[styles.band, { color: band.color }]}>{band.label}</Text>
                        </View>
                    </View>
                    <Text style={styles.archetype}>Money Form score</Text>
                </>
            ) : meta ? (
                <>
                    <Text style={styles.emoji}>{meta.emoji}</Text>
                    <Text style={styles.archetype} numberOfLines={1}>{meta.label}</Text>
                    <Text style={styles.label}>Learning your Money Form</Text>
                </>
            ) : (
                <Text style={styles.label}>Learning your Money Form</Text>
            )}
            <Text style={styles.tapHint}>{viewerIsPro ? 'Tap to view' : 'Unlock with Pro'}</Text>
        </Pressable>
    );
});

const styles = StyleSheet.create({
    tile: { backgroundColor: '#1F2937', borderRadius: 16, padding: 20, width: '47%', minHeight: 150 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
    title: { fontSize: 14, color: '#FFFFFF', fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    trailingIcon: { marginLeft: 'auto' },
    scoreRow: { flexDirection: 'row', alignItems: 'baseline', gap: 9 },
    score: { color: '#FFFFFF', fontSize: 31, lineHeight: 34, fontWeight: '800', fontFamily: 'Inter_700Bold' },
    bandWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    bandDot: { width: 6, height: 6, borderRadius: 3 },
    band: { fontSize: 11, fontWeight: '700', fontFamily: 'Inter_600SemiBold' },
    emoji: { fontSize: 28, lineHeight: 34, marginBottom: 2 },
    archetype: { fontSize: 13, color: '#9CA3AF', fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    label: { fontSize: 12, color: '#9CA3AF', fontFamily: 'Inter_400Regular' },
    tapHint: { fontSize: 10, color: '#6B7280', fontFamily: 'Inter_400Regular', marginTop: 4 },
});
