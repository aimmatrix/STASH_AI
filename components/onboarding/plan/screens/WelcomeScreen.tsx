// components/onboarding/plan/screens/WelcomeScreen.tsx
//
// One tap chooses a goal and begins the plan.

import { ChevronDown } from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { border, radius, surface, text as textToken } from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import type { PlanGoal } from '../types';
import { planStyles as p } from '../ui/planStyles';

export interface WelcomeScreenProps {
    /** "EN · £" — language code and currency symbol. */
    localeLabel: string;
    onOpenLocale: () => void;
    onStart: (goal: PlanGoal) => void;
    onLogIn: () => void;
}

export function WelcomeScreen({
    localeLabel,
    onOpenLocale,
    onStart,
    onLogIn,
}: WelcomeScreenProps) {
    const insets = useSafeAreaInsets();

    return (
        <View style={p.screen}>
            <View style={{ height: Math.max(insets.top, 20) }} />
            <View style={styles.header}>
                <Pressable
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
                <View style={p.stack10}>
                    <Text style={p.h1Large}>What would you like help with?</Text>
                    <Text style={p.body16}>Pick what matters to you. We’ll build your first plan around it.</Text>
                </View>
                <View style={p.stack10}>
                    <PlanButton title="Make my money last" onPress={() => onStart('last')} />
                    <PlanButton title="Keep some money aside" onPress={() => onStart('aside')} variant="secondary" />
                    <PlanButton title="Feel in control" onPress={() => onStart('control')} variant="grey" />
                </View>
            </ScrollView>

            <PlanFooter>
                <Text style={[p.label, p.center]}>Your plan first. An account later.</Text>
                <Pressable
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
        gap: 28,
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
