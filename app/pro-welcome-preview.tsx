import { Redirect, type Href } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { ProWelcomeModal } from '../components/pro/ProWelcomeModal';
import { accent, surface } from '../constants/designTokens';

/**
 * DEVELOPMENT ONLY: local route for reviewing the Pro activation moment. A
 * release bundle redirects straight back to Home, so the stashai://pro-welcome-preview
 * deep link never reaches the preview or its third-party portrait URL.
 */
export default function ProWelcomePreview() {
    const [visible, setVisible] = React.useState(true);

    if (!__DEV__) return <Redirect href={'/(tabs)' as Href} />;

    return (
        <View style={styles.root}>
            <ProWelcomeModal
                visible={visible}
                firstName="Alex"
                // A stock portrait so the medallion's avatar path is what gets reviewed.
                avatarUrl="https://i.pravatar.cc/300?img=12"
                initial="A"
                plan="annual"
                onDismiss={() => setVisible(false)}
            />
            {!visible && (
                <Pressable onPress={() => setVisible(true)} style={styles.replay}>
                    <Text style={styles.replayText}>Replay Pro animation</Text>
                </Pressable>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: surface.screen, alignItems: 'center', justifyContent: 'center' },
    replay: { paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12, backgroundColor: accent.base },
    replayText: { color: accent.onAccent, fontFamily: 'Inter_700Bold', fontWeight: '700' },
});
