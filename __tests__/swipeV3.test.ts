import { execFileSync } from 'node:child_process';
import { emptyDraft } from '../lib/plan/planDraft';
import { addDaysIso, computePlan } from '../lib/plan/planMath';
import { HABIT_CARDS, habitCalendar, habitCategoryBudget, habitCount, habitRows, habitSliderMax, retuneHabits, syncHabitPayments } from '../lib/plan/swipeV3';
import { calendarDaysBetweenKeys } from '../utils/calendarDays';
import type { PlanDraft } from '../components/onboarding/plan/types';

process.env.TZ = 'Europe/London';
const TODAY = '2026-10-03';
const draft = (days = 32, changes: Partial<PlanDraft> = {}): PlanDraft => ({
    ...emptyDraft({ currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today: TODAY }),
    variant: 'swipe', swipeVersion: 3, currencyConfirmed: true, swipeStartDate: TODAY,
    balanceText: '10000', endDate: addDaysIso(TODAY, days), dateMode: 'date', paymentsMode: 'added',
    swipeAnswers: Object.fromEntries(HABIT_CARDS.map(card => [card.id, { yes: true }])), ...changes,
});

test('six habits keep their intended order and stop at the first unanswered card', () => {
    expect(HABIT_CARDS.map(card => card.id)).toEqual(['going_out', 'groceries', 'transport', 'subscriptions', 'bills', 'rent']);
    expect(habitCount({ groceries: { yes: true } })).toBe(0);
    expect(habitCount(draft().swipeAnswers)).toBe(6);
});

test.each([[1, 1], [31, 1], [32, 2], [62, 2], [63, 3], [182, 6]])('%i days reserves %i payments for each bill', (days, count) => {
    const rows = habitRows(draft(days), TODAY);
    for (const row of rows.filter(row => row.card.kind === 'payment')) {
        expect(row.count).toBe(count);
        expect(row.total).toBe(row.unit! * count);
        expect(habitSliderMax(row)).toBe(row.card.pence / 100 * 3);
    }
    const food = rows.find(row => row.card.id === 'groceries')!;
    expect(food.unit).toBe(Math.round(food.card.pence / 100 * days / 30.44));
    expect(syncHabitPayments(draft(days), TODAY)).toHaveLength(3 * count);
});

test('calendar expands to exactly 182 days even when today is not Monday', () => {
    expect(habitCalendar(TODAY, 6).at(-1)).toBe(addDaysIso(TODAY, 42));
    expect(habitCalendar(TODAY, 26).at(-1)).toBe(addDaysIso(TODAY, 182));
    expect(habitCalendar(TODAY, 100).at(-1)).toBe(addDaysIso(TODAY, 182));
});

test('October clock change is one calendar day despite 25 elapsed hours', () => {
    // Jest fixes its timezone at startup; launch a process with the in-file TZ
    // to assert we really crossed DST, rather than accidentally testing UTC.
    const offsets = JSON.parse(execFileSync(process.execPath, ['-e',
        "console.log(JSON.stringify(['2026-10-24','2026-10-26'].map(d=>new Date(d+'T12:00:00').getTimezoneOffset())))"],
        { env: { ...process.env, TZ: process.env.TZ }, encoding: 'utf8' }));
    expect(offsets[0]).not.toBe(offsets[1]);
    expect(calendarDaysBetweenKeys('2026-10-25', '2026-10-26')).toBe(1);
    expect(calendarDaysBetweenKeys('2026-10-03', '2027-04-03')).toBe(182);
});

test('non-GBP plans require entered amounts, preserving a valid zero', () => {
    const eur = draft(31, { currencyCode: 'EUR', currencySymbol: '€' });
    expect(habitRows(eur, TODAY).every(row => row.unit === null && row.typical === null)).toBe(true);
    eur.swipeAnswers = Object.fromEntries(HABIT_CARDS.map(card => [card.id, { yes: true, amount: 0 }]));
    expect(habitRows(eur, TODAY).every(row => row.unit === 0)).toBe(true);
    expect(syncHabitPayments(eur, TODAY)).toEqual([]);
});

test('date edits reset period spending, currency edits reset all monetary assumptions', () => {
    const d = draft(); d.swipeAnswers = { rent: { yes: true, amount: 700 }, groceries: { yes: true, amount: 220 } };
    const dateEdit = retuneHabits(d, { endDate: addDaysIso(TODAY, 90) });
    expect(dateEdit.swipeAnswers).toMatchObject({ rent: { amount: 700 }, groceries: { yes: true } });
    expect(dateEdit.swipeAnswers!.groceries.amount).toBeUndefined();
    const currencyEdit = retuneHabits(d, { currencyCode: 'EUR' });
    expect(currencyEdit.currencyConfirmed).toBe(false);
    expect(currencyEdit.swipeAnswers!.rent.amount).toBeUndefined();
});

test('statement evidence only reduces its own estimate and resync is idempotent', () => {
    const d = draft(63, { payments: [{ id: 'statement-1', name: 'Rent', amount: 100, due: '2026-11-10', kind: 'rent', source: 'statement' }] });
    const rows = syncHabitPayments(d, TODAY);
    const rent = rows.filter(row => row.id.startsWith('swipe-rent'));
    expect(rent.map(row => row.amount)).toEqual([529, 429, 529]);
    expect(rows.filter(row => row.source === 'statement')).toHaveLength(1);
    expect(syncHabitPayments({ ...d, payments: rows }, TODAY)).toEqual(rows);
    expect(syncHabitPayments({ ...d, payments: rows.filter(row => row.source !== 'statement') }, TODAY).filter(row => row.id.startsWith('swipe-rent')).map(row => row.amount)).toEqual([529, 529, 529]);
});

test.each([0, 10000000])('daily is floored to pence for balance %i', balance => {
    const d = draft(182, { swipeAnswers: {} });
    const plan = computePlan({ today: TODAY, balance, endDate: d.endDate, dateMode: 'date', payments: [], paymentsMode: 'added' });
    expect(plan.daily).toBe(Math.floor(balance * 100 / 182) / 100);
});

test('spending creates category lines without taking away from the daily hero', () => {
    const d = draft(31);
    const amounts = habitCategoryBudget(d, TODAY);
    expect(Object.values(amounts).filter(value => value > 0)).toHaveLength(3);
    const plan = computePlan({ today: TODAY, balance: 10000, endDate: d.endDate, dateMode: 'date', payments: syncHabitPayments(d, TODAY), paymentsMode: 'added' });
    expect(plan.daily).toBe(Math.floor((10000 - habitRows(d, TODAY).filter(row => row.card.kind === 'payment').reduce((sum, row) => sum + row.total, 0)) * 100 / 31) / 100);
});
