import { supabase } from './supabase';

export interface StudentStatus {
    eligible: boolean;
    pricingEnabled: boolean;
    email: string | null;
    validUntil: string | null;
    verifiedAt: string | null;
    needsReverification: boolean;
    /** Resolved server-side from the email domain; null when the domain is allowed but unnamed. */
    institution?: string | null;
    graduationYear?: number | null;
}

export { graduationYearOptions, minGraduationYear } from './studentGraduationYear';

// Fresh server time decides eligibility. No persisted client flag grants pricing.
export async function getStudentStatus(): Promise<StudentStatus> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
        const { data, error } = await supabase.rpc('student_verification_status').abortSignal(controller.signal);
        if (error || !data) throw new Error('Could not check student status. Please try again.');
        return data as StudentStatus;
    } finally { clearTimeout(timeout); }
}

export async function studentVerificationAction(body: Record<string, unknown>) {
    const { data, error } = await supabase.functions.invoke('student-verification', { body });
    if (error) {
        let message = 'Verification is unavailable. Please try again.';
        try { message = (await error.context?.json())?.error ?? message; } catch { /* transport error */ }
        throw new Error(message);
    }
    if (data?.error) throw new Error(data.error);
    return data;
}

export function isStudentPackage(pkg: { identifier?: string; product?: { identifier?: string } } | null | undefined): boolean {
    return [pkg?.identifier, pkg?.product?.identifier].some(id => id?.toLowerCase().includes('student'));
}
