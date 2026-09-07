import {
    getWinbackCopy,
    winbackTouchKey,
    winbackSigningPayload,
    WINBACK_TOUCH_PREFIX,
    type WinbackSend,
} from '../supabase/functions/_shared/winbackCopy';
import { timingSafeEqualHex } from '../supabase/functions/_shared/winbackLink';

const SENDS: WinbackSend[] = [1, 2, 3];

describe('getWinbackCopy', () => {
    it('returns complete copy for every rung of the ladder', () => {
        for (const s of SENDS) {
            const c = getWinbackCopy(s, 'Alex');
            expect(c.subject.length).toBeGreaterThan(0);
            expect(c.heading.length).toBeGreaterThan(0);
            expect(c.paragraphs.length).toBeGreaterThan(0);
            expect(c.cta.length).toBeGreaterThan(0);
        }
    });

    it('never renders a null or undefined name', () => {
        for (const s of SENDS) {
            for (const name of [null, undefined, '', '   ']) {
                const joined = getWinbackCopy(s, name).paragraphs.join(' ');
                expect(joined).toContain('Hi there');
                expect(joined).not.toContain('null');
                expect(joined).not.toContain('undefined');
            }
        }
    });

    it('uses the name when there is one', () => {
        expect(getWinbackCopy(1, 'Alex').paragraphs[0]).toContain('Hi Alex');
    });

    it('gets shorter as the ladder escalates', () => {
        // Someone who ignored two emails will not read a longer third one.
        const len = (s: WinbackSend) => getWinbackCopy(s, 'Alex').paragraphs.join(' ').length;
        expect(len(2)).toBeLessThan(len(1));
        expect(len(3)).toBeLessThan(len(1));
    });

    it('states the offer on the first send', () => {
        const joined = getWinbackCopy(1, null).paragraphs.join(' ').toLowerCase();
        expect(joined).toContain('free');
        expect(joined).toMatch(/month/);
    });

    it('says the final send is final', () => {
        const joined = getWinbackCopy(3, null).paragraphs.join(' ').toLowerCase();
        expect(joined).toContain('last time');
    });
});

describe('winbackTouchKey', () => {
    it('keys each rung distinctly under one prefix', () => {
        const keys = SENDS.map(winbackTouchKey);
        expect(new Set(keys).size).toBe(3);
        for (const k of keys) expect(k.startsWith(`${WINBACK_TOUCH_PREFIX}:`)).toBe(true);
    });

    it('matches the SQL LIKE pattern the cohort and the re-arm trigger use', () => {
        // Both `get_winback_cohort` and `clear_inactivity_claims_on_active`
        // select these rows with LIKE 'winback\_monthly:%'. If the key shape
        // drifts, the 3-send cap and the per-episode re-arm both silently stop
        // working — the cap by over-sending, the re-arm by never re-arming.
        for (const s of SENDS) expect(winbackTouchKey(s)).toMatch(/^winback_monthly:[123]$/);
    });
});

describe('winbackSigningPayload', () => {
    it('is domain-separated from the bare user id', () => {
        // lifecycle-unsubscribe signs the bare id. If this payload were the
        // same, an unsubscribe URL could be replayed against the endpoint that
        // grants a month of Pro.
        const id = '11111111-2222-3333-4444-555555555555';
        expect(winbackSigningPayload(id)).not.toBe(id);
        expect(winbackSigningPayload(id)).toContain(id);
    });
});

describe('timingSafeEqualHex', () => {
    it('matches identical hex and rejects everything else', () => {
        expect(timingSafeEqualHex('abcd', 'abcd')).toBe(true);
        expect(timingSafeEqualHex('abcd', 'abce')).toBe(false);
        expect(timingSafeEqualHex('abcd', 'abc')).toBe(false);
        expect(timingSafeEqualHex('', '')).toBe(true);
    });
});
