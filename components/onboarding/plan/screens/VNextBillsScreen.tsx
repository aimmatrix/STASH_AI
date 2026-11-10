// components/onboarding/plan/screens/VNextBillsScreen.tsx
//
// vNext S3 — "What needs paying before {date}?"
//
// Four kinds (Rent, Bills, Subscriptions, Other payment) choose CONTEXT; they
// are not four primary buttons. Choosing one adds a bill and opens its editor.
// Subscriptions and other payments can be added more than once, each with its
// own name ("Netflix", "Spotify"); rent and bills are one row each.
// One list, one row shape: [icon tile] [name + a quiet line] [amount or "Add"].
// What we know about each bill is shown, never smoothed over:
//  · no amount yet → "No amount yet" (not a zero-cost bill), and the plan says
//    it is before that bill;
//  · a typical amount → "Estimate", only in GBP, only when asked for;
//  · no due date → "Date not set" in amber, counted to be safe;
//  · a date after the plan's end → kept, not counted, and says so.
// "See my plan" is always live. With nothing entered it shows the plan BEFORE
// bills (billsAnswer 'later'); "Nothing due before {date}" is a different,
// explicit answer, offered as the last choice in the same list.

import { CalendarCheck, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, FileText, Home, Receipt, Repeat, Zap } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import { accent, border, moneyFont, surface, text as textToken } from '../../../../constants/designTokens';
import {
    BILL_KINDS,
    BILL_KIND_LABEL,
    BILL_MAX_AMOUNT,
    addMonthsClamped,
    billLines,
    emptyBill,
    typicalBillAmount,
    type BillKind,
    type BillLine,
    type BillsAnswer,
    type PlanBill,
    type PlanOutcome,
} from '../../../../lib/plan/planBills';
import { formatDayMonth } from '../../../../lib/plan/planMath';
import { habitPaymentCount } from '../../../../lib/plan/swipeV3';
import { parseMoneyInput } from '../../../../lib/parseMoneyInput';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { TextInput } from '../../../TextInput';
import { AMBER_LINE, AMBER_TEXT, DANGER_TEXT } from '../ui/Alert';
import { formatPlanDateShort } from '../ui/planDate';
import { PlanButton } from '../ui/PlanFooter';
import { StageHeader, useFocusOnMount } from '../ui/StageHeader';
import { formatMoney, t, tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';
import { useIsRtl } from '../ui/useIsRtl';
import { Lead, VFrame, vnextStyles } from './VNextScreens';

const KIND_ICON: Record<BillKind, typeof Home> = { rent: Home, bills: Zap, subscriptions: Repeat, other: Receipt };
/** Kinds a person can have several of, each named; the others are one row each. */
const MULTI_KINDS: ReadonlySet<BillKind> = new Set<BillKind>(['subscriptions', 'other']);
/** The Add row's label once a kind already has one. */
const ANOTHER_LABEL: Readonly<Record<BillKind, string>> = {
    rent: 'Rent', bills: 'Bills', subscriptions: 'Add another subscription', other: 'Add another payment',
};
/** Past this text scale a row's amount drops under its name instead of squeezing beside it. */
const STACK_ROWS_ABOVE = 1.3;
/** Largest text scale for a row's name and its "Add": a single long word still fits one line. */
export const ROW_NAME_MAX_SCALE = 1.5;

/** A row's layout: tile, words, amount; stacked at large text; mirrored for right-to-left languages. */
function rowStyleFor(stacked: boolean, isRtl: boolean) {
    return [s.row, stacked && s.rowStacked, isRtl && s.rowRtl];
}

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
    /** "See my plan" with nothing entered: the plan before bills. */
    onLater: () => void;
    onPickDue: (billId: string) => void;
    /** Statement route (anonymous scan before an account); omitted when unavailable. */
    onFindFromStatement?: () => void;
    statementMessage?: string | null;
    statementAddedLine?: string | null;
    onBack: () => void;
    onNext: () => void;
    /** botOnboarding: Stash Bot and its line for this step, above the question. */
    host?: React.ReactNode;
    /**
     * botOnboarding: the statement upload leads the screen, as a card titled with the bot's
     * name ("Let Bix find them from a bank statement"), while nothing is listed yet. It
     * replaces the separate "Got a bank statement?" step. Already translated.
     */
    statementCardTitle?: string | null;
}

