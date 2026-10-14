/**
 * Every label on the Atlas / Solon composer is translated in all 7 non-English
 * languages. The TextInput placeholder and the accessibility labels are props,
 * not <Text> children, so the global Text patch never touches them: the screen
 * must call translateUiString itself AND a translation must exist for the
 * source (2026-10-14: "Ask Atlas..." had none, so Dutch users saw English).
 */
import fs from 'fs';
import path from 'path';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');
const SCREEN = fs.readFileSync(path.join(__dirname, '..', 'app', 'assistant', '[id].tsx'), 'utf8');
const VOICE = fs.readFileSync(path.join(__dirname, '..', 'components', 'VoiceInputButton.tsx'), 'utf8');

const COMPOSER_SOURCES = [
    'Ask Atlas...',
    'Ask Solon...',
    'Type a message to Atlas',
    'Type a message to Solon',
    'Send message',
    'Hold to speak to Atlas',
    'Nearby recommendations — Pro feature',
    'Turn off nearby recommendations',
    'Nearby recommendations, 1 free try',
    'Turn on nearby recommendations',
] as const;

describe.each(NON_ENGLISH)('composer labels are translated in %s', (lang) => {
    const table = getAutoTranslations(lang);
    it.each(COMPOSER_SOURCES)('%s', (source) => {
        const out = table[source];
        expect(typeof out).toBe('string');
        expect(out.trim().length).toBeGreaterThan(0);
        expect(out).not.toBe(source);
    });
});

describe('composer props go through translateUiString', () => {
    it('placeholder and the send / voice labels are translated explicitly', () => {
        expect(SCREEN).toContain('placeholder={translateUiString(persona === \'solon\' ? "Ask Solon..." : "Ask Atlas...")}');
        expect(SCREEN).toContain("accessibilityLabel={translateUiString('Send message')}");
        expect(SCREEN).not.toContain('accessibilityLabel="Send message"');
        expect(VOICE).toContain("translateUiString('Hold to speak to Atlas')");
        expect(VOICE).not.toContain('accessibilityLabel="Hold to speak to Atlas"');
    });
});
