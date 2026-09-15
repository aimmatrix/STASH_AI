// components/onboarding/plan/screens/MoneyTodayScreen.tsx
//
// Q1 of 3 — "How much do you have today?"
//
// Two keyboard rules this screen exists to respect:
//  · the field and the Continue button sit inside a KeyboardAvoidingView so the
//    button stays above the decimal pad (there is no return key on a number
//    pad, so the button IS the way forward). iOS pads; Android shrinks. It must
//    never be `undefined` — that is KeyboardAvoidingView's no-op branch, and
//    app.json's `softwareKeyboardLayoutMode: "pan"` only chases the FOCUSED
//    view, which up here is already clear of the keyboard, so the footer — both
//    Continue and PlanFooter's Done — sat under the pad with no way to scroll
//    to it. Guarded by __tests__/planKeyboardFooter.test.tsx;
//  · focus changes the field's BORDER COLOUR only. Toggling a shadow* on a View
//    that contains a TextInput drops the keyboard ~100ms after focus on iOS
//    Fabric — the "frozen budget editor" regression in 2.1.10 and 2.2.0.
//
// 0 is a valid answer ("0 is fine if that's where you are"), so the Continue
// gate tests for *unparseable*, never for falsy.
//
// One question is on screen at a time. The budget question does not exist until
// the balance parses — asking "do you already have a budget?" beside an empty
// money field is two decisions at once, and the second one cannot be answered
// without the first. The timeline that used to sit at the bottom is gone too:
// it had nothing to plot yet (no end date until Q2) and it returns on the
// payments and reveal screens where it does.

