/**
 * Source-scan guards for app/assistant/[id].tsx (too heavy to render): the
 * typed-chat context must keep an unknown currency unknown (never '$' / USD),
 * forward each subscription's currency, never gate hand-offs on a non-empty
 * symbol, and format the opener / hand-off amounts in the currency's own
 * minor unit.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const src = readFileSync(join(__dirname, '../app/assistant/[id].tsx'), 'utf8');
const between = (a: string, b: string) => {
    const i = src.indexOf(a);
    expect(i).toBeGreaterThan(-1);
    const j = src.indexOf(b, i);
    expect(j).toBeGreaterThan(i);
    return src.slice(i, j);
};

describe('fetchContext currency', () => {
    const fetchCtx = () => between('const fetchContextImpl = useCallback(', 'const fetchContext = useCallback(');

    it('never falls back to USD or $', () => {
        const body = fetchCtx();
        expect(body).not.toMatch(/\?\? 'USD'/);
        expect(body).not.toMatch(/\?\? '\$'/);
    });

    it('resolves the profile pair with resolveCurrencyPair (unknown stays unknown)', () => {
        const body = fetchCtx();
        expect(src).toMatch(/import \{ resolveCurrencyPair \} from '\.\.\/\.\.\/lib\/currencyPair';/);
        expect(body).toContain('resolveCurrencyPair(profile?.currency_symbol, profile?.currency_code)');
        expect(body).toMatch(/currencySymbol: homeCurrency\.symbol,/);
        expect(body).toMatch(/currencyCode: homeCurrency\.code,/);
    });

    it('does not build a home-currency spending review for an unknown currency', () => {
        const body = fetchCtx();
        expect(body).toMatch(/spendingReviewThreeMonths: historyResult\.error \|\| !homeCurrency\.code \? undefined/);
        expect(body).toMatch(/spendingReview: historyResult\.error \|\| !homeCurrency\.code \? undefined/);
    });

    it('selects and forwards subscription currency_code', () => {
        const body = fetchCtx();
        expect(body).toContain(".select('merchant, amount, cycle, currency_code')");
        expect(body).toMatch(/cycle: s\.cycle \|\| 'monthly',\s*\n\s*currency_code: \(s as \{ currency_code\?: string \| null \}\)\.currency_code \?\? null,/);
        expect(src).toMatch(/subscriptions: \{ merchant: string; amount: number; cycle: string; currency_code\?: string \| null \}\[\];/);
    });
});

describe('hand-off effect and opener', () => {
    it('waits for the context, not for a non-empty symbol', () => {
        const eff = between('const handoffSeenRef', 'Fire the queued ask once');
        expect(eff).not.toContain('if (!symbol) return');
        expect(eff).toContain('if (!context) return;');
        expect(eff).toMatch(/currencySymbol: symbol \?\? '',\s*currencyCode: context\.currencyCode/);
    });

    it('the opener formats safe-to-spend with the currency fraction digits', () => {
        const eff = between('Show Atlas opening suggestion', 'const openerMsg');
        expect(eff).not.toMatch(/\.toFixed\(2\)/);
        expect(eff).toContain('formatPlainAmount(n, { symbol: context.currencySymbol, code: context.currencyCode })');
        expect(eff).toContain('money(week.left)');
        expect(eff).toContain('money(safe)');
    });
});
