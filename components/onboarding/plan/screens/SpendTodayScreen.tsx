// components/onboarding/plan/screens/SpendTodayScreen.tsx
//
// Q3 of 3: "What did you spend today?"
//
// The first real expense, logged before there is an account. Three states, and
// each one has exactly one primary action:
//
//   nothing yet, scan available → "Choose screenshots" (the banking app already
//                                 knows what they spent; a screenshot is faster
//                                 than typing it)
//   nothing yet, scan used      → "Type it instead"
//   spends in the list          → "See my daily number"
//
// "Nothing yet" is always a quiet way through: a student who has not spent
// anything today is not blocked from their number. It and "Type it instead"
// stay tappable while a scan is starting (a slow connection can hold that for
// a minute); the flow drops the half-started scan when either is pressed.
//
// The screenshots are read by the scanner and then deleted; only the amount,
// merchant and date are kept, and the privacy line under the question says so
// before anything is sent. Scanning happens in SpendReviewSheet; nothing found
// reaches this list until the student has ticked it there.

import { X } from 'lucide-react-native';
import React from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accent, text as textToken } from '../../../../constants/designTokens';
import { LEGAL_URLS } from '../../../../constants/Legal';
import { addDaysIso, formatDayMonth } from '../../../../lib/plan/planMath';
import { spendsTotal } from '../../../../lib/plan/planSpend';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import type { PlanSpend } from '../types';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { StepHeader } from '../ui/StepHeader';
import { Rise, riseDelay } from '../ui/Rise';
import { formatMoney, t, tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

export interface SpendTodayScreenProps {
    currencySymbol: string;
    /** ISO code of `currencySymbol`: the total is summed in that currency's minor unit (OMR keeps the baisa). */
    currencyCode?: string;
    languageCode: string;
    /** Local YYYY-MM-DD; decides "Today" / "Yesterday". */
    today: string;
    spends: PlanSpend[];
    /** !draft.spendScanUsed — false hides the screenshot button for good. */
    scanAvailable: boolean;
    /** A scan is being prepared (session, picker); only the screenshot button is dimmed and inert. */
    busy: boolean;
    /** English source of the last scan problem, translated at render. */
    message: string | null;
    onScan(): void;
    onTypeInstead(): void;
    onRemoveSpend(id: string): void;
    onNothingYet(): void;
    onContinue(): void;
    onBack(): void;
}

/** "Today" / "Yesterday", translated; any other date falls back to "5 October". */
export function spendDayLabel(dateISO: string, today: string, languageCode = 'en'): string {
    if (dateISO === today) return t('Today');
    if (dateISO === addDaysIso(today, -1)) return t('Yesterday');
    return formatDayMonth(dateISO, languageCode);
}

/** Typed rows store the English chip label as the merchant; show it translated. */
function spendName(spend: PlanSpend): string {
    return spend.source === 'typed' ? t(spend.merchant) : spend.merchant;
}

export function SpendTodayScreen({
    currencySymbol,
    currencyCode,
    languageCode,
    today,
    spends,
    scanAvailable,
    busy,
    message,
    onScan,
    onTypeInstead,
    onRemoveSpend,
    onNothingYet,
    onContinue,
    onBack,
}: SpendTodayScreenProps) {
    const insets = useSafeAreaInsets();
    const hasSpends = spends.length > 0;
    const offerScan = !hasSpends && scanAvailable;

    return (
        <View style={p.screen}>
            <View style={{ height: Math.max(insets.top, 20) }} />
            <StepHeader ph-label="onboarding.spend-back" onBack={onBack} step={3} />

            <ScrollView
                style={p.scroll}
                contentContainerStyle={[p.scrollContent, styles.content]}
                showsVerticalScrollIndicator={false}
            >
                <Rise>
                    <View style={p.stack10}>
                        <Text style={p.h1}>What did you spend today?</Text>
                        {hasSpends ? null : offerScan ? (
                            <Text style={p.body16}>
                                Add screenshots from your banking app. Stash&apos;s AI picks out what you spent.
                            </Text>
                        ) : (
                            <Text style={p.body16}>Type what you spent today.</Text>
                        )}
                        {offerScan ? (
                            <Text style={[p.meta, styles.privacy]}>
                                We keep the amount, shop, date and category, never the screenshot.{' '}
                                <Text
                                    style={styles.privacyLink}
                                    onPress={() => void Linking.openURL(LEGAL_URLS.privacy)}
                                    accessibilityRole="link"
                                >
                                    Privacy
                                </Text>
                            </Text>
                        ) : null}
                        {message ? <Text style={p.labelDanger}>{message}</Text> : null}
                    </View>
                </Rise>

                {hasSpends ? (
                    <Rise delay={riseDelay(1)}>
                        <View style={p.stack10}>
                            <View style={[p.card, p.list]}>
                                {spends.map((spend, index) => {
                                    const name = spendName(spend);
                                    return (
                                        <View key={spend.id} style={[p.row, index === 0 && p.rowFirst]}>
                                            <View style={p.rowFill}>
                                                <Text style={p.bodyStrong} numberOfLines={2} translate={false}>
                                                    {name}
                                                </Text>
                                                <Text style={p.label} translate={false}>
                                                    {spendDayLabel(spend.dateISO, today, languageCode)}
                                                </Text>
                                            </View>
                                            <Text style={p.moneyRow} translate={false}>
                                                {formatMoney(spend.amount, currencySymbol)}
                                            </Text>
                                            <Pressable
                                                style={styles.removeButton}
                                                onPress={() => onRemoveSpend(spend.id)}
                                                hitSlop={8}
                                                accessibilityRole="button"
                                                accessibilityLabel={tf('Remove {merchant}', { '{merchant}': name })}
                                            >
                                                <X size={16} color={textToken.muted} />
                                            </Pressable>
                                        </View>
                                    );
                                })}
                            </View>
                            <Text style={[p.labelPrimary, styles.total]} translate={false}>
                                {tf('Total {amount}', { '{amount}': formatMoney(spendsTotal(spends, currencyCode), currencySymbol) })}
                            </Text>
                        </View>
                    </Rise>
                ) : null}
            </ScrollView>

            <PlanFooter>
                {hasSpends ? (
                    <>
                        <PlanButton ph-label="onboarding.spend-continue" title="See my daily number" onPress={onContinue} />
                        <PlanButton ph-label="onboarding.spend-type" title="Add one by hand" onPress={onTypeInstead} variant="quiet" />
                    </>
                ) : offerScan ? (
                    <>
                        <PlanButton ph-label="onboarding.spend-scan" title="Choose screenshots" onPress={onScan} disabled={busy} />
                        {/* The ways out stay while a scan is starting: a stalled
                            connection must never leave only a dimmed button. */}
                        <View style={styles.quietRow}>
                            <PlanButton ph-label="onboarding.spend-type" title="Type it instead" onPress={onTypeInstead} variant="quiet" style={styles.quietButton} />
                            <PlanButton ph-label="onboarding.spend-nothing" title="Nothing yet" onPress={onNothingYet} variant="quiet" style={styles.quietButton} />
                        </View>
                    </>
                ) : (
                    <>
                        <PlanButton ph-label="onboarding.spend-type" title="Type it instead" onPress={onTypeInstead} />
                        <PlanButton ph-label="onboarding.spend-nothing" title="Nothing yet" onPress={onNothingYet} variant="quiet" />
                    </>
                )}
            </PlanFooter>
        </View>
    );
}

const styles = StyleSheet.create({
    // flexGrow, never flex: 1 — flex on a ScrollView's content container stops it scrolling.
    content: { flexGrow: 1 },
    removeButton: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    total: { textAlign: 'right', paddingHorizontal: 4 },
    privacy: { marginTop: 4 },
    // Inherits the meta line's size; colour and weight make it read as a link.
    privacyLink: { color: accent.light, fontWeight: '600' },
    quietRow: { flexDirection: 'row', gap: 8 },
    quietButton: { flex: 1, width: undefined },
});

export default SpendTodayScreen;
