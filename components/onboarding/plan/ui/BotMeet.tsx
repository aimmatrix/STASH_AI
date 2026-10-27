// Sign-up's first screen with Stash Bot (botOnboarding flag): meet the bot, pick its shell
// colour and its name. Two choices, both already made (Mint, "Bix"), so the button works
// at once; face, light and outfits wait for later. Finch hatches and names its pet in the
// first 40 seconds, before its questions; customising raises attachment, asking too much
// up front costs people (canvas "Stash Bot leads sign-up", 26 Oct 2026).
//
// BotMeetStage: the real bot on its stage (StashScene, not Widget mode: it can be dragged
// round and poked), with its line in a bubble over the top.
// BotMeetControls: the eight free shells as radio swatches, then the name and Shuffle.

import { Shuffle } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { accent, border, surface, text as textToken } from '../../../../constants/designTokens';
import { translateUiString } from '../../../../lib/i18n/translationStore';
import { BOT_NAME_MAX, FREE_SHELLS } from '../../../../lib/stashBot/botNames';
import { botA11yLabel, type BotLine } from '../../../../lib/stashBot/onboardingLines';
import { Pressable } from '../../../Pressable';
import { StashScene, type StashSceneHandle } from '../../../stashPet/StashScene';
import { Text } from '../../../Text';
import { TextInput } from '../../../TextInput';
import { lookFor } from './BotHost';
import { planStyles as p } from './planStyles';
import { ScrollLockContext } from './scrollLock';

const NEW_BOT = { stage: 'baby', life: 'ok', mood: 'happy' } as const;

export function BotMeetStage({ colour, name, line, compact }: { colour: string; name: string; line: BotLine; compact: boolean }) {
    const scene = React.useRef<StashSceneHandle>(null);
    const look = React.useMemo(() => lookFor(colour), [colour]);
    const said = React.useRef<string | null>(null);
    const lockScroll = React.useContext(ScrollLockContext);
    // Unlock if the stage goes away mid-drag.
    React.useEffect(() => () => lockScroll(false), [lockScroll]);
    React.useEffect(() => {
        if (said.current === line.line) return;
        const first = said.current === null;
        said.current = line.line;
        // On the stage the scene's own reactions are effects: a new colour already bounces it.
        if (!first && line.reaction === 'wave') scene.current?.fx('wave');
    }, [line.line, line.reaction]);
    return (
        <View style={[s.stage, compact && s.stageCompact]} testID="vnext-meet-stage">
            <StashScene
                ref={scene}
                look={look}
                status={NEW_BOT}
                sound={false} awake
                onEvent={(e) => { if (e.type === 'drag') lockScroll(e.on); }}
                style={StyleSheet.absoluteFill}
                accessibilityLabel={botA11yLabel(name)}
            />
            <View style={s.bubbleWrap} pointerEvents="none">
                <View style={s.bubble} accessibilityLiveRegion="polite">
                    <Text style={s.line} translate={false} maxFontSizeMultiplier={1.5} testID="vnext-meet-line">{line.line}</Text>
                </View>
            </View>
        </View>
    );
}

export function BotMeetControls({ colour, name, onColour, onName, onShuffle }: {
    colour: string;
    name: string;
    onColour: (id: string, colourName: string) => void;
    onName: (raw: string) => void;
    onShuffle: () => void;
}) {
    return (
        <View style={p.stack12}>
            <View style={s.swatches} accessibilityRole="radiogroup" accessibilityLabel={translateUiString('Its colour')}>
                {FREE_SHELLS.map((shell) => {
                    const on = shell.id === colour;
                    return (
                        <Pressable
                            key={shell.id}
                            onPress={() => onColour(shell.id, shell.name)}
                            accessibilityRole="radio"
                            accessibilityState={{ checked: on }}
                            accessibilityLabel={translateUiString(shell.name)}
                            hitSlop={4}
                            style={[s.swatch, on && s.swatchOn]}
                            testID={`vnext-meet-colour-${shell.id}`}
                        >
                            <View style={[s.swatchFill, { backgroundColor: shell.hex, borderColor: shell.shade }]} />
                        </Pressable>
                    );
                })}
            </View>
            <View style={s.nameRow}>
                <View style={[p.field, s.nameField]}>
                    <TextInput
                        style={[p.fieldInput, p.fieldText]}
                        value={name}
                        onChangeText={onName}
                        maxLength={BOT_NAME_MAX}
                        autoCorrect={false}
                        autoCapitalize="words"
                        returnKeyType="done"
                        placeholder="Its name"
                        placeholderTextColor={textToken.muted}
                        accessibilityLabel={translateUiString('Its name')}
                        testID="vnext-meet-name"
                    />
                </View>
                <Pressable onPress={onShuffle} style={s.shuffle} accessibilityRole="button" accessibilityLabel={translateUiString('Shuffle')} testID="vnext-meet-shuffle">
                    <Shuffle size={18} color={textToken.primary} />
                    <Text style={s.shuffleText} maxFontSizeMultiplier={1.6}>Shuffle</Text>
                </Pressable>
            </View>
        </View>
    );
}

const s = StyleSheet.create({
    stage: { height: 250, borderRadius: 28, overflow: 'hidden', backgroundColor: '#111c31' },
    stageCompact: { height: 190 },
    bubbleWrap: { position: 'absolute', top: 12, left: 12, right: 12, alignItems: 'center' },
    bubble: { backgroundColor: textToken.primary, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9, maxWidth: '100%' },
    line: { color: surface.screen, fontSize: 15, lineHeight: 21, fontWeight: '600', textAlign: 'center' },
    swatches: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
    swatch: { width: 40, height: 40, borderRadius: 20, borderWidth: 2.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
    swatchOn: { borderColor: accent.light },
    swatchFill: { width: 29, height: 29, borderRadius: 15, borderWidth: 2 },
    nameRow: { flexDirection: 'row', gap: 10, alignItems: 'stretch' },
    nameField: { flex: 1, minWidth: 0 },
    shuffle: { minHeight: 52, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, borderColor: border.hairline, backgroundColor: surface.card, flexDirection: 'row', alignItems: 'center', gap: 8 },
    shuffleText: { color: textToken.primary, fontSize: 15, fontWeight: '600' },
});
