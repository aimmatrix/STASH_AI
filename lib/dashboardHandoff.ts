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
// Rules, all pinned in __tests__/dashboardHandoff.test.ts:
//
//  * One destination per run, in this order: split invite, challenge invite, web
//    audit. A split carries a share somebody is waiting to be paid (and an unknown
//    invite kind already defaults to split, lib/inviteLinks.inviteKindFromParam);
//    the audit opens Money Scan, a long task, so it goes last.
//  * An invite key is NEVER removed here. It stays stored until its own join
//    screen has handled the invite (accepted, declined, already in, or the server
//    says it does not exist), so an app kill or a replaced navigation loses
//    nothing: the next cold start redeems it again. This module cannot remove a
//    key (it has no way to), which is the point.
//  * A session latch stops an invite from being pushed twice. It is module state,
//    so a re-run or a remount in the same session leaves a code alone, while a
//    code still stored on the NEXT cold start (fresh module state) is redeemed
//    again. The latch is set only after the push returned without throwing.
//  * The web audit waits for the invites: it never opens while an invite is
//    stored, and nothing else is pushed while an invite already pushed this
//    session is still stored (its screen may still be up). Its own pending code
//    is not touched here; consumePendingWebAudit keeps that until Money Scan has
//    loaded it. Once the invites are handled the audit opens on the next
//    dashboard mount, not instantly.

import AsyncStorage from '@react-native-async-storage/async-storage';

export type HandoffInvite = 'split' | 'challenge';

/** The order destinations open in. */
export const INVITE_PRIORITY: readonly HandoffInvite[] = ['split', 'challenge'];

// Invite codes are 1-10 letters and digits (lib/inviteLinks.parseInviteUrl); the
// bound is looser on purpose. The stored value is pushed into a route as-is, so
// anything that is not letters and digits is not a code.
const INVITE_CODE_RE = /^[A-Za-z0-9]{1,32}$/;

export interface DashboardHandoffDeps {
    /** AsyncStorage key each invite waits under (the keys the join screens export). */
    keys: Record<HandoffInvite, string>;
    open: {
        /** Push the join screen. Synchronous: the latch is set the moment it returns. */
        split: (code: string) => void;
        challenge: (code: string) => void;
        /** The existing web-audit claim and handoff. Reads its own pending code. */
        webAudit: () => Promise<void> | void;
    };
    /** True once the effect that started this run is gone. Checked before an invite is pushed. */
    isCancelled?: () => boolean;
}

export type DashboardHandoffOutcome =
    /** The join screen for this invite was pushed. */
    | { kind: 'invite'; invite: HandoffInvite; code: string }
    /** An invite is already out this session and still stored: nothing else opens. */
    | { kind: 'held'; invite: HandoffInvite; code: string }
    /** No invite is stored: the web-audit claim ran (it decides for itself). */
    | { kind: 'web_audit' }
    /** The effect was cleaned up before anything opened. Nothing was erased or latched. */
    | { kind: 'cancelled' }
    /** Storage could not be read, or the push threw. Nothing was erased or latched. */
    | { kind: 'error' };

const pushedThisSession = new Set<string>();

const latchId = (invite: HandoffInvite, code: string) => `${invite}:${code}`;

/** Test hook: a cold start. */
export function __resetDashboardHandoffState(): void {
    pushedThisSession.clear();
}

export async function runDashboardHandoff(deps: DashboardHandoffDeps): Promise<DashboardHandoffOutcome> {
    const waiting: { invite: HandoffInvite; code: string }[] = [];
    try {
        for (const invite of INVITE_PRIORITY) {
            const stored = await AsyncStorage.getItem(deps.keys[invite]);
            if (typeof stored === 'string' && INVITE_CODE_RE.test(stored)) waiting.push({ invite, code: stored });
        }
    } catch {
        // Cannot tell whether an invite is waiting, so open nothing: the web
        // audit must not guess its way past one. The next launch tries again.
        return { kind: 'error' };
    }

    if (waiting.length === 0) {
        try {
            await deps.open.webAudit();
        } catch {
            /* a missed handoff is retried on the next launch */
        }
        return { kind: 'web_audit' };
    }

    // From here to the latch there is no await, so two overlapping runs cannot
    // both push the same code.
    const alreadyOut = waiting.find((entry) => pushedThisSession.has(latchId(entry.invite, entry.code)));
    if (alreadyOut) return { kind: 'held', ...alreadyOut };

    if (deps.isCancelled?.()) return { kind: 'cancelled' };
    const next = waiting[0];
    try {
        deps.open[next.invite](next.code);
    } catch {
        return { kind: 'error' };
    }
    pushedThisSession.add(latchId(next.invite, next.code));
    return { kind: 'invite', ...next };
}
