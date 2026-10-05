/**
 * The Atlas / Solon "Stop waiting" button, its accessibility hint and the line
 * shown after stopping (app/assistant/[id].tsx) are translated in all 7
 * non-English languages via constants/i18n/atlasWaitStrings.ts. The label must
 * never be the generic "Cancel request" source: that one means withdrawing a
 * friend request, and there is one translation per English source.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { ATLAS_WAIT_TRANSLATIONS, ATLAS_WAIT_UI_STRINGS } from '../constants/i18n/atlasWaitStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;

describe.each(NON_ENGLISH)('atlas wait copy is translated in %s', lang => {
    const dict = ATLAS_WAIT_TRANSLATIONS[lang] ?? {};

    it.each(ATLAS_WAIT_UI_STRINGS)('%s', source => {
        const translated = dict[source];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(source);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((source.match(PLACEHOLDER) ?? []).sort());
    });

    it('renders through the merged table, not just the module', () => {
        const rendered = getAutoTranslations(lang);
        for (const source of ATLAS_WAIT_UI_STRINGS) expect(rendered[source]).toBe(dict[source]);
    });

    it('has no keys outside ATLAS_WAIT_UI_STRINGS', () => {
        const known = new Set<string>(ATLAS_WAIT_UI_STRINGS);
        expect(Object.keys(dict).filter(key => !known.has(key))).toEqual([]);
    });

    it('leaves the friend-request "Cancel request" translation alone', () => {
        const rendered = getAutoTranslations(lang);
        expect(rendered['Cancel request']).toBeTruthy();
        expect(rendered['Cancel request']).not.toBe(dict['Stop waiting']);
    });
});

describe('atlas wait strings module', () => {
    it('declares each source string once', () => {
        expect(new Set(ATLAS_WAIT_UI_STRINGS).size).toBe(ATLAS_WAIT_UI_STRINGS.length);
    });

    it('never declares the friend-request source "Cancel request"', () => {
        expect(ATLAS_WAIT_UI_STRINGS).not.toContain('Cancel request');
    });

    it('the chat screen uses the stop-waiting copy, not "Cancel request"', () => {
        const screen = readFileSync(join(__dirname, '../app/assistant/[id].tsx'), 'utf8');
        expect(screen).not.toContain('Cancel request');
        for (const source of ATLAS_WAIT_UI_STRINGS) expect(screen).toContain(`translateUiString('${source}')`);
    });
});
