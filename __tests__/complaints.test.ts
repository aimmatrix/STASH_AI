import {
    COMPLAINT_ISSUES,
    FOS_DEADLINE_DAYS,
    getRightsInfo,
    canEscalate,
    daysUntilEscalation,
    nextStatuses,
    validateComplaintInput,
    toIsoDateOnly,
    ComplaintIssueType,
    ComplaintStatus,
} from '../lib/complaints';

// ─── COMPLAINT_ISSUES catalog ─────────────────────────────────────────────────

describe('COMPLAINT_ISSUES catalog', () => {
    it('contains exactly 8 issues', () => {
        expect(COMPLAINT_ISSUES).toHaveLength(8);
    });

    it('every issue has a non-empty label and promptHint', () => {
        for (const issue of COMPLAINT_ISSUES) {
            expect(issue.label.length).toBeGreaterThan(0);
            expect(issue.promptHint.length).toBeGreaterThan(0);
        }
    });

    it('covers all 8 expected issue types', () => {
        const types = COMPLAINT_ISSUES.map((i) => i.type);
        const expected: ComplaintIssueType[] = [
            'unauthorized_charge',
            'double_charge',
            'subscription_cancellation',
            'unfair_fee',
            'poor_service',
            'billing_error',
            'refund_refused',
            'other',
        ];
        for (const t of expected) {
            expect(types).toContain(t);
        }
    });
});

// ─── FOS_DEADLINE_DAYS constant ───────────────────────────────────────────────

describe('FOS_DEADLINE_DAYS', () => {
    it('is 56', () => {
        expect(FOS_DEADLINE_DAYS).toBe(56);
    });
});

// ─── getRightsInfo — UK ───────────────────────────────────────────────────────

describe('getRightsInfo — UK regions', () => {
    const ukRegions = ['UK', 'GB', 'United Kingdom', 'England', 'Scotland', 'Wales', 'Northern Ireland', 'gb'];

    it.each(ukRegions)('region %s → FOS regulator', (region) => {
        const info = getRightsInfo('unauthorized_charge', region);
        expect(info.regulator).toBe('the Financial Ombudsman Service (FOS)');
    });

    it('UK → responseDeadlineDays is 56', () => {
        const info = getRightsInfo('billing_error', 'UK');
        expect(info.responseDeadlineDays).toBe(56);
    });

    it('UK → escalation mentions Financial Ombudsman Service', () => {
        const info = getRightsInfo('refund_refused', 'GB');
        expect(info.escalation).toContain('Financial Ombudsman Service');
    });

    it('UK → escalation mentions 8 weeks', () => {
        const info = getRightsInfo('unfair_fee', 'England');
        expect(info.escalation).toContain('8 weeks');
    });

    it('UK → rightsSummary is non-empty for every issue type', () => {
        for (const issue of COMPLAINT_ISSUES) {
            const info = getRightsInfo(issue.type, 'UK');
            expect(info.rightsSummary.trim().length).toBeGreaterThan(0);
        }
    });
});

// ─── getRightsInfo — non-UK ───────────────────────────────────────────────────

describe('getRightsInfo — non-UK regions', () => {
    const nonUKRegions = ['US', 'DE', 'AU', 'Canada', 'France', ''];

    it.each(nonUKRegions)('region %s → null regulator', (region) => {
        const info = getRightsInfo('unauthorized_charge', region);
        expect(info.regulator).toBeNull();
    });

    it.each(nonUKRegions)('region %s → null responseDeadlineDays', (region) => {
        const info = getRightsInfo('billing_error', region);
        expect(info.responseDeadlineDays).toBeNull();
    });

    it('non-UK → escalation mentions written record', () => {
        const info = getRightsInfo('other', 'US');
        expect(info.escalation).toContain('written record');
    });

    it('non-UK → rightsSummary is non-empty', () => {
        for (const issue of COMPLAINT_ISSUES) {
            const info = getRightsInfo(issue.type, 'US');
            expect(info.rightsSummary.trim().length).toBeGreaterThan(0);
        }
    });
});

