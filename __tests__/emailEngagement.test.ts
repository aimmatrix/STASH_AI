/**
 * supabase/functions/_shared/emailEngagement.ts + resend-webhook's one write:
 * the email.opened / email.clicked → opened_at / clicked_at stamps that the
 * lifecycle message-effect metric (scripts/metrics/lifecycle_message_effect.sql)
 * reads.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { ENGAGEMENT_COLUMNS, engagementStampFor, eventTimestamp } from '../supabase/functions/_shared/emailEngagement';

const NOW = Date.parse('2026-10-02T09:00:00.000Z');

describe('engagementStampFor', () => {
    it('maps opened and clicked to their columns, keyed on data.email_id, at the event time', () => {
        expect(ENGAGEMENT_COLUMNS).toEqual({ 'email.opened': 'opened_at', 'email.clicked': 'clicked_at' });
        expect(engagementStampFor({ type: 'email.clicked', created_at: '2026-10-01T18:30:00.000Z', data: { email_id: ' re_123 ' } }, NOW))
            .toEqual({ kind: 'stamp', column: 'clicked_at', emailId: 're_123', at: '2026-10-01T18:30:00.000Z' });
        expect(engagementStampFor({ type: 'email.opened', created_at: '2026-10-01T18:00:00Z', data: { email_id: 're_9' } }, NOW))
            .toEqual({ kind: 'stamp', column: 'opened_at', emailId: 're_9', at: '2026-10-01T18:00:00.000Z' });
    });

    it('ignores every other event type', () => {
        for (const type of ['email.delivered', 'email.bounced', 'email.complained', 'email.sent', '', undefined]) {
            expect(engagementStampFor({ type, data: { email_id: 're_1' } }, NOW)).toEqual({ kind: 'not_engagement' });
        }
    });

    it('records nothing without an email id', () => {
        for (const data of [undefined, null, {}, { email_id: '' }, { email_id: '   ' }, { email_id: 42 }, 'x']) {
            expect(engagementStampFor({ type: 'email.clicked', data } as Record<string, unknown>, NOW))
                .toEqual({ kind: 'no_email_id', column: 'clicked_at' });
        }
    });

    it('falls back to now for a missing or unreadable event time', () => {
        expect(eventTimestamp({}, NOW)).toBe('2026-10-02T09:00:00.000Z');
        expect(eventTimestamp({ created_at: 'yesterday' }, NOW)).toBe('2026-10-02T09:00:00.000Z');
        expect(eventTimestamp({ created_at: 1234 }, NOW)).toBe('2026-10-02T09:00:00.000Z');
    });
});

describe('resend-webhook writes each stamp once', () => {
    const src = readFileSync(join(__dirname, '../supabase/functions/resend-webhook/index.ts'), 'utf8');
    const record = src.slice(src.indexOf('async function recordEngagement'), src.indexOf('/** Only permanent failures suppress.'));

    it('updates only the matching message, and only while the column is still empty (first event wins)', () => {
        expect(record).toContain(".update({ [stamp.column]: stamp.at })");
        expect(record).toContain(".eq('provider_message_id', stamp.emailId)");
        expect(record).toContain('.is(stamp.column, null)');
    });

    it('acknowledges with 200 on a missing id or a failed write (no Resend retry loop)', () => {
        expect(record).not.toMatch(/status:\s*5\d\d/);
        expect(record.match(/recorded: false/g)?.length).toBe(2);
    });

    it('routes engagement events before the suppression handling', () => {
        const route = src.indexOf("if (engagementStampFor(event).kind !== 'not_engagement') return await recordEngagement(event);");
        expect(route).toBeGreaterThan(-1);
        expect(route).toBeLessThan(src.indexOf('const reason = SUPPRESSING_EVENTS[type];'));
    });
});

describe('scripts/metrics/lifecycle_message_effect.sql', () => {
    const sql = readFileSync(join(__dirname, '../scripts/metrics/lifecycle_message_effect.sql'), 'utf8');
    const body = sql.split('\n').filter((l) => !l.trimStart().startsWith('--')).join('\n');

    it('counts real expenses logged within 48h of each message, by touch, channel and market', () => {
        expect(body).toContain('public.is_real_expense(t.type, t.category, t.is_sample)');
        expect(body).toContain("and t.recorded_at >= msgs.sent_at");
        expect(body).toContain("and t.recorded_at < msgs.sent_at + interval '48 hours'");
        expect(body).toContain('group by rollup(touch_key, channel, market)');
        expect(body).toMatch(/count\(opened_at\) as opened,\s+count\(clicked_at\) as clicked/);
    });

    it('only full windows, no internal accounts, and no email claim that never sent', () => {
        expect(body).toContain("and m.sent_at < now() - interval '48 hours'");
        expect(body).toContain('and not p.is_internal');
        expect(body).toContain("and (m.channel = 'push' or m.email_class is not null)");
        expect(body).not.toMatch(/\bcreated_at\b/);
    });
});
