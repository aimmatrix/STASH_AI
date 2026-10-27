// Stash Bot hosting a sign-up step (botOnboarding flag): the real bot (StashScene,
// Widget mode, see-through) beside a speech bubble that answers what the person just did.
//
// The bot plays the line's reaction whenever the line changes, never on every keystroke:
// the line only changes when the answer crosses into a new kind of answer. A build with no
// 3D (no react-native-webview, or WebGL failed) gets the flat bot from StashScene itself.
// Tapping the bot waves; it never navigates. The bubble is a polite live region, so a
// screen reader hears the bot's answer without losing its place.

import React from 'react';
import { I18nManager, StyleSheet, View } from 'react-native';
import { surface, text as textToken } from '../../../../constants/designTokens';
import type { BotLine } from '../../../../lib/stashBot/onboardingLines';
import { botA11yLabel } from '../../../../lib/stashBot/onboardingLines';
import { translateUiString } from '../../../../lib/i18n/translationStore';
import { DEFAULT_LOOK, type StashLook } from '../../../../lib/stashPet/catalog';
import { Pressable } from '../../../Pressable';
import { StashScene, type StashBotReaction, type StashSceneHandle } from '../../../stashPet/StashScene';
import { Text } from '../../../Text';

/** A bot made today: a Baby, alive and happy. */
const NEW_BOT = { stage: 'baby', life: 'ok', mood: 'happy' } as const;

export function lookFor(colour: string): StashLook {
    return { ...DEFAULT_LOOK, colour, wear: {} };
}

export function BotHost({ colour, name, line, size = 'small', testID }: {
    colour: string;
    name: string;
    line: BotLine;
    /**
     * small: bot beside the bubble (most steps). compact: a short row that fits in a footer
     * above the keyboard (Money). large: bubble over a bigger bot.
     */
    size?: 'small' | 'compact' | 'large';
    testID?: string;
}) {
    const scene = React.useRef<StashSceneHandle>(null);
    const look = React.useMemo(() => lookFor(colour), [colour]);
    const played = React.useRef<string | null>(null);
    const seq = React.useRef(0);

    const react = React.useCallback((name: StashBotReaction) => {
        seq.current += 1;
        scene.current?.react(name, `host-${seq.current}`);
    }, []);

    React.useEffect(() => {
        scene.current?.widget(true, I18nManager.isRTL);
        react('peekIn');
    }, [react]);

    React.useEffect(() => {
        if (played.current === line.line) return;
        const first = played.current === null;
        played.current = line.line;
        if (!first && line.reaction) react(line.reaction);
    }, [line.line, line.reaction, react]);

    const bot = (
        <Pressable
            onPress={() => react('wave')}
            accessibilityRole="image"
            accessibilityLabel={botA11yLabel(name)}
            accessibilityHint={translateUiString('Tap to say hello')}
            style={size === 'large' ? s.botLarge : size === 'compact' ? s.botCompact : s.botSmall}
            testID={testID ? `${testID}-bot` : undefined}
        >
            <StashScene ref={scene} look={look} status={NEW_BOT} sound={false} awake style={StyleSheet.absoluteFill} />
        </Pressable>
    );
    const bubble = (
        <View style={[s.bubble, size === 'large' ? s.bubbleLarge : size === 'compact' ? s.bubbleCompact : s.bubbleSmall]} accessibilityLiveRegion="polite">
            <Text style={[s.line, size === 'compact' && s.lineCompact]} translate={false} maxFontSizeMultiplier={size === 'compact' ? 1.3 : 1.6} testID={testID ? `${testID}-line` : undefined}>{line.line}</Text>
        </View>
    );
    if (size === 'large') {
        return <View style={s.column} testID={testID}>{bubble}{bot}</View>;
    }
    return <View style={s.row} testID={testID}>{bot}{bubble}</View>;
}

const s = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
    column: { alignItems: 'center', gap: 4 },
    botSmall: { width: 92, height: 100, flexShrink: 0, backgroundColor: 'transparent' },
    botLarge: { width: 180, height: 180, backgroundColor: 'transparent' },
    botCompact: { width: 56, height: 60, flexShrink: 0, backgroundColor: 'transparent' },
    bubble: { backgroundColor: textToken.primary, paddingHorizontal: 14, paddingVertical: 10 },
    // The corner nearest the bot is squared off: the bubble points at who is talking.
    bubbleSmall: { flex: 1, borderRadius: 18, borderBottomStartRadius: 4, marginBottom: 12 },
    bubbleLarge: { borderRadius: 18, alignSelf: 'stretch' },
    bubbleCompact: { flex: 1, borderRadius: 16, borderBottomStartRadius: 4, marginBottom: 6, paddingVertical: 7, paddingHorizontal: 12 },
    line: { color: surface.screen, fontSize: 15, lineHeight: 21, fontWeight: '500' },
    lineCompact: { fontSize: 14, lineHeight: 19 },
});
