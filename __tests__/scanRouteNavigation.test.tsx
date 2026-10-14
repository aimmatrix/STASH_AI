/**
 * __tests__/scanRouteNavigation.test.tsx
 *
 * "Scan transactions" vs "Analyse statement" (2026-10-14): the statement
 * route's way to the scanner, and source guards on the dashboard (a screen too
 * large to render here) for the two Home pills and the sheet → scanner hand-off.
 */
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react-native';

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockCanGoBack = true;
let mockParams: { from?: string } = {};
let mockOnScan: (() => void) | undefined;

jest.mock('expo-router', () => ({
    useRouter: () => ({ push: mockPush, back: mockBack, canGoBack: () => mockCanGoBack }),
    useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../lib/navigation', () => ({ safeGoBack: jest.fn() }));
jest.mock('../components/BankImportScreen', () => ({
    BankImportScreen: (props: { onScanTransactions?: () => void }) => {
        mockOnScan = props.onScanTransactions;
        return null;
    },
}));

import ImportTab from '../app/(tabs)/import';

beforeEach(() => {
    jest.clearAllMocks();
    mockCanGoBack = true;
    mockParams = {};
    mockOnScan = undefined;
});

describe('the statement route (/(tabs)/import)', () => {
    it('opens the scanner, telling it where it came from', () => {
        render(<ImportTab />);
        mockOnScan?.();
        expect(mockPush).toHaveBeenCalledWith('/scan-expenses?from=statement');
        expect(mockBack).not.toHaveBeenCalled();
    });

    it('opened from the scanner, goes back to it instead of stacking a second one', () => {
        mockParams = { from: 'scan' };
        render(<ImportTab />);
        mockOnScan?.();
        expect(mockBack).toHaveBeenCalledTimes(1);
        expect(mockPush).not.toHaveBeenCalled();
    });

    it('opened from the scanner by a deep link with nothing underneath, still reaches it', () => {
        mockParams = { from: 'scan' };
        mockCanGoBack = false;
        render(<ImportTab />);
        mockOnScan?.();
        expect(mockPush).toHaveBeenCalledWith('/scan-expenses?from=statement');
    });
});

describe('dashboard (source guards)', () => {
    const dash = readFileSync(join(__dirname, '..', 'app/(tabs)/index.tsx'), 'utf8');

    it('names both pills by outcome, in both Home variants', () => {
        expect(dash).toContain('>Scan transactions</Text>');
        expect(dash).toContain('>Analyse statement</Text>');
        expect(dash).not.toContain('Daily Scan');
        expect(dash).not.toMatch(/'Scan [sS]tatement'/);
        // The scan pill sits outside the classic-only fragment, so Focused Home shows it too.
        const pill = dash.indexOf('testID="home-scan-transactions-pill"');
        const classicOnlyEnd = dash.lastIndexOf('</>', pill);
        const classicOnlyStart = dash.lastIndexOf('{focusedHome ? null : (', pill);
        expect(pill).toBeGreaterThan(0);
        expect(classicOnlyEnd).toBeGreaterThan(classicOnlyStart);
    });

    it('closes the statement sheet before opening the scanner (no stacked native modals)', () => {
        expect(dash).toContain('<BankImportScreen onScanTransactions={handleImportScanTransactions} />');
        expect(dash).toContain('onDismiss={runAfterImportClose}');
        const handler = dash.slice(dash.indexOf('const handleImportScanTransactions'), dash.indexOf('const handleImportScanTransactions') + 400);
        expect(handler.indexOf('setImportModalVisible(false)')).toBeGreaterThan(0);
        expect(handler).not.toMatch(/^\s*router\.push/m);
    });
});
