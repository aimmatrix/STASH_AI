// components/pro/ProWelcomeHost.tsx
//
// Headless host for the Pro welcome celebration. Mounted ONCE at the app root
// (app/_layout.tsx) so it survives the route a purchase completed on — people
// subscribe from /solon-call, /assistant/[id], /cashflow and the tabs, and a
// dashboard-only host would miss most of them.
//
// It decides *whether* the celebration is due; ProWelcomeModal owns the motion.
//
// Three ways it fires:
//   · live       — onProWelcomeDue, emitted from the purchase-success branches
//   · deferred   — consumeUnseenProWelcome, for a purchase that landed while no
//                  host was mounted
//   · backfill   — the user was already Pro before this screen shipped
//                  (retired, never shown, for accounts under 72h: D5)
//
// Deliberately gated on splash + onboarding: a celebration that fires over the
// splash screen or mid-signup reads as a bug, not a reward.

import React from 'react';

import { useAccess } from '../../context/accessValue';
import { useAuth } from '../../context/AuthContext';
import { useProStatus } from '../../context/ProStatusContext';
import { useInFirstDays } from '../../hooks/useInFirstDays';
import { useInQuietDays } from '../../hooks/useInQuietDays';
import { Analytics } from '../../lib/analytics';
import { resolvePreferredName } from '../../lib/preferredName';
import { supabase } from '../../lib/supabase';
import {
    consumeUnseenProWelcome,
    markProWelcomeSeen,
    onProWelcomeDue,
    shouldBackfillProWelcome,
    type ProWelcomePayload,
} from '../../lib/proWelcome';
import { ProWelcomeModal } from './ProWelcomeModal';

/**
 * First word of a name, title-cased, or null when it isn't usable as a
 * headline. Long single names are rejected rather than truncated — the h1 is
 * 27px and a 20-character name pushes it to four lines on a small screen, so
 * the un-personalised copy looks better than a mangled one.
 */
export function chooseProWelcomeName(p: {
    nickname?: string | null;
    full_name?: string | null;
} | null | undefined): string | null {
    const name = resolvePreferredName(p);
    if (!name || Array.from(name).length > 14) return null;
    return name.charAt(0).toUpperCase() + name.slice(1);
}

