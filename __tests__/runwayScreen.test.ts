// __tests__/runwayScreen.test.ts
//
// The runway screen redesign (app/runway.tsx, components/RunwayDetailSheet.tsx):
//   - the "Last 14 days" chart never shows a future day and keeps today last;
//   - the headline picks the same story the old coach card did (empty pot,
//     then "log today", then pace) so a zero-spend day is never praised;
//   - every new string exists in all eight languages with its {placeholders}.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { STRINGS } from '../constants/i18n/strings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { recentSpendBars, runwayTone, type RunwayDayBar } from '../lib/runway';

function bar(dayIndex: number, extra: Partial<RunwayDayBar> = {}): RunwayDayBar {
    return {
        date: `2026-10-${String(dayIndex).padStart(2, '0')}`,
        dayIndex,
        spent: 10,
        linearDaily: 19.17,
        over: false,
        isFuture: false,
        isToday: false,
        ...extra,
    };
}

describe('recentSpendBars', () => {
    it('keeps the last 14 past days, oldest first, ending on today', () => {
        const strip = [
            ...Array.from({ length: 19 }, (_, i) => bar(i + 1)),
            bar(20, { isToday: true }),
            ...Array.from({ length: 5 }, (_, i) => bar(21 + i, { isFuture: true })),
        ];
        const recent = recentSpendBars(strip);
        expect(recent).toHaveLength(14);
        expect(recent[0].dayIndex).toBe(7);
        expect(recent[recent.length - 1].isToday).toBe(true);
        expect(recent.some(b => b.isFuture)).toBe(false);
    });

    it('returns what there is in the first two weeks', () => {
        const strip = [bar(1), bar(2, { isToday: true }), bar(3, { isFuture: true })];
        expect(recentSpendBars(strip).map(b => b.dayIndex)).toEqual([1, 2]);
    });
});

describe('runwayTone', () => {
    const base = { isBust: false, hasLoggedToday: true, spentToday: 5, pace: 'on_track' as const };

    it('an empty pot wins over everything', () => {
        expect(runwayTone({ ...base, isBust: true, pace: 'ahead' })).toBe('danger');
    });

    it('nothing logged today asks to log instead of praising the pace', () => {
        expect(runwayTone({ ...base, hasLoggedToday: false, spentToday: 0, pace: 'ahead' })).toBe('unlogged');
    });

    it('logged today: behind is a warning, on track or ahead is good', () => {
        expect(runwayTone({ ...base, pace: 'behind' })).toBe('warn');
        expect(runwayTone({ ...base, pace: 'on_track' })).toBe('good');
        expect(runwayTone({ ...base, pace: 'ahead' })).toBe('good');
    });
});

describe('runway screen strings', () => {
    const source = readFileSync(join(__dirname, '..', 'app', 'runway.tsx'), 'utf8')
        + readFileSync(join(__dirname, '..', 'components', 'RunwayDetailSheet.tsx'), 'utf8');
    const used = Array.from(new Set(source.match(/t\('(runway_[a-z_0-9]+)'\)/g) ?? []))
        .map(call => call.slice(3, -2));
    const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
    const en = STRINGS.en as Record<string, string>;

    it('the screen uses keys that exist', () => {
        expect(used.length).toBeGreaterThan(20);
        expect(used.filter(key => !en[key])).toEqual([]);
    });

    it.each(SUPPORTED_LANGUAGE_CODES.filter(code => code !== 'en'))('every key is translated with its placeholders (%s)', code => {
        const table = (STRINGS[code] ?? {}) as Record<string, string | undefined>;
        const problems: string[] = [];
        for (const key of used) {
            const hit = table[key];
            if (!hit) problems.push(`missing ${key}`);
            else if (placeholders(hit) !== placeholders(en[key])) problems.push(`placeholders differ in ${key}`);
        }
        expect(problems).toEqual([]);
    });

    it.each(SUPPORTED_LANGUAGE_CODES.filter(code => code !== 'en'))('the shared sources it reuses are translated (%s)', code => {
        const shared = Array.from(source.matchAll(/translateUiString\('([^']+)'\)/g), m => m[1]);
        expect(shared.sort()).toEqual(['Get help with the funding gap', 'Set aside for bills', 'Spent so far', '{amount} a day']);
        const table = getAutoTranslations(code) ?? {};
        expect(shared.filter(s => !table[s] || table[s] === s || placeholders(table[s]) !== placeholders(s))).toEqual([]);
    });
});
