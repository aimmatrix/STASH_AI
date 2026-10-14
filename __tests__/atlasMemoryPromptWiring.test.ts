/**
 * How the Atlas chat screen drives the one-time memory popup. The screen has no
 * render tests, so these read its source (like the other Atlas screen guards):
 * the rules live in hooks/useAtlasMemoryPrompt.ts (tested in
 * atlasMemoryPrompt.test.tsx); this pins the inputs the screen feeds it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const screen = readFileSync(join(__dirname, '..', 'app/assistant/[id].tsx'), 'utf8');
const count = (re: RegExp) => (screen.match(re) ?? []).length;

describe('Atlas chat → memory popup wiring', () => {
    it('only the private Atlas chat is eligible, and only once the first-visit intro decision has landed', () => {
        expect(screen).toMatch(/eligible:\s*persona === 'atlas' && !loading && atlasIntroChecked/);
        expect(screen).toMatch(/persona === 'atlas' \? \(\s*<AtlasMemoryPrompt/);
    });

    it('the intro decision is marked on the success path AND after a failed entitlement read', () => {
        // Inside the try, once the intro question is answered ...
        expect(screen).toMatch(/setAtlasIntroVisible\(true\);\s*\}\s*\}[\s\S]{0,260}setAtlasIntroChecked\(true\);/);
        // ... and after the catch, so a failed read cannot hold the popup back forever.
        expect(screen).toMatch(/\} catch \{ \/\* non-fatal \*\/ \}\s*\/\/[^\n]*\n\s*try \{ assertCurrentContext\(\); \} catch \{ return; \}\s*setAtlasIntroChecked\(true\);/);
        expect(count(/setAtlasIntroChecked\(true\)/g)).toBe(2);
    });

    it('a visit that is already busy sits out: sending, the intro, or any deep-link entry', () => {
        expect(screen).toMatch(/engaged:\s*sending \|\| atlasIntroVisible \|\| memoryPromptEntryRef\.current/);
    });

    it('deep-link params are latched whenever they arrive, not only at mount', () => {
        expect(screen).toMatch(/const memoryPromptEntryRef = useRef\(false\);/);
        expect(screen).toMatch(
            /if \(params\.ask \|\| params\.roast \|\| params\.checkin \|\| params\.findMoney \|\| params\.memory\) \{\s*memoryPromptEntryRef\.current = true;/,
        );
    });

    it('a screen covered by another route never shows or spends the popup', () => {
        expect(screen).toMatch(/const isScreenFocused = useIsFocused\(\);/);
        expect(screen).toMatch(/blocked:\s*!isScreenFocused \|\|/);
    });

    it('both coach marks sit out a visit where the popup showed (guard and effect deps)', () => {
        // Two early-return guards + two dependency-array entries.
        expect(count(/memoryPrompt\.shownThisVisit/g)).toBe(4);
    });

    it('Back / escape only close; "Not now" is the one permanent answer', () => {
        expect(screen).toMatch(/onNotNow=\{memoryPrompt\.notNow\}\s*onClose=\{memoryPrompt\.close\}/);
    });
});
