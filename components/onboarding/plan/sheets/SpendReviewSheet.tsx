// components/onboarding/plan/sheets/SpendReviewSheet.tsx
//
// The spend step's screenshot scan, in one sheet (the ScanSheet shape):
//
//   scanning — a spinner and one line that moves on with the clock, so a long
//              list does not look stuck. There is NO cancel: the screenshots are
//              already on their way and cancelling would still use the free
//              scan, so the sheet cannot be dismissed until the answer is back.
//   review   — a tick list of what was spent today and yesterday. This sheet
//              is the only thing that turns scanned rows into spends; nothing
//              reaches the plan until the student has looked at it and tapped
//              Add. Likely repeats start unticked and say why.
//
// Neither phase closes on a backdrop tap or Android Back. By review the free
// scan is already spent and these rows live nowhere else, so a stray tap
// above the sheet would throw away the step's main answer for good. Leaving
// takes a deliberate "Add" or "None of these".

import { Check } from 'lucide-react-native';
import React from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { accent } from '../../../../constants/designTokens';
import type { ScannedTransaction } from '../../../../lib/scanParsing';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { spendDayLabel } from '../screens/SpendTodayScreen';
import { PlanButton } from '../ui/PlanFooter';
import { PlanSheet } from '../ui/PlanSheet';
import { formatMoney, t, tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

/** What the scanning line says, and from how many seconds in. */
export const SPEND_SCAN_STAGES = [
    { fromMs: 0, text: 'Reading your screenshots…' },
    { fromMs: 8_000, text: 'Finding each payment…' },
    { fromMs: 25_000, text: 'Almost there. Long lists can take up to a minute.' },
] as const;

export interface SpendReviewSheetProps {
    visible: boolean;
    phase: 'scanning' | 'review';
    rows: ScannedTransaction[];
    includedIds: ReadonlySet<string>;
    currencySymbol: string;
    languageCode: string;
    today: string;
    onToggleRow: (id: string) => void;
    /** Adds the ticked rows to the spend list and closes the sheet. */
    onAdd: () => void;
    /** "None of these" only. The backdrop and Android Back do nothing in either phase. */
    onClose: () => void;
}

export function SpendReviewSheet({
    visible,
    phase,
    rows,
    includedIds,
    currencySymbol,
    languageCode,
    today,
    onToggleRow,
    onAdd,
    onClose,
}: SpendReviewSheetProps) {
    const scanning = phase === 'scanning';
    const [stage, setStage] = React.useState(0);

    // The line advances on a clock, restarted every time a scan begins.
    React.useEffect(() => {
        if (!visible || !scanning) return;
        setStage(0);
        const timers = SPEND_SCAN_STAGES.slice(1).map((s, i) =>
            setTimeout(() => setStage(i + 1), s.fromMs));
        return () => timers.forEach(clearTimeout);
    }, [visible, scanning]);

    // accessibilityLiveRegion below is Android-only; VoiceOver hears each
    // stage through an announcement instead.
    React.useEffect(() => {
        if (!visible || !scanning || Platform.OS !== 'ios') return;
        AccessibilityInfo.announceForAccessibility(t(SPEND_SCAN_STAGES[stage].text));
    }, [visible, scanning, stage]);

    if (scanning) {
        return (
            <PlanSheet visible={visible} onClose={ignoreDismiss}>
                <View style={styles.scanning} accessibilityLiveRegion="polite">
                    <ActivityIndicator color={accent.light} />
                    <Text style={[p.bodyStrong, styles.scanningText]}>{SPEND_SCAN_STAGES[stage].text}</Text>
                </View>
            </PlanSheet>
        );
    }

    const count = rows.filter((row) => includedIds.has(row.id)).length;

    return (
        <PlanSheet visible={visible} onClose={ignoreDismiss} title="Here’s what we found">
            <View style={[p.card, p.list]}>
                {rows.map((row, index) => {
                    const ticked = includedIds.has(row.id);
                    const amount = formatMoney(row.amount, currencySymbol);
                    const day = spendDayLabel(row.dateISO, today, languageCode);
                    // The row's label replaces its children for a screen
                    // reader, so it carries everything the tick depends on:
                    // what, how much, which day and whether it looks like a
                    // repeat. Each part is already translated (the merchant is
                    // the bank's own text); the commas are only pauses.
                    const label = [row.merchant, amount, day, row.duplicate ? t('Looks like a repeat') : null]
                        .filter(Boolean)
                        .join(', ');
                    return (
                        <Pressable
                            key={row.id}
                            style={[p.row, index === 0 && p.rowFirst]}
                            onPress={() => onToggleRow(row.id)}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: ticked }}
                            accessibilityLabel={label}
                        >
                            <View style={[p.checkbox, ticked && p.checkboxOn]}>
                                {ticked ? <Check size={14} color={accent.onAccent} strokeWidth={3} /> : null}
                            </View>
                            <View style={p.rowFill}>
                                <Text style={[p.bodyStrong, !ticked && styles.rowOff]} numberOfLines={2} translate={false}>
                                    {row.merchant}
                                </Text>
                                <View style={styles.metaRow}>
                                    <Text style={p.label} translate={false}>
                                        {day}
                                    </Text>
                                    {row.duplicate ? <Text style={p.labelAmber}>Looks like a repeat</Text> : null}
                                </View>
                            </View>
                            <Text style={[p.moneyRow, !ticked && styles.rowOff]} translate={false}>
                                {amount}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>

            <View style={p.stack8}>
                <PlanButton
                    title={count === 0
                        ? 'Nothing selected'
                        : tf(count === 1 ? 'Add this one' : 'Add these {count}', { '{count}': String(count) })}
                    rawTitle={count > 0}
                    onPress={onAdd}
                    disabled={count === 0}
                />
                <PlanButton title="None of these" onPress={onClose} variant="quiet" />
            </View>
        </PlanSheet>
    );
}

/** Backdrop and Android Back: never a way out of this sheet (see the header). */
function ignoreDismiss() { /* deliberate no-op */ }

const styles = StyleSheet.create({
    scanning: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
    scanningText: { flex: 1 },
    rowOff: { opacity: 0.55 },
    metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 },
});

export default SpendReviewSheet;
