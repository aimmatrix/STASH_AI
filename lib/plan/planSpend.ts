/**
 * lib/plan/planSpend.ts
 *
 * The onboarding spend step: what the student spent today (or since
 * yesterday), either reviewed from a screenshot scan or typed by hand. Pure —
 * no React, no storage, no network — so the draft reader, the save and the
 * screens all agree on what a valid spend is.
 *
 * Balance semantics (D1 = A): the money step asks what the student has NOW,
 * which already has these spends taken off. Spends are shown, never subtracted
 * again; savePlan writes a Starting Balance of balance + spends so the ledger
 * ends at the typed balance.
 */

import type { PlanSpend } from '../../components/onboarding/plan/types';
import { currencyMinorUnitFactor } from '../../constants/Currencies';
import type { StarterCategory } from './planBudgetBuilder';
import { planDate } from '../plannedCashflows';
import { SCAN_CATEGORIES, type ScannedTransaction } from '../scanParsing';
import { TXN_EXTERNAL_ID_PREFIX, mintTxnExternalId } from '../txnIdempotency';
import { addDaysIso } from './planMath';

export const MAX_PLAN_SPENDS = 60;

const MAX_SPEND_AMOUNT = 10_000_000;
const MAX_MERCHANT_LENGTH = 120;
const MAX_ID_LENGTH = 80;
const STARTING_BALANCE_RE = /^starting balance$/i;
const CATEGORY_SET = new Set<string>(SCAN_CATEGORIES);

/**
 * Minor units per major unit for the currency the plan is in (OMR 1000, every other
 * currency 100). Absent = 100, exactly what this module always used, so a caller that
 * passes no currency (and every 2-decimal currency) is unchanged.
 */
export function spendMinorFactor(currency?: string | null): number {
    return currency ? currencyMinorUnitFactor(currency.trim().toUpperCase()) : 100;
}

function toMinor(amount: number, factor = 100): number {
    return Math.round(amount * factor);
}

/**
 * The shape check for anything read back from storage or handed to savePlan.
 * `today` (YYYY-MM-DD), when given, also rejects a future-dated spend.
 */
export function isValidPlanSpend(value: unknown, today?: string): value is PlanSpend {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const s = value as Record<string, unknown>;
    if (typeof s.id !== 'string' || !s.id.startsWith(TXN_EXTERNAL_ID_PREFIX) ||
        s.id.length <= TXN_EXTERNAL_ID_PREFIX.length || s.id.length > MAX_ID_LENGTH) return false;
    if (typeof s.merchant !== 'string') return false;
    const merchant = s.merchant.trim();
    if (!merchant || merchant.length > MAX_MERCHANT_LENGTH || STARTING_BALANCE_RE.test(merchant)) return false;
    if (typeof s.amount !== 'number' || !Number.isFinite(s.amount) || s.amount <= 0 || s.amount > MAX_SPEND_AMOUNT) return false;
    if (typeof s.category !== 'string' || !CATEGORY_SET.has(s.category) || s.category === 'Initial Setup') return false;
    if (typeof s.dateISO !== 'string' || !planDate(s.dateISO)) return false;
    if (today !== undefined && s.dateISO > today) return false;
    return s.source === 'scan' || s.source === 'typed';
}

/** Expenses dated yesterday or today — the only rows the spend step reviews. */
export function spendRowsForReview(rows: readonly ScannedTransaction[], today: string): ScannedTransaction[] {
    const yesterday = addDaysIso(today, -1);
    return rows.filter(row => row.direction === 'expense' && row.dateISO >= yesterday && row.dateISO <= today);
}

/** Rows that look like a repeat start unticked; the student can still tick them. */
export function defaultIncluded(row: ScannedTransaction): boolean {
    return !row.duplicate;
}

/** Ticked review rows → spends, each with its own idempotency key. */
export function scannedToSpends(
    rows: readonly ScannedTransaction[],
    includedIds: ReadonlySet<string>,
    today: string,
    currency?: string | null,
): PlanSpend[] {
    const factor = spendMinorFactor(currency);
    const out: PlanSpend[] = [];
    for (const row of rows) {
        if (out.length >= MAX_PLAN_SPENDS) break;
        if (!includedIds.has(row.id)) continue;
        const spend: PlanSpend = {
            id: mintTxnExternalId(),
            merchant: typeof row.merchant === 'string' ? row.merchant.trim().slice(0, MAX_MERCHANT_LENGTH).trim() : '',
            amount: toMinor(row.amount, factor) / factor,
            category: CATEGORY_SET.has(row.category) ? row.category : 'Other',
            dateISO: row.dateISO,
            source: 'scan',
        };
        if (isValidPlanSpend(spend, today)) out.push(spend);
    }
    return out;
}

/** A hand-typed spend. `label` is the chip's English label, e.g. 'Food & groceries'. */
export function typedSpend(i: {
    amount: number;
    category: StarterCategory;
    label: string;
    today: string;
    /** The plan's currency: its minor unit decides the rounding (OMR keeps the third decimal). */
    currency?: string | null;
}): PlanSpend {
    const factor = spendMinorFactor(i.currency);
    return {
        id: mintTxnExternalId(),
        merchant: i.label.trim().slice(0, MAX_MERCHANT_LENGTH),
        amount: toMinor(i.amount, factor) / factor,
        category: i.category,
        dateISO: i.today,
        source: 'typed',
    };
}

/** Sum in minor units, so 0.1 + 0.2 is 0.3. */
export function spendsTotal(spends: readonly PlanSpend[], currency?: string | null): number {
    const factor = spendMinorFactor(currency);
    return spends.reduce((sum, s) => sum + toMinor(s.amount, factor), 0) / factor;
}

/**
 * The reveal's "You spent £X today / since yesterday" line. Counts only rows
 * dated today or yesterday; null when there is nothing to say.
 */
export function spendSummary(
    spends: readonly PlanSpend[],
    today: string,
    currency?: string | null,
): { total: number; label: 'today' | 'since_yesterday' } | null {
    const yesterday = addDaysIso(today, -1);
    const counted = spends.filter(s => s.dateISO === today || s.dateISO === yesterday);
    const total = spendsTotal(counted, currency);
    if (total === 0) return null;
    return { total, label: counted.every(s => s.dateISO === today) ? 'today' : 'since_yesterday' };
}

/**
 * 'replace_scanned': a new scan review replaces the previous scan's rows but
 * keeps anything typed by hand. 'append': add to the list. Ids stay unique
 * (first wins) and the list never grows past MAX_PLAN_SPENDS.
 */
export function mergeSpends(
    existing: readonly PlanSpend[],
    incoming: readonly PlanSpend[],
    mode: 'replace_scanned' | 'append',
): PlanSpend[] {
    const kept = mode === 'replace_scanned' ? existing.filter(s => s.source !== 'scan') : existing;
    const seen = new Set<string>();
    const out: PlanSpend[] = [];
    for (const s of [...kept, ...incoming]) {
        if (out.length >= MAX_PLAN_SPENDS) break;
        if (seen.has(s.id)) continue;
        seen.add(s.id);
        out.push(s);
    }
    return out;
}
