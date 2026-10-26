// components/access/AccessLegalLinks.tsx
//
// Terms of Use and Privacy Policy, where a person is about to subscribe (the
// store's rule for an auto-renewing subscription: working links on the screen
// that sells it). Quiet text links, 44pt targets, no underline.

import React from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { accent } from '../../constants/designTokens';
import { LEGAL_URLS } from '../../constants/Legal';
import { Pressable } from '../Pressable';
import { Text } from '../Text';

export function AccessLegalLinks() {
    return (
        <View style={styles.row}>
            <Pressable ph-label="access.terms" onPress={() => { Linking.openURL(LEGAL_URLS.terms).catch(() => {}); }}
                accessibilityRole="link" accessibilityLabel="Terms of Use" style={styles.link} hitSlop={6} testID="access-link-terms">
                <Text style={styles.text}>Terms of Use</Text>
            </Pressable>
            <Pressable ph-label="access.privacy" onPress={() => { Linking.openURL(LEGAL_URLS.privacy).catch(() => {}); }}
                accessibilityRole="link" accessibilityLabel="Privacy Policy" style={styles.link} hitSlop={6} testID="access-link-privacy">
                <Text style={styles.text}>Privacy Policy</Text>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 24 },
    link: { minHeight: 44, justifyContent: 'center' },
    text: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: accent.light },
});
