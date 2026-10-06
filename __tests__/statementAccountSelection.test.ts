import { MAIN_ACCOUNT_ID, batchImportAccountId, batchPickMap, canPickAccountForFile, createdPickDecision, effectiveFileAccounts, importFallbackAccountId, nextLastPickedAfterRemoval, statementAccountSourcePatch, statementSourceBankAccountId, uniformImportAccountId } from '../lib/statementAccountSelection';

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

describe('account inheritance across a batch', () => {
    const three = [{ name: 'a.pdf' }, { name: 'b.pdf' }, { name: 'c.pdf' }];

    it('files are absent while nothing has been picked', () => {
        expect(effectiveFileAccounts(three, {}, null)).toEqual({});
        expect(effectiveFileAccounts([], {}, null)).toEqual({});
    });
    it('unpicked files inherit the last pick', () => {
        expect(effectiveFileAccounts(three, { 'a.pdf': 'bank-1' }, 'bank-1'))
            .toEqual({ 'a.pdf': 'bank-1', 'b.pdf': 'bank-1', 'c.pdf': 'bank-1' });
    });
    it('correcting the source file carries to inherited files', () => {
        const explicit = { 'a.pdf': 'bank-2' };
        const eff = effectiveFileAccounts(three, explicit, 'bank-2');
        expect(eff).toEqual({ 'a.pdf': 'bank-2', 'b.pdf': 'bank-2', 'c.pdf': 'bank-2' });
        expect(uniformImportAccountId(three, eff)).toBe('bank-2');
    });
    it('an explicit pick is never overwritten by another file\'s pick', () => {
        const eff = effectiveFileAccounts(three, { 'a.pdf': 'bank-1', 'b.pdf': 'bank-3' }, 'bank-1');
        expect(eff).toEqual({ 'a.pdf': 'bank-1', 'b.pdf': 'bank-3', 'c.pdf': 'bank-1' });
        // A is corrected later: B keeps its own pick, C follows.
        expect(effectiveFileAccounts(three, { 'a.pdf': 'bank-2', 'b.pdf': 'bank-3' }, 'bank-2'))
            .toEqual({ 'a.pdf': 'bank-2', 'b.pdf': 'bank-3', 'c.pdf': 'bank-2' });
    });
    it('mixed explicit picks: unpicked files take the most recent pick', () => {
        expect(effectiveFileAccounts(three, { 'a.pdf': 'bank-1', 'b.pdf': 'bank-2' }, 'bank-2')['c.pdf']).toBe('bank-2');
    });
    it('removed files are not in the output, and the others keep their account', () => {
        const eff = effectiveFileAccounts(three.slice(1), { 'a.pdf': 'bank-1' }, 'bank-1');
        expect(eff).toEqual({ 'b.pdf': 'bank-1', 'c.pdf': 'bank-1' });
        expect(eff['a.pdf']).toBeUndefined();
    });
    it('the main account propagates like any other id', () => {
        expect(effectiveFileAccounts(three.slice(0, 2), { 'a.pdf': MAIN_ACCOUNT_ID }, MAIN_ACCOUNT_ID))
            .toEqual({ 'a.pdf': MAIN_ACCOUNT_ID, 'b.pdf': MAIN_ACCOUNT_ID });
    });
    it('a pick for a file no longer in the list is ignored', () => {
        expect(canPickAccountForFile(three, 'a.pdf')).toBe(true);
        expect(canPickAccountForFile(three.slice(1), 'a.pdf')).toBe(false);
        expect(canPickAccountForFile([], 'a.pdf')).toBe(false);
    });
});

describe('pick ordering helpers', () => {
    it('removing the last file clears the batch default; remaining files keep it', () => {
        expect(nextLastPickedAfterRemoval(0, 'bank-1')).toBeNull();
        expect(nextLastPickedAfterRemoval(2, 'bank-1')).toBe('bank-1');
        expect(nextLastPickedAfterRemoval(1, null)).toBeNull();
    });
    it('a delayed creation applies fully when nothing else was picked', () => {
        expect(createdPickDecision(0, 0, 3, 3)).toEqual({ applyToFile: true, setAsBatchDefault: true });
    });
    it('a delayed creation only sets the file when another file was picked meanwhile', () => {
        expect(createdPickDecision(0, 0, 3, 4)).toEqual({ applyToFile: true, setAsBatchDefault: false });
    });
    it('a delayed creation is skipped entirely when its own file was re-picked', () => {
        expect(createdPickDecision(1, 2, 3, 4)).toEqual({ applyToFile: false, setAsBatchDefault: false });
        expect(createdPickDecision(1, 0, 3, 3)).toEqual({ applyToFile: false, setAsBatchDefault: false });
    });
});

describe('importFallbackAccountId', () => {
    const files = [{ name: 'july.pdf' }, { name: 'august.pdf' }];
    const map = { 'july.pdf': 'bank-1', 'august.pdf': 'bank-1' };
    it('uses the staged files uniform account when the result came from them', () => {
        expect(importFallbackAccountId(true, files, map)).toBe('bank-1');
    });
    it('is null for a website check or restored scan, even with staged files and a pick', () => {
        expect(importFallbackAccountId(false, files, map)).toBeNull();
    });
    it('is null for an upload result when the files disagree or have no pick', () => {
        expect(importFallbackAccountId(true, files, { 'july.pdf': 'bank-1', 'august.pdf': 'bank-2' })).toBeNull();
        expect(importFallbackAccountId(true, files, {})).toBeNull();
        expect(importFallbackAccountId(true, [], {})).toBeNull();
    });
});

describe('batch account (one question for files and photos)', () => {
    const files = [{ name: 'a.pdf' }, { name: 'b.csv' }];

    it('batchPickMap puts one pick on every staged file', () => {
        expect(batchPickMap(files, 'bank-1')).toEqual({ 'a.pdf': 'bank-1', 'b.csv': 'bank-1' });
        expect(batchPickMap([], 'bank-1')).toEqual({});
    });

    it('with files, the shared file account wins, as before', () => {
        expect(batchImportAccountId(true, files, { 'a.pdf': 'bank-1', 'b.csv': 'bank-1' }, 'bank-1')).toBe('bank-1');
        expect(batchImportAccountId(true, files, { 'a.pdf': 'bank-1', 'b.csv': 'bank-2' }, 'bank-2')).toBeNull();
    });

    it('a photos-only batch uses the batch pick', () => {
        expect(batchImportAccountId(true, [], {}, 'bank-3')).toBe('bank-3');
        expect(batchImportAccountId(true, [], {}, null)).toBeNull();
    });

    it('a website check or restored scan never takes the staged account', () => {
        expect(batchImportAccountId(false, [], {}, 'bank-3')).toBeNull();
        expect(batchImportAccountId(false, files, { 'a.pdf': 'bank-1', 'b.csv': 'bank-1' }, 'bank-1')).toBeNull();
    });
});
