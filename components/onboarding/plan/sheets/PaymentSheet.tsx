// components/onboarding/plan/sheets/PaymentSheet.tsx
//
// Add or edit one payment: kind chips, name, amount, and a due-date grid, with
// explicit Save and Cancel.
//
// A payment dated after the plan's end date is KEPT, not rejected — it just
// carries an amber notice saying it will not count. Deleting someone's real
// calendar entry because it falls outside a 4-week window would be the wrong
// kind of tidy.
//
// Validation only speaks up once Save has been attempted, and the message names
// every missing field at once rather than one at a time.

import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { moneyFont, text as textToken } from '../../../../constants/designTokens';
import { parseMoneyInput } from '../../../../lib/parseMoneyInput';
import { Text } from '../../../Text';
import { TextInput } from '../../../TextInput';
import type { PaymentKind, PlanPayment } from '../types';
import { AlertText } from '../ui/Alert';
import { Chip } from '../ui/Chip';
import { MonthGrid } from '../ui/MonthGrid';
import { PlanButton } from '../ui/PlanFooter';
import { PlanSheet } from '../ui/PlanSheet';
import { t, tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';

const KINDS: { id: PaymentKind; label: string }[] = [
    { id: 'rent', label: 'Rent' },
    { id: 'bill', label: 'Bill' },
    { id: 'other', label: 'Other' },
];

/** What the sheet hands back; the flow owns ids and `source`. */
export interface PaymentDraft {
    name: string;
    amount: number;
    due: string;
    kind: PaymentKind;
}

export interface PaymentSheetProps {
    visible: boolean;
    onClose: () => void;
    currencySymbol: string;
    /** ISO code of `currencySymbol`; lets a 3-decimal currency (OMR) parse "1,234" correctly. */
    currencyCode?: string;
    /** YYYY-MM-DD. */
    today: string;
    /** The plan's end date — anything after it is kept but not counted. */
    endDate: string;
    /** "5 October" for the amber notice. */
    endShort: string;
    /** The payment being edited, or null when adding. */
    editing: PlanPayment | null;
    onSave: (draft: PaymentDraft) => void;
}

export function PaymentSheet({
    visible,
    onClose,
    currencySymbol,
    currencyCode,
    today,
    endDate,
    endShort,
    editing,
    onSave,
}: PaymentSheetProps) {
    const [kind, setKind] = useState<PaymentKind>('rent');
    const [name, setName] = useState('');
    const [amount, setAmount] = useState('');
    const [due, setDue] = useState<string | null>(null);
    const [tried, setTried] = useState(false);
    const [cursor, setCursor] = useState(() => monthOf(today));

    useEffect(() => {
        if (!visible) return;
        setKind(editing?.kind ?? 'rent');
        setName(editing?.name ?? '');
        // A swipe-variant line that still needs its amount arrives as 0.
        setAmount(editing && editing.amount > 0 ? String(editing.amount) : '');
        setDue(editing?.due ?? null);
        setTried(false);
        setCursor(monthOf(editing?.due ?? today));
    }, [visible, editing, today]);

    const parsedAmount = parseMoneyInput(amount, currencyCode);
    const nameMissing = !name.trim() || name.trim().length > 120;
    const amountMissing = !Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 10000000;
    const dueMissing = !due;

    // "Add a name, an amount and a due date to save this payment."
    const missing: string[] = [];
    if (tried && nameMissing) missing.push(t('a name'));
    if (tried && amountMissing) missing.push(t('an amount'));
    if (tried && dueMissing) missing.push(t('a due date'));
    const errorMessage = missing.length
        ? tf('Add {fields} to save this payment.', { '{fields}': joinWithAnd(missing) })
        : '';

    const outsidePeriod = !!due && due > endDate;

    const handleSave = () => {
        if (nameMissing || amountMissing || dueMissing || !due) {
            setTried(true);
            return;
        }
        onSave({ name: name.trim(), amount: parsedAmount, due, kind });
    };

    return (
        <PlanSheet
            visible={visible}
            onClose={onClose}
            title={editing ? 'Edit payment' : 'Add a payment'}
        >
            <View style={styles.kinds}>
                {KINDS.map((option) => (
                    <Chip
                        key={option.id}
                        label={option.label}
                        selected={kind === option.id}
                        hideCheck
                        onPress={() => {
                            setKind(option.id);
                            // Pre-fill the name from the kind, but never
                            // overwrite something the student already typed.
                            if (!name && option.id !== 'other') setName(t(option.label));
                        }}
                    />
                ))}
            </View>

            <View style={styles.fieldRow}>
                <View style={styles.nameField}>
                    <Text style={p.label}>Name</Text>
                    <View style={[p.field, tried && nameMissing && p.fieldError]}>
                        <TextInput
                            doneAccessory={false}
                            style={[p.fieldInput, styles.nameInput]}
                            maxLength={120}
                            value={name}
                            onChangeText={setName}
                            placeholder="Rent"
                            placeholderTextColor={textToken.weekday}
                            accessibilityLabel="Name"
                        />
                    </View>
                </View>
                <View style={styles.amountField}>
                    <Text style={p.label}>Amount</Text>
                    <View style={[p.field, tried && amountMissing && p.fieldError]}>
                        <Text style={styles.symbol} translate={false}>{currencySymbol}</Text>
                        <TextInput
                            style={[p.fieldInput, styles.amountInput]}
                            value={amount}
                            onChangeText={setAmount}
                            keyboardType="decimal-pad"
                            placeholder="0"
                            placeholderTextColor={textToken.weekday}
                            accessibilityLabel="Amount"
                            doneAccessory={false}
                        />
                    </View>
                </View>
            </View>

            <View style={p.stack8}>
                <Text style={p.label}>Due date</Text>
                <MonthGrid
                    year={cursor.year}
                    month={cursor.month}
                    onPrevMonth={() => setCursor(shiftMonth(cursor, -1))}
                    onNextMonth={() => setCursor(shiftMonth(cursor, 1))}
                    selected={due}
                    today={today}
                    onPick={setDue}
                    compact
                />
            </View>

            {outsidePeriod ? (
                <AlertText tone="amber">
                    {tf('Due after {date}, so it won\'t count in this plan. Keep it if you want it on your calendar.', {
                        '{date}': endShort,
                    })}
                </AlertText>
            ) : null}

            {errorMessage ? (
                <Text style={p.labelDanger} translate={false}>{errorMessage}</Text>
            ) : null}

            <View style={p.stack8}>
                <PlanButton title="Save" onPress={handleSave} />
                <PlanButton title="Cancel" onPress={onClose} variant="quiet" />
            </View>
        </PlanSheet>
    );
}

/** "a name, an amount and a due date" — Oxford-less, matching the design copy. */
function joinWithAnd(parts: string[]): string {
    if (parts.length <= 1) return parts[0] ?? '';
    return `${parts.slice(0, -1).join(', ')} ${translateAnd()} ${parts[parts.length - 1]}`;
}

function translateAnd(): string {
    return t('and');
}

interface Cursor { year: number; month: number }

function monthOf(iso: string): Cursor {
    const [year, month] = iso.split('-').map(Number);
    return { year, month };
}

function shiftMonth({ year, month }: Cursor, delta: number): Cursor {
    const next = month + delta;
    if (next < 1) return { year: year - 1, month: 12 };
    if (next > 12) return { year: year + 1, month: 1 };
    return { year, month: next };
}

const styles = StyleSheet.create({
    kinds: { flexDirection: 'row', gap: 8 },
    fieldRow: { flexDirection: 'row', gap: 10 },
    nameField: { flex: 1, gap: 6 },
    amountField: { width: 130, gap: 6 },
    nameInput: { fontSize: 15, lineHeight: 20 },
    amountInput: { fontFamily: moneyFont, fontSize: 18 },
    symbol: { fontFamily: moneyFont, fontSize: 15, color: textToken.secondary },
});

export default PaymentSheet;
