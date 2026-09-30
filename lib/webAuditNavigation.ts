// lib/webAuditNavigation.ts
//
// Open Money Scan (the hidden /(tabs)/import tab, the same route the giveaway
// screen pushes) with a claimed website audit already loaded. The audit goes
// through the in-memory handoff first, then the navigation, so the screen finds
// it on mount; a screen that is already mounted hears about it instead.

import { router, type Href } from 'expo-router';
import type { BoundWebAudit } from './webAudit';
import { clearWebAuditHandoff, setWebAuditHandoff } from './webAuditHandoff';

export const MONEY_SCAN_ROUTE = '/(tabs)/import' as Href;

/**
 * `replace` for the /web-audit/<code> landing route (so Back never returns to
 * its spinner), `push` from anywhere else. Throws if navigation does, after
 * dropping the handoff, so the caller keeps the pending code for a retry.
 */
export function openWebAuditInMoneyScan(audit: BoundWebAudit, mode: 'push' | 'replace' = 'push'): void {
    setWebAuditHandoff(audit);
    try {
        if (mode === 'replace') router.replace(MONEY_SCAN_ROUTE);
        else router.push(MONEY_SCAN_ROUTE);
    } catch (error) {
        clearWebAuditHandoff();
        throw error;
    }
}
