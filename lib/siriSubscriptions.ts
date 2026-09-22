import { getNextCycleDate, type SubscriptionCycle } from './subscriptionCycle';
import { SUPPORTED_CURRENCIES } from '../constants/Currencies';
import { SiriInputError } from './siriExpense';

export interface SiriSubscription {
    merchant?: string | null;
    name?: string | null;
    amount: number | string;
    currency_code?: string | null;
    next_billing_date?: string | null;
    billing_day?: number | null;
    cycle?: string | null;
    is_active?: boolean | null;
    is_sample?: boolean | null;
    is_bnpl?: boolean | null;
    is_free_trial?: boolean | null;
    trial_end_date?: string | null;
}

function supportedCurrency(value?: string | null): string | null {
    if (typeof value !== 'string') return null;
    const code = value?.trim().toUpperCase();
    return code && code in SUPPORTED_CURRENCIES ? code : null;
}

function calendarDate(value?: string | null): Date | null {
    const m = value?.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
    if (!m) return null;
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d : null;
}

export function nextSiriSubscription(rows: SiriSubscription[], now = new Date()) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return rows.flatMap(row => {
        if (row.is_active !== true || row.is_sample || row.is_bnpl) return [];
        if (typeof row.amount !== 'number' && (typeof row.amount !== 'string' || !row.amount.trim())) return [];
        const amount = Number(row.amount);
        if (!Number.isFinite(amount) || amount < 0) return [];
        let date = calendarDate(row.is_free_trial ? row.trial_end_date || row.next_billing_date : row.next_billing_date);
        if (!date) return [];
        if (date < today) {
            if (!['weekly', 'biweekly', 'monthly', 'yearly'].includes(row.cycle || '')) return [];
            const billingDay = row.billing_day && row.billing_day >= 1 && row.billing_day <= 31 ? row.billing_day : date.getDate();
            let iterations = 0;
            while (date < today && iterations++ < 1200) date = getNextCycleDate(date, row.cycle as SubscriptionCycle, billingDay);
            if (date < today) return [];
        }
        return [{ ...row, amount, date, merchant: row.merchant?.trim() || row.name?.trim() || 'Subscription' }];
    }).sort((a, b) => a.date.getTime() - b.date.getTime() || a.merchant.localeCompare(b.merchant))[0] ?? null;
}

export function spokenMoney(amount: number, currency: string): string {
    const code = supportedCurrency(currency);
    if (!code) throw new SiriInputError('I could not read the wallet currency. Please check it in Stash AI.');
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency: code, currencyDisplay: 'name' }).format(amount);
}

export function subscriptionReply(rows: SiriSubscription[], currency: string, now = new Date()): string {
    const next = nextSiriSubscription(rows, now);
    if (!next) return 'I could not find an upcoming subscription with a billing date. You can check your subscriptions in Stash AI.';
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);
    const when = next.date.getTime() === today.getTime() ? 'today' : next.date.getTime() === tomorrow.getTime() ? 'tomorrow' : `on ${next.date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`;
    if (next.currency_code != null && typeof next.currency_code !== 'string') {
        throw new SiriInputError('I could not read the currency for your next subscription. Please check it in Stash AI.');
    }
    const nextCurrency = !next.currency_code?.trim() ? currency : next.currency_code;
    if (!supportedCurrency(nextCurrency)) {
        throw new SiriInputError('I could not read the currency for your next subscription. Please check it in Stash AI.');
    }
    return `Your next subscription is ${next.merchant}, ${spokenMoney(next.amount, nextCurrency)}, due ${when}.`;
}
