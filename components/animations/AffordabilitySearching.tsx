// components/animations/AffordabilitySearching.tsx
//
// Shown in the Atlas chat WHILE the affordability engine works: the window after the
// text reply lands but before the AffordabilityCard resolves. It uses the same scan
// line and placeholder rows as the shop search that follows (components/shopping/
// SearchScan.tsx), so the two read as one search, not two loaders. The words stay
// general because no shop search has started yet, and one may not start at all.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import { SearchScan } from '../shopping/SearchScan';
import { translateUiString } from '../../lib/i18n/translationStore';
import { border, text as textTok } from '../../constants/designTokens';

export function AffordabilitySearching() {
    return (
        <View style={styles.card}>
            <Text style={styles.status} accessibilityLiveRegion="polite">
                {translateUiString('Finding options within your budget…')}
            </Text>
            <SearchScan />
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#161E2B',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: border.hairline,
        padding: 16,
        marginVertical: 8,
        width: '100%',
        alignSelf: 'flex-start',
    },
    status: { color: textTok.primary, fontSize: 14, lineHeight: 22, fontWeight: '600', marginBottom: 10 },
});
