// components/FeatureUnavailable.tsx
//
// What an off-thesis route renders when lib/featureGates.isFeatureAvailable()
// is false (cut-to-the-spine pass, 2026-09-05). Deep links, stale push
// notifications and old saved widgets all land here instead of on a screen we
// no longer offer. Own back button per the recurring-UI rule.
import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { safeGoBack } from '../lib/navigation';
import { translateUiString } from '../lib/i18n/translationStore';
import { Pressable } from './Pressable';
import { Text } from './Text';

export default function FeatureUnavailable() {
    const router = useRouter();
    return (
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack()}
                    style={styles.back}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Go back')}
                    hitSlop={12}
                >
                    <ArrowLeft size={22} color="#F9FAFB" />
                </Pressable>
            </View>
            <View style={styles.body}>
                <Text style={styles.title}>{translateUiString('This part of Stash is taking a break')}</Text>
                <Text style={styles.sub}>
                    {translateUiString("We're focusing on the tools people use most. Nothing you saved has been deleted.")}
                </Text>
                <Pressable
                    onPress={() => router.replace('/')}
                    style={styles.cta}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Back to your money')}
                >
                    <Text style={styles.ctaText}>{translateUiString('Back to your money')}</Text>
                </Pressable>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: '#0B0F1A' },
    header: { paddingHorizontal: 16, paddingVertical: 8 },
    back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    body: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 12 },
    title: { color: '#F9FAFB', fontSize: 20, fontWeight: '700', textAlign: 'center' },
    sub: { color: '#9CA3AF', fontSize: 15, lineHeight: 22, textAlign: 'center' },
    cta: { marginTop: 16, backgroundColor: '#10B981', paddingVertical: 12, paddingHorizontal: 22, borderRadius: 12 },
    ctaText: { color: '#04120C', fontWeight: '700', fontSize: 15 },
});
