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
import { MAX_STATEMENT_FILES, pickStatementFiles } from '../lib/plan/statementScan';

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
