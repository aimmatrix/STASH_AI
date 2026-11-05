// Pure parts of payday-autosave's "is today this user's payday?" gate. No Deno, no
// I/O, so jest can import it.
//
// An IRREGULAR earner (pay_frequency 'irregular' / 'ondemand' / 'on_demand', the same
// test as utils/paydayLogic.isIrregularFrequency and lib/paydayTrigger.ts) has no
// payday. For them profiles.next_payday is an EXPECTED date (their stretch's end),
// not money that landed, so an auto-save must never fire on it: it would take money
// from the wallet on a date nothing was received.

export interface PaydayProfile {
    next_payday: string | null;
    pay_day: number | null;
    pay_frequency: string | null;
}

/** Same normalisation as utils/paydayLogic.isIrregularFrequency (kept in step by a test). */
export function isIrregularPayFrequency(freq: string | null | undefined): boolean {
    const f = String(freq ?? '').toLowerCase().trim().replace(/[\s-]+/g, '_');
    return f === 'ondemand' || f === 'on_demand' || f === 'irregular';
}

/** 7 / 14 for a weekly / bi-weekly earner, otherwise null. */
export function cadenceStepDaysFor(payFrequency: string | null | undefined): number | null {
    const freqNorm = (payFrequency ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    return freqNorm === 'weekly' ? 7
        : (freqNorm === 'biweekly' || freqNorm === 'bi_weekly') ? 14
        : null;
}

/**
 * Is `todayUtc` ('YYYY-MM-DD') this profile's payday? Irregular earners and users
 * with no profile are never paid today.
 *
 * Weekly / bi-weekly: cadence-modulo from the next_payday anchor (whole 7/14-day
 * steps from it), which still works when the stored date is stale.
 * Monthly and everything else: pay_day (day-of-month, clamped to the month length)
 * is the primary signal; next_payday == today is the secondary one.
 */
export function isPaydayToday(profile: PaydayProfile | null | undefined, todayUtc: string): boolean {
    if (!profile) return false;
    if (isIrregularPayFrequency(profile.pay_frequency)) return false;

    const cadenceStepDays = cadenceStepDaysFor(profile.pay_frequency);
    if (cadenceStepDays && profile.next_payday) {
        const anchorMs = Date.parse(`${profile.next_payday.slice(0, 10)}T00:00:00Z`);
        const todayMs = Date.parse(`${todayUtc}T00:00:00Z`);
        const daysFromAnchor = Math.round((todayMs - anchorMs) / 86_400_000);
        // % is exact for negative multiples too (-7 % 7 === -0), so a
        // future-dated anchor gates correctly as well.
        return Number.isFinite(daysFromAnchor) && daysFromAnchor % cadenceStepDays === 0;
    }

    const todayDate = new Date(`${todayUtc}T00:00:00Z`);
    const todayDom = todayDate.getUTCDate();
    // Clamp pay_day to the month's length so pay_day 29/30/31 still fires on the last
    // day of short months instead of silently skipping that cycle.
    const daysInMonth = new Date(Date.UTC(
        todayDate.getUTCFullYear(), todayDate.getUTCMonth() + 1, 0,
    )).getUTCDate();
    const paydayDom = typeof profile.pay_day === 'number' ? Math.min(profile.pay_day, daysInMonth) : null;
    const domIsToday = paydayDom != null && paydayDom === todayDom;
    const nextPaydayIsToday = !!profile.next_payday && profile.next_payday.slice(0, 10) === todayUtc;
    return domIsToday || nextPaydayIsToday;
}
