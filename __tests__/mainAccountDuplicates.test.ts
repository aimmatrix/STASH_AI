import { bankNameKey, likelyMainAccountCopies } from '../lib/mainAccountDuplicates';

const chase = { id: 'conn-chase', institution_name: 'Chase' };
const monzo = { id: 'conn-monzo', institution_name: 'Monzo' };
const account = (id: string, patch: Partial<{ connection_id: string | null; account_name: string | null; account_type: string | null; balance_minor: number | null; is_manual: boolean | null }> = {}) => ({
    id, connection_id: 'conn-chase', account_name: 'Chase · Current', account_type: 'TRANSACTION', balance_minor: 315000, is_manual: true, ...patch,
});

describe('bankNameKey', () => {
    it('ignores case, spacing and punctuation', () => {
        expect(bankNameKey('  Chase ')).toBe('chase');
        expect(bankNameKey('HSBC UK')).toBe(bankNameKey('hsbc-uk'));
        expect(bankNameKey("Sainsbury's Bank")).toBe(bankNameKey('Sainsbury s  bank'));
    });
    it('treats curly apostrophes, dashes and accents like their plain forms', () => {
        expect(bankNameKey("Sainsbury's Bank")).toBe(bankNameKey('Sainsbury\u2019s Bank'));
        expect(bankNameKey('Co-operative')).toBe(bankNameKey('Co\u2013operative'));
        expect(bankNameKey('Crédit Agricole')).toBe('credit agricole');
    });
    it('keeps letters outside Latin, and matches Turkish dotted and dotless i', () => {
        expect(bankNameKey('İŞ BANKASI')).toBe(bankNameKey('İş Bankası'));
        expect(bankNameKey('البنك الأهلي')).toBe(bankNameKey('البنك الاهلي'));
        expect(bankNameKey('البنك الأهلي')).not.toBe('');
    });
    it('is empty for a missing name', () => {
        expect(bankNameKey(null)).toBe('');
        expect(bankNameKey('  ')).toBe('');
    });
});

describe('likelyMainAccountCopies', () => {
    it('finds the reported case: main account "Chase" plus a manual "Chase · Current"', () => {
        expect(likelyMainAccountCopies('Chase', [account('a1')], [chase])).toEqual(['a1']);
    });
    it('matches on the bank whatever the account is called', () => {
        expect(likelyMainAccountCopies('chase', [account('a1', { account_name: 'Bills' })], [chase])).toEqual(['a1']);
    });
    it('matches on the stored "Bank · Label" name when the connection has no bank name', () => {
        expect(likelyMainAccountCopies('Chase', [account('a1', { connection_id: 'conn-x' })], [{ id: 'conn-x', institution_name: null }])).toEqual(['a1']);
    });
    it('leaves accounts at a different bank alone', () => {
        expect(likelyMainAccountCopies('Chase', [account('a1', { connection_id: 'conn-monzo', account_name: 'Monzo · Current' })], [chase, monzo])).toEqual([]);
    });
    it('never flags a savings account, a card or a linked account', () => {
        const accounts = [
            account('saver', { account_type: 'SAVINGS', account_name: 'Chase · Saver' }),
            account('card', { account_type: 'CREDIT_CARD', account_name: 'Chase' }),
            account('linked', { is_manual: false }),
            account('unknown', { is_manual: null }),
        ];
        expect(likelyMainAccountCopies('Chase', accounts, [chase])).toEqual([]);
    });
    it('never asks about a copy that adds nothing to the total', () => {
        expect(likelyMainAccountCopies('Chase', [account('zero', { balance_minor: 0 }), account('overdrawn', { balance_minor: -5000 }), account('unknown', { balance_minor: null })], [chase])).toEqual([]);
    });
    it('matches nothing while the main account has no name of its own', () => {
        expect(likelyMainAccountCopies(null, [account('a1')], [chase])).toEqual([]);
        expect(likelyMainAccountCopies('  ', [account('a1')], [chase])).toEqual([]);
    });
    it('does not treat a shared first word as the same bank', () => {
        expect(likelyMainAccountCopies('Bank of Scotland', [account('a1', { connection_id: 'conn-boa', account_name: 'Bank of America · Current' })], [{ id: 'conn-boa', institution_name: 'Bank of America' }])).toEqual([]);
    });
});
