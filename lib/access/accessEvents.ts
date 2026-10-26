// lib/access/accessEvents.ts
//
// Product analytics for the seven-day access pilot (EXPERIMENT.md §Events).
// Every event is canonical in lib/analyticsCatalogue.ts: closed enums only, no
// amounts, merchants, balances, account names or free text (E09). These are
// behaviour signals; grants, assignments and revenue are read from the
// database ledger (access_grant_events, revenuecat_webhook_events), never from
// these client events, so a dropped event cannot change an experiment result.

import { track } from '../analytics';
import { safeEmit } from '../analyticsPolicy';

export type AccessEventName =
    | 'access_offer_viewed'
    | 'access_start_result'
    | 'access_gate_shown'
    | 'access_subscribe_result'
    | 'access_recap_viewed'
    | 'access_reminder_schedule'
    | 'access_export_result'
    | 'access_allowance_used'
    | 'access_allowance_exhausted'
    | 'first_value_reached'
    | 'meaningful_return'
    | 'finding_event';

export function emitAccessEvent(name: AccessEventName, props: Record<string, string | number | boolean | null | undefined>): void {
    safeEmit(() => track(name, props));
}
