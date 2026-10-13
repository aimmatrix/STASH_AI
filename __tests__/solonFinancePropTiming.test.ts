import fs from 'fs';
import path from 'path';

// Read as source: importing lib/solonCall drags in the native audio modules.
const constant = (name: string) => {
    const m = fs.readFileSync(path.join(__dirname, '../lib/solonCall.ts'), 'utf8').match(new RegExp(`export const ${name} = ([\\d_]+);`));
    return Number((m?.[1] ?? '').replace(/_/g, ''));
};
const FINANCE_PROP_DELAY_MS = constant('FINANCE_PROP_DELAY_MS');
const THINKING_FILLER_DELAY_MS = constant('THINKING_FILLER_DELAY_MS');
const callSource = fs.readFileSync(path.join(__dirname, '../app/solon-call.tsx'), 'utf8');

describe('finance prop comes out for the whole lookup', () => {
    it('does not wait for the spoken filler', () => {
        expect(FINANCE_PROP_DELAY_MS).toBeGreaterThan(0);
        expect(FINANCE_PROP_DELAY_MS).toBeLessThan(THINKING_FILLER_DELAY_MS);
    });
    it('is armed when the brain turn starts and cleared with the filler timer', () => {
        expect(callSource).toMatch(/financePropTimerRef\.current = setTimeout\([\s\S]*?setCheckingFinances\(true\)[\s\S]*?FINANCE_PROP_DELAY_MS\)/);
        const clear = callSource.match(/const clearFillerTimer = useCallback\(\(\) => \{[\s\S]*?\}, \[\]\);/);
        expect(clear?.[0]).toContain('financePropTimerRef');
    });
});
