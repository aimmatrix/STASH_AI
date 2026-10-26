import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react-native';
import React from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Image, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accent, border, radius, surface, text as textToken } from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { PlanFooter } from '../ui/PlanFooter';
import type { PlanGoal } from '../types';
import { planStyles as p } from '../ui/planStyles';
import { GoalIllustration } from '../ui/GoalIllustration';
import { DevSwipeLink } from '../ui/DevSwipeLink';
import { Rise } from '../ui/Rise';
import { useReducedMotion } from '../ui/useReducedMotion';

const GOALS: { goal: PlanGoal; title: string; description: string }[] = [
    // The plan gives ONE number, a daily one, and the flow no longer asks how much to
    // keep aside (the budget question was removed), so neither is promised here.
    { goal: 'last', title: 'Make my money last', description: 'See what you can spend each day. Add your bills for a truer number.' },
    { goal: 'aside', title: 'Keep some money aside', description: 'Know what you can spend each day, so the rest can stay put.' },
    { goal: 'control', title: 'Feel in control', description: 'Get your money and bills in one place. Know what’s coming. Enjoy what’s left.' },
];

/**
 * A drag that never reports its end (the system takes the touch, the app is
 * interrupted) must not leave "Build my plan" dead: the first screen can never
 * be one you cannot leave (the same rule as the old row latch's re-arm).
 */
const SCROLL_REARM_MS = 1500;

export interface WelcomeScreenProps {
    localeLabel: string;
    onOpenLocale: () => void;
    onStart: (goal: PlanGoal) => void;
    onLogIn: () => void;
    /** Development builds only: start the swipe variant for this run (ui/DevSwipeLink). */
    onTrySwipe?: () => void;
    /** Development builds only: the flow picker (ui/DevFlowPicker); undefined in store builds. */
    devPicker?: React.ReactNode;
}

