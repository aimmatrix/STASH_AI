// components/onboarding/plan/screens/ExtrasScreen.tsx
//
// "Anything else?" — the swipe variant's last question before the reveal.
//
// It lists what the five cards produced (rent, bills, everyday spending) so
// the student can fix a name, an amount or a date, then offers two ways to add
// what is missing: a bank statement (the same scan the payments detour uses;
// it finds subscriptions and lowers the rent and bills estimate of the month a
// real payment falls in, saying so in one line per month) or one payment by hand. One primary button: "See my number".
//
// A YES with no amount (any currency but pounds, where the typical amounts
// mean nothing) is a row that says "Add amount", and the button will not move
// on until each one has one. It stays pressable and says why, instead of
// sitting dim with no reason.

import { Check, ChevronRight, FileText, Plus, X } from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accent, text as textToken } from '../../../../constants/designTokens';
import type { ExtrasLine, StatementNote, SwipeCard } from '../../../../lib/plan/swipeCards';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { formatDayMonth } from '../../../../lib/plan/planMath';
import type { PlanPayment } from '../types';
import { Alert, AlertText, alertTextStyles } from '../ui/Alert';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { Rise, riseDelay } from '../ui/Rise';
import { StepHeader } from '../ui/StepHeader';
import { FIELD_ICON, planStyles as p } from '../ui/planStyles';
import { formatMoney, t, tf } from '../ui/format';
import type { StatementPanelState } from './PaymentsScreen';

export interface ExtrasScreenProps {
    currencySymbol: string;
    languageCode: string;
    /** "5 October" — the end date, in every line that names it. */
    endShort: string;
    lines: ExtrasLine[];
    /** What a statement did to the rent and bills estimates. */
    notes: StatementNote[];
    statementState: StatementPanelState;
    /** Transient "analysis is busy" notice from the statement scan. */
    busyMessage?: string | null;
    dueLabelFor: (payment: PlanPayment) => string;
    isOutsidePeriod: (payment: PlanPayment) => boolean;
    onUploadStatement: () => void;
    onAddSomething: () => void;
    onEditPayment: (payment: PlanPayment) => void;
    /** Tap on an estimate series: the sheet opens on its first payment. */
    onEditSeries: (rows: PlanPayment[]) => void;
    onRemovePayment: (payment: PlanPayment) => void;
    onEditCard: (card: SwipeCard) => void;
    onRemoveCard: (card: SwipeCard) => void;
    onContinue: () => void;
    onBack: () => void;
}

/** One plain line per month of an estimate that a statement lowered. */
export function noteLine(note: StatementNote, symbol: string, languageCode: string): string {
    const rent = note.card === 'rent';
    const template = note.left > 0
        ? (rent
            ? 'Your statement found {found} of rent due {date}, so our estimate for that month is now {left}.'
            : 'Your statement found {found} of bills due {date}, so our estimate for that month is now {left}.')
        : (rent
            ? 'Your statement found {found} of rent due {date}, so we dropped our rent estimate for that month.'
            : 'Your statement found {found} of bills due {date}, so we dropped our bills estimate for that month.');
    return tf(template, {
        '{found}': formatMoney(note.found, symbol),
        '{left}': formatMoney(note.left, symbol),
        '{date}': formatDayMonth(note.due, languageCode),
    });
}

