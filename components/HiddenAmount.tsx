// components/HiddenAmount.tsx
//
// Premium replacement for the `••••••` placeholder shown when the user
// toggles balance privacy. Keeps the currency symbol visible (so the brain
// still parses "this is a money value") and replaces the digits with a
// quiet redaction pill — same vibe as Monzo and Revolut's hide-balance.
//
// Two variants:
//   - `hero`   — used next to the dashboard's safe-to-spend amount (fontSize 64).
//   - `inline` — used inside the small Total Balance pill (fontSize ~14).

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { SUPPORTED_CURRENCIES, type CurrencyCode } from '../constants/Currencies';

interface Props {
    currencyCode: string;
    variant?: 'hero' | 'inline';
}

export function HiddenAmount({ currencyCode, variant = 'hero' }: Props) {
    const symbol = SUPPORTED_CURRENCIES[currencyCode as CurrencyCode]?.symbol ?? '';
    const isHero = variant === 'hero';
    return (
        <View style={isHero ? styles.heroRow : styles.inlineRow}>
            <Text style={isHero ? styles.heroSymbol : styles.inlineSymbol}>{symbol}</Text>
            <View style={isHero ? styles.heroBar : styles.inlineBar} />
        </View>
    );
}

const styles = StyleSheet.create({
    // ─── hero (fontSize 64 sites) ────────────────────────────────────────────
    heroRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    heroSymbol: {
        fontSize: 56,
        fontWeight: '800',
        color: '#374151', // slate-700, intentionally muted vs the live amount's #10B981
        fontFamily: 'Inter_700Bold',
        lineHeight: 64,
        includeFontPadding: false,
    },
    heroBar: {
        width: 144,
        height: 24,
        borderRadius: 12,
        backgroundColor: '#1F2937', // slate-800
        // 1px inner highlight gives the pill a subtle "redacted" depth without
        // looking like a button. No shadow, no gradient — those would read as
        // interactive.
        borderWidth: 1,
        borderColor: '#374151',
    },

    // ─── inline (~14pt parent) ───────────────────────────────────────────────
    inlineRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    inlineSymbol: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
        fontWeight: '500',
        includeFontPadding: false,
    },
    inlineBar: {
        width: 54,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#374151',
    },
});
