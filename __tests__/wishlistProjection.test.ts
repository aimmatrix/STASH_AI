import {
    DEFAULT_TARGET_PRIORITY_WEIGHT,
    deriveMonthlySavingsCapacity,
    projectTarget,
    type ProjectionTarget,
} from '../lib/wishlistProjection';

const NOW = new Date(2026, 6, 29); // 2026-07-29, local

/** 'YYYY-MM-DD' n days after NOW. */
function inDays(n: number): string {
    const d = new Date(NOW);
    d.setDate(d.getDate() + n);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mm}-${dd}`;
}

function want(over: Partial<ProjectionTarget> = {}): ProjectionTarget {
    return {
        id: 'watch',
        priority: 'medium',
        targetAmount: 500,
        currentAmount: 0,
        targetDate: inDays(60),
        ...over,
    };
}

describe('deriveMonthlySavingsCapacity', () => {
    it('is income minus planned spending', () => {
        expect(deriveMonthlySavingsCapacity({ monthly_income: 2000, monthly_budget: 1500 })).toBe(500);
    });

    it('returns null — not zero — when income is unknown', () => {
        // The distinction the UI depends on: null asks for input, zero accuses
        // the user of being broke.
        expect(deriveMonthlySavingsCapacity({ monthly_budget: 1500 })).toBeNull();
        expect(deriveMonthlySavingsCapacity({ monthly_income: 0, monthly_budget: 1500 })).toBeNull();
    });

    it('returns null when the budget is unknown, rather than projecting all income', () => {
        expect(deriveMonthlySavingsCapacity({ monthly_income: 2000 })).toBeNull();
        expect(deriveMonthlySavingsCapacity({ monthly_income: 2000, monthly_budget: 0 })).toBeNull();
    });

    it('clamps an overcommitted budget to zero instead of going negative', () => {
        expect(deriveMonthlySavingsCapacity({ monthly_income: 1000, monthly_budget: 1400 })).toBe(0);
    });

    it('accepts string columns (numeric comes back as string from postgrest)', () => {
        expect(deriveMonthlySavingsCapacity({ monthly_income: '2000', monthly_budget: '1500' })).toBe(500);
    });

    it('is null for a missing profile', () => {
        expect(deriveMonthlySavingsCapacity(null)).toBeNull();
        expect(deriveMonthlySavingsCapacity(undefined)).toBeNull();
    });
});

describe('projectTarget — the honest answer', () => {
    it('confirms a target the capacity comfortably covers', () => {
        const t = want();
        const p = projectTarget({
            monthlySavingsCapacity: 400, // ~£13.14/day, alone → ~£788 over 60 days
            targets: [t],
            focusId: 'watch',
            now: NOW,
        });

        expect(p.basis).toBe('ok');
        expect(p.reachable).toBe(true);
        expect(p.shortfall).toBe(0);
        expect(p.projectedAmount).toBe(500);
        // The per-day cost the UI shows on a reachable target.
        expect(p.perDayNeeded).toBeCloseTo(500 / 60, 4);
        expect(p.daysUntil).toBe(60);
    });

    it('states the real number when the target is NOT reachable', () => {
        // £100/mo ≈ £3.29/day × 60 days ≈ £197 — nowhere near £500.
        const p = projectTarget({
            monthlySavingsCapacity: 100,
            targets: [want()],
            focusId: 'watch',
            now: NOW,
        });

        expect(p.reachable).toBe(false);
        expect(p.projectedAmount).toBeCloseTo(100 / 30.436875 * 60, 2);
        expect(p.projectedAmount).toBeLessThan(200);
        // The gap is reported, never hidden or zeroed.
        expect(p.shortfall).toBeCloseTo(500 - p.projectedAmount, 6);
        expect(p.shortfall).toBeGreaterThan(300);
        // ...and it says WHEN it would actually be affordable.
        expect(p.daysUntilAffordable).toBeGreaterThan(60);
    });

    it('counts money already saved toward the projection', () => {
        const p = projectTarget({
            monthlySavingsCapacity: 100,
            targets: [want({ currentAmount: 400 })],
            focusId: 'watch',
            now: NOW,
        });

        expect(p.reachable).toBe(true);
        expect(p.projectedAmount).toBe(500);
    });

    it('never projects above the asking price', () => {
        const p = projectTarget({
            monthlySavingsCapacity: 5000,
            targets: [want()],
            focusId: 'watch',
            now: NOW,
        });
        expect(p.projectedAmount).toBe(500);
        expect(p.shortfall).toBe(0);
    });
});

describe('projectTarget — competition between targets', () => {
    it('a competing target reduces what the want can reach', () => {
        const alone = projectTarget({
            monthlySavingsCapacity: 300,
            targets: [want()],
            focusId: 'watch',
            now: NOW,
        });

        const contested = projectTarget({
            monthlySavingsCapacity: 300,
            targets: [
                want(),
                { id: 'rent-buffer', priority: 'high', targetAmount: 2000, currentAmount: 0, targetDate: inDays(120) },
            ],
            focusId: 'watch',
            now: NOW,
        });

        expect(contested.projectedAmount).toBeLessThan(alone.projectedAmount);
        // This is the whole point: the want loses to the thing marked HIGH.
        expect(contested.reachable).toBe(false);
    });

    it('splits the pot by the 1 : 0.5 : 0.2 priority ratio', () => {
        // Two targets, neither able to finish, so neither caps out and the split
        // is purely the weight ratio.
        const targets: ProjectionTarget[] = [
            { id: 'high', priority: 'high', targetAmount: 100000, currentAmount: 0, targetDate: inDays(30) },
            { id: 'med', priority: 'medium', targetAmount: 100000, currentAmount: 0, targetDate: inDays(30) },
        ];
        const hi = projectTarget({ monthlySavingsCapacity: 900, targets, focusId: 'high', now: NOW });
        const md = projectTarget({ monthlySavingsCapacity: 900, targets, focusId: 'med', now: NOW });

        expect(hi.projectedAmount / md.projectedAmount).toBeCloseTo(
            DEFAULT_TARGET_PRIORITY_WEIGHT.high / DEFAULT_TARGET_PRIORITY_WEIGHT.medium,
            3,
        );
    });

    it('redistributes a finished target\'s share to what is left', () => {
        // A tiny high-priority target finishes in days; after that the want
        // should receive the WHOLE pot, beating the no-redistribution result.
        const withTiny = projectTarget({
            monthlySavingsCapacity: 300,
            targets: [
                want(),
                { id: 'tiny', priority: 'high', targetAmount: 20, currentAmount: 0, targetDate: inDays(60) },
            ],
            focusId: 'watch',
            now: NOW,
        });

        const withHuge = projectTarget({
            monthlySavingsCapacity: 300,
            targets: [
                want(),
                { id: 'huge', priority: 'high', targetAmount: 99999, currentAmount: 0, targetDate: inDays(60) },
            ],
            focusId: 'watch',
            now: NOW,
        });

        // Same competitor priority, but the one that COMPLETES stops competing.
        expect(withTiny.projectedAmount).toBeGreaterThan(withHuge.projectedAmount);
    });

    it('frees a competitor\'s share once its own deadline has passed', () => {
        const shortLived = projectTarget({
            monthlySavingsCapacity: 300,
            targets: [
                want(),
                { id: 'gig', priority: 'high', targetAmount: 99999, currentAmount: 0, targetDate: inDays(5) },
            ],
            focusId: 'watch',
            now: NOW,
        });
        const outliving = projectTarget({
            monthlySavingsCapacity: 300,
            targets: [
                want(),
                { id: 'gig', priority: 'high', targetAmount: 99999, currentAmount: 0, targetDate: inDays(400) },
            ],
            focusId: 'watch',
            now: NOW,
        });

        expect(shortLived.projectedAmount).toBeGreaterThan(outliving.projectedAmount);
    });

    it('treats an unrecognised priority as medium rather than throwing', () => {
        const p = projectTarget({
            monthlySavingsCapacity: 300,
            targets: [want({ priority: 'urgent-ish' })],
            focusId: 'watch',
            now: NOW,
        });
        expect(p.basis).toBe('ok');
        expect(Number.isFinite(p.projectedAmount)).toBe(true);
    });
});

describe('projectTarget — states that must not be dressed up as verdicts', () => {
    it('reports unknown capacity instead of an unaffordable verdict', () => {
        const p = projectTarget({
            monthlySavingsCapacity: null,
            targets: [want()],
            focusId: 'watch',
            now: NOW,
        });

        expect(p.basis).toBe('unknown_capacity');
        expect(p.reachable).toBe(false);
        // It still knows what the target WOULD take per day — that much is
        // arithmetic and does not depend on the missing income figure.
        expect(p.perDayNeeded).toBeCloseTo(500 / 60, 4);
        expect(p.daysUntilAffordable).toBeNull();
    });

    it('separates "no spare money" from "we do not know"', () => {
        const p = projectTarget({
            monthlySavingsCapacity: 0,
            targets: [want()],
            focusId: 'watch',
            now: NOW,
        });
        expect(p.basis).toBe('no_capacity');
        expect(p.shortfall).toBe(500);
    });

    it('reports an already-funded target as reachable even with no capacity', () => {
        const p = projectTarget({
            monthlySavingsCapacity: 0,
            targets: [want({ currentAmount: 500 })],
            focusId: 'watch',
            now: NOW,
        });
        expect(p.reachable).toBe(true);
        expect(p.basis).toBe('ok');
        expect(p.daysUntilAffordable).toBe(0);
    });

    it('falls back to unknown when the focus target is not in the list', () => {
        const p = projectTarget({
            monthlySavingsCapacity: 500,
            targets: [{ id: 'other', priority: 'high', targetAmount: 100, currentAmount: 0, targetDate: null }],
            focusId: 'watch',
            now: NOW,
        });
        expect(p.basis).toBe('unknown_capacity');
    });
});

describe('projectTarget — dates', () => {
    it('a target due today can add nothing more', () => {
        const p = projectTarget({
            monthlySavingsCapacity: 3000,
            targets: [want({ targetDate: inDays(0), currentAmount: 100 })],
            focusId: 'watch',
            now: NOW,
        });

        expect(p.daysUntil).toBe(0);
        expect(p.projectedAmount).toBe(100);
        expect(p.reachable).toBe(false);
        expect(p.shortfall).toBe(400);
        // Due today: the whole remainder is what it "costs per day".
        expect(p.perDayNeeded).toBe(400);
    });

    it('treats a past date the same as due today rather than going negative', () => {
        const p = projectTarget({
            monthlySavingsCapacity: 3000,
            targets: [want({ targetDate: inDays(-30) })],
            focusId: 'watch',
            now: NOW,
        });
        expect(p.daysUntil).toBe(0);
        expect(p.projectedAmount).toBe(0);
    });

    it('still answers for an undated want, via daysUntilAffordable', () => {
        const p = projectTarget({
            monthlySavingsCapacity: 300,
            targets: [want({ targetDate: null })],
            focusId: 'watch',
            now: NOW,
        });

        expect(p.daysUntil).toBeNull();
        expect(p.perDayNeeded).toBeNull();
        expect(p.reachable).toBe(true);
        // ~£9.86/day → £500 in ~51 days.
        expect(p.daysUntilAffordable).toBeGreaterThan(45);
        expect(p.daysUntilAffordable).toBeLessThan(60);
    });

    it('reads a full ISO timestamp onto the right local day', () => {
        const p = projectTarget({
            monthlySavingsCapacity: 300,
            targets: [want({ targetDate: `${inDays(60)}T00:00:00.000Z` })],
            focusId: 'watch',
            now: NOW,
        });
        expect(p.daysUntil).toBe(60);
    });
});
