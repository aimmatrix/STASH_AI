// lib/goalTarget.ts
//
// Changing an existing goal's target (components/GoalTargetSheet). Pure, so
// the rules are pinned by __tests__/goalTarget.test.ts:
//
//   • Only the target changes. The saved balance and the contribution history
//     are never touched to "make the numbers fit".
//   • A target at or below the saved balance is allowed: the goal becomes
//     reached. The database trigger trg_goals_maintain_completed_at stamps
//     completed_at, so the sheet says so BEFORE saving.
//   • Raising a reached goal's target above the saved balance reopens it (the
//     same trigger clears completed_at), and the sheet says that too.
//   • Blank, non-numeric, zero, negative and absurdly large amounts get one
//     line naming the fix. Decimals are rounded to the currency's minor unit.

import { roundMoney } from '../constants/Currencies';
import { parseMoneyInput } from './parseMoneyInput';

/** Mirrors the largest amount the app accepts elsewhere (lib/aiWhisperPrompt). */
export const MAX_GOAL_TARGET = 100_000_000;

export type GoalTargetError = 'blank' | 'not_a_number' | 'not_positive' | 'too_large';

export type GoalTargetParse =
    | { ok: true; value: number }
    | { ok: false; error: GoalTargetError };

export function parseGoalTarget(raw: string, currency: string): GoalTargetParse {
    if (!raw.trim()) return { ok: false, error: 'blank' };
    const n = parseMoneyInput(raw, currency);
    if (!Number.isFinite(n)) return { ok: false, error: 'not_a_number' };
    const value = roundMoney(n, currency);
    if (!(value > 0)) return { ok: false, error: 'not_positive' };
    if (value > MAX_GOAL_TARGET) return { ok: false, error: 'too_large' };
    return { ok: true, value };
}

/** One line in the user's words; `{max}` is filled by the caller. */
export const GOAL_TARGET_ERROR_COPY: Record<GoalTargetError, string> = {
    blank: 'Enter a target amount, like 650',
    not_a_number: 'Enter the target as a number, like 650',
    not_positive: 'Enter a target above 0, like 650',
    too_large: 'Enter a target under {max}',
};

export type GoalTargetStatusChange = 'reaches' | 'reopens' | null;

export interface GoalTargetPreview {
    /** Unchanged by definition: shown so nobody wonders if money moved. */
    saved: number;
    remaining: number;
    /** 0–100, whole numbers, like the detail screen's "% complete". */
    percent: number;
    statusChange: GoalTargetStatusChange;
}

function isReached(saved: number, target: number): boolean {
    return target > 0 && saved >= target;
}

export function previewGoalTarget(
    saved: number,
    currentTarget: number,
    nextTarget: number,
    currency: string,
): GoalTargetPreview {
    const was = isReached(saved, currentTarget);
    const will = isReached(saved, nextTarget);
    return {
        saved,
        remaining: roundMoney(Math.max(0, nextTarget - saved), currency),
        percent: nextTarget > 0 ? Math.min(100, Math.round((saved / nextTarget) * 100)) : 0,
        statusChange: !was && will ? 'reaches' : was && !will ? 'reopens' : null,
    };
}

/**
 * Whether closing the sheet would throw away something the user typed. A
 * value equal to the saved target (even typed as "500.00") is not an edit.
 */
export function isGoalTargetDirty(raw: string, currentTarget: number, currency: string): boolean {
    const parsed = parseGoalTarget(raw, currency);
    if (!parsed.ok) return raw.trim() !== '' && raw.trim() !== initialGoalTargetText(currentTarget);
    return parsed.value !== roundMoney(currentTarget, currency);
}

/** The prefilled text: "500", or "499.99" — never "500.00" or "5e2". */
export function initialGoalTargetText(target: number): string {
    if (!Number.isFinite(target) || target <= 0) return '';
    return Number.isInteger(target) ? String(target) : String(Number(target.toFixed(3)));
}
