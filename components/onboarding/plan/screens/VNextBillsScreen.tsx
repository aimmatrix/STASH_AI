// components/onboarding/plan/screens/VNextBillsScreen.tsx
//
// vNext S3 — "What needs paying before {date}?"
//
// Four kinds (Rent, Bills, Subscriptions, Other payment) choose CONTEXT; they
// are not four primary buttons. Choosing one adds a bill and opens its editor.
// What we know about each bill is shown, never smoothed over:
//  · no amount yet → "No amount yet" (not a zero-cost bill), and the plan says
//    it is before that bill;
//  · a typical amount → "Estimate", only in GBP, only when asked for;
//  · no due date → counted to be safe, and the row says how many times;
//  · a date after the plan's end → kept, not counted, and says so.
// Zero bills is unanswered: "Nothing due before {date}" and "I'll add bills
// later" are explicit, different answers.

import { Check, Home, Receipt, Repeat, Zap } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import { accent, border, moneyFont, surface, text as textToken } from '../../../../constants/designTokens';
import {
    BILL_KINDS,
    BILL_KIND_LABEL,
    BILL_MAX_AMOUNT,
    addMonthsClamped,
    billIdOfRow,
    billLines,
    emptyBill,
    typicalBillAmount,
    type BillKind,
    type BillLine,
    type BillsAnswer,
    type PlanBill,
    type PlanOutcome,
} from '../../../../lib/plan/planBills';
import { daysBetweenIso, formatDayMonth } from '../../../../lib/plan/planMath';
import { habitPaymentCount } from '../../../../lib/plan/swipeV3';
import { parseMoneyInput } from '../../../../lib/parseMoneyInput';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { TextInput } from '../../../TextInput';
import { Disclosure } from '../../../ui/Disclosure';
import { AMBER_TEXT } from '../ui/Alert';
import { PlanButton } from '../ui/PlanFooter';
import { PlanShape } from '../ui/PlanShape';
import { StageHeader, useFocusOnMount } from '../ui/StageHeader';
import { formatMoney, t, tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';
import { VFrame, vnextStyles } from './VNextScreens';

const KIND_ICON: Record<BillKind, typeof Home> = { rent: Home, bills: Zap, subscriptions: Repeat, other: Receipt };

/** One factual line after a bill gains an amount: what the plan will now do. */
const INCLUDE_LINE: Record<BillKind, string> = {
    rent: "We'll include rent before working out spending money.",
    bills: "We'll include bills before working out spending money.",
    subscriptions: "We'll include subscriptions before working out spending money.",
    other: "We'll include this payment before working out spending money.",
};

export interface VNextBillsProps {
    today: string;
    endDate: string;
    language: string;
    currencySymbol: string;
    currencyCode: string;
    bills: PlanBill[];
    billsAnswer: BillsAnswer | null;
    outcome: PlanOutcome;
    onChange: (bills: PlanBill[], answer: BillsAnswer | null) => void;
    onNothingDue: () => void;
    onLater: () => void;
    onPickDue: (billId: string) => void;
    /** Statement route (anonymous scan before an account); omitted when unavailable. */
    onFindFromStatement?: () => void;
    statementMessage?: string | null;
    statementAddedLine?: string | null;
    onBack: () => void;
    onNext: () => void;
}

export function VNextBillsScreen({
    today, endDate, language, currencySymbol, currencyCode, bills, billsAnswer, outcome,
    onChange, onNothingDue, onLater, onPickDue, onFindFromStatement, statementMessage, statementAddedLine, onBack, onNext,
}: VNextBillsProps) {
    const money = (n: number) => formatMoney(n, currencySymbol, language);
    const endShort = formatDayMonth(endDate, language);
    const [open, setOpen] = React.useState<string | null>(null);
    const [texts, setTexts] = React.useState<Record<string, string>>({});
    const [invalid, setInvalid] = React.useState<Record<string, boolean>>({});
    const [feedback, setFeedback] = React.useState<string | null>(null);
    const [attempted, setAttempted] = React.useState(false);
    const [justAdded, setJustAdded] = React.useState<string | null>(null);
    const headingRef = React.useRef<React.ElementRef<typeof Text>>(null);
    useFocusOnMount(headingRef);
    // Two tiles a row break words mid-way at the largest text sizes; one a row there.
    const oneTileARow = useWindowDimensions().fontScale > 1.5;

    const lines = billLines(bills, today, endDate, currencyCode);
    const anyInvalid = bills.some((b) => invalid[b.id]);
    const answered = billsAnswer === 'none' || bills.length > 0;
    const ready = answered && !anyInvalid;

    const update = (id: string, change: Partial<PlanBill>) => {
        onChange(bills.map((b) => (b.id === id ? { ...b, ...change } : b)), 'listed');
    };
    const addKind = (kind: BillKind) => {
        const existing = kind === 'other' ? undefined : bills.find((b) => b.kind === kind);
        if (existing) { setOpen(existing.id); return; }
        const bill = emptyBill(kind);
        onChange([...bills, bill], 'listed');
        setOpen(bill.id);
        setJustAdded(bill.id);
        setFeedback(null);
    };
    const remove = (id: string) => {
        const next = bills.filter((b) => b.id !== id);
        onChange(next, next.length ? 'listed' : null);
        setOpen(null);
        setFeedback(null);
    };
    const setAmountText = (bill: PlanBill, raw: string) => {
        setTexts((prev) => ({ ...prev, [bill.id]: raw }));
        if (raw.trim() === '') {
            setInvalid((prev) => ({ ...prev, [bill.id]: false }));
            update(bill.id, { amount: null, amountBasis: null });
            return;
        }
        const n = parseMoneyInput(raw, currencyCode);
        const ok = Number.isFinite(n) && n > 0 && n <= BILL_MAX_AMOUNT;
        setInvalid((prev) => ({ ...prev, [bill.id]: !ok }));
        if (!ok) return; // Keep the last good amount; the error says what to fix.
        update(bill.id, { amount: n, amountBasis: 'entered' });
        setFeedback(t(INCLUDE_LINE[bill.kind]));
    };

    const shapeTicks = outcome.payments
        .filter((row) => !lines.some((line) => line.assumedDate && line.bill.id === billIdOfRow(row)))
        .map((row) => (outcome.days > 0 ? Math.max(0, daysBetweenIso(today, row.due)) / outcome.days : 0));

    return (
        <VFrame
            header={<StageHeader stage="money" step={3} onBack={onBack} />}
            footer={(
                <>
                    {attempted && !ready ? (
                        <Text style={[vnextStyles.error, p.center]} translate={false}>
                            {anyInvalid ? t('Check the amounts you entered.') : tf('Add a bill, or choose Nothing due before {date}.', { '{date}': endShort })}
                        </Text>
                    ) : null}
                    <PlanButton title="See my plan" off={!ready} onPress={() => { if (ready) onNext(); else setAttempted(true); }} labelMaxFontSizeMultiplier={2} />
                </>
            )}
        >
            <View style={p.stack10}>
                <Text ref={headingRef} accessibilityRole="header" style={vnextStyles.title} translate={false} maxFontSizeMultiplier={1.8}>
                    {tf('What needs paying before {date}?', { '{date}': endShort })}
                </Text>
                <Text style={vnextStyles.lead}>Only what’s still to pay. Anything already gone out is in your balance.</Text>
            </View>

            <View style={s.tiles}>
                {BILL_KINDS.map((kind) => {
                    const Icon = KIND_ICON[kind];
                    const has = kind !== 'other' && bills.some((b) => b.kind === kind);
                    return (
                        <Pressable
                            key={kind}
                            style={[s.tile, oneTileARow && s.tileFull, has && s.tileOn]}
                            onPress={() => addKind(kind)}
                            accessibilityRole="button"
                            accessibilityState={{ selected: has }}
                            accessibilityLabel={t(BILL_KIND_LABEL[kind])}
                            testID={`vnext-kind-${kind}`}
                        >
                            <Icon size={20} color={has ? accent.light : textToken.secondary} />
                            <Text style={[p.labelPrimary, p.rowFill, s.tileText]} maxFontSizeMultiplier={2}>{BILL_KIND_LABEL[kind]}</Text>
                            {has ? <Check size={16} color={accent.light} /> : null}
                        </Pressable>
                    );
                })}
            </View>

            {bills.length > 0 ? (
                <View style={[p.card, s.list]}>
                    {/* Each Disclosure draws a divider above itself; the card's edge hides the first. */}
                    <View style={s.listInner}>
                        {lines.map((line) => (
                            <BillEditor
                                key={line.bill.id}
                                line={line}
                                today={today}
                                endDate={endDate}
                                endShort={endShort}
                                language={language}
                                currencySymbol={currencySymbol}
                                currencyCode={currencyCode}
                                money={money}
                                expanded={open === line.bill.id}
                                autoFocus={justAdded === line.bill.id}
                                text={texts[line.bill.id] ?? (line.bill.amount === null ? '' : String(line.bill.amount))}
                                invalid={!!invalid[line.bill.id]}
                                onToggle={() => { setOpen(open === line.bill.id ? null : line.bill.id); setJustAdded(null); }}
                                onAmountText={(raw) => setAmountText(line.bill, raw)}
                                onUseTypical={(amount) => {
                                    setTexts((prev) => ({ ...prev, [line.bill.id]: String(amount) }));
                                    setInvalid((prev) => ({ ...prev, [line.bill.id]: false }));
                                    update(line.bill.id, { amount, amountBasis: 'estimate' });
                                    setFeedback(t(INCLUDE_LINE[line.bill.kind]));
                                }}
                                onName={(name) => update(line.bill.id, { name })}
                                onPickDue={() => onPickDue(line.bill.id)}
                                onClearDue={() => update(line.bill.id, { due: null, dueBasis: null })}
                                onRepeat={(on) => update(line.bill.id, { repeat: on ? 'monthly' : 'once' })}
                                onRemove={() => remove(line.bill.id)}
                            />
                        ))}
                    </View>
                </View>
            ) : null}

            {feedback ? <Text style={s.feedback} translate={false} accessibilityLiveRegion="polite">{feedback}</Text> : null}

            {bills.length > 0 ? (
                <Pressable onPress={() => addKind('other')} style={s.quiet} accessibilityRole="button" accessibilityLabel="Add another payment">
                    <Text style={p.labelAccent}>Add another payment</Text>
                </Pressable>
            ) : (
                <View style={p.stack8}>
                    <Pressable
                        style={[s.choice, billsAnswer === 'none' && s.choiceOn]}
                        onPress={onNothingDue}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: billsAnswer === 'none' }}
                        accessibilityLabel={tf('Nothing due before {date}', { '{date}': endShort })}
                        testID="vnext-nothing-due"
                    >
                        <View style={[p.checkbox, billsAnswer === 'none' && p.checkboxOn]}>
                            {billsAnswer === 'none' ? <Check size={16} color={accent.onAccent} /> : null}
                        </View>
                        <Text style={[p.labelPrimary, p.rowFill]} translate={false}>{tf('Nothing due before {date}', { '{date}': endShort })}</Text>
                    </Pressable>
                    <Pressable onPress={onLater} style={s.quiet} accessibilityRole="button" accessibilityLabel="I'll add bills later" testID="vnext-bills-later">
                        <Text style={p.labelAccent}>I&apos;ll add bills later</Text>
                    </Pressable>
                </View>
            )}

            {outcome.balance !== null ? (
                <PlanShape
                    variant="plan"
                    balance={outcome.balance}
                    reserve={outcome.reserve}
                    // Unanswered or not-yet-priced is not zero: no Bills row until an
                    // amount counts, or Nothing due makes zero true.
                    bills={outcome.billsCounted > 0 || billsAnswer === 'none' ? outcome.billsCounted : null}
                    currencySymbol={currencySymbol}
                    language={language}
                    timeline={{ startLabel: t('Today'), endLabel: endShort, hasEnd: true, ticks: shapeTicks, amber: outcome.kind === 'shortfall' }}
                    testID="vnext-bills-shape"
                />
            ) : null}

            {onFindFromStatement ? (
                <Pressable onPress={onFindFromStatement} style={s.statement} accessibilityRole="button" accessibilityLabel="Find bills from a statement">
                    <Text style={p.labelAccent}>Find bills from a statement</Text>
                    <Text style={p.label}>Reads a statement and lists regular payments for you to check. It doesn’t log your spending.</Text>
                    {statementAddedLine ? <Text style={p.labelPrimary} translate={false}>{statementAddedLine}</Text> : null}
                    {statementMessage ? <Text style={s.amber} translate={false}>{statementMessage}</Text> : null}
                </Pressable>
            ) : null}
        </VFrame>
    );
}

