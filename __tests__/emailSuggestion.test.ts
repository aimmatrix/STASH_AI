import { suggestEmailCorrection } from '../lib/emailSuggestion';

describe('suggestEmailCorrection', () => {
    it('corrects common gmail typos', () => {
        expect(suggestEmailCorrection('sam@gmial.com')).toBe('sam@gmail.com');
        expect(suggestEmailCorrection('sam@gmai.com')).toBe('sam@gmail.com');
        expect(suggestEmailCorrection('sam@gmal.com')).toBe('sam@gmail.com');
        expect(suggestEmailCorrection('sam@gmail.con')).toBe('sam@gmail.com');
        expect(suggestEmailCorrection('sam@gmail.co')).toBe('sam@gmail.com');
    });

    it('corrects common hotmail/outlook/yahoo typos', () => {
        expect(suggestEmailCorrection('sam@hotmial.com')).toBe('sam@hotmail.com');
        expect(suggestEmailCorrection('sam@outlok.com')).toBe('sam@outlook.com');
        expect(suggestEmailCorrection('sam@yaho.com')).toBe('sam@yahoo.com');
    });

    it('returns null for already-correct popular domains', () => {
        expect(suggestEmailCorrection('sam@gmail.com')).toBeNull();
        expect(suggestEmailCorrection('sam@outlook.com')).toBeNull();
        expect(suggestEmailCorrection('sam@icloud.com')).toBeNull();
        // legitimate look-alikes must NOT be "corrected"
        expect(suggestEmailCorrection('sam@ymail.com')).toBeNull();
    });

    it('returns null for custom/business domains far from any popular one', () => {
        expect(suggestEmailCorrection('sam@mycorp.io')).toBeNull();
        expect(suggestEmailCorrection('founder@astraai.co.uk')).toBeNull();
        expect(suggestEmailCorrection('me@some-random-domain.dev')).toBeNull();
    });

    it('returns null for malformed / incomplete input', () => {
        expect(suggestEmailCorrection('')).toBeNull();
        expect(suggestEmailCorrection('not-an-email')).toBeNull();
        expect(suggestEmailCorrection('sam@')).toBeNull();
        expect(suggestEmailCorrection('@gmail.com')).toBeNull();
        expect(suggestEmailCorrection('sam@gmail')).toBeNull();
    });

    it('preserves the local part exactly and normalises only the domain', () => {
        expect(suggestEmailCorrection('Sam.Carter+tag@gmial.com')).toBe('Sam.Carter+tag@gmail.com');
        expect(suggestEmailCorrection('  sam@gmial.com  ')).toBe('sam@gmail.com');
    });
});
