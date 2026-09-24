/**
 * __tests__/statementStringsFrRegister.test.ts
 *
 * The app speaks French with tu. The statement-scan copy (BankImportScreen)
 * was written with vous ("Scannez votre relevé", "Vous avez un relevé CSV"),
 * so the scan screen switched register mid-flow. Keep it tu.
 */
import { STATEMENT_TRANSLATIONS } from '../constants/i18n/statementStrings';

// vous / votre / vos, and a vous imperative ("Ouvrez", "rescannez").
const VOUS = /\b(vous|votre|vos)\b|\b\w+ez\b/i;

it('addresses the user with tu in French', () => {
    const vous = Object.entries(STATEMENT_TRANSLATIONS.fr ?? {})
        .filter(([, value]) => VOUS.test(value))
        .map(([source, value]) => `${source} => ${value}`);
    expect(vous).toEqual([]);
});