export function ExtrasScreen({
    currencySymbol,
    languageCode,
    endShort,
    lines,
    notes,
    statementState,
    busyMessage,
    dueLabelFor,
    isOutsidePeriod,
    onUploadStatement,
    onAddSomething,
    onEditPayment,
    onEditSeries,
    onRemovePayment,
    onEditCard,
    onRemoveCard,
    onContinue,
    onBack,
}: ExtrasScreenProps) {
    const insets = useSafeAreaInsets();
    const pending = lines.filter((line) => line.kind === 'pending').length;
    const [tried, setTried] = React.useState(false);

    return (
        <View style={p.screen}>
            <View style={{ height: Math.max(insets.top, 20) }} />
            <StepHeader ph-label="onboarding.extras-back" onBack={onBack} step={3} />

            <ScrollView
                style={p.scroll}
                contentContainerStyle={[p.scrollContent, styles.content]}
                showsVerticalScrollIndicator={false}
            >
                <Rise>
                    <View style={p.stack10}>
                        <Text style={p.h1}>Anything else?</Text>
                        <Text style={p.body16}>Tap a line to change it. Add anything we missed.</Text>
                    </View>
                </Rise>

                <Rise delay={riseDelay(1)}>
                    <View style={[p.card, p.list]}>
                        {lines.length === 0 ? (
                            <View style={[p.row, p.rowFirst]}>
                                <Text style={p.label} translate={false}>
                                    {tf('Nothing yet. Add anything you pay or spend before {date}.', { '{date}': endShort })}
                                </Text>
                            </View>
                        ) : null}
                        {lines.map((line, index) => {
                            const first = index === 0;
                            if (line.kind === 'payment') {
                                const { payment } = line;
                                return (
                                    <Pressable
                                        key={payment.id}
                                        style={[p.row, styles.row, first && p.rowFirst]}
                                        onPress={() => onEditPayment(payment)}
                                        accessibilityRole="button"
                                        accessibilityLabel={payment.name}
                                    >
                                        <View style={p.rowFill}>
                                            <Text style={[p.bodyStrong, styles.name]} numberOfLines={2} translate={false}>
                                                {payment.name}
                                            </Text>
                                            <View style={styles.metaRow}>
                                                <Text
                                                    style={isOutsidePeriod(payment) ? p.labelAmber : p.label}
                                                    translate={false}
                                                >
                                                    {dueLabelFor(payment)}
                                                </Text>
                                                {payment.source === 'statement' ? (
                                                    <View style={[p.tag, p.pillGreen]}>
                                                        <Text style={[p.tagText, p.pillGreenText]}>STATEMENT</Text>
                                                    </View>
                                                ) : null}
                                            </View>
                                        </View>
                                        <Text style={[p.moneySmall, styles.amount]} translate={false}>
                                            {formatMoney(payment.amount, currencySymbol)}
                                        </Text>
                                        <RemoveButton label={payment.name} onPress={() => onRemovePayment(payment)} />
                                    </Pressable>
                                );
                            }
                            if (line.kind === 'series') {
                                const { card, rows } = line;
                                const first = rows[0];
                                const outside = rows.every((row) => isOutsidePeriod(row));
                                return (
                                    <Pressable
                                        key={`series-${card.id}`}
                                        style={[p.row, styles.row, index === 0 && p.rowFirst]}
                                        onPress={() => onEditSeries(rows)}
                                        accessibilityRole="button"
                                        accessibilityLabel={first.name}
                                    >
                                        <View style={p.rowFill}>
                                            <Text style={[p.bodyStrong, styles.name]} numberOfLines={2} translate={false}>
                                                {first.name}
                                            </Text>
                                            <Text style={outside ? p.labelAmber : p.label} translate={false}>
                                                {rows.length > 1
                                                    ? tf('{count} payments · first due {date} · estimate', {
                                                        '{count}': String(rows.length),
                                                        '{date}': formatDayMonth(first.due, languageCode),
                                                    })
                                                    : tf('Due {date} · estimate', { '{date}': formatDayMonth(first.due, languageCode) })}
                                            </Text>
                                        </View>
                                        <Text style={[p.moneySmall, styles.amount]} translate={false}>
                                            {formatMoney(Math.max(...rows.map((row) => row.amount)), currencySymbol)}
                                        </Text>
                                        <ChevronRight size={16} color={textToken.muted} />
                                        <RemoveButton label={first.name} onPress={() => onRemoveCard(card)} />
                                    </Pressable>
                                );
                            }
                            const { card } = line;
                            const name = t(card.title);
                            const amount = line.kind === 'budget' ? line.amount : null;
                            return (
                                <Pressable
                                    key={`card-${card.id}`}
                                    style={[p.row, styles.row, first && p.rowFirst]}
                                    onPress={() => onEditCard(card)}
                                    accessibilityRole="button"
                                    accessibilityLabel={name}
                                >
                                    <View style={p.rowFill}>
                                        <Text style={[p.bodyStrong, styles.name]} numberOfLines={2} translate={false}>
                                            {name}
                                        </Text>
                                        <Text style={p.label} translate={false}>
                                            {tf(card.kind === 'payment' ? 'Due {date}' : 'Spending until {date}', { '{date}': endShort })}
                                        </Text>
                                    </View>
                                    {amount === null ? (
                                        <Text style={p.labelAccent}>Add amount</Text>
                                    ) : (
                                        <Text style={[p.moneySmall, styles.amount]} translate={false}>
                                            {formatMoney(amount, currencySymbol)}
                                        </Text>
                                    )}
                                    <RemoveButton label={name} onPress={() => onRemoveCard(card)} />
                                </Pressable>
                            );
                        })}
                    </View>
                </Rise>

                {notes.map((note, index) => (
                    <View key={`${note.card}-${String(index)}`} style={styles.noteRow}>
                        <Check size={16} color={accent.light} strokeWidth={2.5} />
                        <Text style={[p.label, p.rowFill]} translate={false}>{noteLine(note, currencySymbol, languageCode)}</Text>
                    </View>
                ))}

                {statementState === 'empty' ? (
                    <AlertText tone="amber">
                        Nothing regular showed up in your statement. Add what you pay each month below.
                    </AlertText>
                ) : null}
                {statementState === 'failed' ? (
                    <Alert tone="red">
                        <Text style={alertTextStyles.red}>
                            {"We couldn't read this statement cleanly. CSV exports work best; for PDFs, use an unlocked statement with selectable text."}
                        </Text>
                        <Text
                            ph-label="onboarding.extras-upload"
                            style={alertTextStyles.redAction}
                            onPress={onUploadStatement}
                            accessibilityRole="button"
                        >
                            Try another statement
                        </Text>
                    </Alert>
                ) : null}
                {busyMessage ? <AlertText tone="red">{busyMessage}</AlertText> : null}

                <Rise delay={riseDelay(2)}>
                    <View style={p.stack10}>
                        <ActionRow
                            phLabel="onboarding.extras-upload"
                            icon={<FileText size={20} color={textToken.secondary} strokeWidth={1.75} />}
                            title="Upload a bank statement"
                            sub="Finds subscriptions and checks your numbers"
                            onPress={onUploadStatement}
                        />
                        <ActionRow
                            phLabel="onboarding.extras-add"
                            icon={<Plus size={20} color={textToken.secondary} strokeWidth={1.75} />}
                            title="Add something else"
                            onPress={onAddSomething}
                        />
                    </View>
                </Rise>

                {tried && pending > 0 ? (
                    <Text style={p.labelDanger}>Add an amount to each line first.</Text>
                ) : null}
            </ScrollView>

            <PlanFooter>
                <PlanButton
                    ph-label="onboarding.extras-continue"
                    title="See my number"
                    off={pending > 0}
                    onPress={() => {
                        if (pending > 0) { setTried(true); return; }
                        onContinue();
                    }}
                />
            </PlanFooter>
        </View>
    );
}