/* ----------------------------------------------------------- one bill */

function BillEditor({
    line, today, endDate, endShort, language, currencySymbol, currencyCode, money, expanded, autoFocus, text, invalid,
    onToggle, onAmountText, onUseTypical, onName, onPickDue, onClearDue, onRepeat, onRemove,
}: {
    line: BillLine;
    today: string;
    endDate: string;
    endShort: string;
    language: string;
    currencySymbol: string;
    currencyCode: string;
    money: (n: number) => string;
    expanded: boolean;
    autoFocus: boolean;
    text: string;
    invalid: boolean;
    onToggle: () => void;
    onAmountText: (raw: string) => void;
    onUseTypical: (amount: number) => void;
    onName: (name: string) => void;
    onPickDue: () => void;
    onClearDue: () => void;
    onRepeat: (on: boolean) => void;
    onRemove: () => void;
}) {
    const { bill } = line;
    const name = bill.name.trim() || t(BILL_KIND_LABEL[bill.kind]);
    const typical = typicalBillAmount(bill.kind, currencyCode);
    const canRepeat = bill.due ? addMonthsClamped(bill.due, 1) <= endDate : habitPaymentCount(today, endDate) > 1;
    const origin = bill.amount === null ? null
        : bill.amountBasis === 'estimate' ? t('Estimate')
            : bill.amountBasis === 'statement' ? t('From your statement') : t('Entered by you');
    const summary = bill.amount === null
        ? t('No amount yet')
        : [
            line.count > 1 ? tf('{count} × {amount}', { '{count}': String(line.count), '{amount}': money(bill.amount) }) : money(bill.amount),
            line.afterEnd ? t('after your date, not counted')
                : bill.due ? tf('due {date}', { '{date}': formatDayMonth(bill.due, language) }) : t('date not set'),
            origin,
        ].filter(Boolean).join(' · ');

    return (
        <View style={s.billRow} testID={`vnext-bill-${bill.id}`}>
            <Disclosure title={name} summary={summary} expanded={expanded} onExpandedChange={onToggle}>
                <View style={p.stack12}>
                    {bill.kind === 'other' ? (
                        <View style={p.field}>
                            <TextInput
                                style={[p.fieldInput, p.fieldText]}
                                value={bill.name}
                                onChangeText={onName}
                                placeholder={t('What is it? (optional)')}
                                placeholderTextColor={textToken.weekday}
                                accessibilityLabel="Payment name"
                                maxLength={120}
                                doneAccessory={false}
                            />
                        </View>
                    ) : null}

                    <View style={p.stack8}>
                        <Text style={p.label}>Amount</Text>
                        <View style={[p.field, invalid && p.fieldError]}>
                            <Text style={s.symbol} translate={false} maxFontSizeMultiplier={1.6}>{currencySymbol}</Text>
                            <TextInput
                                // Digits in the money font; the "Not sure yet" placeholder in the text font.
                                style={[p.fieldInput, text === '' ? p.fieldText : s.amountInput]}
                                value={text}
                                onChangeText={onAmountText}
                                keyboardType="decimal-pad"
                                returnKeyType="default"
                                placeholder={t('Not sure yet')}
                                placeholderTextColor={textToken.weekday}
                                maxFontSizeMultiplier={1.6}
                                accessibilityLabel={tf('{name} amount', { '{name}': name })}
                                autoFocus={autoFocus}
                                maxLength={16}
                                doneAccessory={false}
                                testID={`vnext-bill-amount-${bill.id}`}
                            />
                        </View>
                        {invalid ? <Text style={vnextStyles.error}>Enter the amount as a number, like 120</Text> : null}
                        {bill.amount === null && !invalid ? (
                            <Text style={p.label}>No amount yet: your plan will say it’s before this bill.</Text>
                        ) : null}
                        {bill.amountBasis === 'estimate' ? (
                            <Text style={s.amber}>Estimate: a typical UK student cost. Type the real amount if you know it.</Text>
                        ) : typical !== null ? (
                            <Pressable onPress={() => onUseTypical(typical)} style={s.inlineLink} accessibilityRole="button"
                                accessibilityLabel={tf('Not sure? Use a typical {amount} (estimate)', { '{amount}': money(typical) })}>
                                <Text style={p.labelAccent} translate={false}>{tf('Not sure? Use a typical {amount} (estimate)', { '{amount}': money(typical) })}</Text>
                            </Pressable>
                        ) : null}
                    </View>

                    <Pressable onPress={onPickDue} style={s.dueRow} accessibilityRole="button"
                        accessibilityLabel={bill.due ? tf('Due date: {date}. Change', { '{date}': formatDayMonth(bill.due, language) }) : t('Choose a due date')}>
                        <View style={p.rowFill}>
                            <Text style={p.label}>Due date</Text>
                            <Text style={p.labelPrimary} translate={false}>{bill.due ? formatDayMonth(bill.due, language) : t('Not set')}</Text>
                        </View>
                        <Text style={p.labelAccent}>{bill.due ? 'Change' : 'Choose'}</Text>
                    </Pressable>
                    {bill.due === null && bill.amount !== null ? (
                        <Text style={p.label} translate={false}>
                            {tf(line.count === 1 ? 'Date not set: counted once before {date}, to be safe.' : 'Date not set: counted {count} times before {date}, to be safe.',
                                { '{count}': String(line.count), '{date}': endShort })}
                        </Text>
                    ) : null}
                    {line.afterEnd ? (
                        <Text style={s.amber} translate={false}>{tf('Due after {date}, so it isn’t counted in this plan.', { '{date}': endShort })}</Text>
                    ) : null}
                    {bill.due ? (
                        <Pressable onPress={onClearDue} style={s.inlineLink} accessibilityRole="button" accessibilityLabel="I'm not sure of the date">
                            <Text style={p.label}>I&apos;m not sure of the date</Text>
                        </Pressable>
                    ) : null}

                    {canRepeat ? (
                        <View style={s.switchRow}>
                            <View style={p.rowFill}>
                                <Text style={p.labelPrimary}>Repeats every month</Text>
                                {bill.repeat === 'monthly' && line.count > 1 && line.total !== null ? (
                                    <Text style={p.label} translate={false}>{tf('{count} payments before {date} · {total}', {
                                        '{count}': String(line.count), '{date}': endShort, '{total}': money(line.total),
                                    })}</Text>
                                ) : null}
                            </View>
                            <Switch value={bill.repeat === 'monthly'} onValueChange={onRepeat} accessibilityLabel="Repeats every month"
                                trackColor={{ true: accent.base, false: surface.track }} />
                        </View>
                    ) : null}

                    <Pressable onPress={onRemove} style={s.inlineLink} accessibilityRole="button" accessibilityLabel={tf('Remove {name}', { '{name}': name })}>
                        <Text style={p.label}>Remove this bill</Text>
                    </Pressable>
                </View>
            </Disclosure>
        </View>
    );
}