/** The statement step's three promises (VNextStatementScreen), true for the pre-account scan. */
const STATEMENT_POINTS = ['PDF or CSV from your banking app', 'Your first one is free', 'No bank login needed'] as const;

export function VNextBillsScreen({
    today, endDate, language, currencySymbol, currencyCode, bills, billsAnswer, outcome,
    onChange, onNothingDue, onLater, onPickDue, onFindFromStatement, statementMessage, statementAddedLine, onBack, onNext,
    host, statementCardTitle,
}: VNextBillsProps) {
    const money = (n: number) => formatMoney(n, currencySymbol, language);
    const endShort = formatDayMonth(endDate, language);
    const [open, setOpen] = React.useState<string | null>(null);
    const [texts, setTexts] = React.useState<Record<string, string>>({});
    const [invalid, setInvalid] = React.useState<Record<string, boolean>>({});
    const [attempted, setAttempted] = React.useState(false);
    const [justAdded, setJustAdded] = React.useState<string | null>(null);
    const headingRef = React.useRef<React.ElementRef<typeof Text>>(null);
    useFocusOnMount(headingRef);
    const stacked = useWindowDimensions().fontScale > STACK_ROWS_ABOVE;
    const isRtl = useIsRtl();
    const Forward = isRtl ? ChevronLeft : ChevronRight;

    const lines = billLines(bills, today, endDate, currencyCode);
    const anyInvalid = bills.some((b) => invalid[b.id]);
    const nothingDue = billsAnswer === 'none';

    // Edits build on the latest list, not the one this render saw: two quick edits (an amount,
    // then the name) can land before the screen re-renders, and the second would undo the first.
    const latest = React.useRef(bills);
    latest.current = bills;
    const commit = (next: PlanBill[], answer: BillsAnswer | null) => {
        latest.current = next;
        onChange(next, answer);
    };
    const update = (id: string, change: Partial<PlanBill>) => {
        commit(latest.current.map((b) => (b.id === id ? { ...b, ...change } : b)), 'listed');
    };
    const addKind = (kind: BillKind) => {
        const existing = MULTI_KINDS.has(kind) ? undefined : bills.find((b) => b.kind === kind);
        if (existing) { setOpen(existing.id); return; }
        const bill = emptyBill(kind);
        commit([...latest.current, bill], 'listed');
        setOpen(bill.id);
        setJustAdded(bill.id);
    };
    const remove = (id: string) => {
        const next = latest.current.filter((b) => b.id !== id);
        commit(next, next.length ? 'listed' : null);
        setOpen(null);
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
    };

    // Always live. Only an amount that cannot be read stops it, and says so.
    const submit = () => {
        if (anyInvalid) { setAttempted(true); return; }
        if (bills.length === 0 && !nothingDue) { onLater(); return; }
        onNext();
    };

    const nothingLabel = tf('Nothing due before {date}', { '{date}': endShort });
    // The upload card leads only while there is nothing to check yet; after that the
    // ordinary "Find bills from a statement" row (in the list) does the job.
    const statementFirst = !!statementCardTitle && !!onFindFromStatement && bills.length === 0 && !nothingDue && !statementAddedLine;

    return (
        <VFrame
            header={<StageHeader stage="money" step={3} onBack={onBack} />}
            footer={(
                <>
                    {attempted && anyInvalid ? (
                        <Text style={[vnextStyles.error, p.center]}>Check the amounts you entered.</Text>
                    ) : null}
                    <PlanButton title="See my plan" off={anyInvalid} onPress={submit} labelMaxFontSizeMultiplier={2} />
                </>
            )}
        >
            {host}
            <View style={p.stack10}>
                <Text ref={headingRef} accessibilityRole="header" style={vnextStyles.title} translate={false} maxFontSizeMultiplier={1.8}>
                    {tf('What needs paying before {date}?', { '{date}': endShort })}
                </Text>
                <Lead>Only what’s still to pay. Anything already gone out is in your balance.</Lead>
            </View>

            {statementFirst ? (
                <View style={s.statementCard} testID="vnext-statement-card">
                    <View style={s.statementHead}>
                        <View style={s.statementTile}>
                            <FileText size={22} color={accent.light} />
                        </View>
                        <Text style={[s.statementTitle, p.rowFill]} translate={false} maxFontSizeMultiplier={1.8}>{statementCardTitle}</Text>
                    </View>
                    <View style={s.statementPoints}>
                        {STATEMENT_POINTS.map((point) => (
                            <View key={point} style={s.statementPoint}>
                                <Check size={16} color={accent.light} strokeWidth={2.6} />
                                <Text style={[s.subtitle, p.rowFill]} maxFontSizeMultiplier={1.8}>{point}</Text>
                            </View>
                        ))}
                    </View>
                    {statementMessage ? <Text style={s.subtitleAmber} translate={false}>{statementMessage}</Text> : null}
                    <PlanButton title="Upload a statement" onPress={onFindFromStatement} variant="secondary" labelMaxFontSizeMultiplier={2} />
                </View>
            ) : null}

            <View style={p.stack12}>
                {/* One list: each kind is either its bill (tap to edit) or an "Add" row. */}
                <View style={[p.flowCard, s.list]}>
                    <View style={s.listInner}>
                        {BILL_KINDS.map((kind) => {
                            const ofKind = lines.filter((line) => line.bill.kind === kind);
                            const canAdd = MULTI_KINDS.has(kind) || ofKind.length === 0;
                            return (
                                <React.Fragment key={kind}>
                                    {ofKind.map((line) => (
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
                                            stacked={stacked}
                                            isRtl={isRtl}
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
                                            }}
                                            onName={(name) => update(line.bill.id, { name })}
                                            onPickDue={() => onPickDue(line.bill.id)}
                                            onClearDue={() => update(line.bill.id, { due: null, dueBasis: null })}
                                            onRepeat={(on) => update(line.bill.id, { repeat: on ? 'monthly' : 'once' })}
                                            onRemove={() => remove(line.bill.id)}
                                        />
                                    ))}
                                    {canAdd ? (
                                        <AddRow
                                            kind={kind}
                                            label={ofKind.length > 0 ? ANOTHER_LABEL[kind] : BILL_KIND_LABEL[kind]}
                                            stacked={stacked}
                                            isRtl={isRtl}
                                            onPress={() => addKind(kind)}
                                        />
                                    ) : null}
                                </React.Fragment>
                            );
                        })}

                        {/* The other honest answer, in the same list: "nothing is due". */}
                        {bills.length === 0 ? (
                            <Pressable
                                style={rowStyleFor(stacked, isRtl)}
                                onPress={onNothingDue}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: nothingDue }}
                                accessibilityLabel={nothingLabel}
                                testID="vnext-nothing-due"
                            >
                                <View style={s.tile}>
                                    <CalendarCheck size={18} color={nothingDue ? accent.light : textToken.secondary} />
                                </View>
                                <Text style={[s.name, p.rowFill]} translate={false} maxFontSizeMultiplier={2}>{nothingLabel}</Text>
                                {/* A checkbox that looks like one: an empty ring until chosen, then filled with a check. */}
                                <View style={[s.check, nothingDue && s.checkOn]} testID="vnext-nothing-due-check">
                                    {nothingDue ? <Check size={14} color={accent.onAccent} strokeWidth={3} /> : null}
                                </View>
                            </Pressable>
                        ) : null}

                        {/* A fifth row, not a loose link: it looks like the rest because it is one. */}
                        {onFindFromStatement && !statementFirst ? (
                            <Pressable
                                style={rowStyleFor(stacked, isRtl)}
                                onPress={onFindFromStatement}
                                accessibilityRole="button"
                                accessibilityLabel="Find bills from a statement"
                            >
                                <View style={s.tile}>
                                    <FileText size={18} color={textToken.secondary} />
                                </View>
                                <View style={[s.copy, p.rowFill]}>
                                    <Text style={s.nameQuiet} maxFontSizeMultiplier={2}>Find bills from a statement</Text>
                                    <Text style={s.subtitle} maxFontSizeMultiplier={1.6}>We list regular payments for you to check.</Text>
                                    {statementAddedLine ? <Text style={s.subtitleStrong} translate={false}>{statementAddedLine}</Text> : null}
                                    {statementMessage ? <Text style={s.subtitleAmber} translate={false}>{statementMessage}</Text> : null}
                                </View>
                                <Forward size={16} color={textToken.muted} />
                            </Pressable>
                        ) : null}
                    </View>
                </View>

                {outcome.billsCounted > 0 ? (
                    <View style={s.setAside} accessibilityLiveRegion="polite">
                        <View style={s.setAsideSwatch} />
                        <Text style={[s.setAsideLabel, p.rowFill]} maxFontSizeMultiplier={1.6}>Set aside for bills</Text>
                        <Text style={s.setAsideAmount} translate={false} maxFontSizeMultiplier={1.6} testID="vnext-bills-set-aside">{money(outcome.billsCounted)}</Text>
                    </View>
                ) : null}
            </View>
        </VFrame>
    );
}

