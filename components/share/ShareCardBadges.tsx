/** @jsxImportSource stash-keep-colours */ // own artwork, the same on every theme
// Static PRO / FOUNDER pills for the share cards. These mirror the app-wide
// ProBadge (gold Crown) and VerifiedBadge (emerald BadgeCheck) visual language
// but are context-free and non-interactive — the cards are captured as images,
// so they must render from props alone.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BadgeCheck, Crown } from 'lucide-react-native';
import { shareCardTokens as T } from './shareCardTypes';

const GOLD = T.gold;
const EMERALD = T.accent;

export function ShareCardBadges({ isPro, isVerified }: { isPro: boolean; isVerified: boolean }) {
    if (!isPro && !isVerified) return null;
    return (
        <View style={styles.row}>
            {isVerified && (
                <View style={[styles.pill, styles.founderPill]}>
                    <BadgeCheck size={11} color={EMERALD} strokeWidth={2.5} />
                    <Text style={[styles.pillText, { color: EMERALD }]} allowFontScaling={false}>
                        FOUNDER
                    </Text>
                </View>
            )}
            {isPro && (
                <View style={[styles.pill, styles.proPill]}>
                    <Crown size={11} color={GOLD} fill={GOLD} strokeWidth={2} />
                    <Text style={[styles.pillText, { color: GOLD }]} allowFontScaling={false}>
                        PRO
                    </Text>
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    pill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 999,
        borderWidth: 1,
    },
    founderPill: {
        backgroundColor: '#04130C',
        borderColor: '#10B98140',
    },
    proPill: {
        backgroundColor: '#1F1606',
        borderColor: '#FBBF2440',
    },
    pillText: {
        fontFamily: T.fontBold,
        fontSize: 9,
        letterSpacing: 1,
    },
});
