import React from 'react';
import { render } from '@testing-library/react-native';
import { Text } from '../components/Text';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';

// Regression guard: the global Text auto-translation must actually translate the
// rendered output. (A prior monkey-patch silently no-op'd on RN 0.81/React 19 —
// this render test would have caught it.)
describe('Text auto-translation', () => {
    afterEach(() => setActiveTranslationLanguage('en'));

    it('translates a known UI string to the active language (de)', () => {
        setActiveTranslationLanguage('de');
        const { queryByText } = render(<Text>Save</Text>);
        expect(queryByText('Speichern')).toBeTruthy();
        expect(queryByText('Save')).toBeNull();
    });

    it('translates into Arabic too', () => {
        setActiveTranslationLanguage('ar');
        expect(render(<Text>Profile</Text>).queryByText('الملف الشخصي')).toBeTruthy();
    });

    it('leaves dynamic / unknown strings unchanged (user data not falsely translated)', () => {
        setActiveTranslationLanguage('de');
        expect(render(<Text>Tesco</Text>).queryByText('Tesco')).toBeTruthy();
    });

    it('is a no-op for English', () => {
        setActiveTranslationLanguage('en');
        expect(render(<Text>Save</Text>).queryByText('Save')).toBeTruthy();
    });

    it('respects translate={false}', () => {
        setActiveTranslationLanguage('de');
        const { queryByText } = render(<Text translate={false}>Save</Text>);
        expect(queryByText('Save')).toBeTruthy();
        expect(queryByText('Speichern')).toBeNull();
    });
});
