// components/onboarding/plan/sheets/ScanSheet.tsx
//
// Two phases of one job, in one sheet:
//
//   scanning — the file, a progress bar and three HONEST steps. The steps are
//              driven by the scanner's own onProgress callback, not a timer:
//              "no spinners, blurs or artificial waits before the result".
//              Cancel is always available.
//   review   — the tick list. This sheet is the ONLY thing that writes
//              payments, so nothing found by the scan reaches the plan until
//              the student has looked at it and pressed Add.
//
// The closing balance is OFFERED, never applied: a statement's closing balance
// is usually days old, and the student may already have typed something truer.

import React from 'react';
import { isWhiteTheme } from '../../../../lib/theme/applyTheme';
import { WHITE_ON_FILL } from '../../../../lib/theme/themeColors';
import { StyleSheet, View } from 'react-native';
import { Check, FileText } from 'lucide-react-native';
import { accent } from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import type { FoundPayment, StatementScanResult } from '../types';
import { PlanButton } from '../ui/PlanFooter';
import { PlanSheet } from '../ui/PlanSheet';
import { formatMoney, tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

/** The three steps the scanner reports, in order. */
export const SCAN_STEPS = [
    'Uploading statement',
    'Reading transactions',
    'Finding regular payments',
] as const;

export interface ScanSheetProps {
    visible: boolean;
    onClose: () => void;
    currencySymbol: string;
    /** 'scanning' while the file is in flight, 'review' once results are back. */
    phase: 'scanning' | 'review';
    /** The picked file's display name. */
    fileName: string;
    /** Number of statements selected, from 1 to 3. */
    fileCount: number;
    /** 0, 1 or 2 — which of the three steps is running. */
    step: 0 | 1 | 2;
    /** Results, once phase is 'review'. */
    result: StatementScanResult | null;
    /** Per-row tick state, keyed by FoundPayment id. */
    selectedIds: string[];
    onToggleRow: (id: string) => void;
    useClosingBalance: boolean;
    onToggleClosingBalance: () => void;
    /** The balance the closing figure would replace, already formatted. */
    currentBalanceLabel: string;
    /** "5 October" — dates after this get the amber "after your date" note. */
    endDate: string;
    formatDayMonth: (iso: string) => string;
    onAddSelected: () => void;
    /**
     * One quiet line under the title, already translated, saying where the rows
     * came from when it was not an upload the student just made ("From your
     * money check on stashai.co.uk").
     */
    sourceLine?: string | null;
}

export function ScanSheet({
    visible,
    onClose,
    currencySymbol,
    phase,
    fileName,
    fileCount,
    step,
    result,
    selectedIds,
    onToggleRow,
    useClosingBalance,
    onToggleClosingBalance,
    currentBalanceLabel,
    endDate,
    formatDayMonth,
    onAddSelected,
    sourceLine,
}: ScanSheetProps) {
    if (phase === 'scanning') {
        return (
            <PlanSheet
                visible={visible}
                onClose={onClose}
                title={fileCount === 1 ? 'Reading your statement' : 'Reading your statements'}
            >
                <View style={[p.card, styles.fileCard]}>
                    <FileText size={20} color={accent.light} strokeWidth={1.75} />
                    <View style={styles.fileText}>
                        <Text style={[p.labelPrimary, styles.fileName]} numberOfLines={1} translate={false}>
                            {fileName}
                        </Text>
                    </View>
                </View>

                <View style={p.progressTrack}>
                    <View style={[p.progressFill, { width: progressWidth(step) }]} />
                </View>

                <View style={p.stack10}>
                    {SCAN_STEPS.map((label, index) => (
                        <View key={label} style={p.stepRow}>
                            <View style={[p.stepDot, index <= step && p.stepDotOn]} />
                            <Text
                                style={[
                                    p.stepText,
                                    index < step && p.stepTextDone,
                                    index === step && p.stepTextNow,
                                ]}
                            >
                                {index === 0 && fileCount > 1 ? 'Uploading statements' : label}
                            </Text>
                        </View>
                    ))}
                </View>

                <Text style={p.label}>
                    Usually under a minute. You&apos;ll check everything before it&apos;s added.
                </Text>
                <PlanButton title="Cancel" onPress={onClose} variant="quiet" />
            </PlanSheet>
        );
    }

    const found: FoundPayment[] = result?.found ?? [];
    const selectedCount = found.filter((row) => selectedIds.includes(row.id)).length;

    return (
        <PlanSheet
            visible={visible}
            onClose={onClose}
            title={tf('We found {count} regular payments', { '{count}': String(found.length) })}
        >
            {sourceLine ? <Text style={p.meta} translate={false}>{sourceLine}</Text> : null}

            <Text style={p.label}>
                Untick anything that&apos;s already paid or doesn&apos;t apply. Dates are the next time
                each one is due.
            </Text>

            <View style={[p.card, p.list]}>
                {found.map((row, index) => {
                    const ticked = selectedIds.includes(row.id);
                    const outside = !!row.due && row.due > endDate;
                    return (
                        <Pressable
                            key={row.id}
                            style={[p.row, index === 0 && p.rowFirst]}
                            onPress={() => onToggleRow(row.id)}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: ticked }}
                            accessibilityLabel={row.name}
                        >
                            <View style={[p.checkbox, ticked && p.checkboxOn]}>
                                {ticked ? (
                                    <Check size={14} color={accent.onAccent} strokeWidth={3} />
                                ) : null}
                            </View>
                            <View style={p.rowFill}>
                                <Text
                                    style={[p.bodyStrong, !ticked && styles.rowOff]}
                                    translate={false}
                                >
                                    {row.name}
                                </Text>
                                <Text
                                    style={outside ? p.labelAmber : p.label}
                                    translate={false}
                                >
                                    {subtitleFor(row, outside, formatDayMonth)}
                                </Text>
                            </View>
                            <Text
                                style={[p.moneyRow, !ticked && styles.rowOff]}
                                translate={false}
                            >
                                {formatMoney(row.amount, currencySymbol)}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>

            {result?.closingBalance ? (
                <View style={[p.card, styles.closingCard]}>
                    <View style={styles.closingText}>
                        <Text style={[p.labelPrimary, styles.fileName]}>
                            Use the closing balance as money today
                        </Text>
                        <Text style={p.meta} translate={false}>
                            {tf('{amount} on {date} · replaces {current}', {
                                '{amount}': formatMoney(result.closingBalance.amount, currencySymbol),
                                '{date}': result.closingBalance.date
                                    ? formatDayMonth(result.closingBalance.date)
                                    : '',
                                '{current}': currentBalanceLabel,
                            })}
                        </Text>
                    </View>
                    <Pressable
                        style={[p.toggle, useClosingBalance && p.toggleOn]}
                        onPress={onToggleClosingBalance}
                        accessibilityRole="switch"
                        accessibilityState={{ checked: useClosingBalance }}
                        accessibilityLabel="Use the closing balance as money today"
                    >
                        <View style={[p.toggleKnob, isWhiteTheme() && { backgroundColor: WHITE_ON_FILL }, useClosingBalance && p.toggleKnobOn]} />
                    </Pressable>
                </View>
            ) : null}

            <View style={p.stack8}>
                <PlanButton
                    title={
                        selectedCount === 0
                            ? 'Nothing selected'
                            : tf(selectedCount === 1 ? 'Add {count} payment' : 'Add {count} payments', {
                                '{count}': String(selectedCount),
                            })
                    }
                    rawTitle={selectedCount > 0}
                    onPress={onAddSelected}
                    disabled={selectedCount === 0}
                />
                <PlanButton title="Cancel" onPress={onClose} variant="quiet" />
            </View>
        </PlanSheet>
    );
}

/** "EE LIMITED · next 20 September" / "… , after your date". */
function subtitleFor(
    row: FoundPayment,
    outside: boolean,
    formatDayMonth: (iso: string) => string,
): string {
    if (!row.due) return row.merchant;
    const when = outside
        ? tf('next {date}, after your date', { '{date}': formatDayMonth(row.due) })
        : tf('next {date}', { '{date}': formatDayMonth(row.due) });
    return `${row.merchant} · ${when}`;
}

/** Half a step past the running one, so the bar never sits at a dead 0%. */
function progressWidth(step: 0 | 1 | 2): `${number}%` {
    return `${Math.round(((step + 0.5) / SCAN_STEPS.length) * 100)}%`;
}

const styles = StyleSheet.create({
    fileCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 14,
        paddingHorizontal: 16,
    },
    fileText: { flex: 1, minWidth: 0, gap: 1 },
    fileName: { fontWeight: '600' },
    rowOff: { opacity: 0.55 },
    closingCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
    },
    closingText: { flex: 1, gap: 2 },
});

export default ScanSheet;
