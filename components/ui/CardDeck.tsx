// Fanned card deck — a horizontal carousel where neighbouring cards sit behind
// the active one, rotated and scaled back, with a title above and a chevron +
// dots nav pill below.
//
// Ported from a web (framer-motion) reference that moved a track by a fixed
// slide width on click. On a phone the primary gesture is the swipe, so the
// track here is a real paging ScrollView — native momentum and snapping — and
// the fan transforms are interpolated from the live scroll offset instead of
// from a discrete active index. That keeps the cards rotating *with* the
// finger rather than jumping when the gesture ends. The chevrons and dots drive
// the same ScrollView, so tap and swipe stay in sync.
//
// The reference also fans wider on hover; there is no hover on touch, so the
// resting fan is set at the midpoint of its two states — enough separation to
// read as a deck without the cards colliding.

import React, { useCallback, useRef } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
    Extrapolation,
    interpolate,
    type SharedValue,
    useAnimatedScrollHandler,
    useAnimatedStyle,
    useSharedValue,
} from 'react-native-reanimated';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { border, surface, text } from '../../constants/designTokens';

export interface CardDeckItem {
    key: string;
    /** Shown above the card, and only while that card is the active one. */
    title?: string;
    render: () => React.ReactNode;
}

interface Props {
    items: CardDeckItem[];
    /** Card footprint. The page stride is this plus `gap`. */
    cardWidth: number;
    cardHeight: number;
    /** Horizontal space between card centres, on top of `cardWidth`. */
    gap?: number;
    /** Viewport width — pages are centred inside it. */
    viewportWidth: number;
    activeIndex: number;
    onActiveIndexChange: (index: number) => void;
    style?: StyleProp<ViewStyle>;
}

/** Max fan rotation applied per step away from the active card. */
const ROTATE_PER_STEP = 9;
/** How far a neighbour drops below the active card, in points. */
const DROP_PER_STEP = 20;

