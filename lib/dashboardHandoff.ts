// lib/dashboardHandoff.ts
//
// Which ONE thing Home opens for an account that was handed something while it
// was signed out: a split invite, a challenge invite, or a website money check.
//
// They used to be three independent effects that all fired the moment onboarding
// finished and Home mounted. Each invite effect erased its key before pushing the
// join screen, and the web-audit effect opened Money Scan at the same moment, so
// Money Scan could land on top of the join screen after the invite code was
// already gone: closing the app from there lost the invite for good.
//
// Home runs this every time it gains focus (not only on mount), so a destination
// that had to wait is opened as soon as the person is back on Home. Rules, all
// pinned in __tests__/dashboardHandoff.test.ts:
//
//  * One destination per run, in this order: split invite, challenge invite, web
//    audit. A split carries a share somebody is waiting to be paid (and an unknown
//    invite kind already defaults to split, lib/inviteLinks.inviteKindFromParam);
//    the audit opens Money Scan, a long task, so it goes last.
//  * An invite key is NEVER removed here. It stays stored until its own join
//    screen has handled it (accepted, declined, already in, or the server says it
//    does not exist), so an app kill or a replaced navigation loses nothing: the
//    next cold start offers it again. This module cannot remove a key (it has no
//    way to), which is the point.
//  * Each invite is OFFERED ONCE per session, per account. After its join screen
//    has been shown, backing out of it (the key stays) does not hold the rest up:
//    the next run skips it and moves on to the next invite, then the audit. The
//    memory is module state keyed by account and invite kind, and holds the code
//    that was offered; it only counts while the stored code is still that one, so
//    a new or re-stashed code is offered fresh and another account is never
//    blocked by this one. A fresh process starts empty, so a code still stored
//    on the next cold start is offered again, once. It is set only after the
//    push returned without throwing.
//  * The web audit opens only when no stored invite is left to offer. Its own
//    pending code is not touched here; consumePendingWebAudit keeps that until
//    Money Scan has loaded it.
//  * Nothing starts once the effect that asked is gone (Home lost focus, the
//    account changed), and a run that finds another run pushed an invite while it
//    was reading storage stands down, so two overlapping runs open one thing.

import AsyncStorage from '@react-native-async-storage/async-storage';

export type HandoffInvite = 'split' | 'challenge';

/** The order destinations open in. */
export const INVITE_PRIORITY: readonly HandoffInvite[] = ['split', 'challenge'];

// Invite codes are 1-10 letters and digits (lib/inviteLinks.parseInviteUrl); the
// bound is looser on purpose. The stored value is pushed into a route as-is, so
// anything that is not letters and digits is not a code.
const INVITE_CODE_RE = /^[A-Za-z0-9]{1,32}$/;

export interface DashboardHandoffDeps {
    /** The real, onboarded account this run is for. Offers are remembered per account. */
    userId: string;
    /** AsyncStorage key each invite waits under (the keys the join screens export). */
    keys: Record<HandoffInvite, string>;
    open: {
        /** Push the join screen. Synchronous: the offer is remembered the moment it returns. */
        split: (code: string) => void;
        challenge: (code: string) => void;
        /** The existing web-audit claim and handoff. Reads its own pending code. */
        webAudit: () => Promise<void> | void;
    };
    /** True once the effect that started this run is gone. Checked before anything is started. */
    isCancelled?: () => boolean;
}

export type DashboardHandoffOutcome =
    /** The join screen for this invite was pushed. */
    | { kind: 'invite'; invite: HandoffInvite; code: string }
    /** No stored invite is left to offer: the web-audit claim ran (it decides for itself). */
    | { kind: 'web_audit' }
    /** The effect was cleaned up, or another run pushed an invite meanwhile. Nothing started. */
    | { kind: 'cancelled' }
    /** Storage could not be read, or the push threw. Nothing was erased or remembered. */
    | { kind: 'error' };

// `${userId}|${invite}` -> the code that was offered.
const offeredThisSession = new Map<string, string>();
let invitesPushed = 0;

const offerId = (userId: string, invite: HandoffInvite) => `${userId}|${invite}`;

/** Test hook: a cold start. */
export function __resetDashboardHandoffState(): void {
    offeredThisSession.clear();
    invitesPushed = 0;
}

/**
 * The `open` callback for consumePendingWebAudit. The claim is a network round
 * trip, so it can land after Home lost focus or the account changed; navigating
 * then would push Money Scan over whatever the person is looking at. Throwing
 * (not returning) is the contract lib/webAudit relies on: a thrown `open` is an
 * error, the code is NOT marked as handed over, and the pending code survives
 * for the next run (app/web-audit/[code].tsx does the same).
 */
export function guardWebAuditOpen<Audit>(
    isCancelled: () => boolean,
    open: (audit: Audit) => void | Promise<void>,
): (audit: Audit) => void | Promise<void> {
    return (audit) => {
        if (isCancelled()) throw new Error('dashboard handoff is no longer current');
        return open(audit);
    };
}

export async function runDashboardHandoff(deps: DashboardHandoffDeps): Promise<DashboardHandoffOutcome> {
    const pushedAtStart = invitesPushed;
    const stored: Partial<Record<HandoffInvite, string>> = {};
    try {
        for (const invite of INVITE_PRIORITY) {
            const value = await AsyncStorage.getItem(deps.keys[invite]);
            if (typeof value === 'string' && INVITE_CODE_RE.test(value)) stored[invite] = value;
        }
    } catch {
        // Cannot tell whether an invite is waiting, so open nothing: the web
        // audit must not guess its way past one. The next run tries again.
        return { kind: 'error' };
    }

    // From here to the push there is no await, so two overlapping runs cannot
    // both push the same code.
    let next: { invite: HandoffInvite; code: string } | null = null;
    for (const invite of INVITE_PRIORITY) {
        const code = stored[invite];
        const id = offerId(deps.userId, invite);
        const offered = offeredThisSession.get(id);
        // An offer only counts while that code is still the stored one.
        if (offered !== undefined && offered !== code) offeredThisSession.delete(id);
        if (!next && code !== undefined && offeredThisSession.get(id) !== code) next = { invite, code };
    }

    if (deps.isCancelled?.() || invitesPushed !== pushedAtStart) return { kind: 'cancelled' };

    if (next) {
        try {
            deps.open[next.invite](next.code);
        } catch {
            return { kind: 'error' };
        }
        offeredThisSession.set(offerId(deps.userId, next.invite), next.code);
        invitesPushed += 1;
        return { kind: 'invite', ...next };
    }

    try {
        await deps.open.webAudit();
    } catch {
        /* a missed handoff is retried on the next run */
    }
    return { kind: 'web_audit' };
}
