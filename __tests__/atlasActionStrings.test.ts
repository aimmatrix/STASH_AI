/**
 * constants/i18n/atlasActionStrings.ts — the proposals v2 and affordability
 * card copy. Every language carries every key, placeholders survive verbatim,
 * and every string affordabilityCardCopy can return has a translation (a
 * missing key would silently render English in seven languages).
 */
import { ATLAS_ACTION_TRANSLATIONS } from '../constants/i18n/atlasActionStrings';
import { LANGUAGES } from '../constants/i18n/languages';
import { affordabilityCardCopy, parseAffordabilityResult, type AffordabilityResultV1 } from '../lib/affordabilityResult';

const tokens = (s: string) => (s.match(/\{[a-z]+\}/g) ?? []).sort();
const englishKeys = Object.keys(ATLAS_ACTION_TRANSLATIONS.de ?? {});

it('covers every non-English app language with the same keys', () => {
    const codes = LANGUAGES.map((l) => l.code).filter((c) => c !== 'en');
    expect(Object.keys(ATLAS_ACTION_TRANSLATIONS).sort()).toEqual([...codes].sort());
    for (const code of codes) {
        const table = ATLAS_ACTION_TRANSLATIONS[code] ?? {};
        expect(Object.keys(table).sort()).toEqual([...englishKeys].sort());
        for (const [en, translated] of Object.entries(table)) {
            expect(translated.trim()).not.toBe('');
            expect(tokens(translated)).toEqual(tokens(en));
        }
    }
});

it('translates every line the affordability card can show', () => {
    const base = {
        version: 1, verdict: 'yes', currency: 'GBP', item: 'shoes', price: 60, per: 'once',
        split_ways: null, your_share: null, window: 'today', window_days: 1, window_budget: 80,
        left_after: 20, per_day_after: 18.5, ceiling: 150, next_money_date: null,
        wait_until: null, daily_impact: null, yearly_cost: null, reason_code: 'x',
    };
    const variants: Record<string, unknown>[] = [
        {},
        { per_day_after: null },
        { verdict: 'yes_if', wait_until: '2026-09-26' },
        { verdict: 'yes_if' },
        { verdict: 'not_yet', price: 200, left_after: null },
        { verdict: 'not_yet', per: 'week', daily_impact: 10, yearly_cost: 520 },
        { split_ways: 2, your_share: 30 },
        ...['today', 'weekend', 'until_next_money', 'unspecified', 'date']
            .map((window) => ({ verdict: 'no_price', price: null, window })),
    ];
    const lines = new Set<string>();
    for (const over of variants) {
        const copy = affordabilityCardCopy(parseAffordabilityResult({ ...base, ...over }) as AffordabilityResultV1);
        for (const s of [copy.headline, copy.caption, copy.reason]) if (s) lines.add(s);
    }
    // 'today' is a long-standing catalogue key (constants/i18n/strings.ts).
    lines.delete('today');
    for (const line of lines) expect(englishKeys).toContain(line);
});
