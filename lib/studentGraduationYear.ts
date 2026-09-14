// Pure helpers, kept free of the Supabase client so screens and tests can import them cheaply.

/** Mirrors student_min_graduation_year(): from 1 September the current calendar year is over. */
export function minGraduationYear(now: Date = new Date()): number {
    return now.getUTCFullYear() + (now.getUTCMonth() >= 8 ? 1 : 0);
}

/** The years a current student can graduate in; the server rejects anything outside this range. */
export function graduationYearOptions(now: Date = new Date()): number[] {
    const first = minGraduationYear(now);
    return Array.from({ length: 8 }, (_, i) => first + i);
}