/** A quiet row that opens something: it ends in a chevron. */
function ActionRow({
    phLabel,
    icon,
    title,
    sub,
    onPress,
}: {
    phLabel: string;
    icon: React.ReactNode;
    title: string;
    sub?: string;
    onPress: () => void;
}) {
    return (
        <Pressable
            ph-label={phLabel}
            style={[p.card, styles.actionRow]}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={title}
        >
            {icon}
            <View style={styles.actionText}>
                <Text style={p.labelPrimary}>{title}</Text>
                {sub ? <Text style={p.meta}>{sub}</Text> : null}
            </View>
            <ChevronRight size={FIELD_ICON} color={textToken.secondary} />
        </Pressable>
    );
}

function RemoveButton({ label, onPress }: { label: string; onPress: () => void }) {
    return (
        <Pressable
            style={styles.removeButton}
            onPress={onPress}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={tf('Remove {merchant}', { '{merchant}': label })}
        >
            <X size={16} color={textToken.muted} />
        </Pressable>
    );
}

const styles = StyleSheet.create({
    content: { flexGrow: 1, gap: 20 },
    row: { alignItems: 'flex-start' },
    name: { flexShrink: 1 },
    metaRow: { minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
    amount: { flexShrink: 0, marginTop: 1, textAlign: 'right' },
    removeButton: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: -4,
    },
    noteRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
    actionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 14,
        paddingHorizontal: 16,
    },
    actionText: { flex: 1, minWidth: 0, gap: 2 },
});

export default ExtrasScreen;
