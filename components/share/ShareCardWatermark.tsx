/** @jsxImportSource stash-keep-colours */ // own artwork, the same on every theme
// Small attribution footer baked into every exported share card so a friend
// seeing the card has a path back to the app. Renders inside the
// react-native-view-shot capture boundary (not overlay chrome). Content is
// deliberately non-translatable — brand domain + referral code only, no
// words — so no i18n entries are needed.

import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { shareCardTokens } from './shareCardTypes';
import { useShareReferralCode } from './useShareReferralCode';

const T = shareCardTokens;

export function ShareCardWatermark({ style }: { style?: object }) {
    const code = useShareReferralCode();
    const label = code ? `stashai.co.uk · ${code}` : 'stashai.co.uk';
    return (
        <Text style={[styles.text, style]} numberOfLines={1} allowFontScaling={false}>
            {label}
        </Text>
    );
}

const styles = StyleSheet.create({
    text: {
        fontFamily: T.fontMono,
        fontSize: 9,
        letterSpacing: 0.4,
        color: T.textFaint,
        opacity: 0.7,
    },
});
