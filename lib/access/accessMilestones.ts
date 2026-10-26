// lib/access/accessMilestones.ts
//
// The two frozen behaviour definitions for the pilot (EXPERIMENT.md §Definitions):
//
//   first_value_reached  once per account: a grounded result rendered for data
//                        the person saved (a confirmed plan, reviewed import or
//                        logged expenses). A grant start, an empty dashboard or
//                        an unsaved scan never counts.
//   meaningful_return    once per local calendar day AFTER the first-value day:
//                        a completed money action (expense saved, scan saved,
//                        bill set up/reviewed, recap decision, approved action).
//                        App opens and views never count.
//
// Local markers only decide "first"/"once a day"; the analysis joins events to
// the server's assignment ledger, so a reinstall can at worst repeat a marker,
// never invent a grant or a purchase.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { emitAccessEvent } from './accessEvents';
import type { AccessPhase } from './accessPolicy';

const FIRST_VALUE_KEY = (userId: string) => `access:first-value:v1:${userId}`;
const RETURN_DAY_KEY = (userId: string) => `access:return-day:v1:${userId}`;

export type FirstValuePath = 'plan' | 'scan' | 'manual' | 'statement';
export type ReturnAction = 'expense_saved' | 'scan_saved' | 'bill_reviewed' | 'recap_decision' | 'plan_updated' | 'action_approved';

/** Only pilot members are measured here (legacy accounts have their own funnel events). */
const measured = (phase: AccessPhase) => phase !== 'not_in_pilot' && phase !== 'loading' && phase !== 'unknown' && phase !== 'eligible';

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export async function noteFirstValue(userId: string, args: {
    path: FirstValuePath; phase: AccessPhase; grantStartedAt?: number | null; now?: Date;
}): Promise<boolean> {
    try {
        if (!userId || !measured(args.phase) || (await AsyncStorage.getItem(FIRST_VALUE_KEY(userId)))) return false;
        const now = args.now ?? new Date();
        await AsyncStorage.setItem(FIRST_VALUE_KEY(userId), dayKey(now));
        const minutes = args.grantStartedAt ? Math.max(0, Math.round((now.getTime() - args.grantStartedAt) / 60_000)) : undefined;
        emitAccessEvent('first_value_reached', {
            path: args.path, phase: args.phase,
            minutes_since_access_start: minutes !== undefined && minutes <= 20160 ? minutes : undefined,
        });
        return true;
    } catch {
        return false;
    }
}

export async function noteMeaningfulAction(userId: string, args: {
    action: ReturnAction; phase: AccessPhase; grantStartedAt?: number | null; now?: Date;
}): Promise<boolean> {
    try {
        if (!userId || !measured(args.phase)) return false;
        const now = args.now ?? new Date();
        const today = dayKey(now);
        const firstValueDay = await AsyncStorage.getItem(FIRST_VALUE_KEY(userId));
        // A return is a LATER day than first value; the first day is activation.
        if (!firstValueDay || firstValueDay >= today) return false;
        if ((await AsyncStorage.getItem(RETURN_DAY_KEY(userId))) === today) return false;
        await AsyncStorage.setItem(RETURN_DAY_KEY(userId), today);
        const days = args.grantStartedAt ? Math.max(0, Math.floor((now.getTime() - args.grantStartedAt) / 86_400_000)) : undefined;
        emitAccessEvent('meaningful_return', { action: args.action, phase: args.phase, days_since_start: days });
        return true;
    } catch {
        return false;
    }
}

/** Forget the markers for an account (sign-out / switch / deletion). */
export async function clearAccessMilestones(userId: string): Promise<void> {
    try {
        await AsyncStorage.multiRemove([FIRST_VALUE_KEY(userId), RETURN_DAY_KEY(userId)]);
    } catch {
        // best effort
    }
}
