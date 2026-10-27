/**
 * DEVELOPMENT ONLY: switch the seven-day access pilot between synthetic states
 * for visual review on a simulator (lib/access/devFixture.ts). A release
 * bundle redirects straight back to Home; nothing here touches the server.
 * Open with: xcrun simctl openurl <udid> stashai:///access/dev
 */
import { Redirect, router, type Href } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { accent, surface, text as ink } from '../../constants/designTokens';
import { AccessStatusBanner } from '../../components/access/AccessStatusBanner';
import { AccessContext, useAccess, type AccessValue } from '../../context/accessValue';
import { capabilitiesFor, resolveAccessPhase } from '../../lib/access/accessPolicy';
import {
    devFixtureExisting,
    devFixturePhase,
    devFixtureTerms,
    FIXTURE_PHASES,
    FIXTURE_TERMS,
    fixtureState,
    setDevFixture,
    subscribeDevFixture,
} from '../../lib/access/devFixture';

export default function AccessDevScreen() {
    const insets = useSafeAreaInsets();
    const access = useAccess();
    const [, force] = useState(0);
    useEffect(() => subscribeDevFixture(() => force(n => n + 1)), []);

    if (!__DEV__) return <Redirect href={'/(tabs)' as Href} />;

    const phase = devFixturePhase();
    const terms = devFixtureTerms();
    const Chip = ({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) => (
        <Pressable ph-label="access-dev.chip" onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
            style={[styles.chip, on && styles.chipOn]} testID={`access-dev-${label}`}>
            <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
        </Pressable>
    );
    return (
        <ScrollView style={styles.root} contentContainerStyle={{ padding: 20, paddingTop: insets.top + 16 }}>
            <Text style={styles.h}>Access pilot — dev fixture</Text>
            <Text style={styles.p}>Synthetic states only. No server calls, no purchases. Live phase: {access.phase}</Text>
            <Text style={styles.label}>State</Text>
            <View style={styles.row}>
                {FIXTURE_PHASES.map(p => <Chip key={p} label={p} on={phase === p} onPress={() => setDevFixture({ phase: p })} />)}
                <Chip label="off" on={phase === null} onPress={() => setDevFixture({ phase: null })} />
            </View>
            <Text style={styles.label}>Account</Text>
            <View style={styles.row}>
                <Chip label="new" on={!devFixtureExisting()} onPress={() => setDevFixture({ existing: false })} />
                <Chip label="existing" on={devFixtureExisting()} onPress={() => setDevFixture({ existing: true })} />
            </View>
            <Text style={styles.label}>Store terms</Text>
            <View style={styles.row}>
                {FIXTURE_TERMS.map(t => <Chip key={t} label={t} on={terms === t} onPress={() => setDevFixture({ terms: t })} />)}
            </View>
            <Text style={styles.label}>Open</Text>
            <View style={styles.row}>
                <Chip label="home" on={false} onPress={() => router.replace('/(tabs)' as Href)} />
                <Chip label="start" on={false} onPress={() => router.push('/access/start?source=dev' as Href)} />
                <Chip label="membership" on={false} onPress={() => router.push('/access?source=dev' as Href)} />
                <Chip label="recap" on={false} onPress={() => router.push('/access/recap' as Href)} />
            </View>
            <Text style={styles.label}>Home banner, each state (real component)</Text>
            {(['eligible', 'not_started', 'active', 'ending_soon', 'expired', 'expired_allowance', 'expired_allowance_used'] as const).map(p => {
                const now = Date.now();
                const st = fixtureState(p, now);
                const phaseFor = resolveAccessPhase({ state: st, now, storePro: false, loading: false });
                // The green start card is the fallback for a failed automatic start: show it in the gallery as that.
                const startable = phaseFor === 'eligible' || phaseFor === 'not_started';
                const value: AccessValue = {
                    ...access, phase: phaseFor, state: st, grant: st.grant, capabilities: capabilitiesFor(phaseFor, st.enforcementEnabled),
                    expiredAllowance: st.expiredAllowance,
                    serverNow: () => now, startFailed: startable, autoStartArmed: false,
                };
                return (
                    <View key={p} style={styles.gallery} testID={`access-dev-banner-${p}`}>
                        <Text style={styles.galleryLabel}>{p}</Text>
                        <AccessContext.Provider value={value}><AccessStatusBanner /></AccessContext.Provider>
                    </View>
                );
            })}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: surface.screen },
    h: { fontSize: 22, fontFamily: 'Inter_700Bold', color: ink.primary },
    p: { marginTop: 8, fontSize: 14, color: ink.secondary, fontFamily: 'Inter_400Regular' },
    label: { marginTop: 20, fontSize: 12, color: ink.muted, fontFamily: 'Inter_700Bold', textTransform: 'uppercase' },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
    chip: { paddingHorizontal: 12, minHeight: 40, justifyContent: 'center', borderRadius: 10, backgroundColor: surface.card },
    chipOn: { backgroundColor: accent.base },
    chipText: { color: ink.primary, fontFamily: 'Inter_500Medium', fontSize: 14 },
    chipTextOn: { color: accent.onAccent },
    gallery: { marginTop: 10 },
    galleryLabel: { fontSize: 11, color: ink.muted, marginBottom: 4, fontFamily: 'Inter_500Medium' },
});