export function WelcomeScreen({ localeLabel, onOpenLocale, onStart, onLogIn, onTrySwipe, devPicker }: WelcomeScreenProps) {
    const insets = useSafeAreaInsets();
    const { width: windowWidth, fontScale = 1 } = useWindowDimensions();
    const width = Math.min(windowWidth, 520);
    const reducedMotion = useReducedMotion();
    const [selected, setSelected] = React.useState(0);
    const [scrolling, setScrolling] = React.useState(false);
    const pager = React.useRef<React.ComponentRef<typeof Animated.ScrollView>>(null);
    const selectedRef = React.useRef(0);
    const scrollX = useSharedValue(0);
    const onScroll = useAnimatedScrollHandler(event => { scrollX.value = event.contentOffset.x; });
    React.useEffect(() => {
        if (!scrolling) return;
        const timer = setTimeout(() => setScrolling(false), SCROLL_REARM_MS);
        return () => clearTimeout(timer);
    }, [scrolling]);
    const select = (index: number) => {
        const next = Math.max(0, Math.min(GOALS.length - 1, index));
        selectedRef.current = next;
        setSelected(next);
        pager.current?.scrollTo({ x: next * width, animated: !reducedMotion });
    };
    React.useEffect(() => {
        pager.current?.scrollTo({ x: selectedRef.current * width, animated: false });
        scrollX.value = selectedRef.current * width;
    }, [width, fontScale, scrollX]);

    const footer = (
            <PlanFooter>
                {devPicker}
                {onTrySwipe ? <DevSwipeLink onPress={onTrySwipe} /> : null}
                <Pressable accessibilityRole="button" accessibilityLabel="Build my plan" accessibilityState={{ disabled: scrolling }} disabled={scrolling} onPress={() => onStart(GOALS[selected].goal)} style={[styles.primaryButton, scrolling && { opacity: 0.45 }]}>
                    <Text style={styles.primaryButtonText}>Build my plan</Text><ArrowRight size={19} color={accent.onAccent} />
                </Pressable>
                <Text style={[p.label, p.center, styles.reassurance]}>Next, add your balance. No bank connection needed.</Text>
                <Pressable style={styles.loginRow} onPress={onLogIn} accessibilityRole="link" accessibilityLabel="Log in"><Text style={p.label}>Already have an account?</Text><Text style={p.labelAccent}>Log in</Text></Pressable>
            </PlanFooter>
    );

    return (
        <View key={fontScale} style={[p.screen, styles.screen]}>
            <LinearGradient pointerEvents="none" colors={['#18332D', '#101D25', '#0F1724']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
            <View style={{ height: Math.max(insets.top, 20) }} />
            <View style={styles.header}>
                <View style={styles.brand} accessible accessibilityLabel="Stash AI"><Image source={require('../../../../assets/images/logo-mark.png')} style={styles.brandLogo} accessible={false} /><Text style={styles.brandText} maxFontSizeMultiplier={1.3} translate={false}>Stash AI</Text></View>
                <Pressable style={styles.localeChip} onPress={onOpenLocale} accessibilityRole="button" accessibilityLabel="Language and currency">
                    <Text style={p.labelPrimary} translate={false}>{localeLabel}</Text><ChevronDown size={14} color={textToken.primary} />
                </Pressable>
            </View>
            <ScrollView style={p.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                {fontScale <= 1.5 && <Rise style={styles.intro}>
                    <Text style={styles.kicker}>A LITTLE PLAN. A LIGHTER MIND.</Text>
                    <Text style={styles.heading}>Good things start with a little plan.</Text>
                </Rise>}
                {fontScale <= 1.8 && <View style={{ width, alignSelf: 'center' }}>
                    <Animated.ScrollView
                        testID="onboarding-goal-pager" ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
                        onScroll={onScroll} scrollEventThrottle={16} directionalLockEnabled
                        onScrollBeginDrag={() => setScrolling(true)}
                        onScrollEndDrag={() => setScrolling(false)}
                        onMomentumScrollBegin={() => setScrolling(true)}
                        onMomentumScrollEnd={event => {
                            const index = Math.max(0, Math.min(2, Math.round(event.nativeEvent.contentOffset.x / width)));
                            selectedRef.current = index;
                            setSelected(index);
                            setScrolling(false);
                        }}
                        accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
                        style={styles.pager}
                    >
                        {GOALS.map(({ goal }, index) => <GoalIllustration key={goal} goal={goal} index={index} width={width} scrollX={scrollX} reducedMotion={reducedMotion} active={selected === index} />)}
                    </Animated.ScrollView>
                </View>}
                <View style={styles.goalCopy} accessibilityLiveRegion="polite">
                    <Text style={styles.goalLabel}>WHAT WOULD FEEL GOOD RIGHT NOW?</Text>
                    <Rise key={selected}>
                        <Text style={styles.goalTitle} accessibilityRole="header">{GOALS[selected].title}</Text>
                        <Text style={styles.description}>{GOALS[selected].description}</Text>
                    </Rise>
                </View>
                <View style={styles.navigation}>
                    <Pressable style={styles.arrow} accessibilityRole="button" accessibilityLabel="Previous goal" accessibilityState={{ disabled: selected === 0 }} disabled={selected === 0} onPress={() => select(selected - 1)}><ChevronLeft size={18} color={selected === 0 ? '#394754' : textToken.secondary} /></Pressable>
                    <View style={styles.dots}>{GOALS.map(({ goal, title }, index) => <Pressable key={goal} style={styles.dotTarget} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ selected: selected === index }} onPress={() => select(index)}><View style={[styles.dot, selected === index && styles.dotActive]} /></Pressable>)}</View>
                    <Pressable style={styles.arrow} accessibilityRole="button" accessibilityLabel="Next goal" accessibilityState={{ disabled: selected === 2 }} disabled={selected === 2} onPress={() => select(selected + 1)}><ChevronRight size={18} color={selected === 2 ? '#394754' : textToken.secondary} /></Pressable>
                </View>
                <Text style={styles.swipeHint}>{fontScale <= 1.8 ? 'Swipe to explore · Pick what feels like you' : 'Choose your starting point'}</Text>
                {fontScale > 1.5 && footer}
            </ScrollView>
            {fontScale <= 1.5 && footer}
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { width: '100%', maxWidth: 520, alignSelf: 'center' },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, minHeight: 48, gap: 12, flexWrap: 'wrap' },
    brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
    brandLogo: { width: 36, height: 36, borderRadius: 11 },
    brandText: { fontSize: 25, fontWeight: '700', color: '#E8F3EB', letterSpacing: -1 },
    localeChip: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 12, paddingVertical: 8, flexShrink: 1, borderRadius: radius.control, backgroundColor: surface.subtle, borderWidth: 1, borderColor: border.hairline },
    content: { flexGrow: 1, justifyContent: 'center', paddingTop: 12, paddingBottom: 8 },
    intro: { paddingHorizontal: 28, alignItems: 'center' },
    kicker: { color: '#91B3A6', fontSize: 10, lineHeight: 16, letterSpacing: 1.7, fontWeight: '600', marginBottom: 10, textAlign: 'center' },
    heading: { color: '#EDF5EF', fontSize: 35, lineHeight: 40, fontWeight: '700', letterSpacing: -1.3, textAlign: 'center' },
    pager: { flexGrow: 0, height: 280 },
    goalCopy: { paddingHorizontal: 26, paddingTop: 10 },
    goalLabel: { fontSize: 10, lineHeight: 16, letterSpacing: 1.5, fontWeight: '600', color: '#91B3A6', marginBottom: 10, textAlign: 'center' },
    goalTitle: { color: textToken.primary, fontSize: 25, lineHeight: 31, fontWeight: '700', letterSpacing: -0.6, textAlign: 'center' },
    description: { color: textToken.secondary, fontSize: 15, lineHeight: 21, marginTop: 8, textAlign: 'center' },
    navigation: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, marginTop: 0 },
    arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    dots: { flexDirection: 'row', alignItems: 'center' },
    dotTarget: { width: 32, height: 44, alignItems: 'center', justifyContent: 'center' },
    dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#394754' },
    dotActive: { width: 24, backgroundColor: accent.light },
    swipeHint: { textAlign: 'center', fontSize: 11, lineHeight: 16, color: '#81938F' },
    primaryButton: { minHeight: 56, paddingVertical: 15, paddingHorizontal: 20, borderRadius: 18, borderBottomWidth: 4, borderBottomColor: '#087B59', backgroundColor: accent.base, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
    primaryButtonText: { color: accent.onAccent, fontSize: 16, lineHeight: 22, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
    reassurance: { paddingTop: 5, fontSize: 11, lineHeight: 17 },
    loginRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44 },
});

export default WelcomeScreen;
