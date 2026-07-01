// Full-screen feature tour — shown once per tour version from the dashboard.
// Two intro variants share one deck: 'welcome' (fresh onboard) and 'whatsnew'
// (existing user after an update). Slides are ordered time-savers first, then
// financial-literacy features. Seen-state + mode logic live in lib/featureTour.ts.

import { useRouter } from 'expo-router';
import {
    CreditCard,
    Gauge,
    Landmark,
    Megaphone,
    MessagesSquare,
    NotebookPen,
    PhoneCall,
    ReceiptText,
    ScanLine,
    Scale,
    Sparkles,
    Users,
} from 'lucide-react-native';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
    FlatList,
    Modal,
    Pressable,
    StyleSheet,
    useWindowDimensions,
    View,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
} from 'react-native';
import type { FeatureTourMode } from '../lib/featureTour';
import { Text } from './Text';

export type FeatureTourCloseReason = 'completed' | 'skipped' | 'cta';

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
     * Explicit deck to render. When provided (e.g. the per-version "What's New"
     * deck from buildWhatsNewSlides), it replaces the built-in welcome/whatsnew
     * deck entirely — the carousel chrome (dots, swipe, CTA, skip) is identical.
     */
    slides?: TourSlide[];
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
            route: '/(tabs)/friends',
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
        {
            id: 'tax',
            Icon: Landmark,
            tint: '#FBBF24',
            kicker: 'Get smarter',
            title: 'Know your real take-home',
            body: 'See what tax and contributions really cost you in your country, then ask the tax assistant — every answer cites an official source.',
            route: taxRoute,
            ctaLabel: 'Open the Tax Helper',
        },
        {
            id: 'solon',
            Icon: PhoneCall,
            tint: '#10B981',
            kicker: 'Spend with intent',
            title: 'Call Solon before you splurge',
            body: 'Solon flags impulse buys and takes live voice calls. Get an honest verdict with your real numbers — before the money leaves.',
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

/**
 * The per-release "What's New" decks. EDIT THIS BEFORE EACH RELEASE so the
 * running app version has an explicit deck. Unknown versions return [] and are
 * stamped as seen by lib/whatsNew.ts callers, avoiding stale release notes.
 *
 * Each card: what's new + how to use it + an optional `route`/`ctaLabel` that
 * deep-links the user straight into the feature to try it. Keep routes to
 * screens that exist in the build, lead Pro features with the `pro` pill, and
 * stay inside the brand palette (tints: emerald #10B981, amber #FBBF24).
 */
const WHATS_NEW_SLIDES_BY_VERSION: Record<string, TourSlide[]> = {
    '2.0.8': [
        {
            id: 'wn_intro',
            Icon: Sparkles,
            tint: '#10B981',
            kicker: 'Version 2.0.8',
            title: "What's new in Stash",
            body: "We've shipped a fresh batch of upgrades. Swipe through to see what changed — and tap in to try each one for yourself.",
        },
        {
            id: 'wn_affordability',
            Icon: Scale,
            tint: '#10B981',
            kicker: 'Spend with confidence',
            title: 'Know if you can afford it',
            body: "About to buy something? Ask Atlas for an honest green, amber or red verdict based on your real balance, bills and payday — plus smarter picks when it's a stretch.",
            route: '/assistant/atlas',
            ctaLabel: 'Ask Atlas',
        },
        {
            id: 'wn_bnpl',
            Icon: CreditCard,
            tint: '#F59E0B',
            kicker: 'Stay on top of it',
            title: 'Track Buy Now, Pay Later',
            body: "Add a Klarna or Clearpay plan and Stash tracks every installment — what you pay each week or month, including interest — and clears it off your list once it's paid.",
            route: '/obligations',
            ctaLabel: 'Track a plan',
        },
        {
            id: 'wn_receipt_split',
            Icon: ReceiptText,
            tint: '#10B981',
            kicker: 'Better together',
            title: 'Split a receipt, line by line',
            body: 'Scan a receipt and Stash itemises it, so everyone pays for exactly what they ordered — no more splitting evenly when you only had a coffee.',
            pro: true,
            route: '/split-bill',
            ctaLabel: 'Try Split Bills',
        },
        {
            id: 'wn_complaints',
            Icon: Megaphone,
            tint: '#FBBF24',
            kicker: "Get what you're owed",
            title: 'Win complaints, get refunds',
            body: 'Overcharged or let down? Stash drafts a sharp, evidence-backed complaint in seconds — then tracks it until you get your money back.',
            route: '/complaints',
            ctaLabel: 'Open Complaints',
        },
        {
            id: 'wn_scan',
            Icon: ScanLine,
            tint: '#FBBF24',
            kicker: 'Saves you time',
            title: 'Scan your day in one shot',
            body: 'Screenshot your banking app at the end of the day and let Stash read it — every transaction extracted, categorised and ready to confirm. No typing.',
            pro: true,
            route: '/scan-expenses',
            ctaLabel: 'Try a scan',
        },
        {
            id: 'wn_audit',
            Icon: Gauge,
            tint: '#FFD700',
            kicker: 'Know your score',
            title: 'Your money, scored',
            body: 'A sharper Strategic Audit gives you a 0–100 health score plus the few moves that matter most this month. Check in weekly and watch it climb.',
            pro: true,
            route: '/(tabs)/audit',
            ctaLabel: 'See your score',
        },
        {
            id: 'wn_solon',
            Icon: PhoneCall,
            tint: '#10B981',
            kicker: 'Spend with intent',
            title: 'Call Solon before you splurge',
            body: 'Solon takes live voice calls and gives you an honest verdict on an impulse buy — using your real numbers, before the money leaves.',
            pro: true,
            route: '/solon-call',
            ctaLabel: 'Meet Solon',
        },
        {
            id: 'wn_friends',
            Icon: Users,
            tint: '#10B981',
            kicker: 'Better together',
            title: 'Save with your people',
            body: "Share a savings goal with a simple invite code. Everyone's contributions land in one place — even across different currencies — and you can chat in-goal.",
            route: '/(tabs)/friends',
            ctaLabel: 'Open Friends',
        },
    ],
};

export function buildWhatsNewSlides(version: string): TourSlide[] {
    const normalized = version.trim();
    return WHATS_NEW_SLIDES_BY_VERSION[normalized] ?? [];
}

export function FeatureTourModal({ visible, mode = 'whatsnew', taxRoute = '/region-tax', slides: slidesProp, onClose }: Props) {
    const router = useRouter();
    const { width } = useWindowDimensions();
    const [index, setIndex] = useState(0);
    const listRef = useRef<FlatList<TourSlide>>(null);
    // onClose must fire exactly once even if the user mashes Skip + CTA.
    const closedRef = useRef(false);

    const slides = useMemo(
        () => slidesProp ?? buildTourSlides(mode, taxRoute),
        [slidesProp, mode, taxRoute],
    );
    const isLast = index === slides.length - 1;

    const closeOnce = useCallback((reason: FeatureTourCloseReason, meta?: { slideId?: string; route?: string }) => {
        if (closedRef.current) return;
        closedRef.current = true;
        onClose(reason, meta);
    }, [onClose]);

    const handleMomentumEnd = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
        const page = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width));
        setIndex(Math.min(slides.length - 1, Math.max(0, page)));
    }, [width, slides.length]);

    const handleNext = useCallback(() => {
        if (isLast) {
            closeOnce('completed');
            return;
        }
        listRef.current?.scrollToIndex({ index: index + 1, animated: true });
        // Update immediately so the button label/dots don't lag the scroll.
        setIndex(i => Math.min(slides.length - 1, i + 1));
    }, [isLast, index, slides.length, closeOnce]);

    const handleCta = useCallback((slide: TourSlide) => {
        if (!slide.route) return;
        closeOnce('cta', { slideId: slide.id, route: slide.route });
        // Push after closing so the modal isn't left open under the new screen.
        router.push(slide.route as never);
    }, [closeOnce, router]);

    const renderSlide = useCallback(({ item }: { item: TourSlide }) => (
        <View style={[styles.slide, { width }]}>
            <View style={[styles.iconBubble, { backgroundColor: `${item.tint}1A`, borderColor: `${item.tint}33` }]}>
                <item.Icon size={34} color={item.tint} />
            </View>
            <View style={styles.kickerRow}>
                <Text style={[styles.kicker, { color: item.tint }]}>{item.kicker}</Text>
                {item.pro ? (
                    <View style={styles.proPill}>
                        <Text style={styles.proPillText}>PRO</Text>
                    </View>
                ) : null}
            </View>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.body}>{item.body}</Text>
            {item.route && item.ctaLabel ? (
                // Visual styling lives on the inner View — a Pressable's own
                // background/border can fail to paint on iOS Fabric.
                <Pressable onPress={() => handleCta(item)} accessibilityRole="button">
                    {({ pressed }) => (
                        <View style={[styles.ctaBtn, pressed && styles.ctaBtnPressed]}>
                            <Text style={styles.ctaText}>{item.ctaLabel}</Text>
                        </View>
                    )}
                </Pressable>
            ) : null}
        </View>
    ), [width, handleCta]);

    return (
        <Modal
            visible={visible}
            animationType="fade"
            transparent={false}
            onRequestClose={() => closeOnce('skipped')}
        >
            <View style={styles.container}>
                <View style={styles.topBar}>
                    <View style={styles.dots}>
                        {slides.map((s, i) => (
                            <View
                                key={s.id}
                                style={[styles.dot, i === index && styles.dotActive]}
                            />
                        ))}
                    </View>
                    <Pressable onPress={() => closeOnce('skipped')} hitSlop={12} accessibilityRole="button">
                        <Text style={styles.skipText}>Skip</Text>
                    </Pressable>
                </View>

                <FlatList
                    ref={listRef}
                    data={slides}
                    keyExtractor={(s) => s.id}
                    renderItem={renderSlide}
                    horizontal
                    pagingEnabled
                    showsHorizontalScrollIndicator={false}
                    onMomentumScrollEnd={handleMomentumEnd}
                    getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
                    bounces={false}
                />

                <View style={styles.bottomBar}>
                    {/* Visual styling lives on the inner View — a Pressable's own
                        background can fail to paint on iOS Fabric. */}
                    <Pressable onPress={handleNext} accessibilityRole="button">
                        {({ pressed }) => (
                            <View style={[styles.nextBtn, pressed && styles.nextBtnPressed]}>
                                <Text style={styles.nextText}>{isLast ? "Let's go" : 'Next'}</Text>
                            </View>
                        )}
                    </Pressable>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: 64,
        paddingHorizontal: 24,
    },
    dots: {
        flexDirection: 'row',
        gap: 6,
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#374151',
    },
    dotActive: {
        backgroundColor: '#10B981',
        width: 18,
    },
    skipText: {
        color: '#9CA3AF',
        fontSize: 14,
        fontWeight: '600',
    },
    slide: {
        flex: 1,
        paddingHorizontal: 28,
        paddingTop: 48,
    },
    iconBubble: {
        width: 72,
        height: 72,
        borderRadius: 36,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        marginBottom: 24,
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
    title: {
        color: '#FFFFFF',
        fontSize: 26,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        lineHeight: 33,
        marginBottom: 12,
    },
    body: {
        color: '#9CA3AF',
        fontSize: 15,
        lineHeight: 23,
    },
    ctaBtn: {
        alignSelf: 'flex-start',
        marginTop: 22,
        borderColor: '#10B981',
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 18,
        paddingVertical: 11,
    },
    ctaBtnPressed: {
        backgroundColor: '#10B98122',
    },
    ctaText: {
        color: '#10B981',
        fontSize: 14,
        fontWeight: '700',
    },
    bottomBar: {
        paddingHorizontal: 24,
        paddingBottom: 44,
        paddingTop: 8,
    },
    nextBtn: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 15,
        alignItems: 'center',
    },
    nextBtnPressed: {
        opacity: 0.85,
    },
    nextText: {
        color: '#000000',
        fontSize: 15,
        fontWeight: '700',
    },
});
