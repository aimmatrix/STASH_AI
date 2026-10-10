// Pure parts of adhoc-push: the campaign catalogue (copy, touch key, tap target)
// and the send plan. No Deno, no I/O, so jest can import it.
//
// Two one-off pushes (8 Oct 2026):
//   no_log             accounts that finished onboarding and never logged a
//                      real expense or a balance check-in
//   stuck_onboarding   accounts that never finished onboarding
// Cohorts come from SQL (migration 20261008090000), re-checked inside the same
// call that sends, so someone who logs, opts out or finishes in between drops out.

export type AdhocPushCampaignId = 'no_log' | 'stuck_onboarding';

export interface AdhocPushCampaign {
    /** lifecycle_messages.touch_key. One send per user per key, ever. */
    touchKey: string;
    /** The Postgres function that returns the cohort ids. */
    cohortRpc: string;
    title: string;
    body: string;
    /**
     * Where a tap lands (routeLifecycleTarget in app/_layout.tsx). 'log' opens
     * quick add. 'dashboard' sends an unfinished account through the route guard
     * to onboarding, so it needs no client change.
     */
    target: 'log' | 'dashboard';
}

export const ADHOC_PUSH_CAMPAIGNS: Record<AdhocPushCampaignId, AdhocPushCampaign> = {
    no_log: {
        touchKey: 'adhoc_push:no_log:2026-10',
        cohortRpc: 'get_push_no_log_cohort',
        title: 'Your first log takes 10 seconds',
        body: 'Tell Stash what you spent today and see how much you have a day.',
        target: 'log',
    },
    stuck_onboarding: {
        touchKey: 'adhoc_push:stuck_onboarding:2026-10',
        cohortRpc: 'get_push_stuck_onboarding_cohort',
        title: 'We miss you',
        body: 'Finish setting up Stash in about a minute and see how much you have a day.',
        target: 'dashboard',
    },
};

export function isAdhocPushCampaignId(value: unknown): value is AdhocPushCampaignId {
    return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ADHOC_PUSH_CAMPAIGNS, value);
}

/** Largest cohort one call will send. Both cohorts are far smaller. */
export const ADHOC_PUSH_MAX_RECIPIENTS = 300;

export interface AdhocPushPlan {
    /** Users to send to, in input order. */
    sendTo: string[];
    /** Already sent this campaign (once-guard). */
    alreadySent: string[];
    /** In the cohort but no token on file. */
    noToken: string[];
}

export function planAdhocPush(args: {
    cohortUserIds: readonly string[];
    sentUserIds: ReadonlySet<string>;
    tokenUserIds: ReadonlySet<string>;
    limit?: number;
}): AdhocPushPlan {
    const sendTo: string[] = [];
    const alreadySent: string[] = [];
    const noToken: string[] = [];
    const seen = new Set<string>();
    for (const id of args.cohortUserIds) {
        if (seen.has(id)) continue;
        seen.add(id);
        if (args.sentUserIds.has(id)) alreadySent.push(id);
        else if (!args.tokenUserIds.has(id)) noToken.push(id);
        else sendTo.push(id);
    }
    const cap = args.limit && args.limit > 0 ? args.limit : ADHOC_PUSH_MAX_RECIPIENTS;
    return { sendTo: sendTo.slice(0, cap), alreadySent, noToken };
}
