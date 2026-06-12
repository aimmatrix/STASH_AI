// Pure, testable helpers for the share-profile story cards. No React.
//
// These turn raw goal rows + an account-creation timestamp into the headline
// numbers shown on the cards (goals crushed, days saving, member-since label).
// Kept framework-free so __tests__/shareCardStats.test.ts can import them
// directly without any expo-module mocking.

interface GoalRow {
    current_amount: number | null;
    target_amount: number | null;
}

/**
 * Count goals that have been fully funded: a positive target that the current
 * amount has met or exceeded. Null/zero targets never count.
 */
export function computeGoalsCrushed(goals: GoalRow[]): number {
    return goals.reduce((count, g) => {
        const target = Number(g.target_amount);
        const current = Number(g.current_amount);
        if (Number.isFinite(target) && target > 0 && Number.isFinite(current) && current >= target) {
            return count + 1;
        }
        return count;
    }, 0);
}

/**
 * Whole days since the account was created, clamped to a minimum of 1.
 * Invalid / missing input falls back to 1 (the card never shows 0 days).
 */
export function computeDaysSaving(createdAtIso: string | null | undefined, now: Date): number {
    if (!createdAtIso) return 1;
    const created = new Date(createdAtIso).getTime();
    if (!Number.isFinite(created)) return 1;
    const diffMs = now.getTime() - created;
    const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    return days < 1 ? 1 : days;
}

/**
 * Locale-formatted month + year of account creation, e.g. "Mar 2026".
 * Invalid / missing input returns an empty string.
 */
export function formatMemberSince(createdAtIso: string | null | undefined, locale: string): string {
    if (!createdAtIso) return '';
    const created = new Date(createdAtIso);
    if (!Number.isFinite(created.getTime())) return '';
    try {
        return created.toLocaleDateString(locale, { month: 'short', year: 'numeric' });
    } catch {
        // Invalid locale tag — fall back to the runtime default.
        return created.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
    }
}