// ─── canEscalate ──────────────────────────────────────────────────────────────

describe('canEscalate', () => {
    const sentAt = '2026-01-01T00:00:00.000Z';

    it('false before 56 days have passed (UK, awaiting_response)', () => {
        // 10 days after sent
        const now = '2026-01-11T00:00:00.000Z';
        expect(canEscalate('awaiting_response', sentAt, now, 'UK')).toBe(false);
    });

    it('false at exactly 55 days (one day short of deadline)', () => {
        const now = '2026-02-25T00:00:00.000Z'; // 55 days later
        expect(canEscalate('awaiting_response', sentAt, now, 'UK')).toBe(false);
    });

    it('true at exactly 56 days (UK, awaiting_response)', () => {
        const now = '2026-02-26T00:00:00.000Z'; // 56 days later
        expect(canEscalate('awaiting_response', sentAt, now, 'UK')).toBe(true);
    });

    it('true after 60 days (UK, awaiting_response)', () => {
        const now = '2026-03-02T00:00:00.000Z'; // 60 days later
        expect(canEscalate('awaiting_response', sentAt, now, 'UK')).toBe(true);
    });

    it('true after 56 days (UK, sent)', () => {
        const now = '2026-02-26T00:00:00.000Z';
        expect(canEscalate('sent', sentAt, now, 'UK')).toBe(true);
    });

    it('false when status is draft regardless of time (UK)', () => {
        const now = '2026-03-10T00:00:00.000Z'; // well past 56 days
        expect(canEscalate('draft', sentAt, now, 'UK')).toBe(false);
    });

    it('false when status is resolved regardless of time (UK)', () => {
        const now = '2026-03-10T00:00:00.000Z';
        expect(canEscalate('resolved', sentAt, now, 'UK')).toBe(false);
    });

    it('false when status is escalated regardless of time (UK)', () => {
        const now = '2026-03-10T00:00:00.000Z';
        expect(canEscalate('escalated', sentAt, now, 'UK')).toBe(false);
    });

    it('false for non-UK region even after 56 days', () => {
        const now = '2026-03-10T00:00:00.000Z';
        expect(canEscalate('awaiting_response', sentAt, now, 'US')).toBe(false);
    });
});

// ─── daysUntilEscalation ──────────────────────────────────────────────────────

describe('daysUntilEscalation', () => {
    it('returns null when no sentAt', () => {
        expect(daysUntilEscalation(null, '2026-03-01T00:00:00.000Z', 'UK')).toBeNull();
    });

    it('returns null for non-UK region', () => {
        expect(daysUntilEscalation('2026-01-01T00:00:00.000Z', '2026-03-01T00:00:00.000Z', 'US')).toBeNull();
    });

    it('returns 46 when sent 10 days ago (UK)', () => {
        const sentAt = '2026-01-01T00:00:00.000Z';
        const now    = '2026-01-11T00:00:00.000Z'; // 10 days later
        expect(daysUntilEscalation(sentAt, now, 'UK')).toBe(46);
    });

    it('returns negative when sent 60 days ago (UK)', () => {
        const sentAt = '2026-01-01T00:00:00.000Z';
        const now    = '2026-03-02T00:00:00.000Z'; // 60 days later
        const result = daysUntilEscalation(sentAt, now, 'UK');
        expect(result).not.toBeNull();
        expect(result!).toBeLessThan(0);
    });

    it('returns 0 at exactly the deadline (UK)', () => {
        const sentAt = '2026-01-01T00:00:00.000Z';
        const now    = '2026-02-26T00:00:00.000Z'; // 56 days later
        expect(daysUntilEscalation(sentAt, now, 'UK')).toBe(0);
    });
});

// ─── nextStatuses ─────────────────────────────────────────────────────────────

