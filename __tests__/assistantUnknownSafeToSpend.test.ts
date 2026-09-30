/**
 * Audit B8 #8 (2026-09-29): when the safe-to-spend loader failed and no runway is
 * active, app/assistant/[id].tsx used to send `safe_to_spend_today: 0` to the model
 * as if it were a real "£0 left". The screen now carries an explicit
 * `safeToSpendKnown` flag so no consumer can mistake the placeholder for a real
 * zero, and the model payload sends `null` for it (lib/gemini_v2.ts omits the key).
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const src = readFileSync(join(__dirname, '..', 'app', 'assistant', '[id].tsx'), 'utf8');

describe('assistant safe-to-spend is unknown, not zero, when the loader failed', () => {
    it('derives the flag from "runway or a derived figure exists"', () => {
        expect(src).toContain('const safeToSpendKnown = !!activeRunway || !!derivedSafe;');
        expect(src).toContain('safeToSpendKnown,');
    });
    it('does not pass an unknown figure to the check-in advice request', () => {
        expect(src).toContain('context?.safeToSpendKnown === false ? undefined : context?.safeToSpend');
    });
    it('sends null (key omitted by getAtlasResponse) to the model when unknown', () => {
        expect(src).toContain('safe_to_spend_today: context!.safeToSpendKnown === false ? null : context!.safeToSpend,');
        expect(src).not.toContain('TODO(audit B8 #8)');
    });
});
