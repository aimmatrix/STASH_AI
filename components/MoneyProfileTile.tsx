// components/MoneyProfileTile.tsx
//
// Compact dashboard tile for the Money Profile (replaces the big card). Matches
// the "Your money" grid tiles (dark, 47% width). Shows the archetype emoji +
// name for Pro users (cheap cached read); tapping opens the full screen.

import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Brain, ChevronRight } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useProStatus } from '../context/ProStatusContext';
import { archetypeMeta, fetchFinancialPersonality } from '../lib/financialPersonality';

interface Props {
    onPress: () => void;
}

export const MoneyProfileTile = React.memo(function MoneyProfileTile({ onPress }: Props) {
    const { viewerIsPro } = useProStatus();
    const [archetype, setArchetype] = useState<string | null>(null);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        if (viewerIsPro) {
            fetchFinancialPersonality().then((b) => {
                const a = b?.personality?.archetype;
                if (mounted.current && a && a !== 'getting_started') setArchetype(a);
            });
        }
        return () => { mounted.current = false; };
    }, [viewerIsPro]);

    const meta = archetype ? archetypeMeta(archetype) : null;

    return (
        <Pressable
            style={({ pressed }) => [styles.tile, pressed && { opacity: 0.9 }]}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel="Money Profile. Tap to view."
        >
            <View style={styles.header}>
                <Brain color="#10B981" size={24} strokeWidth={1.5} />
                <Text style={styles.title}>Money Profile</Text>
                <ChevronRight size={12} color="#4B5563" style={{ marginLeft: 'auto' }} />
            </View>
            {meta ? (
                <>
                    <Text style={styles.emoji}>{meta.emoji}</Text>
                    <Text style={styles.archetype} numberOfLines={1}>{meta.label}</Text>
                </>
            ) : (
                <>
                    <Text style={styles.emoji}>{viewerIsPro ? '🔍' : '🔒'}</Text>
                    <Text style={styles.label}>{viewerIsPro ? 'Your spending DNA' : 'Pro feature'}</Text>
                </>
            )}
            <Text style={styles.tapHint}>Tap to view</Text>
        </Pressable>
    );
});

const styles = StyleSheet.create({
    tile: { backgroundColor: '#1F2937', borderRadius: 16, padding: 20, width: '47%', minHeight: 150 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
    title: { fontSize: 14, color: '#FFFFFF', fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    emoji: { fontSize: 28, lineHeight: 34, marginBottom: 2 },
    archetype: { fontSize: 16, color: '#10B981', fontWeight: '700', fontFamily: 'Inter_700Bold' },
    label: { fontSize: 12, color: '#9CA3AF', fontFamily: 'Inter_400Regular' },
    tapHint: { fontSize: 10, color: '#6B7280', fontFamily: 'Inter_400Regular', marginTop: 4 },
});
