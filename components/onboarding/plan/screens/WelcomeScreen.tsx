// components/onboarding/plan/screens/WelcomeScreen.tsx
//
// The only screen without a back button — there is nothing behind it. The
// example card is deliberately labelled EXAMPLE: it shows a stranger the shape
// of the answer before asking them for anything, without pretending it is
// theirs.

import { ChevronDown } from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { border, moneyFont, radius, surface, text as textToken } from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { Timeline } from '../ui/Timeline';
import { formatMoney, t } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

export interface WelcomeScreenProps {
    /** "EN · £" — language code and currency symbol. */
    localeLabel: string;
    currencySymbol: string;
    onOpenLocale: () => void;
    onStart: () => void;
    onLogIn: () => void;
}

export function WelcomeScreen({
    localeLabel,
    currencySymbol,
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
                    <Text style={p.h1Large}>Make your money last.</Text>
                    <Text style={p.body16}>See what you can spend each week, after rent and bills.</Text>
                </View>

                <View style={[p.card, styles.exampleCard]}>
                    <View style={p.rowBetween}>
                        <View style={[p.pill, p.pillMuted]}>
                            <Text style={[p.pillText, p.pillMutedText]}>EXAMPLE</Text>
                        </View>
                        <Text style={p.meta}>Until 2 October · 4 weeks</Text>
                    </View>
                    <View style={styles.exampleAmountRow}>
                        <Text style={styles.exampleAmount} translate={false}>
                            {formatMoney(95, currencySymbol)}
                        </Text>
                        <Text style={p.label}>/ week</Text>
                    </View>
                    <Text style={p.label}>
                        Estimated weekly spending money, after rent and bills.
                    </Text>
                    <Timeline
                        startLabel={t('Today')}
                        endLabel={t('2 Oct')}
                        hasEnd
                        ticks={[0.32, 0.46]}
                    />
                </View>
            </ScrollView>

            <PlanFooter>
                <PlanButton title="Work out my week" onPress={onStart} />
                <Text style={[p.label, p.center]}>Three quick questions. No account needed yet.</Text>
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
    exampleCard: { padding: 20, gap: 16 },
    exampleAmountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
    exampleAmount: {
        fontFamily: moneyFont,
        fontSize: 40,
        lineHeight: 46,
        color: textToken.bright,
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
