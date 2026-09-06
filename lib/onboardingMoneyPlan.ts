import { supabase } from './supabase';
import { savePlannedCashflow } from './plannedCashflowStore';
import { planDate } from './plannedCashflows';
import { toRunwayDate } from './runway';

export interface OnboardingMoneyDates {
    currency_code: string;
    funding_date: string;
    funding_amount: string;
    rent_amount: string;
    rent_due_day: string;
    rent_due_date: string;
    rent_frequency: 'weekly' | 'monthly' | 'termly' | 'yearly';
    living_situation: string;
    bills: { name: string; amount: string; due_day: string }[];
}

export function nextMonthlyBillDate(day: number, now = new Date()): string {
    if (!Number.isInteger(day) || day < 1 || day > 31) throw new Error('Add a valid billing day.');
    const at = (month: number) => new Date(now.getFullYear(), month, Math.min(day, new Date(now.getFullYear(), month + 1, 0).getDate()));
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const date = at(now.getMonth());
    return toRunwayDate(date >= today ? date : at(now.getMonth() + 1));
}

/** Run before marking onboarding complete. Stable keys make retries idempotent. */
export async function saveOnboardingMoneyDates(userId: string, form: OnboardingMoneyDates, loanFunded: boolean): Promise<void> {
    if (loanFunded && form.funding_date) {
        await savePlannedCashflow(userId, { label: 'Student funding', direction: 'income', source: 'student_finance',
            amount: form.funding_amount ? Number(form.funding_amount) : null, due_date: form.funding_date,
            currency_code: form.currency_code, status: 'planned', origin_key: 'onboarding-funding' });
    }
    const recurring: { merchant: string; amount: number; cycle: string; next_billing_date: string }[] = [];
    if (Number(form.rent_amount) > 0 && form.living_situation !== 'Living with Family') {
        if (form.rent_frequency === 'monthly') {
            recurring.push({ merchant: 'Rent', amount: Number(form.rent_amount), cycle: 'monthly', next_billing_date: nextMonthlyBillDate(Number(form.rent_due_day)) });
        } else {
            if (!planDate(form.rent_due_date)) throw new Error('Add your rent payment date.');
            if (form.rent_frequency === 'weekly') {
                recurring.push({ merchant: 'Rent', amount: Number(form.rent_amount), cycle: 'weekly', next_billing_date: form.rent_due_date });
            } else {
                await savePlannedCashflow(userId, { label: 'Rent instalment', direction: 'expense', source: 'rent',
                    amount: Number(form.rent_amount), due_date: form.rent_due_date, currency_code: form.currency_code,
                    status: 'planned', origin_key: 'onboarding-rent' });
            }
        }
    }
    for (const bill of form.bills) {
        if (bill.name.trim() && Number(bill.amount) > 0) recurring.push({ merchant: bill.name.trim(), amount: Number(bill.amount), cycle: 'monthly', next_billing_date: nextMonthlyBillDate(Number(bill.due_day)) });
    }
    for (const row of recurring) {
        const { error } = await supabase.from('subscriptions').upsert({ ...row, user_id: userId, currency_code: form.currency_code,
            billing_day: planDate(row.next_billing_date)!.getDate(), is_active: true, source: 'manual' }, { onConflict: 'user_id,merchant', ignoreDuplicates: true });
        if (error) throw error;
    }
}
