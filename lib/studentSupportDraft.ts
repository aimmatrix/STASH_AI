export interface SupportSituation {
    institution: string;
    situation: string;
    paymentDue: string;
    nextFunding: string;
    request: string;
}
/** Keep the student's own words; never invent hardship, eligibility or dates. */
export function buildStudentSupportDraft(input: SupportSituation): string {
    const lines = ['Hello,', '', input.institution.trim() ? `I am a student at ${input.institution.trim()} and would like advice about a funding gap.` : 'I am a student and would like advice about a funding gap.', '', input.situation.trim()];
    if (input.paymentDue.trim()) lines.push(`My upcoming essential payment: ${input.paymentDue.trim()}.`);
    if (input.nextFunding.trim()) lines.push(`My next expected funding: ${input.nextFunding.trim()}.`);
    lines.push('', input.request.trim() ? `The help I would like to discuss: ${input.request.trim()}.` : 'Could you help me understand what support or payment arrangements may be available in my situation?', 'Please let me know what information or supporting documents you need and how I can arrange a confidential conversation.', '', 'Thank you.');
    return lines.join('\n');
}
