import {
    deriveIncomeMode,
    effectiveIncomeMode,
    hasPaydayFraming,
    isNonSalaryMode,
    suppressesPaydayFeatures,
    needsIncomeModeAnswer,
    normalizeIncomeSources,
    toggleIncomeSource,
    incomeModeAiContextLine,
    defaultOnboardingPayFrequency,
    type IncomeSource,
} from '../lib/incomeMode';

describe('deriveIncomeMode', () => {
    it('maps a job to salary, whatever else is picked', () => {
        expect(deriveIncomeMode(['job'])).toBe('salary');
        expect(deriveIncomeMode(['job', 'side_hustle'])).toBe('salary');
        expect(deriveIncomeMode(['gifts', 'job', 'student_loan'])).toBe('salary');
    });

    it('maps a student loan without a job to student', () => {
        expect(deriveIncomeMode(['student_loan'])).toBe('student');
        expect(deriveIncomeMode(['student_loan', 'pocket_money'])).toBe('student');
        expect(deriveIncomeMode(['student_loan', 'side_hustle'])).toBe('student');
    });

    it('maps pocket money without a job or loan to allowance', () => {
        expect(deriveIncomeMode(['pocket_money'])).toBe('allowance');
        expect(deriveIncomeMode(['pocket_money', 'gifts'])).toBe('allowance');
    });

    it('maps only side hustles / gifts / benefits / other to irregular', () => {
        expect(deriveIncomeMode(['side_hustle'])).toBe('irregular');
        expect(deriveIncomeMode(['gifts'])).toBe('irregular');
        expect(deriveIncomeMode(['benefits'])).toBe('irregular');
        expect(deriveIncomeMode(['other'])).toBe('irregular');
        expect(deriveIncomeMode(['side_hustle', 'gifts', 'benefits', 'other'])).toBe('irregular');
    });

    it('maps nothing_regular or an empty selection to none', () => {
        expect(deriveIncomeMode(['nothing_regular'])).toBe('none');
        expect(deriveIncomeMode([])).toBe('none');
    });

    it('ignores nothing_regular when a concrete source is also present', () => {
        // The chip UI makes this impossible, but rows written elsewhere must still derive sanely.
        expect(deriveIncomeMode(['nothing_regular', 'job'])).toBe('salary');
        expect(deriveIncomeMode(['nothing_regular', 'gifts'])).toBe('irregular');
    });

    it('ignores unknown tags', () => {
        expect(deriveIncomeMode(['trust_fund'])).toBe('none');
        expect(deriveIncomeMode(['trust_fund', 'job'])).toBe('salary');
    });
});

describe('normalizeIncomeSources', () => {
    it('drops unknown values, de-dupes and returns canonical order', () => {
        expect(normalizeIncomeSources(['gifts', 'job', 'gifts', 'nope'])).toEqual(['job', 'gifts']);
    });

    it('survives non-array input from the DB', () => {
        expect(normalizeIncomeSources(null)).toEqual([]);
        expect(normalizeIncomeSources('job')).toEqual([]);
        expect(normalizeIncomeSources({ job: true })).toEqual([]);
    });
});

describe('effectiveIncomeMode', () => {
    it('treats unset and junk as salary-like so existing users see no change', () => {
        expect(effectiveIncomeMode('unset')).toBe('salary');
        expect(effectiveIncomeMode(null)).toBe('salary');
        expect(effectiveIncomeMode(undefined)).toBe('salary');
        expect(effectiveIncomeMode('nonsense' as never)).toBe('salary');
    });

    it('passes real modes through', () => {
        expect(effectiveIncomeMode('none')).toBe('none');
        expect(effectiveIncomeMode('student')).toBe('student');
    });
});

describe('isNonSalaryMode', () => {
    it('is false for salary and for unanswered users', () => {
        expect(isNonSalaryMode('salary')).toBe(false);
        expect(isNonSalaryMode('unset')).toBe(false);
        expect(isNonSalaryMode(null)).toBe(false);
    });

    it('is true for every non-salary mode', () => {
        expect(isNonSalaryMode('irregular')).toBe(true);
        expect(isNonSalaryMode('allowance')).toBe(true);
        expect(isNonSalaryMode('student')).toBe(true);
        expect(isNonSalaryMode('none')).toBe(true);
    });
});

