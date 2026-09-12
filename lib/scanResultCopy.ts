// Result-screen copy for the screenshot scanner (app/scan-expenses.tsx).
//
// Pure: takes the ApplyResult and returns the sentence(s) shown under the
// success check. Kept out of the screen so the wording for every outcome —
// saved, queued for sync, rejected-and-kept, unqueueable — has a test, and so
// each sentence is a catalogued template (source-keyed i18n; template literals
// never translate).

import { fillTokens, translateUiString } from './i18n/translationStore';
import type { ApplyResult } from './scanTransactions';

function count(template: string, n: number): string {
    return fillTokens(translateUiString(template), { '{count}': String(n) });
}

export function scanResultCopy(
    result: Pick<ApplyResult, 'inserted' | 'queued' | 'rejected' | 'failed' | 'walletDelta' | 'lastError'>,
    currencySymbol: string,
): string {
    const lines: string[] = [];

    if (result.inserted > 0) {
        const amount = `${currencySymbol}${Math.abs(result.walletDelta).toFixed(2)}`;
        if (result.walletDelta > 0) {
            lines.push(fillTokens(translateUiString('{amount} deducted from your wallet balance.'), { '{amount}': amount }));
        } else if (result.walletDelta < 0) {
            lines.push(fillTokens(translateUiString('{amount} added to your wallet balance.'), { '{amount}': amount }));
        } else {
            lines.push(translateUiString('Account balances updated.'));
        }
    }

    if (result.queued > 0) {
        lines.push(result.queued === 1
            ? translateUiString('1 row is saved on this device and will sync when you’re back online.')
            : count('{count} rows are saved on this device and will sync when you’re back online.', result.queued));
    }

    if (result.rejected > 0) {
        lines.push(result.rejected === 1
            ? translateUiString('1 row was rejected by the server and is kept on this device.')
            : count('{count} rows were rejected by the server and are kept on this device.', result.rejected));
        if (result.lastError) {
            lines.push(fillTokens(translateUiString('Reason: {reason}'), { '{reason}': result.lastError }));
        }
    }

    if (result.failed > 0) {
        lines.push(result.failed === 1
            ? translateUiString('1 row couldn’t be saved — re-scan or add it manually.')
            : count('{count} rows couldn’t be saved — re-scan or add them manually.', result.failed));
    }

    if (lines.length === 0) lines.push(translateUiString('Nothing new to add.'));
    return lines.join('\n');
}
