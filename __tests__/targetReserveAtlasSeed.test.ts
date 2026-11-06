/**
 * The "Talk to Atlas" seed after creating a dated goal quotes the app's own
 * figures. Atlas's server-side detectors run on every user message and cannot
 * tell quoted figures from a question about spending, so wording like "to
 * spend" or a closing "?" put a false "Not yet. £900.00 a day" card under a
 * good reply. Filmed on the simulator, 5 Nov 2026. Without the per-day need
 * in the seed, live Atlas invented £30 a day for a goal that needs £10.71.
 */
import { STRINGS, EN_STRINGS } from '../constants/i18n/strings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { extractPurchase, extractSavingPlan, extractStretch, readPurchaseContext } from '../supabase/functions/_shared/purchaseCheck';

const KEYS = ['target_reserve_atlas_seed_ok', 'target_reserve_atlas_seed_flag'] as const;
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

const CASES: [string, Record<string, string>][] = [
    ['the filmed Lisbon goal', { goal: 'Lisbon with the crew', target: '£900.00', remaining: '£900.00', date: '28 Jan 2027', amount: '£5.36', needed: '£10.71', spare: '£4.20', gap: '£6.51', daily: '£15.20' }],
    ['a goal named after a thing to buy', { goal: 'New trainers', target: '£180.00', remaining: '£120.00', date: '30 Jun 2027', amount: '£1.20', needed: '£2.40', spare: '£1.00', gap: '£1.40', daily: '£21.65' }],
    ['a big target', { goal: 'Dream Home Deposit', target: '£25,000.00', remaining: '£24,500.00', date: 'Dec 2030', amount: '£12.50', needed: '£25.00', spare: '£5.00', gap: '£20.00', daily: '£8.10' }],
];

describe('target reserve Atlas seeds', () => {
    it('never read as a purchase, stretch or saving-plan question, in any language', () => {
        const ctx = readPurchaseContext({ currency_code: 'GBP' });
        const fired: string[] = [];
        for (const lang of SUPPORTED_LANGUAGE_CODES) {
            for (const key of KEYS) {
                for (const [name, vars] of CASES) {
                    const text = fill(STRINGS[lang]?.[key] ?? EN_STRINGS[key], vars);
                    const at = `${lang} / ${key} / ${name}`;
                    if (extractPurchase(text, 'GBP', '2026-11-05', { history: [] })) fired.push(`${at}: purchase`);
                    if (extractStretch(text, 'GBP', '2026-11-05')) fired.push(`${at}: stretch`);
                    if (extractSavingPlan(text, 'GBP', '2026-11-05', ctx, [])) fired.push(`${at}: saving plan`);
                }
            }
        }
        expect(fired).toEqual([]);
    });

    it('carries the real per-day need, so Atlas works from it instead of inventing one', () => {
        for (const lang of SUPPORTED_LANGUAGE_CODES) {
            for (const key of KEYS) {
                const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
                expect(`${lang}/${key}: ${slots(STRINGS[lang]?.[key] ?? EN_STRINGS[key])}`).toBe(`${lang}/${key}: ${slots(EN_STRINGS[key])}`);
                expect(STRINGS[lang]?.[key] ?? EN_STRINGS[key]).toContain('{needed}');
            }
        }
    });

    it('has no question mark in any language: amount plus "?" reads as a priced question', () => {
        for (const lang of SUPPORTED_LANGUAGE_CODES) {
            for (const key of KEYS) {
                expect(`${lang}/${key}: ${/[?؟¿]/.test(STRINGS[lang]?.[key] ?? EN_STRINGS[key])}`).toBe(`${lang}/${key}: false`);
            }
        }
    });
});
