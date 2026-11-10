/**
 * app/assistant/[id].tsx is too heavy to render (same approach as atlasAssistantWiring), so the
 * loading cue and the Refine search wiring are source guards; the amount text is exercised for real.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { formatLimit } from '../components/shopping/offerText';
import { currencyMinorUnitFactor } from '../constants/Currencies';
import { stripIsolates } from '../lib/currencyBidi';
import { refineTemplateFor } from '../lib/shoppingIntent';

const src = readFileSync(join(__dirname, '../app/assistant/[id].tsx'), 'utf8');

describe('thread loading cue', () => {
    it('shows a quiet spinner in the empty list while history loads, not a blank thread', () => {
        const start = src.indexOf('ListEmptyComponent={');
        const block = src.slice(start, src.indexOf('ListHeaderComponent={', start));
        expect(block).toMatch(/threadPending && !sending/);
        expect(block).toContain('assistant-thread-loading');
        expect(block).toContain('<ActivityIndicator');
        // The intro card still waits for the thread, so it does not flash in first.
        expect(block).toMatch(/!sending && openerResolved && !threadPending/);
    });
});

describe('Refine search amount', () => {
    it('uses the shopping text limit format, not the exact-pence one', () => {
        const fn = src.slice(src.indexOf('const handleRefineSearch'), src.indexOf('// Opening an offer'));
        expect(fn).toContain('formatLimit(');
        expect(fn).not.toContain('formatMoneyAnyCurrency');
    });

    it('a whole £50 limit reads "£50" and is isolated', () => {
        const request = { query: 'headphones', currency: 'GBP', priceMax: { minor: 5000, inclusive: true } } as never;
        const tpl = refineTemplateFor(request, (n) => formatLimit(Math.round(n * currencyMinorUnitFactor('GBP')), 'GBP'));
        const amount = (tpl.tokens as Record<string, string>)['{amount}'];
        expect(stripIsolates(amount)).toBe('£50');
        expect(amount).not.toBe('£50');
    });
});
