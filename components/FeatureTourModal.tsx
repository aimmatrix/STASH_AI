// Full-screen feature tour — shown once per tour version from the dashboard.
// Two intro variants share one deck: 'welcome' (fresh onboard) and 'whatsnew'
// (existing user after an update). Slides are ordered time-savers first, then
// financial-literacy features. Seen-state + mode logic live in lib/featureTour.ts.

import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
    ChevronRight,
    Gauge,
    Landmark,
    MessagesSquare,
    NotebookPen,
    PhoneCall,
    ScanLine,
    Sparkles,
    Users,
} from 'lucide-react-native';
import { useIsFocused } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, {
    Easing,
    Extrapolation,
    interpolate,
    runOnJS,
    useAnimatedScrollHandler,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';
import { accent, surface, text as textToken } from '../constants/designTokens';
import { useReducedMotion } from './onboarding/plan/ui/useReducedMotion';
import { ART_H, ART_W, IconScene, TourArt, type TourArtId, type TourHero } from './tour/TourArt';
import { Pressable } from './Pressable';
import { ScreenOverlay } from './ScreenOverlay';
import type { FeatureTourMode } from '../lib/featureTour';
import { isFeatureAvailable } from '../lib/featureGates';
import { Text } from './Text';
import { friendsRoute } from '../lib/friendsTracking';

export type FeatureTourCloseReason = 'completed' | 'skipped' | 'cta' | 'interrupted';

export interface TourSlide {
    id: string;
    Icon: React.ComponentType<{ size?: number; color?: string }>;
    /** Accent for the icon bubble + kicker. Stays inside the brand palette. */
    tint: string;
    kicker: string;
    title: string;
    body: string;
    pro?: boolean;
    route?: string;
    ctaLabel?: string;
    /** Animated artwork for this slide. Without it the slide shows its icon. */
    art?: TourArtId;
    /** Small amber pill beside the kicker, e.g. "First call free". */
    tag?: string;
    /**
     * 'log' marks the slide whose action is logging a spend. On the last slide
     * it becomes the one green button; it needs `onLogSpend` on the modal.
     */
    action?: 'log';
}

interface Props {
    visible: boolean;
    /** Used only to build the default tour deck; ignored when `slides` is passed. */
    mode?: FeatureTourMode;
    /**
     * '/uk-tax' for UK-region users, '/region-tax' otherwise (parent knows the
     * region). Used only to build the default tour deck; ignored when `slides`
     * is passed.
     */
    taxRoute?: string;
    /**
     * Explicit deck to render. When provided (e.g. the evergreen "What Stash
     * does" deck from lib/whatsStashDoesSlides), it replaces the built-in
     * welcome/whatsnew deck entirely — the carousel chrome (dots, swipe, CTA,
     * skip) is identical.
     */
    slides?: TourSlide[];
    /** The viewer's currency symbol, used in the artwork's example amounts. */
    currencySymbol?: string;
    /** The viewer's own daily number, shown on the opening scene when given. */
    hero?: TourHero;
    /** Opens the expense form; called after the tour has closed, for an action: 'log' slide. */
    onLogSpend?: () => void;
    /**
     * Called exactly once per dismissal. 'cta' means the user jumped into a
     * feature — `route` is already pushed by the modal; the parent only needs
     * to persist seen-state + analytics.
     */
    onClose: (reason: FeatureTourCloseReason, meta?: { slideId?: string; route?: string }) => void;
}

export function buildTourSlides(mode: FeatureTourMode, taxRoute: string): TourSlide[] {
    const intro: TourSlide = mode === 'welcome'
        ? {
            id: 'intro_welcome',
            Icon: Sparkles,
            tint: '#10B981',
            kicker: 'Quick tour',
            title: 'Welcome to Stash',
            body: "Your money, your AI team, your people. Here's a quick tour of the features that save you time and make you sharper with money.",
        }
        : {
            id: 'intro_whatsnew',
            Icon: Sparkles,
            tint: '#10B981',
            kicker: 'Quick tour',
            title: 'Stash just levelled up',
            body: "A lot is new. Here's a quick tour of the upgrades — starting with the ones that save you the most time.",
        };

    return [
        intro,
        {
            id: 'scan',
            Icon: ScanLine,
            tint: '#FBBF24',
            kicker: 'Saves you time',
            title: 'Scan your day in one shot',
            body: 'At the end of the day, screenshot your banking app and let Stash read it. Every transaction extracted, categorised and ready to confirm — no typing.',
            pro: true,
            route: '/scan-expenses',
            ctaLabel: 'Try a scan',
        },
        {
            id: 'friends',
            Icon: Users,
            tint: '#10B981',
            kicker: 'Better together',
            title: 'Save with your people',
            body: "Add friends and share a savings goal with a simple invite code. Everyone's contributions land in one place — even across different currencies.",
            route: friendsRoute('tour'),
            ctaLabel: 'Open Friends',
        },
        {
            id: 'group_chat',
            Icon: MessagesSquare,
            tint: '#10B981',
            kicker: 'Your AI money team',
            title: 'An AI in your group chat',
            body: 'Type @atlas, @solon or @simulator in a shared-goal chat for coaching, an honest verdict, or a what-if forecast the whole group can see.',
            route: '/(tabs)/goals',
            ctaLabel: 'Go to Goals',
        },
        {
            id: 'journal',
            Icon: NotebookPen,
            tint: '#10B981',
            kicker: 'Your story',
            title: 'A journal for every goal',
            body: 'Keep photos, tickets and booking confirmations inside the goal itself — the story of your saving, receipts included.',
            route: '/(tabs)/goals',
            ctaLabel: 'Go to Goals',
        },
        // Cut-to-the-spine: the tax step disappears from the deck entirely
        // when the tax feature is gated off, so the CTA can't land nowhere.
        ...(isFeatureAvailable('tax') ? [{
            id: 'tax',
            Icon: Landmark,
            tint: '#FBBF24',
            kicker: 'Get smarter',
            title: 'Know your real take-home',
            body: 'See what tax and contributions really cost you in your country, then ask the tax assistant — every answer cites an official source.',
            route: taxRoute,
            ctaLabel: 'Open the Tax Helper',
        }] : []),
        {
            id: 'solon',
            Icon: PhoneCall,
            tint: '#10B981',
            kicker: 'Spend with intent',
            title: 'Call Solon before you splurge',
            body: "Solon flags impulse buys and takes live voice calls. Tap Solon's name at the top of the call to choose a personality, then get an honest verdict with your real numbers.",
            pro: true,
            route: '/solon-call',
            ctaLabel: 'Meet Solon',
        },
        {
            id: 'audit',
            Icon: Gauge,
            tint: '#FFD700',
            kicker: 'Know your score',
            title: 'Your money, scored',
            body: 'A 0–100 financial health score with the moves that matter most this month. Check in weekly and watch it climb.',
            pro: true,
            route: '/(tabs)/audit',
            ctaLabel: 'See your score',
        },
    ];
}


/** Height of the "Example" line under a demo scene. */
const EXAMPLE_ROOM = 22;
/** Room kept under the artwork for a slide's kicker, title, body and link. */
const COPY_ROOM = 252;

function Segment({ state }: { state: 'done' | 'current' | 'upcoming' }) {
    const reduceMotion = useReducedMotion();
    const fill = useSharedValue(state === 'upcoming' ? 0 : 1);
    useEffect(() => {
        const to = state === 'upcoming' ? 0 : 1;
        fill.value = reduceMotion || state !== 'current'
            ? to
            : withTiming(to, { duration: 700, easing: Easing.out(Easing.cubic) });
    }, [state, reduceMotion, fill]);
    const style = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
    return (
        <View style={styles.segment}>
            <Animated.View style={[styles.segmentFill, style]} />
        </View>
    );
}

/** One slide's artwork, scaled to fit the phone and drifting slightly behind the swipe. */
function SlideArt({ slide, index, active, scrollX, width, scale, symbol, hero }: {
    slide: TourSlide;
    index: number;
    active: boolean;
    scrollX: SharedValue<number>;
    width: number;
    scale: number;
    symbol: string;
    hero?: TourHero;
}) {
    const reduceMotion = useReducedMotion();
    // Every scene but the viewer's own number uses example names and amounts.
    const isExample = !!slide.art && slide.art !== 'hero';
    const drift = useAnimatedStyle(() => ({
        transform: [{
            translateX: reduceMotion
                ? 0
                : interpolate(scrollX.value, [(index - 1) * width, index * width, (index + 1) * width], [width * 0.28, 0, -width * 0.28], Extrapolation.CLAMP),
        }],
    }));
    return (
        <Animated.View style={[styles.artBox, { height: ART_H * scale + (isExample ? EXAMPLE_ROOM : 0) }, drift]}>
            <View style={{ width: ART_W, height: ART_H, transform: [{ scale }], transformOrigin: 'top center' }}>
                {slide.art ? (
                    <TourArt id={slide.art} active={active} reduceMotion={reduceMotion} symbol={symbol} hero={hero} />
                ) : (
                    <IconScene Icon={slide.Icon} tint={slide.tint} active={active} reduceMotion={reduceMotion} />
                )}
            </View>
            {isExample ? <Text style={styles.exampleNote}>Example, not your numbers</Text> : null}
        </Animated.View>
    );
}

export function FeatureTourModal({
    visible,
    mode = 'whatsnew',
    taxRoute = '/region-tax',
    slides: slidesProp,
    currencySymbol = '£',
    hero,
    onLogSpend,
    onClose,
}: Props) {
    const router = useRouter();
    const isFocused = useIsFocused();
    const { width } = useWindowDimensions();
    // The overlay covers the screen's content area, not the whole window, so
    // the artwork is sized from the carousel's own measured height.
    const [areaHeight, setAreaHeight] = useState(0);
    const [index, setIndex] = useState(0);
    const listRef = useRef<Animated.FlatList<TourSlide>>(null);
    // onClose must fire exactly once even if the user mashes Skip + CTA.
    const closedRef = useRef(false);
    const scrollX = useSharedValue(0);

    const slides = useMemo(
        () => slidesProp ?? buildTourSlides(mode, taxRoute),
        [slidesProp, mode, taxRoute],
    );
    const isLast = index === slides.length - 1;
    const current = slides[index];
    // The last slide may ask for the one action that matters (logging a spend):
    // then the single green button IS that action, and there is no second one.
    const lastIsAction = isLast && current?.action === 'log' && !!onLogSpend;

    // The art shrinks on short screens so the title and button never get pushed off;
    // until the carousel is measured it draws at the width-fitted size.
    const artScale = Math.max(0.5, Math.min(1, (width - 40) / ART_W, areaHeight > 0 ? (areaHeight - COPY_ROOM) / ART_H : 1));

    const closeOnce = useCallback((reason: FeatureTourCloseReason, meta?: { slideId?: string; route?: string }) => {
        if (closedRef.current) return;
        closedRef.current = true;
        onClose(reason, meta);
    }, [onClose]);

    // This component used to be a native RN Modal. On iOS, presenting that
    // modal while the launch splash / Face ID sheet was active could orphan a
    // transparent modal window: its children disappeared but its window kept
    // swallowing every dashboard tap. Keep the tour in the screen's React tree.
    // Do NOT dismiss on AppState "inactive": Face ID causes that transition
    // while the launch overlay still covers this screen, which would burn the
    // one-time tour before the user saw it.
    useEffect(() => {
        if (!visible || isFocused) return;
        closeOnce('interrupted');
    }, [visible, isFocused, closeOnce]);

    const setPage = useCallback((page: number) => {
        const next = Math.min(slides.length - 1, Math.max(0, page));
        setIndex((prev) => {
            if (prev !== next) Haptics.selectionAsync().catch(() => undefined);
            return next;
        });
    }, [slides.length]);

    // The page flips at the halfway point of a swipe so the next slide's
    // artwork is already moving when it lands.
    const onScroll = useAnimatedScrollHandler((e) => {
        scrollX.value = e.contentOffset.x;
        runOnJS(setPage)(Math.round(e.contentOffset.x / Math.max(1, width)));
    }, [width, setPage]);

    const handleMomentumEnd = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
        setPage(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width)));
    }, [width, setPage]);

    const goNext = useCallback(() => {
        const nextIndex = Math.min(slides.length - 1, index + 1);
        try {
            listRef.current?.scrollToIndex({ index: nextIndex, animated: true });
        } catch {
            // scrollToIndex throws if the list hasn't measured yet — still
            // advance the index so Next can never wedge the modal.
        }
        setIndex(nextIndex);
    }, [index, slides.length]);

    const handleCta = useCallback((slide: TourSlide) => {
        if (slide.action === 'log') {
            if (!onLogSpend) return;
            closeOnce('cta', { slideId: slide.id, route: 'quick-expense' });
            // Same reason as the route push below: let the overlay unmount first.
            setTimeout(onLogSpend, 0);
            return;
        }
        if (!slide.route) return;
        closeOnce('cta', { slideId: slide.id, route: slide.route });
        // Let the parent commit the overlay removal before navigation. A
        // synchronous push here was the other route to an orphaned iOS modal.
        setTimeout(() => router.push(slide.route as never), 0);
    }, [closeOnce, router, onLogSpend]);

    const handlePrimary = useCallback(() => {
        if (isLast) {
            if (current && lastIsAction) { handleCta(current); return; }
            closeOnce('completed');
            return;
        }
        goNext();
    }, [isLast, current, lastIsAction, handleCta, closeOnce, goNext]);

    const renderSlide = useCallback(({ item, index: i }: { item: TourSlide; index: number }) => {
        // The last slide's own button is the primary one, so no quiet link repeats it.
        const showLink = !!item.route && !!item.ctaLabel && item.action !== 'log';
        return (
            <View style={[styles.slide, { width }]}>
                <SlideArt
                    slide={item}
                    index={i}
                    active={i === index}
                    scrollX={scrollX}
                    width={width}
                    scale={artScale}
                    symbol={currencySymbol}
                    hero={item.art === 'hero' ? hero : undefined}
                />
                <ScrollView style={styles.copyScroll} contentContainerStyle={styles.copy} showsVerticalScrollIndicator={false} bounces={false}>
                    <View style={styles.kickerRow}>
                        <Text style={[styles.kicker, { color: item.tint }]}>{item.kicker}</Text>
                        {item.pro ? (
                            <View style={styles.proPill}>
                                <Text style={styles.proPillText}>PRO</Text>
                            </View>
                        ) : null}
                        {item.tag ? (
                            <View style={styles.tagPill}>
                                <Text style={styles.tagPillText}>{item.tag}</Text>
                            </View>
                        ) : null}
                    </View>
                    <Text style={styles.title}>{item.title}</Text>
                    <Text style={styles.body}>{item.body}</Text>
                    {showLink ? (
                        <Pressable onPress={() => handleCta(item)} accessibilityRole="button" hitSlop={8}>
                            <View style={styles.link}>
                                <Text style={styles.linkText}>{item.ctaLabel}</Text>
                                <ChevronRight size={16} color={accent.light} strokeWidth={2.4} />
                            </View>
                        </Pressable>
                    ) : null}
                </ScrollView>
            </View>
        );
    }, [width, index, scrollX, artScale, currencySymbol, hero, handleCta]);

    if (!visible) return null;

    const primaryLabel = isLast
        ? (lastIsAction ? current?.ctaLabel ?? "Let's go" : "Let's go")
        : 'Next';

    return (
        <ScreenOverlay
            visible
            animationType="none"
            onRequestClose={() => closeOnce('skipped')}
            testID="feature-tour-overlay"
            style={styles.container}
        >
                <View style={styles.topBar}>
                    <View style={styles.segments} accessibilityLabel={`Step ${index + 1} of ${slides.length}`}>
                        {slides.map((s, i) => (
                            <Segment key={s.id} state={i < index ? 'done' : i === index ? 'current' : 'upcoming'} />
                        ))}
                    </View>
                    <Pressable onPress={() => closeOnce('skipped')} hitSlop={12} accessibilityRole="button" style={styles.skipBtn}>
                        <Text style={styles.skipText}>Skip</Text>
                    </Pressable>
                </View>

                <View style={styles.area} onLayout={(e) => setAreaHeight(e.nativeEvent.layout.height)}>
                <Animated.FlatList
                    ref={listRef}
                    data={slides}
                    keyExtractor={(s) => s.id}
                    renderItem={renderSlide}
                    horizontal
                    pagingEnabled
                    showsHorizontalScrollIndicator={false}
                    onScroll={onScroll}
                    scrollEventThrottle={16}
                    onMomentumScrollEnd={handleMomentumEnd}
                    getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
                    extraData={index}
                    bounces={false}
                />
                </View>

                <View style={styles.bottomBar}>
                    {/* Visual styling lives on the inner View — a Pressable's own
                        background can fail to paint on iOS Fabric. */}
                    <Pressable onPress={handlePrimary} accessibilityRole="button">
                        {({ pressed }) => (
                            <View style={[styles.nextBtn, pressed && styles.nextBtnPressed]}>
                                <Text style={styles.nextText}>{primaryLabel}</Text>
                            </View>
                        )}
                    </Pressable>
                </View>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    container: {
        backgroundColor: surface.screen,
    },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        height: 102,
        paddingTop: 58,
        paddingLeft: 24,
        paddingRight: 16,
    },
    segments: {
        flex: 1,
        flexDirection: 'row',
        gap: 5,
    },
    segment: {
        flex: 1,
        height: 4,
        borderRadius: 2,
        overflow: 'hidden',
        backgroundColor: 'rgba(148,163,184,0.18)',
    },
    segmentFill: {
        height: 4,
        borderRadius: 2,
        backgroundColor: accent.base,
    },
    skipBtn: {
        minWidth: 44,
        height: 44,
        paddingHorizontal: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    skipText: {
        color: textToken.secondary,
        fontSize: 15,
        fontWeight: '600',
    },
    slide: {
        flex: 1,
    },
    artBox: {
        width: ART_W,
        alignSelf: 'center',
        marginTop: 6,
    },
    area: {
        flex: 1,
    },
    exampleNote: {
        marginTop: 6,
        textAlign: 'center',
        color: textToken.muted,
        fontSize: 12,
        lineHeight: 16,
        fontWeight: '500',
    },
    copyScroll: {
        flex: 1,
    },
    copy: {
        paddingHorizontal: 28,
        paddingTop: 22,
        paddingBottom: 8,
    },
    kickerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 10,
    },
    kicker: {
        fontSize: 12,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 1.2,
    },
    proPill: {
        backgroundColor: '#10B98122',
        borderColor: '#10B98155',
        borderWidth: 1,
        borderRadius: 6,
        paddingHorizontal: 6,
        paddingVertical: 1,
    },
    proPillText: {
        color: '#10B981',
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 0.8,
    },
    tagPill: {
        height: 22,
        justifyContent: 'center',
        paddingHorizontal: 8,
        borderRadius: 11,
        backgroundColor: 'rgba(251,191,36,0.12)',
        borderWidth: 1,
        borderColor: 'rgba(251,191,36,0.30)',
    },
    tagPillText: {
        color: '#fbbf24',
        fontSize: 11,
        fontWeight: '700',
    },
    title: {
        color: textToken.primary,
        fontSize: 30,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        lineHeight: 36,
        letterSpacing: -0.6,
        marginBottom: 10,
    },
    body: {
        color: textToken.secondary,
        fontSize: 16,
        lineHeight: 23,
    },
    link: {
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        minHeight: 44,
    },
    linkText: {
        color: accent.light,
        fontSize: 15,
        fontWeight: '600',
    },
    bottomBar: {
        paddingHorizontal: 24,
        paddingBottom: 44,
        paddingTop: 8,
    },
    nextBtn: {
        backgroundColor: accent.base,
        borderRadius: 16,
        height: 56,
        alignItems: 'center',
        justifyContent: 'center',
    },
    nextBtnPressed: {
        opacity: 0.85,
    },
    nextText: {
        color: accent.onAccent,
        fontSize: 17,
        fontWeight: '700',
    },
});
