jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system/legacy', () => ({
    EncodingType: { Base64: 'base64' },
    readAsStringAsync: jest.fn(),
}));
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: jest.fn() }));
jest.mock('../lib/functionErrors', () => ({ parseFunctionInvokeError: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/analytics', () => ({ Analytics: {} }));

import * as DocumentPicker from 'expo-document-picker';
import { MAX_STATEMENT_FILES, pickStatementFiles, statementScanResultFromResponse } from '../lib/plan/statementScan';

const mockGetDocumentAsync = DocumentPicker.getDocumentAsync as jest.Mock;

beforeEach(() => {
    mockGetDocumentAsync.mockReset();
});

test('statement picker enables multiple selection and returns up to three files', async () => {
    mockGetDocumentAsync.mockResolvedValue({
        canceled: false,
        assets: [
            { name: 'june.pdf', uri: 'file://june.pdf' },
            { name: 'july.pdf', uri: 'file://july.pdf' },
            { name: 'august.csv', uri: 'file://august.csv' },
            { name: 'september.csv', uri: 'file://september.csv' },
        ],
    });

    await expect(pickStatementFiles()).resolves.toEqual([
        { name: 'june.pdf', uri: 'file://june.pdf' },
        { name: 'july.pdf', uri: 'file://july.pdf' },
        { name: 'august.csv', uri: 'file://august.csv' },
    ]);
    expect(MAX_STATEMENT_FILES).toBe(3);
    expect(mockGetDocumentAsync).toHaveBeenCalledWith(expect.objectContaining({ multiple: true }));
});

test('statement picker returns null when dismissed', async () => {
    mockGetDocumentAsync.mockResolvedValue({ canceled: true, assets: null });
    await expect(pickStatementFiles()).resolves.toBeNull();
});

// The result a student reviews is built by ONE pure function, so a fresh scan
// and a claimed website money check (lib/webAudit.ts) are read identically.
describe('statementScanResultFromResponse', () => {
    const opts = { today: '2026-09-30', endDate: '2026-10-28', fileName: 'stashai.co.uk' };
    const sub = (over: Record<string, unknown> = {}) => ({
        name: 'Netflix',
        amount: 10.99,
        frequency: 'monthly',
        next_due_date: '2026-10-12',
        last_transaction_date: '2026-09-12',
        billing_day: 12,
        ...over,
    });

    it('maps subscriptions to payments, pre-ticked when due inside the period', () => {
        const result = statementScanResultFromResponse({
            analysis: {
                subscriptions: [
                    sub(),
                    sub({ name: 'Gym', amount: 25, next_due_date: '2026-12-15', last_transaction_date: '2026-11-15', billing_day: 15 }),
                ],
            },
        }, opts);
        expect(result.fileName).toBe('stashai.co.uk');
        expect(result.found).toHaveLength(2);
        const netflix = result.found.find(p => p.name === 'Netflix')!;
        expect(netflix).toMatchObject({ amount: 10.99, kind: 'other' });
        expect(netflix.due).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(netflix.selected).toBe(netflix.due! >= opts.today && netflix.due! <= opts.endDate);
    });

    it('classifies rent and bills, and drops rows with no name or a non-positive amount', () => {
        const result = statementScanResultFromResponse({
            analysis: {
                subscriptions: [
                    sub({ name: 'Unite Students', amount: 650 }),
                    sub({ name: 'British Gas', amount: 60 }),
                    sub({ name: '', amount: 5 }),
                    sub({ name: 'Free thing', amount: 0 }),
                    sub({ name: 'Bad', amount: 'x' }),
                ],
            },
        }, opts);
        expect(result.found.map(p => [p.name, p.kind])).toEqual([['Unite Students', 'rent'], ['British Gas', 'bill']]);
    });

    it('offers the top-level closing balance with its own date', () => {
        const result = statementScanResultFromResponse({
            analysis: { subscriptions: [sub()] },
            closing_balance: { amount: 412.5, date: '2026-09-28' },
            bank_name: 'Monzo',
        }, opts);
        expect(result.closingBalance).toEqual({ amount: 412.5, date: '2026-09-28' });
        expect(result.bankName).toBe('Monzo');
    });

    it("dates a closing balance by the server's date_range { from, to }: the statement's last day", () => {
        // The server emits { from, to }. The old read of date_range.end was always
        // undefined, so the "{amount} on {date}" line shipped with a blank date.
        const result = statementScanResultFromResponse({
            analysis: {
                subscriptions: [sub()],
                closing_balance: 300,
                date_range: { from: '2026-07-01', to: '2026-09-27' },
            },
        }, opts);
        expect(result.closingBalance).toEqual({ amount: 300, date: '2026-09-27' });
    });

    it('prefers the closing balance own date over the window, and falls back in order', () => {
        const withOwn = statementScanResultFromResponse({
            analysis: { closing_balance: { amount: 10, date: '2026-09-25' }, date_range: { from: '2026-07-01', to: '2026-09-27' } },
        }, opts);
        expect(withOwn.closingBalance).toEqual({ amount: 10, date: '2026-09-25' });

        const currentBalance = statementScanResultFromResponse({
            analysis: { current_balance: 55, date_range: { from: '2026-07-01', to: '2026-09-27' } },
        }, opts);
        expect(currentBalance.closingBalance).toEqual({ amount: 55, date: '2026-09-27' });
    });

    it('has no closing balance when the statement had none, and a null date when nothing dates it', () => {
        expect(statementScanResultFromResponse({ analysis: { subscriptions: [sub()] } }, opts).closingBalance).toBeNull();
        expect(statementScanResultFromResponse({ analysis: {}, closing_balance: { amount: 9 } }, opts).closingBalance)
            .toEqual({ amount: 9, date: null });
    });

    it('ignores a malformed date_range', () => {
        const result = statementScanResultFromResponse({
            analysis: { closing_balance: 7, date_range: { from: 'soon', to: 'later' } },
        }, opts);
        expect(result.closingBalance).toEqual({ amount: 7, date: null });
    });

    it('reads an analysis with no subscriptions as nothing found, not a crash', () => {
        expect(statementScanResultFromResponse({ analysis: {} }, opts).found).toEqual([]);
        expect(statementScanResultFromResponse({ analysis: { subscriptions: 'nope' } }, opts).found).toEqual([]);
        expect(statementScanResultFromResponse({}, opts).found).toEqual([]);
        expect(statementScanResultFromResponse(null, opts).found).toEqual([]);
    });
});
