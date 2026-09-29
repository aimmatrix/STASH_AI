// components/onboarding/plan/screens/MoneyTodayScreen.tsx
//
// Q1 of 3 — "How much is in your bank right now?"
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
// One question: what is in the bank right now, and the question IS the
// headline (every goal gets the same one; it no longer assumes a student
// loan). The budget question that used to follow it is gone (D18); the plan
// uses the whole balance. Today's spending has already left that balance, so
// the spend step shows it without taking it off a second time (D1 = A).

import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronDown } from 'lucide-react-native';
import { border, moneyFont, radius, surface, text as textToken } from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { TextInput } from '../../../TextInput';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { StepHeader } from '../ui/StepHeader';
import { Rise, riseDelay } from '../ui/Rise';
import { t } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

export interface MoneyTodayScreenProps {
    currencySymbol: string;
    currencyCode: string;
    onOpenLocale: () => void;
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

    // The error stays quiet until there is something to say — text that will
    // not parse, or a Continue that has already been refused. An empty field
    // nobody has acted on yet is not a mistake, so it is not marked as one.
    const balanceBad = balance === null && (balanceText.trim() !== '' || refused);

    return (
        <View style={p.screen}>
            <View style={{ height: Math.max(insets.top, 20) }} />
            <StepHeader ph-label="onboarding.money-back" onBack={onBack} step={1} />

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
                            <Text style={p.h1}>How much is in your bank right now?</Text>
                            <Text style={p.body16}>Leave out any unused overdraft.</Text>
                        </View>
                    </Rise>

                    <Rise delay={riseDelay(1)}>
                    <View style={p.stack14}>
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
                                accessibilityLabel={t('Money you have now')}
                                doneAccessory={false}
                            />
                            <Pressable
                                ph-label="onboarding.money-locale"
                                onPress={onOpenLocale}
                                hitSlop={10}
                                style={styles.currencyChip}
                                accessibilityRole="button"
                                accessibilityLabel="Change currency"
                            >
                                <Text style={p.labelPrimary} translate={false}>{currencyCode}</Text>
                                <ChevronDown size={14} color={textToken.primary} />
                            </Pressable>
                        </View>
                        {balanceBad ? (
                            <Text style={p.labelDanger}>
                                Enter an amount to continue. 0 is fine if that&apos;s where you are.
                            </Text>
                        ) : null}
                        <Pressable
                            ph-label="onboarding.money-add-up"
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
                </ScrollView>

                <PlanFooter>
                    <PlanButton ph-label="onboarding.money-continue" title="Continue" onPress={onContinue} off={balance === null} />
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
    // anything. This repeats it inside the first amount they ever type.
    currencyChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        height: 32,
        paddingLeft: 10,
        paddingRight: 8,
        borderRadius: radius.control,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    symbol: { fontFamily: moneyFont, fontSize: 28, lineHeight: 34, color: textToken.secondary },
    // Fills the field's height so a tap anywhere on it focuses the input.
    input: { alignSelf: 'stretch', fontFamily: moneyFont, fontSize: 30, lineHeight: 36 },
    addUpLink: { alignSelf: 'flex-start', paddingTop: 2, paddingBottom: 2 },
});

export default MoneyTodayScreen;