const s = StyleSheet.create({
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    tile: {
        flexGrow: 1, flexBasis: '45%', minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10,
        paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderColor: border.hairline, backgroundColor: surface.card,
    },
    tileFull: { flexBasis: '100%' },
    // No fixed lineHeight: it would scale past the capped font and leave a tall, top-heavy tile.
    tileText: { lineHeight: undefined },
    tileOn: { borderColor: 'rgba(16,185,129,0.45)', backgroundColor: accent.wash },
    list: { paddingHorizontal: 14, overflow: 'hidden' },
    listInner: { marginTop: -1 },
    billRow: {},
    symbol: { fontFamily: moneyFont, fontSize: 16, color: textToken.secondary },
    amountInput: { alignSelf: 'stretch', fontFamily: moneyFont, fontSize: 18 },
    dueRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: surface.subtle },
    switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
    inlineLink: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
    quiet: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
    choice: {
        minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14,
        borderRadius: 16, borderWidth: 1, borderColor: border.hairline, backgroundColor: surface.card,
    },
    choiceOn: { borderColor: 'rgba(16,185,129,0.45)', backgroundColor: accent.wash },
    feedback: { fontSize: 15, lineHeight: 22, color: accent.light },
    amber: { fontSize: 14, lineHeight: 20, color: AMBER_TEXT },
    statement: { gap: 4, paddingVertical: 8, minHeight: 44 },
});

export default VNextBillsScreen;
