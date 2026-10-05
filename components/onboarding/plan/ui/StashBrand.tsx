import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Text } from '../../../Text';

export function StashBrand() {
    return <View style={styles.brand} accessible accessibilityRole="text" accessibilityLabel="Stash AI">
        <Image source={require('../../../../assets/images/logo-mark.png')} style={styles.logo} accessible={false} />
        <Text translate={false} maxFontSizeMultiplier={1.4} style={styles.name}>Stash AI</Text>
    </View>;
}
const styles = StyleSheet.create({
    brand: { flexDirection: 'row', alignItems: 'center', gap: 9, flexShrink: 1 },
    logo: { width: 36, height: 36, borderRadius: 11 },
    name: { color: '#EEF6EF', fontSize: 19, fontWeight: '700', letterSpacing: -0.6, flexShrink: 1 },
});
