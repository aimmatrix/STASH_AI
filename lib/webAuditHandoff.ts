// lib/webAuditHandoff.ts
//
// A claimed website audit on its way to Money Scan. It is the analysis of the
// person's own statements, so it rides in memory and never in a route param
// (params end up in URLs, logs and screen-tracking keys).
//
// Take-once with a short expiry: Money Scan takes it the moment it mounts or
// hears about it. If a navigation failed after the audit was put here, the
// leftover must not hijack some later, unrelated Money Scan visit.
//
// The audit carries the id of the account that claimed it (BoundWebAudit), and
// Money Scan only accepts it for that account (webAudit.takeWebAuditForAccount,
// the one Money Scan calls). This module is the raw store: context/AuthContext
// empties it when the signed-in account changes (webAudit.resetWebAuditSessionState).

import type { BoundWebAudit } from './webAudit';

/** Long enough for a screen to mount, far too short to survive to a later visit. */
export const WEB_AUDIT_HANDOFF_TTL_MS = 2 * 60 * 1000;

let held: { audit: BoundWebAudit; at: number; id: number } | null = null;
let lastId = 0;
const listeners = new Set<() => void>();

/** Put an audit where Money Scan will find it, and tell it if it is already open. */
export function setWebAuditHandoff(audit: BoundWebAudit, now: number = Date.now()): void {
    held = { audit, at: now, id: ++lastId };
    for (const listener of [...listeners]) {
        try { listener(); } catch { /* a listener must not break the handoff */ }
    }
}

/** Take the audit, once. Null when there is none or it went stale. */
export function takeWebAuditHandoff(now: number = Date.now()): BoundWebAudit | null {
    const current = held;
    held = null;
    if (!current || now - current.at > WEB_AUDIT_HANDOFF_TTL_MS) return null;
    return current.audit;
}

/**
 * Which handoff is held right now: a number that is different for every one set
 * (even the same audit set twice), or null when nothing fresh is held. Looks
 * only; nothing is taken. Money Scan uses it to leave one particular handoff
 * alone (see components/BankImportScreen handleAnalyse) without ever mistaking
 * a newer one for it.
 */
export function peekWebAuditHandoffId(now: number = Date.now()): number | null {
    if (!held || now - held.at > WEB_AUDIT_HANDOFF_TTL_MS) return null;
    return held.id;
}

export function clearWebAuditHandoff(): void {
    held = null;
}

/** Hear about audits arriving while the screen is already mounted (tabs stay mounted). */
export function subscribeWebAuditHandoff(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
