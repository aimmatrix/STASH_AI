// components/onboarding/plan/screens/MoneyTodayScreen.tsx
//
// Q1 of 3 — "How much do you have today?"
//
// Two keyboard rules this screen exists to respect:
//  · the field and the Continue button sit inside a KeyboardAvoidingView so the
//    button stays above the decimal pad (there is no return key on a number
//    pad, so the button IS the way forward);
//  · focus changes the field's BORDER COLOUR only. Toggling a shadow* on a View
//    that contains a TextInput drops the keyboard ~100ms after focus on iOS
//    Fabric — the "frozen budget editor" regression in 2.1.10 and 2.2.0.
//
// 0 is a valid answer ("0 is fine if that's where you are"), so the Continue
// gate tests for *unparseable*, never for falsy.

import { ChevronRight, Plus } from 'lucide-react-native';
import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accent, moneyFont, text as textToken } from '../../../../constants/designTokens';
import type { PlanGoal } from '../types';
import { Chip } from '../ui/Chip';
import { Text } from '../../../Text';
import { TextInput } from '../../../TextInput';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { StepHeader } from '../ui/StepHeader';
import { Timeline } from '../ui/Timeline';
import { NO_VALUE, formatMoney, t, tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

export interface MoneyTodayScreenProps {
    currencySymbol: string;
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
    /** Show the inline error — set once Continue has been refused. */
    showError: boolean;
    onOpenAddUp: () => void;
    onBack: () => void;
    onContinue: () => void;
}

export function MoneyTodayScreen({
    currencySymbol,
    goal,
    budgetText,
    budget,
    buildBudget,
    onChooseBuilder,
    onChangeBudget,
    balanceText,
    onChangeBalance,
    balance,
    showError,
    onOpenAddUp,
    onBack,
    onContinue,
}: MoneyTodayScreenProps) {
    const insets = useSafeAreaInsets();
    const [focused, setFocused] = React.useState(false);

    return (
        <View style={p.screen}>
            <View style={{ height: Math.max(insets.top, 20) }} />
            <StepHeader onBack={onBack} step={1} />

            <KeyboardAvoidingView
                style={p.body}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <ScrollView
                    style={p.scroll}
                    contentContainerStyle={p.scrollContent}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    <View style={p.stack10}>
                        <Text style={p.h1}>{goal === 'aside' ? 'Let’s leave some money for you.' : goal === 'control' ? 'You choose what you spend.' : 'Let’s make your money last.'}</Text>
                        <Text style={p.body16}>Start with what you have. Then choose how much goes into your plan.</Text>
                    </View>

                    <View style={p.stack8}>
                        <Text style={p.label}>Money available today</Text>
                        <View
                            style={[
                                p.field,
                                p.fieldMoney,
                                focused && !showError && p.fieldFocus,
                                showError && p.fieldError,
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
                        {showError ? (
                            <Text style={p.labelDanger}>
                                Enter an amount to continue. 0 is fine if that&apos;s where you are.
                            </Text>
                        ) : (
                            <Text style={p.label}>
                                Your balance stays separate from your budget. Leave out unused overdraft.
                            </Text>
                        )}
                    </View>

                    <PlanButton
                        title="Help me add it up"
                        onPress={onOpenAddUp}
                        variant="grey"
                        spread
                        style={styles.addUpButton}
                        icon={<Plus size={18} color={accent.light} />}
                        trailing={<ChevronRight size={18} color={textToken.muted} />}
                    />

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
                                {budget === null && budgetText.trim() !== '' ? (
                                    <Text style={p.labelDanger}>Choose an amount from zero up to your available balance.</Text>
                                ) : null}
                            </View>
                        ) : null}
                        <Text style={p.label}>{buildBudget
                            ? 'No budget needed. Tell us your dates and bills next, and we’ll suggest a spending split you can change.'
                            : 'This covers bills due during your plan and everyday spending.'}</Text>
                        {balance !== null && budget !== null && balance > budget ? (
                            <Text style={p.labelAccent} translate={false}>
                                {tf('{amount} stays outside your plan.', { '{amount}': formatMoney(balance - budget, currencySymbol) })}
                            </Text>
                        ) : null}
                    </View>

                    <Timeline
                        startLabel={tf('Today · {amount}', {
                            '{amount}': balance === null ? NO_VALUE : formatMoney(balance, currencySymbol),
                        })}
                        endLabel={t('Next money')}
                        hasEnd={false}
                        endLabelMuted
                    />
                </ScrollView>

                <PlanFooter>
                    <PlanButton title="Continue" onPress={onContinue} disabled={balance === null || budget === null} />
                </PlanFooter>
            </KeyboardAvoidingView>
        </View>
    );
}

const styles = StyleSheet.create({
    symbol: { fontFamily: moneyFont, fontSize: 28, lineHeight: 34, color: textToken.secondary },
    input: { fontFamily: moneyFont, fontSize: 30, lineHeight: 36 },
    addUpButton: { height: 48 },
});

export default MoneyTodayScreen;
