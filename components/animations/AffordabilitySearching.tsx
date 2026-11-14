// components/animations/AffordabilitySearching.tsx
//
// Shown in the Atlas chat WHILE the affordability engine works: the window after the
// text reply lands but before the AffordabilityCard resolves. It uses the same scan
// line and placeholder rows as the shop search that follows (components/shopping/
// SearchScan.tsx), so the two read as one search, not two loaders. The words stay
// general because no shop search has started yet, and one may not start at all.

import React, { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import { SearchScan } from '../shopping/SearchScan';
import { translateUiString } from '../../lib/i18n/translationStore';
import { border, text as textTok } from '../../constants/designTokens';

const STATUS_TEXT = 'Finding options within your budget…';

export function AffordabilitySearching() {
    // accessibilityLiveRegion does nothing on iOS, so VoiceOver is told once, when the
    // search starts (same approach as ShoppingSearching in components/shopping/SearchScan.tsx).
    useEffect(() => {
        AccessibilityInfo.announceForAccessibility(translateUiString(STATUS_TEXT));
    }, []);

    return (
        <View style={styles.card}>
            <Text style={styles.status} accessibilityLiveRegion="polite">
                {translateUiString(STATUS_TEXT)}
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
