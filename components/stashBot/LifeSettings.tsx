// Stash Bot's life, in his own settings (inside "What Stash Bot remembers" on the Stash screen):
// what he is learning, fewer words, and a way to start his learning over. Quiet by design: a
// list, one switch and one text link, no filled buttons competing with the screen's own.

import React, { useCallback } from 'react';
import { Alert, StyleSheet, Switch, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';
import type { CompanionMemory, TrickId } from '../../lib/stashBot/life';

const t = (s: string) => translateUiString(s);
const TRICKS: { id: TrickId; label: string }[] = [
    { id: 'wave', label: 'Wave' },
    { id: 'coinBalance', label: 'Coin balance' },
];

/** How good he is at a trick, in words (never a number to chase). */
export function trickLevel(skill: number): string {
    if (skill >= 0.8) return 'Nailed it';
    if (skill >= 0.5) return 'Pretty good';
    if (skill >= 0.2) return 'Getting the hang of it';
    return 'Just starting';
}

interface Props {
    life: { memory: CompanionMemory | null; lessChat: boolean; setLessChat: (on: boolean) => void; reset: () => void };
}

export function LifeSettings({ life }: Props) {
    const { memory, lessChat, setLessChat, reset } = life;
    const learning = memory ? TRICKS.filter((tr) => memory.tricks[tr.id].practice > 0) : [];
    const confirmReset = useCallback(() => {
        Alert.alert(
            t('Reset what Stash Bot learned?'),
            t('Its tricks and what it knows you like start over. Its personality and memories stay.'),
            [{ text: t('Cancel'), style: 'cancel' }, { text: t('Reset'), style: 'destructive', onPress: reset }],
        );
    }, [reset]);
    if (!memory) return null;
    return (
        <View style={styles.wrap}>
            {learning.length ? (
                <View style={styles.group} accessible accessibilityLabel={`${t('What Stash Bot is learning')}: ${learning.map((tr) => `${t(tr.label)}, ${t(trickLevel(memory.tricks[tr.id].skill))}`).join('; ')}`}>
                    <Text style={styles.note} translate={false}>{t('What Stash Bot is learning')}</Text>
                    {learning.map((tr) => (
                        <View key={tr.id} style={styles.row}>
                            <Text style={styles.label} translate={false}>{t(tr.label)}</Text>
                            <Text style={styles.value} translate={false}>{t(trickLevel(memory.tricks[tr.id].skill))}</Text>
                        </View>
                    ))}
                </View>
            ) : null}
            <View style={styles.row}>
                <View style={styles.text}>
                    <Text style={styles.label} translate={false}>{t('Chat less')}</Text>
                    <Text style={styles.note} translate={false}>{t('Fewer words from Stash Bot. It still tells you what you need.')}</Text>
                </View>
                <Switch value={lessChat} onValueChange={setLessChat} accessibilityLabel={t('Chat less')} ph-label="stash.life.less_chat" />
            </View>
            <Pressable onPress={confirmReset} accessibilityRole="button" hitSlop={8} style={styles.link} ph-label="stash.life.reset">
                <Text style={styles.linkText} translate={false}>{t('Reset what Stash Bot learned')}</Text>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { gap: 12, marginTop: 4 },
    group: { gap: 6 },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 32 },
    text: { flex: 1, gap: 2 },
    label: { color: '#e2e8f0', fontSize: 15 },
    value: { color: '#94a3b8', fontSize: 14 },
    note: { color: '#94a3b8', fontSize: 13 },
    link: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
    linkText: { color: '#fca5a5', fontSize: 14 },
});