export function ProWelcomeHost({ enabled }: { enabled: boolean }) {
    const { user, avatarUrl, nickname, hasCompletedOnboarding } = useAuth();
    const { viewerIsPro } = useProStatus();
    // Free Pro (the 14-day pilot) is Pro without a purchase: "Welcome to Pro" must not
    // celebrate it (P-G16). The phase is also unknown for a moment after launch, and the
    // grant already mirrors into the profile by then, so that moment waits too.
    const access = useAccess();
    const onFreePro = access.enabled && (access.phase === 'loading' || access.phase === 'active' || access.phase === 'ending_soon');
    const inFirstDays = useInFirstDays();
    const inQuietDays = useInQuietDays();

    const [pending, setPending] = React.useState<ProWelcomePayload | null>(null);
    const [visible, setVisible] = React.useState(false);
    const [firstName, setFirstName] = React.useState<string | null>(null);

    const userId = user?.id ?? null;
    // One celebration per app session, whatever combination of triggers fires.
    const shownRef = React.useRef(false);
    // The account whose backfill was already handled this session. Per user:
    // the host outlives sign-out, so a second account signing in without a
    // cold start gets its own check (and its own first-days retire).
    const backfillCheckedForRef = React.useRef<string | null>(null);

    /* --- live + deferred triggers -------------------------------------- */

    React.useEffect(() => {
        let alive = true;

        void consumeUnseenProWelcome().then((p) => {
            if (alive && p) setPending(p);
        });

        const unsub = onProWelcomeDue((p) => {
            if (alive) setPending(p);
        });

        return () => {
            alive = false;
            unsub();
        };
    }, []);

    /* --- backfill for users who were already Pro ------------------------ */

    React.useEffect(() => {
        if (!enabled || !userId || !viewerIsPro) return;
        if (backfillCheckedForRef.current === userId) return;
        // Not checked, not retired: it can still run once the free days are behind them.
        if (onFreePro) return;
        // Quiet first days (D5): an account under 72h is Pro through a promo or
        // gift, not a purchase, so "Welcome to Pro" would land as a surprise on
        // day 3. Retire the backfill for good; a real purchase still celebrates
        // through the live/deferred triggers above. Unconditional (no seen-read
        // first): markProWelcomeSeen writes the device-local flag before the DB
        // row, so the retire holds even offline, where the DB read fails closed
        // and would have skipped it. Costs one upsert per cold start in the
        // first 72h, and can relabel an earlier 'acted' row as 'dismissed'
        // (nothing reads the reason). Skipped when a celebration already
        // showed this session: its own dismiss records the real reason.
        if (inFirstDays) {
            backfillCheckedForRef.current = userId;
            if (shownRef.current) return;
            void markProWelcomeSeen(userId, 'dismissed').catch(() => {});
            return;
        }
        if (shownRef.current) return;
        // Retention plan D3: past 72h but under 5 active days, wait (not
        // retired, not checked) so the backfill can still run once quiet ends.
        if (inQuietDays) return;
        backfillCheckedForRef.current = userId;

        let alive = true;
        void shouldBackfillProWelcome(userId).then((due) => {
            // Never let the backfill overwrite a live purchase payload — the
            // purchase trigger carries the offering arm for the funnel.
            if (alive && due) setPending((prev) => prev ?? { trigger: 'backfill' });
        });
        return () => { alive = false; };
    }, [enabled, userId, viewerIsPro, inFirstDays, inQuietDays, onFreePro]);

    /* --- promote a pending celebration to visible ----------------------- */

    // Name resolution is deliberately SEPARATE from the visibility decision.
    // Folding them together (await the profile query, then setVisible) meant the
    // effect had to depend on nickname/username, which hydrate a beat after auth
    // bootstrap — the dependency change tore down the in-flight async via its
    // cleanup while shownRef was already latched, and the celebration was
    // swallowed for good. A slow or failed profile read must never cost someone
    // the moment they paid for, so the modal shows on its own schedule and the
    // name simply lands when it lands (well before the headline reveals at
    // 1840ms).
    // The host outlives sign-out: a name resolved for the previous account
    // must never head the next account's celebration.
    React.useEffect(() => {
        setFirstName(null);
    }, [userId]);

    React.useEffect(() => {
        if (!pending || !userId) return;
        let alive = true;

        // The preferred name (nickname, else first word of full_name) is the
        // same one Atlas and the dashboard use (lib/preferredName.ts). Read
        // both columns fresh; AuthContext's nickname is the fallback if the
        // query fails. A username is a handle, never a name.
        void (async () => {
            let row: { nickname?: string | null; full_name?: string | null } = { nickname };
            try {
                const { data, error } = await supabase
                    .from('profiles')
                    .select('full_name, nickname')
                    .eq('id', userId)
                    .maybeSingle();
                if (!error && data) {
                    row = {
                        nickname: (data.nickname as string | null) ?? nickname,
                        full_name: (data.full_name as string | null) ?? null,
                    };
                }
            } catch {
                // non-fatal — fall back to AuthContext's nickname
            }
            if (!alive) return;
            setFirstName(chooseProWelcomeName(row));
        })();

        return () => { alive = false; };
    }, [pending, userId, nickname]);

    React.useEffect(() => {
        if (!pending || !enabled || shownRef.current) return;
        // hasCompletedOnboarding is boolean | null; null means "still loading".
        if (hasCompletedOnboarding !== true) return;
        if (!userId) return;

        shownRef.current = true;
        setVisible(true);
        Analytics.proWelcomeShown({ trigger: pending.trigger, arm: pending.arm ?? undefined });
    }, [pending, enabled, hasCompletedOnboarding, userId]);

    /* --- dismiss -------------------------------------------------------- */

    const handleDismiss = React.useCallback(
        (action: 'explored' | 'continued') => {
            const trigger = pending?.trigger ?? 'backfill';
            setVisible(false);
            setPending(null);
            Analytics.proWelcomeDismissed({ trigger, action });
            if (userId) {
                void markProWelcomeSeen(userId, action === 'explored' ? 'acted' : 'dismissed');
            }
        },
        [pending, userId],
    );

    if (!visible) return null;

    // Coin fallback seed: whatever name we have. Null → the modal renders the
    // "S" brand mark rather than avatarInitial()'s "?".
    const seed = (firstName ?? resolvePreferredName({ nickname }) ?? '').trim();

    return (
        <ProWelcomeModal
            visible
            firstName={firstName}
            avatarUrl={avatarUrl}
            initial={seed ? seed.charAt(0).toUpperCase() : null}
            plan={pending?.plan}
            onDismiss={handleDismiss}
        />
    );
}
