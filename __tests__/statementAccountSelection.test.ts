import { MAIN_ACCOUNT_ID, statementAccountSourcePatch, statementSourceBankAccountId, uniformImportAccountId } from '../lib/statementAccountSelection';

const files = [{ name: 'july.pdf' }, { name: 'august.pdf' }];

describe('statement account selection', () => {
    it('keeps a main-account choice visible while persisting a null bank reference', () => {
        const selected = uniformImportAccountId(files, { 'july.pdf': MAIN_ACCOUNT_ID, 'august.pdf': MAIN_ACCOUNT_ID });
        expect(selected).toBe(MAIN_ACCOUNT_ID);
        expect(statementSourceBankAccountId(null, selected)).toBeNull();
    });
    it('an explicit main-account choice overrides a separate bank fallback', () => {
        expect(statementSourceBankAccountId(MAIN_ACCOUNT_ID, 'bank-1')).toBeNull();
    });
    it('preserves additional accounts and explicit per-payment choices', () => {
        expect(statementSourceBankAccountId('bank-2', 'bank-1')).toBe('bank-2');
        expect(statementSourceBankAccountId(null, 'bank-1')).toBe('bank-1');
        expect(uniformImportAccountId(files, { 'july.pdf': 'bank-1', 'august.pdf': 'bank-1' })).toBe('bank-1');
    });
    it('does not guess a bank for mixed or unassigned files', () => {
        expect(uniformImportAccountId(files, { 'july.pdf': MAIN_ACCOUNT_ID, 'august.pdf': 'bank-1' })).toBeNull();
        expect(uniformImportAccountId(files, { 'july.pdf': 'bank-1' })).toBeNull();
        expect(uniformImportAccountId([], {})).toBeNull();
        expect(statementSourceBankAccountId(undefined)).toBeNull();
    });
});

it('preserves saved attribution for an unassigned re-import, but clears it when main is chosen', () => {
    expect(statementAccountSourcePatch(null, null)).toEqual({});
    expect(statementAccountSourcePatch(MAIN_ACCOUNT_ID, 'bank-1')).toEqual({ source_bank_account_id: null });
    expect(statementAccountSourcePatch(null, MAIN_ACCOUNT_ID)).toEqual({ source_bank_account_id: null });
    expect(statementAccountSourcePatch('bank-2', MAIN_ACCOUNT_ID)).toEqual({ source_bank_account_id: 'bank-2' });
});
