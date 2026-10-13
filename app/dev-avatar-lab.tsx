// app/dev-avatar-lab.tsx
//
// Dev-only lab for the Solon characters: every character, pose, mood and
// reaction on demand, without placing a real call. Open with
// stashai://dev-avatar-lab on a dev build.

import { useState } from 'react';
import { Redirect, router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Pressable } from '../components/Pressable';
import { SolonCharacterAvatar } from '../components/SolonCharacterAvatar';
import { SolonCallVisual } from '../components/SolonCallVisual';
import { RoastHeatSheet } from '../components/RoastHeatSheet';
import { ShareSolonSheet } from '../components/share/ShareCardSolon';
import { CHARACTER_ART } from '../components/solonAvatar/art';
import { Text } from '../components/Text';
import { surface } from '../constants/designTokens';
import type { AvatarMood, AvatarReaction } from '../lib/solonAvatarMood';
import type { AvatarPose } from '../lib/solonAvatarPose';
import type { SolonCharacter } from '../lib/solonCharacter';

const CHARACTERS = Object.keys(CHARACTER_ART) as SolonCharacter[];
const POSES: AvatarPose[] = ['idle', 'listening', 'thinking', 'talking', 'offline'];
const MOODS: AvatarMood[] = ['neutral', 'happy', 'angry', 'shocked', 'suspicious', 'concerned', 'laughing'];
const CUES: AvatarReaction[] = ['boing', 'giggle', 'side-eye', 'fume', 'dizzy', 'double-take', 'interrupted', 'flip-off', 'glance', 'quirk'];

function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
    return (
        <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!on }} onPress={onPress} style={[styles.chip, on ? styles.chipOn : null]} testID={`lab-${label}`}>
            <Text style={styles.chipText}>{label}</Text>
        </Pressable>
    );
}

export default function DevAvatarLab() {
    const [character, setCharacter] = useState<SolonCharacter>('solon');
    const [pose, setPose] = useState<AvatarPose>('idle');
    const [mood, setMood] = useState<AvatarMood>('neutral');
    const [cue, setCue] = useState<{ reaction: AvatarReaction; id: number } | null>(null);
    const [pokes, setPokes] = useState<string[]>([]);
    // Stands in for your voice level while listening.
    const [checking, setChecking] = useState(false);
    const [reduceMotion, setReduceMotion] = useState(false);
    const [voice, setVoice] = useState(false);
    const [shareOpen, setShareOpen] = useState(false);
    const [roastOpen, setRoastOpen] = useState(false);
    if (!__DEV__) return <Redirect href="/" />;

    return (
        <SafeAreaView style={styles.root}>
            <ScrollView contentContainerStyle={styles.content}>
                <Chip label="← back" onPress={() => router.back()} />
                {/* Wrapped exactly like the call screen: a tap while talking interrupts. */}
                <Pressable
                    style={styles.stage}
                    disabled={pose !== 'talking'}
                    onPress={() => { setCue({ reaction: 'interrupted', id: Date.now() }); setChecking(false); setPose('idle'); }}
                >
                    <SolonCallVisual
                        character={character}
                        state={pose === 'talking' ? 'speaking' : pose === 'thinking' ? 'processing' : pose === 'offline' ? 'error' : pose}
                        mood={mood}
                        cue={cue}
                        size={260}
                        checkingFinances={checking}
                        reduceMotion={reduceMotion}
                        energy={pose === 'listening' ? (voice ? 0.85 : 0.15) : undefined}
                        onPoked={s => setPokes(p => [...p.slice(-5), s])}
                    />
                </Pressable>
                <Text style={styles.chipText} testID="lab-pokes">pokes: {pokes.join(' ')}</Text>
                <View style={styles.row}>
                    {CHARACTERS.map(c => <Chip key={c} label={c} on={c === character} onPress={() => setCharacter(c)} />)}
                </View>
                <View style={styles.row}>
                    {POSES.map(p => <Chip key={p} label={p} on={p === pose} onPress={() => { setChecking(false); setPose(p); }} />)}
                    <Chip label="you talk" on={voice} onPress={() => setVoice(v => !v)} />
                </View>
                <View style={styles.row}>
                    <Chip label={checking ? 'Put it away' : 'Check my finances'} on={checking}
                        onPress={() => { setChecking(!checking); setPose(checking ? 'talking' : 'thinking'); }} />
                    <Chip label="Reduce motion" on={reduceMotion} onPress={() => setReduceMotion(v => !v)} />
                    <Chip label="Share card" onPress={() => setShareOpen(true)} />
                    <Chip label="Roast sheet" onPress={() => setRoastOpen(true)} />
                </View>
                <View style={styles.row}>
                    {MOODS.map(m => <Chip key={m} label={m} on={m === mood} onPress={() => setMood(m)} />)}
                </View>
                <View style={styles.row}>
                    {CUES.map(r => <Chip key={r} label={r} onPress={() => setCue({ reaction: r, id: Date.now() })} />)}
                </View>
                <View style={styles.row}>
                    {CHARACTERS.map(c => (
                        <View key={c} style={styles.thumb}>
                            <SolonCharacterAvatar character={c} pose="idle" size={48} still />
                        </View>
                    ))}
                </View>
            </ScrollView>
            <RoastHeatSheet
                visible={roastOpen}
                character={character}
                onCharacterChange={setCharacter}
                onConfirm={() => setRoastOpen(false)}
                onDismiss={() => setRoastOpen(false)}
            />
            <ShareSolonSheet
                visible={shareOpen}
                onClose={() => setShareOpen(false)}
                text="That's £41.20 on a coffee machine you'll use twice. Wait until payday, then decide."
                character={character}
                verdict="wait"
                kind="verdict"
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: surface.screen },
    content: { padding: 16, gap: 12 },
    stage: { alignItems: 'center', paddingVertical: 8 },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: '#1f2937' },
    chipOn: { backgroundColor: '#10b981' },
    chipText: { color: '#fff', fontSize: 12 },
    thumb: { width: 48, height: 48 },
});
