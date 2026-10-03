// components/onboarding/plan/screens/WelcomeScreen.tsx
//
// One tap chooses a goal and begins the plan.
//
// The three goals are EQUAL. They were once primary / secondary / grey, which
// read as a ranking that does not exist — "make my money last" is not the right
// answer, it is just the first one. They are identical rows, left-aligned with
// a chevron because a tap moves you on; the one you tap lights up and swaps its
// chevron for a check for a beat before the flow moves, so the tap is
// acknowledged on the screen you tapped rather than only by the next one
// appearing.

import { Check, ChevronDown, ChevronRight } from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accent, border, radius, surface, text as textToken } from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import type { PlanGoal } from '../types';
import { planStyles as p } from '../ui/planStyles';
import { DevSwipeLink } from '../ui/DevSwipeLink';
import { Rise, riseDelay } from '../ui/Rise';
import { useReducedMotion } from '../ui/useReducedMotion';

/** How long the chosen row stays lit before the next screen takes over. */
const ACK_MS = 180;

// If the next screen has not taken over by now, the tap did not land. Re-arm
// instead of sitting there swallowing every further press. A first screen you
// can get permanently stuck on is the one failure this flow cannot afford —
// users hammer the button and conclude the app is broken, which is exactly
// what happened to the accounts trapped by the auth guard (lib/authRoute.ts).
const REARM_MS = 1200;

const GOALS: { goal: PlanGoal; title: string }[] = [
    { goal: 'last', title: 'Make my money last' },
    { goal: 'aside', title: 'Keep some money aside' },
    { goal: 'control', title: 'Feel in control' },
];

export interface WelcomeScreenProps {
    /** "EN · £" — language code and currency symbol. */
    localeLabel: string;
    onOpenLocale: () => void;
    onStart: (goal: PlanGoal) => void;
    onLogIn: () => void;
    /** Development builds only: start the swipe variant for this run (ui/DevSwipeLink). */
    onTrySwipe?: () => void;
}

export function WelcomeScreen({
    localeLabel,
    onOpenLocale,
    onStart,
    onLogIn,
    onTrySwipe,
}: WelcomeScreenProps) {
    const insets = useSafeAreaInsets();
    const reduceMotion = useReducedMotion();
    const [chosen, setChosen] = React.useState<PlanGoal | null>(null);
    const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
    const rearm = React.useRef<ReturnType<typeof setTimeout> | null>(null);

    React.useEffect(() => () => {
        if (timer.current) clearTimeout(timer.current);
        if (rearm.current) clearTimeout(rearm.current);
    }, []);

    const choose = React.useCallback((goal: PlanGoal) => {
        if (chosen) return;
        if (reduceMotion) { onStart(goal); return; }
        setChosen(goal);
        timer.current = setTimeout(() => onStart(goal), ACK_MS);
        // Moving on unmounts this screen and the cleanup above cancels this, so
        // it only ever fires when the tap failed to take us anywhere.
        rearm.current = setTimeout(() => setChosen(null), REARM_MS);
    }, [chosen, reduceMotion, onStart]);

    return (
        <View style={p.screen}>
            <View style={{ height: Math.max(insets.top, 20) }} />
            <View style={styles.header}>
                <Pressable
                    ph-label="onboarding.welcome-locale"
                    style={styles.localeChip}
                    onPress={onOpenLocale}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Language and currency"
                >
                    <Text style={p.labelPrimary} translate={false}>{localeLabel}</Text>
                    <ChevronDown size={14} color={textToken.primary} />
                </Pressable>
            </View>

            <ScrollView
                style={p.scroll}
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
            >
                <Rise>
                    <View style={p.stack10}>
                        <Text style={p.h1Large}>What would you like help with?</Text>
                        <Text style={p.body16}>Pick one. In a minute you&apos;ll know what you can spend each day.</Text>
                    </View>
                </Rise>
                <View style={p.stack10}>
                    {GOALS.map(({ goal, title }, index) => (
                        <Rise key={goal} delay={riseDelay(index + 1)}>
                            <PlanButton
                                ph-label="onboarding.welcome-goal"
                                title={title}
                                onPress={() => choose(goal)}
                                variant={chosen === goal ? 'secondary' : 'grey'}
                                spread
                                trailing={chosen === goal
                                    ? <Check size={18} color={accent.light} strokeWidth={2.5} />
                                    : <ChevronRight size={20} color={textToken.secondary} />}
                            />
                        </Rise>
                    ))}
                </View>
            </ScrollView>

            <PlanFooter>
                {onTrySwipe ? <DevSwipeLink onPress={onTrySwipe} /> : null}
                <Pressable
                    ph-label="onboarding.welcome-login"
                    style={styles.loginRow}
                    onPress={onLogIn}
                    hitSlop={8}
                    accessibilityRole="link"
                    accessibilityLabel="Log in"
                >
                    <Text style={p.label}>Already have an account?</Text>
                    <Text style={p.labelAccent}>Log in</Text>
                </Pressable>
            </PlanFooter>
        </View>
    );
}

const styles = StyleSheet.create({
    header: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        height: 44,
        paddingHorizontal: 24,
    },
    localeChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        height: 34,
        paddingHorizontal: 12,
        borderRadius: radius.control,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    content: {
        flexGrow: 1,
        justifyContent: 'center',
        paddingHorizontal: 24,
        paddingVertical: 16,
        gap: 32,
    },
    loginRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        height: 40,
    },
});

export default WelcomeScreen;