/* --------------------------------------------------------- an Add row */

/** A kind with no bill yet: one tappable row that adds it and opens its editor. */
function AddRow({ kind, label, stacked, isRtl, onPress }: { kind: BillKind; label: string; stacked: boolean; isRtl: boolean; onPress: () => void }) {
    const Icon = KIND_ICON[kind];
    return (
        <Pressable
            style={rowStyleFor(stacked, isRtl)}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={`${t(label)}, ${t('Add')}`}
            testID={`vnext-kind-${kind}`}
        >
            <View style={s.tile}>
                <Icon size={18} color={textToken.secondary} />
            </View>
            {/* 1.5x, not 2x: one long word ("Subscriptions", "Suscripciones") must fit beside
                "Add" on a phone, or iOS breaks it mid-word. */}
            <Text style={[s.name, p.rowFill]} maxFontSizeMultiplier={ROW_NAME_MAX_SCALE}>{label}</Text>
            <Text style={s.add} maxFontSizeMultiplier={ROW_NAME_MAX_SCALE}>Add</Text>
        </Pressable>
    );
}

/* ----------------------------------------------------------- one bill */

function BillEditor({
    line, today, endDate, endShort, language, currencySymbol, currencyCode, money, stacked, isRtl, expanded, autoFocus, text, invalid,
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
    stacked: boolean;
    isRtl: boolean;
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
    const Icon = KIND_ICON[bill.kind];
    const Chevron = expanded ? ChevronUp : ChevronDown;
    const typical = typicalBillAmount(bill.kind, currencyCode);
    const canRepeat = bill.due ? addMonthsClamped(bill.due, 1) <= endDate : habitPaymentCount(today, endDate) > 1;

    // The quiet line under the name: what is known, in order, with anything unsure in amber.
    const parts: { text: string; amber?: boolean }[] = [];
    if (bill.amount === null) {
        parts.push({ text: t('No amount yet') });
    } else {
        if (bill.due) parts.push({ text: tf('Due {date}', { '{date}': formatPlanDateShort(bill.due, language, false) }) });
        else parts.push({ text: t('Date not set'), amber: true });
        if (line.afterEnd) parts.push({ text: t('after your date, not counted'), amber: true });
        if (line.count > 1) parts.push({ text: tf('{count} × {amount}', { '{count}': String(line.count), '{amount}': money(bill.amount) }) });
        if (bill.amountBasis === 'estimate') parts.push({ text: t('Estimate'), amber: true });
    }
    const spoken = [name, ...parts.map((part) => part.text), bill.amount === null ? null : money(bill.amount)].filter(Boolean).join(', ');

    return (
        <View testID={`vnext-bill-${bill.id}`}>
            <Pressable
                style={rowStyleFor(stacked, isRtl)}
                onPress={onToggle}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                accessibilityLabel={spoken}
            >
                <View style={s.tile}>
                    <Icon size={18} color={textToken.secondary} />
                </View>
                <View style={[s.copy, p.rowFill]}>
                    <Text style={s.name} translate={false} maxFontSizeMultiplier={ROW_NAME_MAX_SCALE}>{name}</Text>
                    <Text style={s.subtitle} translate={false} maxFontSizeMultiplier={1.6}>
                        {parts.map((part, i) => (
                            <Text key={part.text} translate={false} style={part.amber ? s.subtitleAmber : undefined}>{i > 0 ? ' · ' : ''}{part.text}</Text>
                        ))}
                    </Text>
                </View>
                <View style={[s.right, stacked && (isRtl ? s.rightStackedRtl : s.rightStacked)]}>
                    {bill.amount !== null ? <Text style={s.amount} translate={false} maxFontSizeMultiplier={1.6}>{money(bill.amount)}</Text> : null}
                    <Chevron size={16} color={textToken.muted} />
                </View>
            </Pressable>

            {expanded ? (
                <View style={[p.stack12, s.editor]}>
                    {MULTI_KINDS.has(bill.kind) ? (
                        <View style={p.field}>
                            <TextInput
                                style={[p.fieldInput, p.fieldText]}
                                value={bill.name}
                                onChangeText={onName}
                                placeholder={t(bill.kind === 'subscriptions' ? 'Which one? Like Netflix (optional)' : 'What is it? (optional)')}
                                placeholderTextColor={textToken.muted}
                                accessibilityLabel={t(bill.kind === 'subscriptions' ? 'Subscription name' : 'Payment name')}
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
                                placeholderTextColor={textToken.muted}
                                selectionColor={accent.base}
                                cursorColor={accent.base}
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
                        {bill.amountBasis === 'statement' ? <Text style={p.label}>From your statement</Text> : null}
                        {bill.amountBasis === 'estimate' ? (
                            <Text style={s.amber}>Estimate: a typical UK cost. Type the real amount if you know it.</Text>
                        ) : typical !== null && text.trim() === '' ? (
                            // Only while the field is empty: once a number is typed, "use a typical" is just noise.
                            <Pressable onPress={() => onUseTypical(typical)} style={s.inlineLink} accessibilityRole="button"
                                accessibilityLabel={tf('Not sure? Use a typical {amount} (estimate)', { '{amount}': money(typical) })}>
                                <Text style={p.quietLink} translate={false}>{tf('Not sure? Use a typical {amount} (estimate)', { '{amount}': money(typical) })}</Text>
                            </Pressable>
                        ) : null}
                    </View>

                    <Pressable onPress={onPickDue} style={s.dueRow} accessibilityRole="button"
                        accessibilityLabel={bill.due ? tf('Due date: {date}. Change', { '{date}': formatDayMonth(bill.due, language) }) : t('Choose a due date')}>
                        <View style={p.rowFill}>
                            <Text style={p.label}>Due date</Text>
                            <Text style={p.labelPrimary} translate={false}>{bill.due ? formatDayMonth(bill.due, language) : t('Not set')}</Text>
                        </View>
                        <Text style={p.quietLink}>{bill.due ? 'Change' : 'Choose'}</Text>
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
                        // Tappable, so it looks tappable: the flow's quiet link (green), not grey caption text.
                        <Pressable onPress={onClearDue} style={s.inlineLink} accessibilityRole="button" accessibilityLabel="I'm not sure of the date" testID="vnext-clear-due">
                            <Text style={p.quietLink}>I&apos;m not sure of the date</Text>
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

                    {/* Destructive, so the danger colour; same size and weight as the other quiet links. */}
                    <Pressable onPress={onRemove} style={s.inlineLink} accessibilityRole="button" accessibilityLabel={tf('Remove {name}', { '{name}': name })} testID="vnext-remove-bill">
                        <Text style={s.removeLink}>Remove this bill</Text>
                    </Pressable>
                </View>
            ) : null}
        </View>
    );
}

const s = StyleSheet.create({
    statementCard: { borderRadius: 22, borderWidth: 1, borderColor: border.accent, backgroundColor: surface.panel, padding: 16, gap: 12 },
    statementHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    statementTile: { width: 44, height: 44, borderRadius: 12, backgroundColor: accent.wash, alignItems: 'center', justifyContent: 'center' },
    statementTitle: { fontSize: 17, lineHeight: 23, fontWeight: '700', color: textToken.primary },
    statementPoints: { gap: 6 },
    statementPoint: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    list: { overflow: 'hidden' },
    // Every row carries a top divider; pulling the list up by 1 hides the first one.
    listInner: { marginTop: -1 },
    // One row shape for all of it: tile, words, then the amount (or "Add").
    row: {
        minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12,
        paddingVertical: 14, paddingHorizontal: 16,
        borderTopWidth: 1, borderTopColor: border.divider,
    },
    rowStacked: { flexWrap: 'wrap', paddingVertical: 10 },
    rowRtl: { flexDirection: 'row-reverse' },
    tile: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: surface.subtle },
    copy: { gap: 2 },
    // No fixed lineHeight on the name: it would scale past the capped font and leave a tall, top-heavy row.
    name: { fontSize: 16, fontWeight: '500', color: textToken.primary },
    nameQuiet: { fontSize: 15, lineHeight: 22, fontWeight: '500', color: textToken.primary },
    subtitle: { fontSize: 13, lineHeight: 18, color: textToken.secondary },
    subtitleAmber: { fontSize: 13, lineHeight: 18, color: AMBER_TEXT },
    subtitleStrong: { fontSize: 13, lineHeight: 18, color: textToken.primary },
    add: { fontSize: 15, lineHeight: 22, fontWeight: '600', color: accent.light },
    right: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    // The "nothing due" checkbox: 22pt, an empty ring off, filled green with a dark check on. The empty ring is
    // text.weekday (3.4:1 on the card), not the hairline (about 1.2:1): an unticked box has to be seen to be ticked.
    check: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: textToken.weekday, alignItems: 'center', justifyContent: 'center' },
    checkOn: { backgroundColor: accent.base, borderColor: accent.base },
    rightStacked: { marginLeft: 48 },
    rightStackedRtl: { marginRight: 48 },
    amount: { fontFamily: moneyFont, fontSize: 17, lineHeight: 22, color: textToken.bright },
    editor: { paddingHorizontal: 16, paddingBottom: 16 },
    setAside: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    setAsideSwatch: { width: 10, height: 10, borderRadius: 3, backgroundColor: AMBER_LINE },
    setAsideLabel: { fontSize: 14, lineHeight: 20, color: textToken.secondary },
    setAsideAmount: { fontFamily: moneyFont, fontSize: 18, lineHeight: 22, color: textToken.bright },
    symbol: { fontFamily: moneyFont, fontSize: 16, color: textToken.secondary },
    amountInput: { alignSelf: 'stretch', fontFamily: moneyFont, fontSize: 18 },
    dueRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: surface.subtle },
    switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
    inlineLink: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
    removeLink: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: DANGER_TEXT },
    amber: { fontSize: 14, lineHeight: 20, color: AMBER_TEXT },
});

export default VNextBillsScreen;
