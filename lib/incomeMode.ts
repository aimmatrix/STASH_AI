// Income mode — a first-class concept so STASH works for people who don't get paid
// a salary. Pure logic only (no I/O) so it can be unit-tested and reused on the server.
//
// Data lives on profiles.income_mode + profiles.income_sources
// (migration 20260728120000_income_mode.sql).

export const INCOME_MODES = [
    'salary',
    'irregular',
    'allowance',
    'student',
    'none',
    'unset',
] as const;

export type IncomeMode = (typeof INCOME_MODES)[number];

export const INCOME_SOURCES = [
    'job',
    'pocket_money',
    'student_loan',
    'side_hustle',
    'gifts',
    'benefits',
    'other',
    'nothing_regular',
] as const;

export type IncomeSource = (typeof INCOME_SOURCES)[number];

/** Selecting this deselects everything else, and vice versa. */
export const EXCLUSIVE_INCOME_SOURCE: IncomeSource = 'nothing_regular';

export function isIncomeMode(value: unknown): value is IncomeMode {
    return typeof value === 'string' && (INCOME_MODES as readonly string[]).includes(value);
}

export function isIncomeSource(value: unknown): value is IncomeSource {
    return typeof value === 'string' && (INCOME_SOURCES as readonly string[]).includes(value);
}

/** Drops unknown tags and de-dupes, so junk from the DB can never widen behaviour. */
export function normalizeIncomeSources(sources: unknown): IncomeSource[] {
    if (!Array.isArray(sources)) return [];
    const seen = new Set<IncomeSource>();
    for (const raw of sources) {
        if (isIncomeSource(raw)) seen.add(raw);
    }
    return (INCOME_SOURCES as readonly IncomeSource[]).filter((s) => seen.has(s));
}

/**
 * Applies the exclusivity rule: "It just appears sometimes" can't coexist with a
 * concrete source. Mirrors what the chip UI enforces, so the pure derivation stays
 * correct even for rows written before the UI existed.
 */
export function applyExclusivity(sources: IncomeSource[]): IncomeSource[] {
    const others = sources.filter((s) => s !== EXCLUSIVE_INCOME_SOURCE);
    if (others.length > 0) return others;
    return sources.filter((s) => s === EXCLUSIVE_INCOME_SOURCE);
}

/**
 * Maps the multi-select source tags onto a single mode.
 *
 * job                                         -> salary
 * student_loan (no job)                       -> student
 * pocket_money (no job/loan)                  -> allowance
 * only side_hustle/gifts/benefits/other       -> irregular
 * nothing_regular, or nothing at all          -> none
 */
export function deriveIncomeMode(sources: string[]): IncomeMode {
    const picked = applyExclusivity(normalizeIncomeSources(sources));
    if (picked.length === 0) return 'none';
    if (picked.includes('job')) return 'salary';
    if (picked.includes('student_loan')) return 'student';
    if (picked.includes('pocket_money')) return 'allowance';
    if (picked.includes(EXCLUSIVE_INCOME_SOURCE)) return 'none';
    return 'irregular';
}

/**
 * Existing users have 'unset' and must see no behaviour change until they answer,
 * so 'unset' resolves to salary-like everywhere behaviour branches on the mode.
 */
export function effectiveIncomeMode(mode: IncomeMode | null | undefined): Exclude<IncomeMode, 'unset'> {
    if (!isIncomeMode(mode) || mode === 'unset') return 'salary';
    return mode;
}

/** True once the user has told us money does NOT arrive as a paycheck. */
export function isNonSalaryMode(mode: IncomeMode | null | undefined): boolean {
    return effectiveIncomeMode(mode) !== 'salary';
}

/**
 * Modes where paycheck-shaped surfaces (payday reveal, payday sweep, payday
 * reminders) are meaningless because money has no expected date.
 * `student` and `allowance` keep them: loans and pocket money often land on a
 * known cadence — copy swaps "payday" for "money in". Dated UI still keys off
 * `pay_frequency`; an irregular frequency hides the calendar even when the
 * mode would allow it.
 */
export function suppressesPaydayFeatures(mode: IncomeMode | null | undefined): boolean {
    const effective = effectiveIncomeMode(mode);
    return effective === 'none' || effective === 'irregular';
}

