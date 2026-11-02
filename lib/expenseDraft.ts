// lib/expenseDraft.ts
//
// The expense form's kept draft (organic-growth sprint stream F, 2 Nov 2026). The
// behaviour report (docs/audits/user-behaviour-2026-11-02) found 13 of 18 abandoned
// logging attempts ended at the typed form. An amount typed and then lost to a stray
// backdrop tap, a phone call or the app being killed is a person who has to start
// again, so components/QuickExpenseModal.tsx keeps what was typed, per account and on
// this phone only, and puts it back the next time the form opens.
//
// Rules (pure, tested in __tests__/expenseDraft.test.ts):
//   - A draft is kept only while it has an amount or a name: an emptied form clears it.
//   - It is a draft for TODAY: one written on another calendar day (the phone's own
//     day) or more than DRAFT_MAX_AGE_MS ago is dropped, so "today"/"yesterday" never
//     silently changes meaning.
//   - A save that went through clears it (the form's own Save paths do).
//   - Keyed on the user id, never the auth `user` object (it is re-issued on every token
//     refresh, memory env_auth_user_object_dep_wipes_drafts).
// Best-effort like every AsyncStorage store here: a failed read is "no draft".

import AsyncStorage from '@react-native-async-storage/async-storage';

export type ExpenseDraftDay = 'today' | 'yesterday';

export interface ExpenseDraft {
    amount: string;
    merchant: string;
    category: string;
    /** The person picked the category themselves (the name-based suggestion must not replace it). */
    categoryTouched: boolean;
    day: ExpenseDraftDay;
    /** ISO time of the last change. */
    savedAt: string;
}

/** A draft older than this is not brought back, even on the same day. */
export const DRAFT_MAX_AGE_MS = 12 * 60 * 60 * 1000;

const key = (userId: string) => `expense_draft_v1:${userId}`;

/** The form has something worth keeping: an amount or a name (spaces alone are nothing). */
export function draftHasContent(form: { amount: string; merchant: string }): boolean {
    return form.amount.trim().length > 0 || form.merchant.trim().length > 0;
}

const sameLocalDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Parse a stored draft. Anything malformed, empty, stale or from another day is null. Pure. */
export function parseExpenseDraft(raw: string | null | undefined, now: Date = new Date()): ExpenseDraft | null {
    if (!raw) return null;
    let value: unknown;
    try {
        value = JSON.parse(raw);
    } catch {
        return null;
    }
    if (!value || typeof value !== 'object') return null;
    const d = value as Partial<ExpenseDraft>;
    if (typeof d.amount !== 'string' || typeof d.merchant !== 'string' || typeof d.category !== 'string') return null;
    if (typeof d.savedAt !== 'string') return null;
    return freshExpenseDraft({
        amount: d.amount,
        merchant: d.merchant,
        category: d.category,
        categoryTouched: d.categoryTouched === true,
        day: d.day === 'yesterday' ? 'yesterday' : 'today',
        savedAt: d.savedAt,
    }, now);
}

/** The draft if it may still be brought back (has content, written today, not too old), else null. Pure. */
export function freshExpenseDraft(draft: ExpenseDraft | null | undefined, now: Date = new Date()): ExpenseDraft | null {
    if (!draft || !draftHasContent(draft)) return null;
    const savedAt = new Date(draft.savedAt);
    const age = now.getTime() - savedAt.getTime();
    if (Number.isNaN(age) || age < 0 || age > DRAFT_MAX_AGE_MS || !sameLocalDay(savedAt, now)) return null;
    return draft;
}

// Writes for one account go out in order: a fast typist's last keystroke must not be
// overtaken by an earlier one, and a clear after Save must land after the last write.
let chain: Promise<void> = Promise.resolve();
const queue = (work: () => Promise<void>): Promise<void> => {
    chain = chain.then(work, work).catch(() => {});
    return chain;
};

export async function readExpenseDraft(userId: string, now: Date = new Date()): Promise<ExpenseDraft | null> {
    if (!userId) return null;
    await chain;
    try {
        return parseExpenseDraft(await AsyncStorage.getItem(key(userId)), now);
    } catch {
        return null;
    }
}

/** Keep the form as this account's draft, or clear it when the form is empty. */
export function writeExpenseDraft(userId: string, form: Omit<ExpenseDraft, 'savedAt'>, now: Date = new Date()): Promise<void> {
    if (!userId) return Promise.resolve();
    if (!draftHasContent(form)) return clearExpenseDraft(userId);
    const draft: ExpenseDraft = { ...form, savedAt: now.toISOString() };
    return queue(() => AsyncStorage.setItem(key(userId), JSON.stringify(draft)));
}

export function clearExpenseDraft(userId: string): Promise<void> {
    if (!userId) return Promise.resolve();
    return queue(() => AsyncStorage.removeItem(key(userId)));
}