export function CardDeck({
    items,
    cardWidth,
    cardHeight,
    gap = 18,
    viewportWidth,
    activeIndex,
    onActiveIndexChange,
    style,
}: Props) {
    const stride = cardWidth + gap;
    const scrollX = useSharedValue(activeIndex * stride);
    const listRef = useRef<React.ComponentRef<typeof Animated.ScrollView> | null>(null);

    const onScroll = useAnimatedScrollHandler((e) => {
        scrollX.value = e.contentOffset.x;
    });

    // Side padding so the first and last cards can still sit dead centre.
    // Measured against the *stride*, not the card: each slide is a stride-wide
    // cell with the card centred in it, so snapping to `index * stride` lands
    // the card dead centre. Sizing the cell to `cardWidth` instead would make
    // every snap overshoot by one `gap`, compounding with the index.
    const sidePad = Math.max(0, (viewportWidth - stride) / 2);

    const goTo = useCallback(
        (index: number) => {
            const next = Math.max(0, Math.min(items.length - 1, index));
            if (next === activeIndex) return;
            onActiveIndexChange(next);
            listRef.current?.scrollTo({ x: next * stride, animated: true });
        },
        [activeIndex, items.length, stride, onActiveIndexChange],
    );

    const onMomentumEnd = useCallback(
        (e: { nativeEvent: { contentOffset: { x: number } } }) => {
            const idx = Math.round(e.nativeEvent.contentOffset.x / stride);
            const clamped = Math.max(0, Math.min(items.length - 1, idx));
            if (clamped !== activeIndex) onActiveIndexChange(clamped);
        },
        [stride, items.length, activeIndex, onActiveIndexChange],
    );

    return (
        <View style={[styles.root, style]}>
            <Animated.ScrollView
                ref={listRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                snapToInterval={stride}
                decelerationRate="fast"
                disableIntervalMomentum
                onScroll={onScroll}
                scrollEventThrottle={16}
                onMomentumScrollEnd={onMomentumEnd}
                contentContainerStyle={{ paddingHorizontal: sidePad }}
                style={{ width: viewportWidth }}
            >
                {items.map((item, index) => (
                    <DeckSlide
                        key={item.key}
                        item={item}
                        index={index}
                        stride={stride}
                        slideWidth={stride}
                        cardWidth={cardWidth}
                        cardHeight={cardHeight}
                        scrollX={scrollX}
                        onPress={() => goTo(index)}
                    />
                ))}
            </Animated.ScrollView>

            <View style={styles.navPill}>
                <Pressable
                    onPress={() => goTo(activeIndex - 1)}
                    disabled={activeIndex <= 0}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Previous"
                    style={[styles.navBtn, activeIndex <= 0 && styles.navBtnDisabled]}
                >
                    <ChevronLeft size={14} color={text.secondary} />
                </Pressable>

                <View style={styles.dots}>
                    {items.map((item, index) => (
                        <Pressable
                            key={item.key}
                            onPress={() => goTo(index)}
                            hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={item.title ?? `Card ${index + 1}`}
                            style={[styles.dot, index === activeIndex && styles.dotActive]}
                        />
                    ))}
                </View>

                <Pressable
                    onPress={() => goTo(activeIndex + 1)}
                    disabled={activeIndex >= items.length - 1}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Next"
                    style={[styles.navBtn, activeIndex >= items.length - 1 && styles.navBtnDisabled]}
                >
                    <ChevronRight size={14} color={text.secondary} />
                </Pressable>
            </View>
        </View>
    );
}

function DeckSlide({
    item,
    index,
    stride,
    slideWidth,
    cardWidth,
    cardHeight,
    scrollX,
    onPress,
}: {
    item: CardDeckItem;
    index: number;
    stride: number;
    slideWidth: number;
    cardWidth: number;
    cardHeight: number;
    scrollX: SharedValue<number>;
    onPress: () => void;
}) {
    // Signed distance from the active position, in pages. Fractional while the
    // finger is down, which is what makes the fan track the gesture.
    const cardStyle = useAnimatedStyle(() => {
        const diff = index - scrollX.value / stride;
        const dist = Math.abs(diff);
        return {
            transform: [
                { translateY: interpolate(dist, [0, 2], [0, DROP_PER_STEP * 2], Extrapolation.CLAMP) },
                { rotate: `${interpolate(diff, [-2, 2], [-ROTATE_PER_STEP * 2, ROTATE_PER_STEP * 2], Extrapolation.CLAMP)}deg` },
                { scale: interpolate(dist, [0, 1], [1, 0.82], Extrapolation.CLAMP) },
            ],
            // Cards further back sit behind the active one.
            zIndex: 10 - Math.round(dist * 10),
            opacity: interpolate(dist, [0, 1.6], [1, 0.55], Extrapolation.CLAMP),
        };
    });

    const titleStyle = useAnimatedStyle(() => {
        const dist = Math.abs(index - scrollX.value / stride);
        return {
            opacity: interpolate(dist, [0, 0.5], [1, 0], Extrapolation.CLAMP),
            transform: [{ scale: interpolate(dist, [0, 0.5], [1, 0.75], Extrapolation.CLAMP) }],
        };
    });

    return (
        <View style={[styles.slide, { width: slideWidth }]}>
            <Animated.View style={[styles.titleWrap, titleStyle]} pointerEvents="none">
                <Text style={styles.title} numberOfLines={1}>{item.title ?? ''}</Text>
            </Animated.View>

            <Animated.View style={[{ width: cardWidth, height: cardHeight }, cardStyle]}>
                <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={item.title}>
                    {item.render()}
                </Pressable>
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        alignItems: 'center',
    },
    slide: {
        alignItems: 'center',
    },
    titleWrap: {
        height: 20,
        justifyContent: 'center',
        marginBottom: 6,
    },
    title: {
        fontSize: 12,
        fontWeight: '600',
        color: text.primary,
    },
    navPill: {
        marginTop: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingHorizontal: 6,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    navBtn: {
        padding: 4,
        borderRadius: 999,
    },
    navBtnDisabled: {
        opacity: 0.35,
    },
    dots: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    dot: {
        height: 4,
        width: 4,
        borderRadius: 2,
        backgroundColor: 'rgba(255,255,255,0.3)',
    },
    dotActive: {
        width: 16,
        backgroundColor: '#ffffff',
    },
});
