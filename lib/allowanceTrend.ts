// lib/allowanceTrend.ts
//
// Direction of the hero's trend arrow: today's daily allowance against
// yesterday's like-for-like one (lib/safeToSpendTrend.ts derives it). Kept in its
// own dependency-free module so components/BalanceHeader.tsx can import it
// without dragging the safe-to-spend engine (and its native calendar import) into
// every test that renders the hero.

/** 'up' | 'down' | 'flat' — a movement smaller than half a minor unit is flat. */
export function allowanceTrend(today: number, yesterday: number | undefined | null): 'up' | 'down' | 'flat' | null {
    if (yesterday == null || !Number.isFinite(yesterday) || !Number.isFinite(today)) return null;
    // Two zeros is not a trend, it's the zero state — the hero explains that.
    if (today <= 0 && yesterday <= 0) return null;
    const diff = today - yesterday;
    if (Math.abs(diff) < 0.005) return 'flat';
    return diff > 0 ? 'up' : 'down';
}