describe('suppressesPaydayFeatures', () => {
    it('suppresses payday surfaces when money has no expected date', () => {
        expect(suppressesPaydayFeatures('none')).toBe(true);
        expect(suppressesPaydayFeatures('irregular')).toBe(true);
    });

    it('keeps them for salary, student, allowance and unanswered users', () => {
        expect(suppressesPaydayFeatures('salary')).toBe(false);
        expect(suppressesPaydayFeatures('student')).toBe(false);
        expect(suppressesPaydayFeatures('allowance')).toBe(false);
        expect(suppressesPaydayFeatures('unset')).toBe(false);
        expect(suppressesPaydayFeatures(undefined)).toBe(false);
    });
});

describe('defaultOnboardingPayFrequency', () => {
    it('defaults pocket money to weekly and a job to monthly', () => {
        expect(defaultOnboardingPayFrequency('allowance')).toBe('Weekly');
        expect(defaultOnboardingPayFrequency('salary')).toBe('Monthly');
        expect(defaultOnboardingPayFrequency('student')).toBe('Monthly');
        expect(defaultOnboardingPayFrequency('unset')).toBe('Monthly');
    });

    it('defaults gigs and "just appears" to no set day', () => {
        expect(defaultOnboardingPayFrequency('irregular')).toBe('Irregular');
        expect(defaultOnboardingPayFrequency('none')).toBe('Irregular');
    });
});

describe('needsIncomeModeAnswer', () => {
    it('is true only until the user answers', () => {
        expect(needsIncomeModeAnswer('unset')).toBe(true);
        expect(needsIncomeModeAnswer(null)).toBe(true);
        expect(needsIncomeModeAnswer('salary')).toBe(false);
        expect(needsIncomeModeAnswer('none')).toBe(false);
    });
});

describe('toggleIncomeSource', () => {
    it('adds and removes a normal chip', () => {
        expect(toggleIncomeSource([], 'job')).toEqual(['job']);
        expect(toggleIncomeSource(['job'], 'job')).toEqual([]);
        expect(toggleIncomeSource(['job'], 'gifts')).toEqual(['job', 'gifts']);
    });

    it('deselects everything else when nothing_regular is picked', () => {
        expect(toggleIncomeSource(['job', 'gifts'], 'nothing_regular')).toEqual(['nothing_regular']);
    });

    it('deselects nothing_regular when a normal chip is picked', () => {
        expect(toggleIncomeSource(['nothing_regular'], 'job')).toEqual(['job']);
    });

    it('clears the selection when nothing_regular is tapped twice', () => {
        expect(toggleIncomeSource(['nothing_regular'], 'nothing_regular')).toEqual([]);
    });

    it('keeps canonical order regardless of tap order', () => {
        const taps: IncomeSource[] = ['gifts', 'job', 'benefits'];
        const result = taps.reduce<IncomeSource[]>((acc, tap) => toggleIncomeSource(acc, tap), []);
        expect(result).toEqual(['job', 'gifts', 'benefits']);
    });
});

describe('incomeModeAiContextLine', () => {
    it('returns null for salary-like users so the prompt is unchanged', () => {
        expect(incomeModeAiContextLine('salary')).toBeNull();
        expect(incomeModeAiContextLine('unset')).toBeNull();
    });

    it('tells the assistant not to mention salaries for non-salary users', () => {
        for (const mode of ['none', 'irregular', 'allowance', 'student'] as const) {
            const line = incomeModeAiContextLine(mode);
            expect(line).toBeTruthy();
            expect(line!.toLowerCase()).toContain('salar');
        }
    });
});

describe('hasPaydayFraming', () => {
    // The four quadrants. Neither flag alone is a safe gate for copy that names
    // a payday DATE, and both off-diagonal cases are real users.
    it('allows payday copy only for a salary user with payday math', () => {
        expect(hasPaydayFraming({ isStretchMode: false, isNonSalary: false })).toBe(true);
    });

    it('blocks payday copy for a student on a known monthly loan (non-salary, payday math)', () => {
        expect(hasPaydayFraming({ isStretchMode: false, isNonSalary: true })).toBe(false);
    });

    it('blocks payday copy for a freelancer who answered "job" but has stretch math', () => {
        // The regression this guards: tm() alone returns the SALARY variant here,
        // so the finale chip asked about "my next payday" for a ring the app
        // computed precisely because it has no payday to count to.
        expect(hasPaydayFraming({ isStretchMode: true, isNonSalary: false })).toBe(false);
    });

    it('blocks payday copy when both say no payday', () => {
        expect(hasPaydayFraming({ isStretchMode: true, isNonSalary: true })).toBe(false);
    });

    it('treats null/undefined as "no signal", i.e. payday framing allowed', () => {
        expect(hasPaydayFraming({ isStretchMode: null, isNonSalary: undefined })).toBe(true);
    });
});
