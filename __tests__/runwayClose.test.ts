/**
 * notify-runway-daily closes runways that ended while their owner was away.
 * The rule that matters: the server NEVER decides how a stretch went. It writes
 * status 'completed' with outcome NULL ("ended, outcome unknown"), only after the
 * owner's own calendar has passed the end date, and only behind the existing flag.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { STRINGS } from '../constants/i18n/strings';
import {
    ENDED_RUNWAY_PATCH,
    RUNWAY_CLOSE_GRACE_DAYS,
    isRunwayEndedLocally,
    pickEndedRunwayIds,
} from '../supabase/functions/_shared/runwayClose';

const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

describe('what the server writes', () => {
    it('is completed with a NULL outcome, never made_it or ran_out', () => {
        expect(ENDED_RUNWAY_PATCH).toEqual({ status: 'completed', outcome: null });
    });

    it('closeEndedRunways writes only that patch, and only on rows still active', () => {
        const src = read('supabase/functions/notify-runway-daily/index.ts');
        const body = src.slice(src.indexOf('async function closeEndedRunways'), src.indexOf('// ─── Handler'));
        expect(body).toContain('.update(ENDED_RUNWAY_PATCH)');
        expect(body).toContain(".eq('status', 'active')");
        expect(body).not.toMatch(/made_it|ran_out|outcome:/);
        const shared = read('supabase/functions/_shared/runwayClose.ts');
        // The word may appear in comments explaining the rule, never as a written value.
        expect(shared).not.toMatch(/outcome:\s*['"]/);
    });

    it('runs behind the existing flag, not before it', () => {
        const src = read('supabase/functions/notify-runway-daily/index.ts');
        const flag = src.indexOf("Deno.env.get('RUNWAY_DAILY_PUSH_ENABLED') !== 'true'");
        const call = src.indexOf('await closeEndedRunways(serviceClient, now)');
        expect(flag).toBeGreaterThan(0);
        expect(call).toBeGreaterThan(flag);
    });
});

describe('ended in the owner\'s own calendar, after a 7-day grace period', () => {
    // 15 Jul 2026 is the last day of the stretch.
    it('the grace period is 7 days', () => {
        expect(RUNWAY_CLOSE_GRACE_DAYS).toBe(7);
    });

    it('leaves a runway alone on its last day, the day after, and through day 7 after', () => {
        for (const iso of ['2026-07-15T23:00:00Z', '2026-07-16T00:30:00Z', '2026-07-18T12:00:00Z', '2026-07-22T23:59:00Z']) {
            expect(isRunwayEndedLocally('2026-07-15', new Date(iso), null)).toBe(false);
        }
    });

    it('closes only once the end date is MORE than 7 days behind (8th day onward)', () => {
        expect(isRunwayEndedLocally('2026-07-15', new Date('2026-07-23T00:00:00Z'), null)).toBe(true);
        expect(isRunwayEndedLocally('2026-07-15', new Date('2026-08-30T12:00:00Z'), null)).toBe(true);
    });

    it('follows the user\'s timezone at the boundary, not the server\'s UTC date', () => {
        // 02:00Z on 23 Jul: already the 23rd in London (03:00), still the 22nd in Los Angeles (19:00).
        const now = new Date('2026-07-23T02:00:00Z');
        expect(isRunwayEndedLocally('2026-07-15', now, 'Europe/London')).toBe(true);
        expect(isRunwayEndedLocally('2026-07-15', now, 'America/Los_Angeles')).toBe(false);
        // A user with no stored zone is judged in UTC: 23rd, so closable.
        expect(isRunwayEndedLocally('2026-07-15', now, null)).toBe(true);
    });

    it('a missing timezone can no longer end a runway on the owner\'s real last day', () => {
        // The old rule: UTC said "16 Jul" at 00:30Z while a Los Angeles owner was still on the 15th.
        const now = new Date('2026-07-16T00:30:00Z');
        expect(isRunwayEndedLocally('2026-07-15', now, null)).toBe(false);
        expect(isRunwayEndedLocally('2026-07-15', now, 'America/Los_Angeles')).toBe(false);
    });

    it('falls back to UTC for an unknown zone, and ignores malformed dates', () => {
        const now = new Date('2026-07-30T00:30:00Z');
        expect(isRunwayEndedLocally('2026-07-15', now, '')).toBe(true);
        expect(isRunwayEndedLocally('2026-07-15', now, 'Not/AZone')).toBe(true);
        expect(isRunwayEndedLocally('', now, null)).toBe(false);
        expect(isRunwayEndedLocally('garbage', now, null)).toBe(false);
        expect(isRunwayEndedLocally(null, now, null)).toBe(false);
    });

    it('picks only the runways past the grace period, in the right owners\' calendars', () => {
        const now = new Date('2026-07-23T02:00:00Z');
        const rows = [
            { id: 'london', user_id: 'u-london', end_date: '2026-07-15', status: 'active' },
            { id: 'la', user_id: 'u-la', end_date: '2026-07-15', status: 'active' },
            { id: 'old-utc', user_id: 'u-none', end_date: '2026-07-01', status: 'active' },
            { id: 'recent', user_id: 'u-none', end_date: '2026-07-20', status: 'active' },
            { id: 'running', user_id: 'u-none', end_date: '2026-08-20', status: 'active' },
            { id: 'already', user_id: 'u-london', end_date: '2026-07-01', status: 'completed' },
        ];
        const tz = new Map<string, string | null>([['u-london', 'Europe/London'], ['u-la', 'America/Los_Angeles']]);
        expect(pickEndedRunwayIds(rows, tz, now)).toEqual(['london', 'old-utc']);
    });

    it('the function\'s candidate query is bounded by the same grace period', () => {
        const src = read('supabase/functions/notify-runway-daily/index.ts');
        expect(src).toContain('RUNWAY_CLOSE_GRACE_DAYS');
        expect(src).toMatch(/more than 7 days/i);
    });
});

describe('runway_* translations for the new ending and top-up copy', () => {
    const KEYS = [
        'runway_topup_body', 'runway_made_it_topups', 'runway_unknown_title', 'runway_unknown_body',
        'runway_unknown_cta', 'runway_ran_out_title_plain', 'runway_ran_out_leak', 'runway_start_another',
    ] as const;
    const LANGS = ['en', 'de', 'fr', 'es', 'it', 'nl', 'tr', 'ar'] as const;

    it.each(LANGS)('%s has every key, with the right {tokens}', (lang) => {
        const dict = STRINGS[lang] as Record<string, string | undefined>;
        for (const key of KEYS) expect(typeof dict[key]).toBe('string');
        expect(dict.runway_topup_body).toContain('{date}');
        expect(dict.runway_made_it_topups).toContain('{topups}');
        expect(dict.runway_ran_out_leak).toContain('{amount}');
        expect(dict.runway_ran_out_leak).toContain('{category}');
    });

    it('English wording is the agreed copy', () => {
        expect(STRINGS.en.runway_topup_title).toBe('{amount} landed');
        expect(STRINGS.en.runway_topup_body).toBe('Add it to this stretch? Your end date stays {date}.');
        expect(STRINGS.en.runway_topup_accept).toBe('Add it');
        expect(STRINGS.en.runway_topup_decline).toBe('Keep it separate');
        expect(STRINGS.en.runway_unknown_title).toBe('Your stretch ended');
        expect(STRINGS.en.runway_unknown_body).toBe('Check your balance to see how it went.');
        expect(STRINGS.en.runway_unknown_cta).toBe('Check my balance');
        expect(STRINGS.en.runway_start_another).toBe('Plan my next stretch');
        expect(STRINGS.en.runway_ran_out_leak).toBe('Biggest category: {amount} {category}');
        expect(STRINGS.en.runway_made_it_body).toBe('You made {amount} last {days} days.');
    });
});