describe('nextStatuses', () => {
    it('draft → [sent]', () => {
        expect(nextStatuses('draft')).toEqual(['sent']);
    });

    it('sent → [awaiting_response, resolved]', () => {
        expect(nextStatuses('sent')).toEqual(['awaiting_response', 'resolved']);
    });

    it('awaiting_response → [resolved, escalated]', () => {
        expect(nextStatuses('awaiting_response')).toEqual(['resolved', 'escalated']);
    });

    it('escalated → [resolved]', () => {
        expect(nextStatuses('escalated')).toEqual(['resolved']);
    });

    it('resolved → []', () => {
        expect(nextStatuses('resolved')).toEqual([]);
    });
});

// ─── validateComplaintInput ───────────────────────────────────────────────────

describe('validateComplaintInput', () => {
    it('rejects empty description', () => {
        const result = validateComplaintInput({ issueType: 'billing_error', description: '' });
        expect(result.ok).toBe(false);
        expect(result.error).toBeTruthy();
    });

    it('rejects description shorter than 10 chars', () => {
        const result = validateComplaintInput({ issueType: 'billing_error', description: 'short' });
        expect(result.ok).toBe(false);
    });

    it('rejects unknown issue type', () => {
        const result = validateComplaintInput({ issueType: 'totally_fake', description: 'This is a long enough description to pass.' });
        expect(result.ok).toBe(false);
    });

    it('accepts a valid known type with sufficient description', () => {
        const result = validateComplaintInput({
            issueType: 'unauthorized_charge',
            description: 'I was charged £49.99 without my permission last Tuesday.',
        });
        expect(result.ok).toBe(true);
        expect(result.error).toBeUndefined();
    });

    it('error message is the canonical string from spec', () => {
        const result = validateComplaintInput({ issueType: 'other', description: 'short' });
        expect(result.error).toBe('Add a bit more detail so I can draft a strong complaint.');
    });
});

// ─── toIsoDateOnly — DB-safe date normalisation ───────────────────────────────
// Regression guard for the "date/time field value out of range" (Postgres 22008)
// crash: a UK user typing "23/06/2026" into the old free-text date field sent
// the raw string to a `date` column, which read 23 as the month.

describe('toIsoDateOnly', () => {
    it('passes a valid ISO date through unchanged', () => {
        expect(toIsoDateOnly('2026-06-23')).toBe('2026-06-23');
    });

    it('discards a trailing time component on an ISO datetime', () => {
        expect(toIsoDateOnly('2026-06-23T10:30:00.000Z')).toBe('2026-06-23');
    });

    it('converts UK DD/MM/YYYY to ISO (the exact input that crashed the insert)', () => {
        expect(toIsoDateOnly('23/06/2026')).toBe('2026-06-23');
    });

    it('converts UK DD-MM-YYYY to ISO', () => {
        expect(toIsoDateOnly('05-12-2025')).toBe('2025-12-05');
    });

    it('pads single-digit UK day/month', () => {
        expect(toIsoDateOnly('3/7/2026')).toBe('2026-07-03');
    });

    it('returns null for empty, whitespace, and nullish input', () => {
        expect(toIsoDateOnly('')).toBeNull();
        expect(toIsoDateOnly('   ')).toBeNull();
        expect(toIsoDateOnly(null)).toBeNull();
        expect(toIsoDateOnly(undefined)).toBeNull();
    });

    it('returns null for an impossible ISO date (month 13) rather than passing it on', () => {
        expect(toIsoDateOnly('2026-13-01')).toBeNull();
    });

    it('returns null for an out-of-range or unparseable string instead of throwing', () => {
        expect(toIsoDateOnly('45/45/2026')).toBeNull();
        expect(toIsoDateOnly('99/99/9999')).toBeNull();
        expect(toIsoDateOnly('not a date')).toBeNull();
    });

    it('only ever returns null or a strict YYYY-MM-DD string Postgres will accept', () => {
        const inputs = ['2026-06-23', '23/06/2026', '01-02-2026', 'garbage', '', '13/13/2026', '2026-02-30'];
        for (const v of inputs) {
            const out = toIsoDateOnly(v);
            expect(out === null || /^\d{4}-\d{2}-\d{2}$/.test(out)).toBe(true);
        }
    });
});
