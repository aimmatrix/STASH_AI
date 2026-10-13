/**
 * notify-runway-daily is cron'd HOURLY and was flag-off with no hour gate or dedupe, so
 * flipping RUNWAY_DAILY_PUSH_ENABLED would have pushed every user with an active runway
 * 24 times a day (audit 12.4). These pin the two guards that make the flip safe:
 * a local-time window and a once-a-day claim that fails closed.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import {
    RUNWAY_PUSH_FIRST_LOCAL_HOUR,
    RUNWAY_PUSH_LAST_LOCAL_HOUR,
    isRunwayPushHour,
    localHour,
    pickOneRunwayPerUser,
} from '../supabase/functions/_shared/runwayDailyPush';

const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

describe('localHour', () => {
    it('reads the hour in the given zone, UTC when none is stored', () => {
        const t = new Date('2026-07-01T07:10:00.000Z');
        expect(localHour(t, null)).toBe(7);
        expect(localHour(t, '')).toBe(7);
        expect(localHour(t, 'Europe/London')).toBe(8); // BST
        expect(localHour(t, 'America/Los_Angeles')).toBe(0);
        expect(localHour(t, 'Asia/Kolkata')).toBe(12); // +5:30
    });

    it('never reads 24 at local midnight and never throws on a junk zone or date', () => {
        expect(localHour(new Date('2026-07-01T00:10:00.000Z'), 'UTC')).toBe(0);
        expect(localHour(new Date('2026-07-01T07:10:00.000Z'), 'Not/AZone')).toBe(7);
        expect(localHour(new Date('nope'), 'UTC')).toBe(-1);
    });

    it('follows the clock change, not a fixed offset', () => {
        // London goes back on 25 Oct 2026: 07:10Z is 08:10 BST the day before and 07:10 GMT after.
        expect(localHour(new Date('2026-10-24T07:10:00.000Z'), 'Europe/London')).toBe(8);
        expect(localHour(new Date('2026-10-26T07:10:00.000Z'), 'Europe/London')).toBe(7);
    });
});

describe('isRunwayPushHour: the hourly cron reaches each user in a 3-hour local window', () => {
    it('opens at 08:00 and closes after 10:59 local', () => {
        expect(RUNWAY_PUSH_FIRST_LOCAL_HOUR).toBe(8);
        expect(RUNWAY_PUSH_LAST_LOCAL_HOUR).toBe(10);
        const at = (hourUtc: number) => new Date(Date.UTC(2026, 6, 1, hourUtc, 10));
        expect(isRunwayPushHour(at(6), 'UTC')).toBe(false);
        expect(isRunwayPushHour(at(7), 'UTC')).toBe(false);
        expect(isRunwayPushHour(at(8), 'UTC')).toBe(true);
        expect(isRunwayPushHour(at(10), 'UTC')).toBe(true);
        expect(isRunwayPushHour(at(11), 'UTC')).toBe(false);
    });

    it('lets exactly three of the 24 hourly runs through for any zone, half-hour offsets included', () => {
        for (const tz of ['UTC', 'Europe/London', 'America/Los_Angeles', 'Asia/Kolkata', 'Australia/Adelaide', 'Pacific/Kiritimati']) {
            let hits = 0;
            for (let h = 0; h < 24; h++) {
                if (isRunwayPushHour(new Date(Date.UTC(2026, 6, 1, h, 10)), tz)) hits++;
            }
            expect([tz, hits]).toEqual([tz, 3]);
        }
    });

    it('does not let the evening or the small hours through', () => {
        expect(isRunwayPushHour(new Date('2026-07-01T20:10:00.000Z'), 'UTC')).toBe(false);
        expect(isRunwayPushHour(new Date('2026-07-01T03:10:00.000Z'), 'UTC')).toBe(false);
    });
});

describe('pickOneRunwayPerUser', () => {
    it('keeps the newest runway per user and every user once', () => {
        const picked = pickOneRunwayPerUser([
            { user_id: 'a', start_date: '2026-06-01', id: 'old' },
            { user_id: 'a', start_date: '2026-06-20', id: 'new' },
            { user_id: 'b', start_date: '2026-06-05', id: 'b1' },
        ]);
        expect(picked.map((r) => r.id).sort()).toEqual(['b1', 'new']);
    });
});

describe('notify-runway-daily wiring', () => {
    const src = read('supabase/functions/notify-runway-daily/index.ts');

    it('stays dormant until the flag is exactly "true", checked after auth', () => {
        const auth = src.indexOf('assertCronAuth(');
        const flag = src.indexOf("RUNWAY_DAILY_PUSH_ENABLED') !== 'true'");
        expect(auth).toBeGreaterThan(-1);
        expect(flag).toBeGreaterThan(auth);
    });

    it('applies the hour window, then claims the day, then sends: in that order', () => {
        const gate = src.indexOf('isRunwayPushHour(now');
        const claim = src.indexOf(".from('runway_daily_push_log')");
        const send = src.indexOf('sendPushAndReconcile(serviceClient');
        expect(gate).toBeGreaterThan(-1);
        expect(claim).toBeGreaterThan(gate);
        expect(send).toBeGreaterThan(claim);
    });

    it('skips a user already claimed today and sends nothing when the log table is missing', () => {
        expect(src).toContain("claimErr.code === '23505'");
        expect(src).toMatch(/isMissingSchema\(claimErr\)[\s\S]{0,120}skipped: 'schema'/);
    });

    it('sends at most one runway per user, not one per runway', () => {
        expect(src).toContain('pickOneRunwayPerUser(live)');
    });
});

describe('runway_daily_push_log migration', () => {
    const sql = read('supabase/migrations/20261010152451_runway_daily_push_log.sql')
        .split('\n').filter((l) => !l.trim().startsWith('--')).join('\n').toLowerCase();

    it('has the unique (user, local day) key the function relies on', () => {
        expect(sql).toContain('unique (user_id, local_date)');
    });

    it('is service-role only', () => {
        expect(sql).toContain('enable row level security');
        expect(sql).toContain('revoke all on public.runway_daily_push_log from public, anon, authenticated');
        expect(sql).not.toMatch(/create policy/);
    });
});
