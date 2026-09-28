// components/ProUpsellPanel.tsx
//
// The one Pro upsell block, shared by the Atlas "out of free chats" panel,
// ProGate and the Pro sheet: what the user gets in their words, one emerald
// button, the deal in a line under it, and an optional quiet link.
//
//   <ProUpsellPanel title=… body=… onUpgrade={() => openPaywall('netWorth')} />
//
// The button always opens the paywall (which carries the store disclosures and
// the purchase), so its label names the deal the paywall preselects: "Try Pro
// free for 7 days" when the viewer can get the trial, else "Go Pro".

import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from './Text';
import { Pressable } from './Pressable';
import { useProOffer } from '../hooks/useProOffer';
import { proOfferCopy } from '../lib/proOfferCopy';
import { accent, control, radius, text } from '../constants/designTokens';

interface ProUpsellPanelProps {
    /** Translated title. */
    title: string;
    /** Translated one-line body. */
    body: string;
    /** Opens the paywall. */
    onUpgrade: () => void;
    /** Shown above the title (the sheet's feature icon). */
    icon?: React.ReactNode;
    /** Translated quiet link under the price line. */
    fallbackLabel?: string;
    onFallback?: () => void;
    style?: StyleProp<ViewStyle>;
    testID?: string;
}

export function ProUpsellPanel({ title, body, onUpgrade, icon, fallbackLabel, onFallback, style, testID }: ProUpsellPanelProps) {
    const { cta, priceLine } = proOfferCopy(useProOffer());
    return (
        <View style={[styles.panel, style]} testID={testID}>
            {icon ? <View style={styles.iconRing}>{icon}</View> : null}
            <View style={styles.copy}>
                <Text style={styles.title} accessibilityRole="header" translate={false}>{title}</Text>
                <Text style={styles.body} translate={false}>{body}</Text>
            </View>
            <Pressable
                onPress={onUpgrade}
                style={({ pressed }) => [styles.button, pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
                accessibilityLabel={cta}
                testID={testID ? `${testID}-upgrade` : undefined}
            >
                <Text style={styles.buttonText} translate={false}>{cta}</Text>
            </Pressable>
            {priceLine ? <Text style={styles.priceLine} translate={false}>{priceLine}</Text> : null}
            {fallbackLabel && onFallback ? (
                <Pressable
                    onPress={onFallback}
                    style={styles.fallback}
                    accessibilityRole="button"
                    accessibilityLabel={fallbackLabel}
                    testID={testID ? `${testID}-fallback` : undefined}
                >
                    <Text style={styles.fallbackText} translate={false}>{fallbackLabel}</Text>
                </Pressable>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    panel: {
        gap: 14,
    },
    iconRing: {
        width: 52,
        height: 52,
        borderRadius: 26,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: accent.washStrong,
    },
    copy: {
        gap: 6,
    },
    title: {
        fontSize: 20,
        lineHeight: 26,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        color: text.bright,
    },
    body: {
        fontSize: 15,
        lineHeight: 21,
        fontFamily: 'Inter_400Regular',
        color: text.secondary,
    },
    button: {
        minHeight: control.height,
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: radius.control,
        backgroundColor: accent.base,
        alignItems: 'center',
        justifyContent: 'center',
    },
    buttonText: {
        textAlign: 'center',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        color: accent.onAccent,
    },
    priceLine: {
        textAlign: 'center',
        fontSize: 13,
        lineHeight: 18,
        fontFamily: 'Inter_400Regular',
        color: text.secondary,
    },
    fallback: {
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    fallbackText: {
        fontSize: 15,
        fontWeight: '500',
        fontFamily: 'Inter_500Medium',
        color: text.secondary,
    },
});
