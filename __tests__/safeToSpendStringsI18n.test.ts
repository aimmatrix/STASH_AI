/**
 * Wiring guard for the 2026-09-29 safe-to-spend copy (hero zero states, "why this
 * number" sheet, goal-hold footnote, 'Allowance unavailable'). Lookup is an EXACT
 * source-string match, so a key drift ("payday" vs "pay day") ships fine and
 * silently shows English. Assert every source resolves through the MERGED table
 * in every non-English language, keeps its placeholders, and that the hero's
 * source strings are all covered.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { SAFE_TO_SPEND_TRANSLATIONS, SAFE_TO_SPEND_UI_STRINGS } from '../constants/i18n/safeToSpendStrings';
import { WEEKLY_SAFE_TO_SPEND_UI_STRINGS } from '../constants/i18n/weeklySafeToSpendStrings';
import { ASSUMED_LABEL } from '../lib/safeToSpendBreakdown';

const LANGS = SUPPORTED_LANGUAGE_CODES.filter(code => code !== 'en');
const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');

/** Sources the screens pass through translateUiString / <Text> that already existed. */
const EXISTING = ['of {amount}/day', 'Upcoming bills', 'Close', 'Tomorrow', 'From tomorrow: {amount}/day', '÷ {days} days', 'Before rent and bills', 'Short by {amount} until {date}.'];

describe('safe-to-spend strings', () => {
    it.each(LANGS)('every new source resolves, translated, with its placeholders (%s)', code => {
        const table = AUTO_TRANSLATIONS[code] ?? {};
        const problems: string[] = [];
        for (const key of [...SAFE_TO_SPEND_UI_STRINGS, ...EXISTING]) {
            const hit = table[key];
            if (!hit || hit === key) problems.push(`${code}: missing "${key}"`);
            else if (placeholders(hit) !== placeholders(key)) problems.push(`${code}: placeholders differ in "${key}" → "${hit}"`);
        }
        expect(problems).toEqual([]);
    });

    it('the module covers every language and the same sources in each', () => {
        for (const code of LANGS) {
            expect(Object.keys(SAFE_TO_SPEND_TRANSLATIONS[code] ?? {}).sort()).toEqual([...SAFE_TO_SPEND_UI_STRINGS].sort());
        }
    });

    it('every literal source the hero and sheet translate is covered', () => {
        const files = ['components/BalanceHeader.tsx', 'components/SafeToSpendWhySheet.tsx'];
        // The weekly hero's own sources live in weeklySafeToSpendStrings.ts (weeklySafeToSpendI18n.test.ts).
        const known = new Set([...SAFE_TO_SPEND_UI_STRINGS, ...WEEKLY_SAFE_TO_SPEND_UI_STRINGS, ...EXISTING]);
        const used = files.flatMap(f => {
            const src = readFileSync(join(__dirname, '..', f), 'utf8');
            return [...src.matchAll(/translateUiString\(\s*'([^']+)'\s*\)/g)].map(m => m[1]);
        });
        // Only the sources THIS pass added (older ones are covered by other modules).
        const mine = used.filter(u => !/^(Balance|Cash after|Budget left after)/.test(u)).filter(u => /payday|Set a monthly budget|Budget used up|covering upcoming|No cash left|Holding \{amount\}|Daily safe to spend, |Stretch per day, |÷ 1 day|\{amount\}\/day$/.test(u));
        expect(mine.length).toBeGreaterThan(8);
        expect(mine.filter(u => !known.has(u))).toEqual([]);
    });

    it('B12: the a11y labels are translated templates, never English template literals', () => {
        const src = readFileSync(join(__dirname, '..', 'components/BalanceHeader.tsx'), 'utf8');
        expect(src).not.toMatch(/accessibilityLabel=\{`(Update|Show|\$\{loggingStreak\})/);
        expect(src).not.toContain('`, page ${');
        expect(src).not.toMatch(/`\$\{p\.label\}, (balance hidden|over limit|available credit|savings balance|overdrawn|\$\{amountSpoken\} per day)/);
        for (const source of [', page {n} of {total}', '{days} day logging streak', 'Update {wallet} balance', 'Show {label}', '{label}, balance hidden']) {
            expect(src).toContain(source);
            expect(SAFE_TO_SPEND_UI_STRINGS).toContain(source);
        }
    });

    it('every breakdown row label is a translated source (incl. the pre-logging pace line, all languages)', () => {
        const src = readFileSync(join(__dirname, '..', 'lib/safeToSpendBreakdown.ts'), 'utf8');
        const labels = [...src.matchAll(/label:\s*(?:name \? )?'([^']+)'(?: : '([^']+)')?/g)].flatMap(m => [m[1], m[2]]).filter(Boolean) as string[];
        // The assumed-days label carries an apostrophe, so it is a named constant
        // rather than an inline 'quoted' literal — read it the same way.
        labels.push(ASSUMED_LABEL);
        expect(labels).toContain("Days you didn't log are counted at your usual pace");
        const known = new Set([...SAFE_TO_SPEND_UI_STRINGS, ...EXISTING]);
        expect(labels.filter(l => !known.has(l) && !AUTO_TRANSLATIONS.de?.[l])).toEqual([]);
        for (const code of LANGS) {
            const hit = AUTO_TRANSLATIONS[code]?.[ASSUMED_LABEL];
            expect(hit && hit !== ASSUMED_LABEL).toBeTruthy();
            const bills = AUTO_TRANSLATIONS[code]?.['Your bills are more than your budget this cycle'];
            expect(bills && bills !== 'Your bills are more than your budget this cycle').toBeTruthy();
        }
    });

    it('the old per-day goal note is gone from the hero (it quoted hold ÷ cycle days, not what the ring deducts)', () => {
        const src = readFileSync(join(__dirname, '..', 'components/BalanceHeader.tsx'), 'utf8');
        expect(src).not.toContain('set aside today');
        expect(src).toContain('Holding {amount} for {goal} until payday');
    });
});