import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronDown } from 'lucide-react-native';
import { border, moneyFont, radius, surface, text as textToken } from '../../../../constants/designTokens';
import type { PlanGoal } from '../types';
import { Chip } from '../ui/Chip';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { TextInput } from '../../../TextInput';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { StepHeader } from '../ui/StepHeader';
import { Rise, riseDelay } from '../ui/Rise';
import { formatMoney, tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

export interface MoneyTodayScreenProps {
    currencySymbol: string;
    currencyCode: string;
    onOpenLocale: () => void;
    goal?: PlanGoal;
    budgetText?: string;
    budget: number | null;
    buildBudget: boolean;
    onChooseBuilder: () => void;
    onChangeBudget: (raw: string | undefined) => void;
    /** Raw text exactly as typed, so back navigation restores it verbatim. */
    balanceText: string;
    onChangeBalance: (raw: string) => void;
    /** Parsed value, or null when the field cannot be read as a number. */
    balance: number | null;
    /** Continue has been pressed and refused — say what is missing. */
    refused: boolean;
    onOpenAddUp: () => void;
    onBack: () => void;
    onContinue: () => void;
}

export function MoneyTodayScreen({
    currencySymbol,
    currencyCode,
    onOpenLocale,
    goal,
    budgetText,
    budget,
    buildBudget,
    onChooseBuilder,
    onChangeBudget,
    balanceText,
    onChangeBalance,
    balance,
    refused,
    onOpenAddUp,
    onBack,
    onContinue,
}: MoneyTodayScreenProps) {
    const insets = useSafeAreaInsets();
    const [focused, setFocused] = React.useState(false);

    // Both errors stay quiet until there is something to say — text that will
    // not parse, or a Continue that has already been refused. An empty field
    // nobody has acted on yet is not a mistake, so it is not marked as one.
    const balanceBad = balance === null && (balanceText.trim() !== '' || refused);
    const budgetBad = budget === null && budgetText !== undefined && (budgetText.trim() !== '' || refused);

    return (
        <View style={p.screen}>
            <View style={{ height: Math.max(insets.top, 20) }} />
            <StepHeader onBack={onBack} step={1} />

            <KeyboardAvoidingView
                style={p.body}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
                <ScrollView
                    style={p.scroll}
                    contentContainerStyle={p.scrollContent}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    <Rise>
                        <View style={p.stack10}>
                            <Text style={p.h1}>{goal === 'aside' ? 'Let’s leave some money for you.' : goal === 'control' ? 'You choose what you spend.' : 'Let’s make your money last.'}</Text>
                            <Text style={p.body16}>Start with what you have right now.</Text>
                        </View>
                    </Rise>

                    <Rise delay={riseDelay(1)}>
                    <View style={p.stack8}>
                        <View style={styles.labelRow}>
                            <Text style={p.label}>Money available today</Text>
                            <Pressable
                                onPress={onOpenLocale}
                                hitSlop={10}
                                style={styles.currencyChip}
                                accessibilityRole="button"
                                accessibilityLabel="Change currency"
                            >
                                <Text style={p.label} translate={false}>
                                    {currencySymbol} {currencyCode}
                                </Text>
                                <ChevronDown size={12} color={textToken.primary} />
                            </Pressable>
                        </View>
                        <View
                            style={[
                                p.field,
                                p.fieldMoney,
                                focused && !balanceBad && p.fieldFocus,
                                balanceBad && p.fieldError,
                            ]}
                        >
                            <Text style={styles.symbol} translate={false}>{currencySymbol}</Text>
                            <TextInput
                                style={[p.fieldInput, styles.input]}
                                value={balanceText}
                                onChangeText={onChangeBalance}
                                onFocus={() => setFocused(true)}
                                onBlur={() => setFocused(false)}
                                keyboardType="decimal-pad"
                                placeholder="0"
                                placeholderTextColor={textToken.weekday}
                                accessibilityLabel="Money available today"
                                doneAccessory={false}
                            />
                        </View>
                        {balanceBad ? (
                            <Text style={p.labelDanger}>
                                Enter an amount to continue. 0 is fine if that&apos;s where you are.
                            </Text>
                        ) : (
                            <Text style={p.label}>Leave out any unused overdraft.</Text>
                        )}
                        <Pressable
                            onPress={onOpenAddUp}
                            hitSlop={10}
                            style={styles.addUpLink}
                            accessibilityRole="button"
                            accessibilityLabel="Help me add it up"
                        >
                            <Text style={p.labelAccent}>Help me add it up</Text>
                        </Pressable>
                    </View>
                    </Rise>

                    {balance === null ? null : (
                    <Rise delay={riseDelay(2)}>
                    <View style={p.stack10}>
                        <Text style={p.bodyStrong}>Do you already have a budget?</Text>
                        <View style={p.wrapRow}>
                            <Chip label="Help me create one" selected={buildBudget} onPress={onChooseBuilder} />
                            <Chip label="Use it all" selected={!buildBudget && budgetText === undefined} onPress={() => onChangeBudget(undefined)} />
                            <Chip label="Set my own amount" selected={!buildBudget && budgetText !== undefined} onPress={() => onChangeBudget(budgetText ?? '')} />
                        </View>
                        {!buildBudget && budgetText !== undefined ? (
                            <View style={p.stack8}>
                                <Text style={p.label}>My budget, including bills</Text>
                                <View style={[p.field, p.fieldMoney]}>
                                    <Text style={styles.symbol} translate={false}>{currencySymbol}</Text>
                                    <TextInput style={[p.fieldInput, styles.input]} value={budgetText}
                                        onChangeText={onChangeBudget} keyboardType="decimal-pad" placeholder="0"
                                        accessibilityLabel="My budget, including bills" doneAccessory={false} />
                                </View>
                                {budgetBad ? (
                                    <Text style={p.labelDanger}>Choose an amount from zero up to your available balance.</Text>
                                ) : null}
                            </View>
                        ) : null}
                        {buildBudget ? null : (
                            <Text style={p.label}>This covers bills due during your plan and everyday spending.</Text>
                        )}
                        {balance !== null && budget !== null && balance > budget ? (
                            <Text style={p.labelAccent} translate={false}>
                                {tf('{amount} stays outside your plan.', { '{amount}': formatMoney(balance - budget, currencySymbol) })}
                            </Text>
                        ) : null}
                    </View>
                    </Rise>
                    )}
                </ScrollView>

                <PlanFooter>
                    <PlanButton title="Continue" onPress={onContinue} off={balance === null || budget === null} />
                </PlanFooter>
            </KeyboardAvoidingView>
        </View>
    );
}

const styles = StyleSheet.create({
    // The currency is a guess made from the device region, and the guess is
    // wrong for anyone whose phone region is not where their money is — a
    // student banking in GBP with an NG phone, say. The welcome chip already
    // offers the same sheet, but it is seen before the currency means
    // anything. This repeats it next to the first amount they ever type.
    labelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    currencyChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 28,
        paddingHorizontal: 10,
        borderRadius: radius.control,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    symbol: { fontFamily: moneyFont, fontSize: 28, lineHeight: 34, color: textToken.secondary },
    input: { fontFamily: moneyFont, fontSize: 30, lineHeight: 36 },
    addUpLink: { alignSelf: 'flex-start', paddingTop: 2, paddingBottom: 2 },
});

export default MoneyTodayScreen;
