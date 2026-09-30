/**
 * Audit 2026-09-29 — home-screen wiring pins that a full screen render would
 * make prohibitively heavy (app/(tabs)/index.tsx is ~4k lines).
 */
import fs from 'fs';
import path from 'path';

const index = fs.readFileSync(path.join(__dirname, '..', 'app', '(tabs)', 'index.tsx'), 'utf8');

describe('"why this number" sheet (audit P3)', () => {
    it('closes when the breakdown disappears while it is open, so it cannot re-open on its own later', () => {
        // The presence flag is derived from the same data the sheet renders from…
        expect(index).toMatch(/const whyBreakdownPresent = !!data\?\.allowanceDetail\?\.breakdown;/);
        // …and an effect keyed on it closes the sheet the moment it goes false.
        expect(index).toMatch(
            /useEffect\(\(\) => \{\s*if \(!whyBreakdownPresent\) setWhySheetOpen\(false\);\s*\}, \[whyBreakdownPresent\]\);/,
        );
        expect(index).toContain('breakdown={data?.allowanceDetail?.breakdown ?? null}');
    });
});

describe('hero goal footnote (audit P1)', () => {
    it('is fed by the shared resolver over the SAME breakdown the sheet reads', () => {
        expect(index).toMatch(/resolveGoalHoldTotal\(\{\s*breakdown: data\.allowanceDetail\?\.breakdown,/);
    });
});
