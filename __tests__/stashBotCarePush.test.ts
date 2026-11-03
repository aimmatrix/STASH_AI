/**
 * Stash Bot care pushes (supabase/functions/_shared/stashBotCare.ts): who is due what, once, at
 * 18:00 local, at most one a day, and the words in every language with the tokens filled and no
 * money on the lock screen.
 */
import { CARE_COPY, CARE_SEND_HOUR, type CareRow, careCopy, dueCareTouch } from '../supabase/functions/_shared/stashBotCare';

const now = new Date('2026-11-05T18:10:00Z');
const row = (over: Partial<CareRow> = {}): CareRow => ({
    user_id: 'u1', bot_name: 'Pip', language: 'en', tz: 'Europe/London', local_hour: CARE_SEND_HOUR, local_today: '2026-11-05',
    state: 'alive', days_idle: 3, ref_date: '2026-11-02', rescue_until: null, off_dies_at: null, spare_waiting: true, pushed_today: false,
    ...over,
});

describe('dueCareTouch', () => {
    it.each([[3, 'low3'], [5, 'low5'], [6, 'low6']])('idle day %i → %s, opens logging', (days, kind) => {
        expect(dueCareTouch(row({ days_idle: days }), now)).toEqual({ kind, key: `stash_bot:${kind}:2026-11-02`, target: 'log' });
    });

    it('day 6 with no spare left warns that tomorrow is final', () => {
        expect(dueCareTouch(row({ days_idle: 6, spare_waiting: false }), now)?.kind).toBe('low6_final');
    });

    it.each([0, 1, 2, 4])('idle day %i sends nothing', (days) => {
        expect(dueCareTouch(row({ days_idle: days }), now)).toBeNull();
    });

    it('only in the 18:00 local hour, and never twice in a day', () => {
        expect(dueCareTouch(row({ local_hour: 17 }), now)).toBeNull();
        expect(dueCareTouch(row({ pushed_today: true }), now)).toBeNull();
    });

    it('dying: first evening says it ran out, the last evening is the last call; both open the bot', () => {
        const first = dueCareTouch(row({ state: 'dying', days_idle: 7, ref_date: '2026-11-05', rescue_until: '2026-11-07T00:00:00Z' }), now);
        expect(first).toEqual({ kind: 'dying', key: 'stash_bot:dying:2026-11-05', target: 'stash' });
        const last = dueCareTouch(row({ state: 'dying', days_idle: 7, ref_date: '2026-11-05', rescue_until: '2026-11-06T00:00:00Z' }), now);
        expect(last?.kind).toBe('dying_last');
        expect(dueCareTouch(row({ state: 'dying', ref_date: '2026-11-05', rescue_until: '2026-11-05T18:00:00Z' }), now)).toBeNull();
    });

    it('switched off: day 1 and day 12 only, and nothing once the deadline has passed', () => {
        const off = (days: number, dies = '2026-11-15T10:00:00Z') => dueCareTouch(row({ state: 'off', days_idle: days, ref_date: '2026-11-01', off_dies_at: dies }), now);
        expect(off(1)).toEqual({ kind: 'off_start', key: 'stash_bot:off_start:2026-11-01', target: 'dashboard' });
        expect(off(12)?.kind).toBe('off_ending');
        for (const d of [0, 2, 7, 13]) expect(off(d)).toBeNull();
        expect(off(1, '2026-11-05T00:00:00Z')).toBeNull();
    });

    it('each key names its episode, so the same warning never goes twice for one stretch', () => {
        const a = dueCareTouch(row({ days_idle: 3, ref_date: '2026-11-02' }), now)!;
        const b = dueCareTouch(row({ days_idle: 3, ref_date: '2026-11-09' }), now)!;
        expect(a.key).not.toBe(b.key);
    });
});

describe('careCopy', () => {
    const kinds = Object.keys(CARE_COPY.en) as (keyof typeof CARE_COPY.en)[];

    it('every language has every push, with the same tokens', () => {
        for (const [lang, cat] of Object.entries(CARE_COPY)) {
            for (const k of kinds) {
                for (const part of ['title', 'body'] as const) {
                    const en = (CARE_COPY.en[k][part].match(/\{\w+\}/g) ?? []).sort();
                    expect({ lang, k, part, tokens: (cat[k][part].match(/\{\w+\}/g) ?? []).sort() }).toEqual({ lang, k, part, tokens: en });
                }
            }
        }
    });

    it('fills the name, date and time; no token or money is left on the lock screen', () => {
        for (const lang of Object.keys(CARE_COPY)) {
            for (const k of kinds) {
                const c = careCopy(k, { bot_name: 'Pip', language: lang, tz: 'Europe/London', rescue_until: '2026-11-07T00:00:00Z', off_dies_at: '2026-11-15T10:00:00Z' });
                expect(`${c.title} ${c.body}`).not.toMatch(/\{\w+\}|£|\$|€/);
                expect(`${c.title} ${c.body}`).toContain('Pip');
            }
        }
        expect(careCopy('off_ending', { bot_name: 'Pip', language: 'en', tz: 'Europe/London', rescue_until: null, off_dies_at: '2026-11-15T10:00:00Z' }).body)
            .toBe('Pip shuts down for good on 15 Nov. Pro switches it back on.');
    });

    it('an unknown language falls back to English, and a blank name to Stash Bot', () => {
        expect(careCopy('low3', { bot_name: ' ', language: 'pt-BR', tz: null, rescue_until: null, off_dies_at: null }).title).toBe('Stash Bot is getting low');
    });
});