/**
 * True only when payday-shaped copy ("before my next payday", "spread to
 * payday") is safe to show.
 *
 * There are TWO independent reasons a user has no payday, and surfaces keep
 * getting this wrong by checking only one:
 *   · `isNonSalary` — the user TOLD us money doesn't arrive as a paycheck
 *     (pocket money, student loan, gigs, benefits, nothing regular).
 *   · `isStretchMode` — the MATH has no payday. lib/safeToSpend derives it from
 *     shouldUseStretchMode() = irregular pay_frequency AND no income estimate,
 *     so the hero ring divides a pot by a horizon instead of counting down to a
 *     date.
 *
 * They disagree legitimately in both directions — a student on a known monthly
 * loan is non-salary with payday-shaped math, and a freelancer who answered
 * "job" but has an irregular frequency is salary-declared with stretch math —
 * so neither flag alone is a safe gate. `tm()` keys off the persona only, which
 * is right for most copy; anything that names a payday DATE needs this instead.
 */
export function hasPaydayFraming(input: {
    isStretchMode: boolean | null | undefined;
    isNonSalary: boolean | null | undefined;
}): boolean {
    return !input.isStretchMode && !input.isNonSalary;
}

/** Onboarding chip values — round-trip through `toDbPayFrequency`. */
export type OnboardingPayFrequency = 'Weekly' | 'Bi-Weekly' | 'Monthly' | 'Irregular';

/**
 * Sensible first tap for the frequency chips, based on how money reaches them.
 * Pocket money is usually weekly; a job or loan is usually monthly; "it just
 * appears" and gigs start on no set day. The user can change it in one tap.
 */
export function defaultOnboardingPayFrequency(mode: IncomeMode): OnboardingPayFrequency {
    switch (mode) {
        case 'allowance':
            return 'Weekly';
        case 'salary':
        case 'student':
        case 'unset':
            return 'Monthly';
        default:
            return 'Irregular';
    }
}

/** True when the user should be asked (catch-up card / onboarding). */
export function needsIncomeModeAnswer(mode: IncomeMode | null | undefined): boolean {
    return !isIncomeMode(mode) || mode === 'unset';
}

/** One line of context for the AI assistant so it stops assuming salaries. */
export function incomeModeAiContextLine(mode: IncomeMode | null | undefined): string | null {
    switch (effectiveIncomeMode(mode)) {
        case 'none':
            return 'User has no regular income; money arrives irregularly or not at all. Never reference salaries or paydays.';
        case 'irregular':
            return 'User has no salary — income comes from side hustles, gigs, gifts or support and varies month to month. Never reference a salary or a payday.';
        case 'allowance':
            return 'User is supported by pocket money or family, not a salary. Never reference salaries or paydays; talk about what they were given.';
        case 'student':
            return 'User is a student living on loans/grants paid in lump sums, not a monthly salary. Talk in terms of making a lump sum stretch, not paydays.';
        default:
            return null;
    }
}

/** Ordered source tags for the chip UI. Labels/emoji are resolved via i18n at render. */
export const INCOME_SOURCE_ORDER: IncomeSource[] = [
    'job',
    'pocket_money',
    'student_loan',
    'side_hustle',
    'gifts',
    'benefits',
    'nothing_regular',
];

export const INCOME_SOURCE_EMOJI: Record<IncomeSource, string> = {
    job: '💼',
    pocket_money: '👛',
    student_loan: '🎓',
    side_hustle: '⚡',
    gifts: '🎁',
    benefits: '🏛️',
    other: '✨',
    nothing_regular: '🌀',
};

/**
 * Toggles a chip, honouring the exclusivity rule in both directions.
 * Returns a new array in canonical order.
 */
export function toggleIncomeSource(current: IncomeSource[], tapped: IncomeSource): IncomeSource[] {
    const has = current.includes(tapped);
    if (tapped === EXCLUSIVE_INCOME_SOURCE) {
        return has ? [] : [EXCLUSIVE_INCOME_SOURCE];
    }
    const withoutExclusive = current.filter((s) => s !== EXCLUSIVE_INCOME_SOURCE);
    const next = has ? withoutExclusive.filter((s) => s !== tapped) : [...withoutExclusive, tapped];
    return normalizeIncomeSources(next);
}
