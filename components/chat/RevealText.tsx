// Text that travels into place instead of appearing.
//
// Every word sits in its own clipping box and slides up from behind it, one
// after the next. The point is that a reply is never "dropped" fully-formed:
// gemini-proxy returns one complete JSON body (there is no SSE anywhere in it),
// so the whole string is in hand before the bubble opens. Revealing it here on
// the client is therefore a *reveal*, not a stream — which is the better deal:
// the timing is exact, it cannot stall mid-sentence on a bad connection, and it
// is trivially skippable.
//
// Word-level, deliberately, not character-level: a typewriter reads slow and
// gimmicky, where words landing in sequence reads as a thought being composed.
//
// Only ever pass `animate` for a message that genuinely just arrived. History
// must render instantly — a FlatList recycles rows, and re-cascading a
// three-week-old message every time it scrolls back into view is worse than no
// animation at all.
import { useMemo } from 'react';
import { StyleProp, TextStyle, View } from 'react-native';
import Animated, {
    Easing,
    useReducedMotion,
    withDelay,
    withTiming,
    type EntryExitAnimationFunction,
} from 'react-native-reanimated';
import { Text } from '../Text';
import { MAX_FONT_SCALE } from '../fontScaleCap';

/** ms between consecutive words. */
const STEP_MS = 22;
/** How long one word takes to travel. */
const DURATION_MS = 240;
/**
 * Cap on the total stagger. Past this the remaining words land together —
 * without it a long reply would take seconds to finish arriving, which is the
 * exact "slow" feeling the reveal is meant to avoid.
 */
const CAP_MS = 700;

/** Matches the CSS cubic-bezier(.22, 1, .36, 1) the design was drawn against. */
const CURVE = Easing.bezier(0.22, 1, 0.36, 1);

/**
 * Builds the per-word entering animation.
 *
 * `distance` is how far below its box the word starts. It must exceed the clip
 * height or the word's top edge peeks over the boundary before it moves.
 */
function makeEnter(delayMs: number, distance: number): EntryExitAnimationFunction {
    return () => {
        'worklet';
        return {
            initialValues: { transform: [{ translateY: distance }] },
            animations: {
                transform: [
                    {
                        translateY: withDelay(
                            delayMs,
                            withTiming(0, { duration: DURATION_MS, easing: CURVE }),
                        ),
                    },
                ],
            },
        };
    };
}

export function RevealText({
    text,
    style,
    animate = false,
    lineHeight,
}: {
    text: string;
    style?: StyleProp<TextStyle>;
    /** True only for a message that arrived just now. See the note above. */
    animate?: boolean;
    /** The bubble's line height — sets both the clip height and the travel. */
    lineHeight: number;
}) {
    const reduceMotion = useReducedMotion();

    // Split once per text change, not per render: a long chat re-renders often.
    //
    // Lines first, THEN words. The first version split on spaces alone, which
    // silently ate every line break: a bulleted or multi-paragraph reply became
    // one run-on wrapped row. That was real enough that the proxy was told to
    // stop emitting lists (ded5cb1a) — a prompt working around a renderer bug.
    // Handling it here is what lets that constraint be relaxed again.
    const lines = useMemo(() => text.split('\n'), [text]);

    // Static path. Also the honest answer for "Reduce Motion" — the setting
    // means no motion, not less of it — and it keeps a single Text node, so
    // selection and VoiceOver behave exactly as they did before this existed.
    if (!animate || reduceMotion) {
        return <Text style={style} translate={false}>{text}</Text>;
    }

    // Runs across the whole reply, not per line, so the cascade keeps one
    // rhythm over a line break instead of restarting on each row.
    let wordIndex = 0;

    return (
        // The word boxes are a layout detail, not something a screen reader
        // should ever walk through one fragment at a time.
        <View accessible accessibilityLabel={text}>
            {lines.map((line, li) => {
                // A blank line is a paragraph gap and has to keep its height.
                if (line === '') {
                    return <View key={`gap-${li}`} style={{ height: lineHeight }} />;
                }
                const words = line.split(' ');
                return (
                    <View
                        key={`line-${li}`}
                        style={{ flexDirection: 'row', flexWrap: 'wrap' }}
                    >
                        {words.map((word, wi) => {
                            const delay = Math.min(wordIndex * STEP_MS, CAP_MS);
                            wordIndex += 1;
                            return (
                                <View key={`${wi}-${word}`} style={{ overflow: 'hidden' }}>
                                    <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE}
                                        entering={makeEnter(
                                            delay,
                                            // 1.4x clears the box with room to
                                            // spare, so a descender never shows
                                            // before the word travels.
                                            lineHeight * 1.4,
                                        )}
                                        style={style}
                                    >
                                        {wi < words.length - 1 ? `${word} ` : word}
                                    </Animated.Text>
                                </View>
                            );
                        })}
                    </View>
                );
            })}
        </View>
    );
}
