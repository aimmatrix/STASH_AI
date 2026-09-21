// hooks/useSplitBills.tsx
//
// Lists split bills the user is creator of OR participant in. Supabase
// realtime keeps it fresh as participants accept/decline/pay.
//
// SHARED, NOT PER-SCREEN. `SplitBillsProvider` mounts the single instance from
// the root layout and `useSplitBills()` reads it. Six surfaces consume it (the
// dashboard tile, the Friends tab's balance line, the split-bill list, a bill's
// detail screen, the per-person screen and the debts screen) and several are
// mounted at the same time — Expo Router tabs never unmount, so the dashboard
// tile is live while any of the others is open. As a per-screen hook that meant
// N copies of the same two queries AND a broken realtime channel; see the
// channel effect below for why "two subscriptions" was really "none".

import React, { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { SplitBill, SplitBillParticipant } from '../lib/splitBill';
import { convertMinorAcrossCurrencies } from '../lib/splitBillConversion';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { resolveDisplayName } from '../lib/userDisplay';
import type { SplitClaim, SplitLineItem } from '../lib/splitMath';

/**
 * `split_bills.claim_mode` is added by the self-claim migration but isn't yet
 * on the shared `SplitBill` type (owned by lib/splitBill.ts). We surface it via
 * this augmented row so the detail screen can branch on it without reaching
 * into the lib type. Defaults to 'creator' for legacy rows.
 */
export type SplitBillWithMode = SplitBill & { claim_mode: 'creator' | 'self' };

interface State {
    bills: SplitBillWithMode[];
    participantsByBill: Record<string, SplitBillParticipant[]>;
    /** user_id → display name for the viewer's friends. See `fetchFriendNames`. */
    namesByUserId: Record<string, string>;
    loading: boolean;
    refreshing: boolean;
    error: string | null;
}

/** The subset of a friend row we need to build a display name. */
type FriendNameRow = {
    user_id: string;
    nickname?: string | null;
    username?: string | null;
    full_name?: string | null;
};

/**
 * user_id → display name for every accepted friend.
 *
 * The only cross-user name source this client has: `profiles` is self-read
 * only, so a bill somebody ELSE created carries no readable name for them.
 * `list_friends_overview` is the same SECURITY DEFINER RPC the friend picker
 * uses, so this re-reads data the user can already see. Failures are silent —
 * a missing name only costs a fallback label.
 */
async function fetchFriendNames(): Promise<Record<string, string>> {
    const { data, error } = await supabase.rpc('list_friends_overview');
    if (error || !data) return {};
    const out: Record<string, string> = {};
    for (const f of ((data as { friends?: FriendNameRow[] }).friends ?? [])) {
        const name = resolveDisplayName(f, '').trim();
        if (f.user_id && name) out[f.user_id] = name;
    }
    return out;
}

/**
 * Who asked for a refetch — decides which spinner (if any) it may drive.
 * 'initial' owns `loading`, 'refresh' owns `refreshing` (the split-bill and
 * debts screens' RefreshControl), 'background' owns nothing and stays
 * invisible. Realtime must never drive a RefreshControl: flipping `refreshing`
 * while the inset is still animating is what wedged the dashboard and the
 * Goals tab (see hooks/useDashboardData.ts, hooks/useGoals.tsx).
 */
type SplitBillsFetchMode = 'initial' | 'refresh' | 'background';

/**
 * The one split-bill instance. Mounted once by `SplitBillsProvider`; every
 * screen reads it through `useSplitBills` below.
 *
 * `enabled` is for the no-provider fallback only — an inert instance fetches
 * nothing and opens no channel.
 */
function useSplitBillsStore(enabled: boolean) {
    const [state, setState] = useState<State>({
        bills: [],
        participantsByBill: {},
        namesByUserId: {},
        loading: true,
        refreshing: false,
        error: null,
    });

    /**
     * The account `state` belongs to. Also keys the realtime channel, so
     * clearing it tears the previous account's subscription down.
     */
    const [viewerUserId, setViewerUserId] = useState<string | null>(null);

    /**
     * `undefined` = not resolved yet, which is distinct from `null` = signed
     * out. Lets the auth listener tell a first resolution from a real account
     * change.
     */
    const authUserIdRef = useRef<string | null | undefined>(undefined);

    /**
     * Bumped whenever the account changes. A pass that was already in flight
     * resolved `getUser()` under the PREVIOUS account, so without this its late
     * reply would write that account's bills back over the cleared state — for
     * a beat, the new user would be looking at someone else's debts.
     */
    const fetchGenerationRef = useRef(0);

    // Single-flight coordination — see `fetchAll` below.
    const inFlightRef = useRef<Promise<void> | null>(null);
    const rerunRef = useRef(false);
    const userRefreshRef = useRef(false);

    const runFetchAll = useCallback(async (mode: SplitBillsFetchMode) => {
        if (!enabled) return; // Inert fallback — a provider owns the real instance.

        // Everything below writes state only while this pass is still the
        // current account's pass. See fetchGenerationRef.
        const generation = fetchGenerationRef.current;
        const isStale = () => fetchGenerationRef.current !== generation;

        // `refreshing` is owned by fetchAll for the whole coalesced chain, so
        // nothing in here touches it.
        setState((s) => ({
            ...s,
            loading: mode === 'initial' ? s.bills.length === 0 : s.loading,
            error: null,
        }));

        const { data: { user } } = await supabase.auth.getUser();
        if (isStale()) return;
        if (!user) {
            // Seeds authUserIdRef so the listener below can tell this first
            // resolution from a later account change.
            authUserIdRef.current = null;
            setViewerUserId(null);
            setState((s) => ({
                ...s,
                bills: [],
                participantsByBill: {},
                namesByUserId: {},
                loading: false,
                error: null,
            }));
            return;
        }
        authUserIdRef.current = user.id;
        setViewerUserId(user.id);

        // Bills: creator OR participant. RLS handles the OR via two policies,
        // so a single SELECT * pulls both.
        const { data: bills, error: billsErr } = await supabase
            .from('split_bills')
            .select('id, creator_id, title, total_amount, currency, status, direction, payee_contact_name, invite_code, payee_bank_account_id, created_at, completed_at, claim_mode, finalized_at')
            .order('created_at', { ascending: false });

        if (isStale()) return;
        if (billsErr) {
            setState((s) => ({ ...s, loading: false, error: billsErr.message }));
            return;
        }

        const billIds = (bills ?? []).map((b) => b.id);
        let participants: SplitBillParticipant[] = [];

        if (billIds.length > 0) {
            const LEGACY_PARTICIPANT_COLS = 'id, split_bill_id, user_id, contact_name, amount_owed, amount_paid, status, payment_method, payment_reference, paid_at, is_self, created_at, currency_code, amount_owed_local, amount_paid_local, fx_rate_locked, settle_rail, proof_url, proof_status';
            // Column sets tried newest-first. Each tier adds the columns from a
            // later migration; a client running against a DB that predates one
            // gets 42703 (undefined column) and drops to the next tier rather
            // than losing the whole participants fetch.
            //
            // Order matters and is not cosmetic: the reminder fields arrive with
            // migration 20260915172139, which is NEWER than pending_amount(_local)
            // from split-partial-payments. Collapsing straight to the legacy list
            // when the reminder columns are missing would also drop pending_amount,
            // which is already live in production — a real regression in
            // part-payment display for the window before the new migration lands.
            const PARTICIPANT_COL_TIERS = [
                `${LEGACY_PARTICIPANT_COLS}, pending_amount, pending_amount_local, last_reminded_at, reminder_count`,
                `${LEGACY_PARTICIPANT_COLS}, pending_amount, pending_amount_local`,
                LEGACY_PARTICIPANT_COLS,
            ];

            let pData: SplitBillParticipant[] | null = null;
            let pErr: { code?: string; message?: string } | null = null;
            for (const cols of PARTICIPANT_COL_TIERS) {
                const res = await supabase
                    .from('split_bill_participants')
                    .select(cols)
                    .in('split_bill_id', billIds);
                pData = (res.data ?? null) as SplitBillParticipant[] | null;
                pErr = res.error;
                if (!pErr) break;
                // Anything that isn't a missing column is a real failure — a
                // network drop or an RLS denial must not silently degrade the
                // column set and hide the problem.
                if (pErr.code !== '42703') break;
            }
            if (pErr) {
                console.error('[useSplitBills] participants fetch failed:', pErr);
            } else {
                participants = (pData ?? []) as SplitBillParticipant[];
            }
        }

        const grouped: Record<string, SplitBillParticipant[]> = {};
        for (const p of participants) {
            (grouped[p.split_bill_id] ??= []).push(p);
        }

        // A mirror IOU ("I owe Dan") is stored from the CREDITOR's side:
        // creator_id is the friend and the bill carries no is_self row at all,
        // so the organiser's name is nowhere in the rows above. Pull the friend
        // names only when such a bill is actually on screen — the common case
        // (own bills, ordinary joined bills with an is_self row) pays nothing.
        const needsCreatorNames = (bills ?? []).some(
            (b) => b.creator_id !== user.id && !(grouped[b.id] ?? []).some((p) => p.is_self),
        );
        const namesByUserId = needsCreatorNames ? await fetchFriendNames() : {};
        if (isStale()) return;

        setState((s) => ({
            ...s,
            // claim_mode may be absent on rows created before the self-claim
            // migration; default to 'creator' so legacy bills behave unchanged.
            bills: (bills ?? []).map((b) => ({
                ...(b as SplitBill),
                claim_mode: ((b as { claim_mode?: string }).claim_mode ?? 'creator') as 'creator' | 'self',
                finalized_at: (b as { finalized_at?: string | null }).finalized_at ?? null,
            })),
            participantsByBill: grouped,
            namesByUserId,
            loading: false,
            error: null,
        }));
    }, [enabled]);

    /**
     * Serialised entry point for every refetch — mirrors hooks/useGoals.tsx.
     * At most one pass in flight (overlapping callers join it), one queued
     * follow-up, and the user's spinner raised and lowered exactly once for the
     * whole chain. Now that a single instance serves the dashboard tile, the
     * Friends tab and every split-bill screen at once, an un-serialised fetch
     * would let one screen's pull and another's realtime wakeup interleave.
     */
    const fetchAll = useCallback((mode: SplitBillsFetchMode = 'background'): Promise<void> => {
        if (!enabled) return Promise.resolve();

        if (mode === 'refresh' && !userRefreshRef.current) {
            userRefreshRef.current = true;
            setState((s) => ({ ...s, refreshing: true }));
        }

        if (inFlightRef.current) {
            rerunRef.current = true;
            return inFlightRef.current;
        }

        const chain = (async () => {
            await runFetchAll(mode);
            for (let extra = 0; extra < 2; extra += 1) {
                if (!rerunRef.current) break;
                rerunRef.current = false;
                await runFetchAll('background');
            }
            rerunRef.current = false;
        })().finally(() => {
            inFlightRef.current = null;
            if (userRefreshRef.current) {
                userRefreshRef.current = false;
                setState((s) => ({ ...s, refreshing: false }));
            }
        });

        inFlightRef.current = chain;
        return chain;
    }, [enabled, runFetchAll]);

    useEffect(() => { void fetchAll('initial'); }, [fetchAll]);

    /**
     * The provider is mounted at the ROOT and never unmounts, so — unlike the
     * old per-screen hook, whose state died with the screen — nothing else
     * would drop the previous account's rows on sign-out. These are other
     * people's debts, so they must not survive an account change.
     */
    useEffect(() => {
        if (!enabled) return;
        const { data } = supabase.auth.onAuthStateChange((_event, session) => {
            const nextUserId = session?.user?.id ?? null;
            const prevUserId = authUserIdRef.current;
            authUserIdRef.current = nextUserId;

            // Not resolved yet — the mount fetch above is already handling it.
            if (prevUserId === undefined) return;
            // A token refresh is not an account change. AuthContext re-issues
            // the user object constantly; only an id change counts.
            if (prevUserId === nextUserId) return;

            // Invalidate anything already in flight for the old account.
            fetchGenerationRef.current += 1;
            setViewerUserId(null);
            setState({
                bills: [],
                participantsByBill: {},
                namesByUserId: {},
                loading: nextUserId !== null,
                refreshing: false,
                error: null,
            });
            if (nextUserId) void fetchAll('initial');
        });
        return () => { data.subscription.unsubscribe(); };
    }, [enabled, fetchAll]);

    // Realtime: refresh on any change to bills/participants. Debounced so a
    // bill create (1 split_bills INSERT + N split_bill_participants INSERTs in
    // the same transaction) collapses into one refetch.
    const refetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const scheduleRefetch = useCallback(() => {
        if (refetchTimerRef.current) clearTimeout(refetchTimerRef.current);
        refetchTimerRef.current = setTimeout(() => {
            refetchTimerRef.current = null;
            void fetchAll('background');
        }, 400);
    }, [fetchAll]);

    /**
     * Exactly ONE channel for the whole app, because this store is mounted
     * once. It used to be per-consumer, and supabase-js dedupes `channel()` by
     * topic: a second consumer got the SAME RealtimeChannel object, appended
     * its own bindings to it, and its `subscribe()` was a no-op because the
     * channel was no longer `closed`. The server then acknowledged the join
     * with fewer bindings than the client held, which realtime-js treats as a
     * fatal "mismatch between server and client bindings" and errors the
     * channel — silently, since nothing passed a status callback. Two mounted
     * consumers meant NO realtime at all, not two subscriptions. Keyed on
     * `viewerUserId` (not an async getUser() inside the effect) so teardown is
     * deterministic and an account change closes the old account's channel.
     */
    useEffect(() => {
        if (!enabled || !viewerUserId) return;

        const channel = supabase
            .channel(`split_bills_${viewerUserId}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'split_bills' }, scheduleRefetch)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'split_bill_participants' }, scheduleRefetch)
            .subscribe();

        return () => {
            if (refetchTimerRef.current) {
                clearTimeout(refetchTimerRef.current);
                refetchTimerRef.current = null;
            }
            supabase.removeChannel(channel);
        };
    }, [enabled, viewerUserId, scheduleRefetch]);

    const refresh = useCallback(() => fetchAll('refresh'), [fetchAll]);

    return useMemo(() => ({ ...state, refresh }), [state, refresh]);
}

export type SplitBillsApi = ReturnType<typeof useSplitBillsStore>;

const SplitBillsContext = createContext<SplitBillsApi | null>(null);

/**
 * Owns the single shared split-bill instance. Mount once, above anything that
 * reads split bills — the dashboard tile and the Friends tab both read it at
 * app start, and every split-bill screen reads it on open.
 */
export function SplitBillsProvider({ children }: { children: React.ReactNode }) {
    const value = useSplitBillsStore(true);
    return <SplitBillsContext.Provider value={value}>{children}</SplitBillsContext.Provider>;
}

/**
 * Reads the shared split-bill instance.
 *
 * Falls back to a private instance when no provider is mounted, so components
 * rendered in isolation (unit tests, storybook-style harnesses) keep working
 * exactly as they did before. In the app the provider is always present, so the
 * fallback stays inert and costs nothing.
 */
export function useSplitBills(): SplitBillsApi {
    const shared = useContext(SplitBillsContext);
    const fallback = useSplitBillsStore(shared === null);
    return shared ?? fallback;
}

// ─────────────────────────────────────────────────────────────────────────────
// Net-by-person — "Sara owes you £12"
//
// Rolls the same per-bill exposure the dashboard tile already computes up to
// the COUNTERPARTY instead of the bill, so friend debts can be read as people.
//
// MONEY MATH RULES (do not "simplify" these):
//   * Amounts come from the LOCKED local-currency columns first
//     (`amount_owed_local` / `amount_paid_local`) and only fall back to the
//     bill-currency columns when no snapshot exists. FX is NEVER re-derived
//     here — a leg is emitted in the currency it is denominated in, and the
//     caller converts to the viewer's currency with live rates exactly once.
//   * Partial settle-ups reduce a leg because `*_paid*` is subtracted from
//     `*_owed*` (splitbill-submit-proof accrues `amount_paid_local` per
//     partial payment), matching `remainingOwedLocal` in lib/splitBill.ts.
//   * IOUs are NOT a separate model — `createIouBill` writes the same
//     split_bills / split_bill_participants rows, so they flow through here
//     for free.
// ─────────────────────────────────────────────────────────────────────────────

/** Bill fields this aggregation needs — keeps the helper testable in isolation. */
export type DebtBill = Pick<
    SplitBill,
    'id' | 'creator_id' | 'title' | 'currency' | 'status' | 'direction' | 'payee_contact_name'
>;

/** One bill's outstanding exposure against one counterparty. */
export interface DebtLeg {
    billId: string;
    billTitle: string;
    /**
     * `billTitle` is a generated English stand-in ('Split bill'), not the user's
     * own title — the UI must run it through translateUiString before rendering.
     */
    titleIsFallback?: boolean;
    /** Outstanding amount in minor units, denominated in `currency`. Always > 0. */
    minor: number;
    /** Currency `minor` is denominated in (the locked local currency when set). */
    currency: string;
    /** +1 = they owe you · -1 = you owe them. */
    sign: 1 | -1;
}

/**
 * A generated stand-in for a counterparty we hold no name for. `template` is an
 * English translation key; `tokens` carry raw user data (a bill title), so the
 * key stays translatable and the data stays untranslated.
 */
export interface PersonFallbackLabel {
    template: string;
    tokens?: Record<string, string>;
}

export interface PersonDebt {
    /** Stable identity — linked account when we have one, else the typed name. */
    key: string;
    userId: string | null;
    /**
     * The counterparty's real name when we have one, otherwise the English
     * rendering of `fallback`. NEVER render this directly — call
     * `personDisplayLabel`, which translates the fallback case.
     */
    displayName: string;
    /** Set only when `displayName` is generated rather than a real name. */
    fallback?: PersonFallbackLabel;
    legs: DebtLeg[];
    /** Distinct currencies across `legs` — feed straight to fetchRatesBillToUser. */
    currencies: string[];
}

function debtToMinor(n: number): number {
    return Math.round(Number(n || 0) * 100);
}

/**
 * The participant row carries its own locked currency snapshot. These accessors
 * prefer the locked values over the bill currency, so a Nigerian user joining a
 * £10 bill nets the ₦-equivalent that was frozen at accept time.
 *
 * Shared with components/SplitBillCard.tsx — the tile totals and the per-person
 * rows MUST read the same columns or they disagree on screen.
 */
export function participantOwedMinor(p: Pick<SplitBillParticipant, 'amount_owed' | 'amount_owed_local'>): number {
    const local = Number(p.amount_owed_local);
    if (Number.isFinite(local) && local > 0) return Math.round(local * 100);
    return debtToMinor(p.amount_owed);
}
export function participantPaidMinor(p: Pick<SplitBillParticipant, 'amount_paid' | 'amount_paid_local'>): number {
    const localPaid = Number(p.amount_paid_local);
    if (Number.isFinite(localPaid) && localPaid > 0) return Math.round(localPaid * 100);
    return debtToMinor(p.amount_paid);
}
export function participantCurrency(
    p: { currency_code?: string | null },
    bill: { currency: string },
): string {
    return ((p.currency_code || bill.currency || 'GBP').trim().toUpperCase()) || 'GBP';
}

/** A participant row still carries exposure unless it's fully settled or refused. */
function isLiveParticipant(p: SplitBillParticipant): boolean {
    return p.status !== 'paid' && p.status !== 'declined';
}

/**
 * Best label for the person who organised a bill the viewer merely JOINED.
 *
 * The organiser's own participant row is the first source. A mirror IOU has no
 * such row (the creditor is only `creator_id`), so the caller passes in the
 * friend-name map — `profiles` is self-read only, so that map, not a profile
 * query, is the cross-user lookup.
 */
function organiserLabel(
    parts: SplitBillParticipant[],
    creatorId: string,
    namesByUserId?: Record<string, string>,
): string {
    const selfRow = parts.find((p) => p.is_self);
    const name = (selfRow?.contact_name ?? '').trim();
    if (name && !/^(you|me|myself)$/i.test(name)) return name;
    return (namesByUserId?.[creatorId] ?? '').trim();
}

/**
 * The label to actually put on screen for a counterparty.
 *
 * Real names pass through untouched (never machine-translate a person's name);
 * generated stand-ins are translated here, so the 7 non-English locales don't
 * get an English literal. Both debt surfaces MUST use this — a row's
 * `displayName` is English-only when `fallback` is set.
 */
export function personDisplayLabel(person: Pick<PersonDebt, 'displayName' | 'fallback'>): string {
    const fb = person.fallback;
    if (!fb) return person.displayName;
    const template = translateUiString(fb.template);
    return fb.tokens ? fillTokens(template, fb.tokens) : template;
}

/** Same rule for a leg's bill title: user titles raw, 'Split bill' translated. */
export function legTitleLabel(leg: Pick<DebtLeg, 'billTitle' | 'titleIsFallback'>): string {
    return leg.titleIsFallback ? translateUiString(leg.billTitle) : leg.billTitle;
}

/**
 * Net exposure per counterparty, newest-bill-first within each person.
 *
 * Branch-for-branch the same ownership model as the dashboard tile:
 *   creator + i_owe_them  → the viewer's own `is_self` row, owed to the payee.
 *   creator + owed_to_me  → every OTHER participant owes the viewer.
 *   joined  + i_owe_them  → the organiser owes the viewer.
 *   joined  + owed_to_me  → the viewer owes the organiser.
 *
 * A counterparty is keyed by linked account when there is one and by typed name
 * otherwise, then `mergeNameOnlyBuckets` folds the two together so an IOU that
 * lost the friend's user_id still nets against their linked bills.
 */
export function computeNetByPerson(
    bills: DebtBill[],
    participantsByBill: Record<string, SplitBillParticipant[]>,
    userId: string | undefined,
    /** Friend names from `useSplitBills` — names the creator of a mirror IOU. */
    namesByUserId?: Record<string, string>,
): PersonDebt[] {
    if (!userId) return [];
    const out = new Map<string, PersonDebt>();
    // Input order is newest-bill-first; remember it so the merge pass below can
    // restore that order after folding two buckets together.
    const billOrder = new Map<string, number>();
    bills.forEach((b, i) => { if (!billOrder.has(b.id)) billOrder.set(b.id, i); });

    interface Identity {
        userId: string | null;
        /** The counterparty's real name — '' when we hold none. */
        name: string;
        /** Stand-in used when `name` is empty. Without it the leg is dropped. */
        fallback?: PersonFallbackLabel;
        /**
         * Replaces the name-derived key. Used for nameless counterparties, which
         * must NOT all collapse into one fictitious person.
         */
        keyOverride?: string;
    }

    const push = (identity: Identity, leg: DebtLeg) => {
        if (!(leg.minor > 0)) return;
        const name = identity.name.trim();
        const fallback = name ? undefined : identity.fallback;
        // No name and no stand-in: nothing we could label this row with.
        if (!name && !fallback) return;
        const fallbackName = fallback
            ? (fallback.tokens ? fillTokens(fallback.template, fallback.tokens) : fallback.template)
            : '';
        // Contacts with no linked account can only be keyed by name, so the
        // same person typed into two bills merges, while a linked account
        // never collides with an unrelated namesake. Nameless counterparties
        // get a per-bill key so unrelated debts stay separate rows.
        const key = identity.userId
            ? `u:${identity.userId}`
            : name
              ? `n:${name.toLowerCase()}`
              : identity.keyOverride ?? 'n:';
        let row = out.get(key);
        if (!row) {
            row = {
                key,
                userId: identity.userId,
                displayName: name || fallbackName,
                legs: [],
                currencies: [],
            };
            if (fallback) row.fallback = fallback;
            out.set(key, row);
        } else if (name && row.fallback) {
            // A real name from a later bill always beats the stand-in.
            row.displayName = name;
            delete row.fallback;
        }
        row.legs.push(leg);
        if (!row.currencies.includes(leg.currency)) row.currencies.push(leg.currency);
    };

    for (const bill of bills) {
        if (bill.status === 'cancelled') continue;
        const parts = participantsByBill[bill.id] ?? [];
        const isCreator = bill.creator_id === userId;
        const creatorOwes = bill.direction === 'i_owe_them';
        const billCur = (bill.currency || 'GBP').toUpperCase();
        const ownTitle = (bill.title ?? '').trim();
        const billTitle = ownTitle || 'Split bill';
        const titleIsFallback = !ownTitle;

        if (isCreator && creatorOwes) {
            // The viewer owes the off-app payee who fronted the money.
            for (const p of parts) {
                if (!p.is_self || !isLiveParticipant(p)) continue;
                push(
                    {
                        userId: null,
                        name: (bill.payee_contact_name ?? '').trim(),
                        fallback: { template: 'Someone' },
                        keyOverride: `n:bill:${bill.id}`,
                    },
                    {
                        billId: bill.id,
                        billTitle,
                        titleIsFallback,
                        minor: Math.max(0, participantOwedMinor(p) - participantPaidMinor(p)),
                        currency: participantCurrency(p, bill),
                        sign: -1,
                    },
                );
            }
            continue;
        }

        if (isCreator) {
            // Everyone else on the viewer's own bill owes the viewer. Their
            // debt to the viewer is denominated in the BILL currency (the
            // locked local snapshot is what THEY pay in, not what the viewer
            // collects), so this side stays on amount_owed / amount_paid.
            for (const p of parts) {
                if (p.is_self || p.user_id === userId || !isLiveParticipant(p)) continue;
                push(
                    {
                        userId: p.user_id ?? null,
                        name: (p.contact_name ?? '').trim(),
                        // A linked-but-unnamed participant still owes real money;
                        // their user_id keeps the row distinct.
                        fallback: p.user_id ? { template: 'Someone' } : undefined,
                    },
                    {
                        billId: bill.id,
                        billTitle,
                        titleIsFallback,
                        minor: Math.max(0, debtToMinor(p.amount_owed) - debtToMinor(p.amount_paid)),
                        currency: billCur,
                        sign: 1,
                    },
                );
            }
            continue;
        }

        // Joined someone else's bill — the organiser is the counterparty and
        // the viewer's own row carries the locked local snapshot.
        const myPart = parts.find((p) => p.user_id === userId) ?? null;
        if (!myPart || !isLiveParticipant(myPart)) continue;
        push(
            {
                userId: bill.creator_id,
                name: organiserLabel(parts, bill.creator_id, namesByUserId),
                // Still nameless: an organiser who isn't a friend of the viewer
                // and left no is_self row is simply not in the data the joiner
                // can read. Naming the bill at least tells joined bills apart.
                fallback: ownTitle
                    ? { template: 'Organiser · {title}', tokens: { '{title}': ownTitle } }
                    : { template: 'Bill organiser' },
            },
            {
                billId: bill.id,
                billTitle,
                titleIsFallback,
                minor: Math.max(0, participantOwedMinor(myPart) - participantPaidMinor(myPart)),
                currency: participantCurrency(myPart, bill),
                sign: creatorOwes ? 1 : -1,
            },
        );
    }

    return mergeNameOnlyBuckets([...out.values()], billOrder);
}

/**
 * FINDING B2: the same friend can land in two buckets — `u:<id>` from a bill
 * where they are a participant row, and `n:<name>` from a bill where they
 * survive only as a typed `payee_contact_name` / `contact_name`. Left unmerged,
 * opposing debts never net: the screen claims both "Dan owes you £20" AND
 * "You owe Dan £20" instead of All square.
 *
 * A LINKED friend IOU no longer needs this in either direction: 'they owe me'
 * gives them a participant row and 'I owe them' is mirrored into their account
 * (creator_id = the friend), so both land in the same `u:<userId>` bucket. Only
 * off-app names — a hand-typed payee or contact — still merge by name here.
 *
 * So fold every name-keyed bucket into the linked bucket whose real name
 * matches, case-insensitively and trimmed. Deliberately strict:
 *   * only exact matches fold — no fuzzy/first-name matching, because a wrong
 *     merge silently nets two different people's money together;
 *   * a bucket whose name is a generated stand-in is never a merge target (we
 *     don't know that person's name, so we can't claim it matches);
 *   * if two linked people share a lowercased name, the ambiguous name-only
 *     bucket stays separate rather than being attached to the wrong one.
 */
function mergeNameOnlyBuckets(rows: PersonDebt[], billOrder: Map<string, number>): PersonDebt[] {
    const byName = new Map<string, PersonDebt[]>();
    for (const row of rows) {
        if (!row.userId || row.fallback) continue;
        const name = row.displayName.toLowerCase().trim();
        if (!name) continue;
        const bucket = byName.get(name);
        if (bucket) bucket.push(row);
        else byName.set(name, [row]);
    }
    if (byName.size === 0) return rows;

    const merged = new Set<string>();
    for (const row of rows) {
        if (row.userId || row.fallback) continue;
        const name = row.displayName.toLowerCase().trim();
        if (!name) continue;
        const targets = byName.get(name);
        // 0 = nothing to merge into · >1 = ambiguous, leave it alone.
        if (!targets || targets.length !== 1) continue;
        const target = targets[0];
        target.legs.push(...row.legs);
        for (const c of row.currencies) {
            if (!target.currencies.includes(c)) target.currencies.push(c);
        }
        merged.add(row.key);
    }
    if (merged.size === 0) return rows;

    // Folding appended legs out of order; restore newest-bill-first.
    const order = (leg: DebtLeg) => billOrder.get(leg.billId) ?? Number.MAX_SAFE_INTEGER;
    for (const row of rows) {
        if (row.legs.length > 1) row.legs.sort((a, b) => order(a) - order(b));
    }
    return rows.filter((row) => !merged.has(row.key));
}

/** Every distinct currency across a people list — one FX fetch covers them all. */
export function collectDebtCurrencies(people: PersonDebt[]): string[] {
    return [...new Set(people.flatMap((p) => p.currencies))];
}

/**
 * A person's net in the VIEWER's currency, minor units.
 * `> 0` they owe you · `< 0` you owe them · `null` when a rate is missing
 * (never guess a rate — the UI shows a dash instead).
 */
export function netMinorInUserCurrency(
    person: PersonDebt,
    userCurrency: string,
    rates: Record<string, number>,
): number | null {
    const target = (userCurrency || 'GBP').trim().toUpperCase();
    let net = 0;
    for (const leg of person.legs) {
        const rate = leg.currency === target ? 1 : rates[leg.currency];
        if (rate === undefined) return null;
        net += leg.sign * convertMinorAcrossCurrencies(leg.minor, rate);
    }
    return net;
}

// ─────────────────────────────────────────────────────────────────────────────
// Exposure: the two headline totals ("You owe" / "Owed to you")
// ─────────────────────────────────────────────────────────────────────────────

/** One bill's outstanding exposure, split by leg because the two sides can be
 *  denominated differently: a participant's owe-side sits in their own LOCKED
 *  currency (post-20260522 migration) while the creator's owed-side aggregates
 *  in the bill currency. */
export interface ExposureContribution {
    oweMinor: number;
    oweCurrency: string;
    owedMinor: number;
    owedCurrency: string;
}

export interface Exposure {
    contributions: ExposureContribution[];
    /** Bills with something still outstanding either way. */
    activeCount: number;
    /** Every currency the contributions are denominated in — feed to fetchRatesBillToUser. */
    activeCurrencies: string[];
}

function toMinorAmount(n: number): number {
    return Math.round(Number(n || 0) * 100);
}

/**
 * Per-bill outstanding exposure for the viewer, in each leg's OWN currency.
 *
 * This is the single source of the "You owe / Owed to you" pair — the dashboard
 * card and the Split Bills hub both read it, so the two can never disagree.
 * Deliberately NOT derived from computeNetByPerson: that drops legs it cannot
 * label with a person, which is right for a per-friend list and wrong for a
 * total.
 */
export function computeExposure(
    bills: DebtBill[],
    participantsByBill: Record<string, SplitBillParticipant[]>,
    userId: string | undefined,
): Exposure {
    const contributions: ExposureContribution[] = [];
    let active = 0;
    if (!userId) return { contributions, activeCount: 0, activeCurrencies: [] };

    for (const bill of bills) {
        if (bill.status === 'cancelled') continue;
        const parts = participantsByBill[bill.id] ?? [];
        const isCreator = bill.creator_id === userId;
        const myPart = parts.find((p) => p.user_id === userId) ?? null;
        const creatorOwes = bill.direction === 'i_owe_them';
        const billCur = (bill.currency || 'GBP').toUpperCase();
        let billOwe = 0;
        let billOwed = 0;
        let oweCurrency = billCur;
        let owedCurrency = billCur;

        if (isCreator) {
            if (creatorOwes) {
                for (const p of parts) {
                    if (!p.is_self || !isLiveParticipant(p)) continue;
                    // Creator is also a participant on i_owe_them bills, and
                    // that row carries its own locked snapshot.
                    billOwe += Math.max(0, participantOwedMinor(p) - participantPaidMinor(p));
                    oweCurrency = participantCurrency(p, bill);
                }
            } else {
                for (const p of parts) {
                    if (p.is_self || p.user_id === userId || !isLiveParticipant(p)) continue;
                    // Other participants — sum at bill-currency level so a
                    // single owedCurrency dimension works.
                    billOwed += Math.max(0, toMinorAmount(p.amount_owed) - toMinorAmount(p.amount_paid));
                }
            }
        } else if (myPart && isLiveParticipant(myPart)) {
            const pendingMinor = Math.max(
                0,
                participantOwedMinor(myPart) - participantPaidMinor(myPart),
            );
            if (creatorOwes) {
                billOwed = pendingMinor;
                // pendingMinor came from the LOCKED local columns, so it is
                // denominated in this participant's own currency — not the
                // bill's. Labelling it billCur converted it with the wrong
                // leg's rate for cross-currency joiners.
                owedCurrency = participantCurrency(myPart, bill);
            } else {
                billOwe = pendingMinor;
                oweCurrency = participantCurrency(myPart, bill);
            }
        }

        if (billOwe > 0 || billOwed > 0) {
            active += 1;
            contributions.push({ oweMinor: billOwe, oweCurrency, owedMinor: billOwed, owedCurrency });
        }
    }

    const activeCurrencies = [
        ...new Set([
            ...contributions.filter((c) => c.oweMinor > 0).map((c) => c.oweCurrency),
            ...contributions.filter((c) => c.owedMinor > 0).map((c) => c.owedCurrency),
        ]),
    ];
    return { contributions, activeCount: active, activeCurrencies };
}

/**
 * Roll the per-bill contributions up into the viewer's currency. A leg whose
 * rate is missing is SKIPPED rather than guessed — callers gate on
 * `exposureRatesUsable` before showing the figures at all.
 */
export function sumExposureInUserCurrency(
    contributions: ExposureContribution[],
    userCurrency: string,
    rates: Record<string, number>,
): { youOweMinor: number; owesYouMinor: number } {
    const target = (userCurrency || 'GBP').trim().toUpperCase();
    let owe = 0;
    let owed = 0;
    for (const row of contributions) {
        if (row.oweMinor > 0) {
            const r = row.oweCurrency === target ? 1 : rates[row.oweCurrency];
            if (r !== undefined) owe += convertMinorAcrossCurrencies(row.oweMinor, r);
        }
        if (row.owedMinor > 0) {
            const r = row.owedCurrency === target ? 1 : rates[row.owedCurrency];
            if (r !== undefined) owed += convertMinorAcrossCurrencies(row.owedMinor, r);
        }
    }
    return { youOweMinor: owe, owesYouMinor: owed };
}

/** Every listed currency either matches the viewer's or has a live rate. */
export function exposureRatesUsable(
    currencies: string[],
    userCurrency: string,
    rates: Record<string, number>,
): boolean {
    const target = (userCurrency || 'GBP').trim().toUpperCase();
    return currencies.every((c) => c === target || rates[c] !== undefined);
}

/**
 * Split-bill invites the viewer hasn't responded to yet — pending, not their
 * own bill, bill still open. Drives the dashboard badge and the hub's nudge.
 */
export function countPendingInvites(
    bills: DebtBill[],
    participantsByBill: Record<string, SplitBillParticipant[]>,
    userId: string | undefined,
): number {
    if (!userId) return 0;
    let n = 0;
    for (const bill of bills) {
        if (bill.status !== 'open' || bill.creator_id === userId) continue;
        const myPart = (participantsByBill[bill.id] ?? []).find((p) => p.user_id === userId);
        if (myPart && myPart.status === 'pending') n += 1;
    }
    return n;
}

// ─────────────────────────────────────────────────────────────────────────────
// Self-claim: live line items + claims for ONE bill
// ─────────────────────────────────────────────────────────────────────────────

interface ClaimsState {
    items: SplitLineItem[];
    claims: SplitClaim[];
    loading: boolean;
    error: string | null;
}

/**
 * Loads the receipt line items + every participant's claims for a single
 * self-claim bill, and keeps them fresh via realtime so the detail screen's
 * per-person shares update the moment a friend taps an item.
 *
 * `split_item_claims` rows carry `line_item_id`/`participant_id` (not
 * `split_bill_id`), so realtime can't be server-filtered to this bill — we
 * subscribe unfiltered (RLS scopes visible rows to this user's bills) and
 * refetch on any change, debounced. `split_line_items` IS filterable by
 * `split_bill_id`.
 *
 * Pass `enabled=false` (e.g. for creator-assign bills) to skip all work.
 */
export function useSplitBillClaims(billId: string | undefined, enabled: boolean) {
    const [state, setState] = useState<ClaimsState>({
        items: [],
        claims: [],
        loading: enabled,
        error: null,
    });

    const fetchClaims = useCallback(async () => {
        if (!billId || !enabled) {
            setState({ items: [], claims: [], loading: false, error: null });
            return;
        }

        // Line items for this bill (RLS: creator + participants can SELECT).
        const { data: itemRows, error: itemsErr } = await supabase
            .from('split_line_items')
            .select('id, name, quantity, unit_price, line_total, kind')
            .eq('split_bill_id', billId);

        if (itemsErr) {
            setState((s) => ({ ...s, loading: false, error: itemsErr.message }));
            return;
        }

        const items: SplitLineItem[] = (itemRows ?? []).map((r: any) => ({
            id: r.id,
            name: r.name,
            quantity: Number(r.quantity),
            unitPrice: Number(r.unit_price),
            lineTotal: Number(r.line_total),
            kind: r.kind,
        }));

        // Claims for those line items. Scoped by line_item_id IN (...) so we
        // only pull this bill's claims (RLS already gates visibility too).
        let claims: SplitClaim[] = [];
        const itemIds = items.map((i) => i.id);
        if (itemIds.length > 0) {
            const { data: claimRows, error: claimsErr } = await supabase
                .from('split_item_claims')
                .select('line_item_id, participant_id, claimed_qty')
                .in('line_item_id', itemIds);
            if (claimsErr) {
                setState((s) => ({ ...s, loading: false, error: claimsErr.message }));
                return;
            }
            claims = (claimRows ?? []).map((r: any) => ({
                lineItemId: r.line_item_id,
                participantId: r.participant_id,
                claimedQty: Number(r.claimed_qty),
            }));
        }

        setState({ items, claims, loading: false, error: null });
    }, [billId, enabled]);

    useEffect(() => { fetchClaims(); }, [fetchClaims]);

    // Debounced realtime refetch (a single claim submit can delete+insert
    // several claim rows in one transaction → collapse into one refetch).
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const scheduleRefetch = useCallback(() => {
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
            timerRef.current = null;
            fetchClaims();
        }, 350);
    }, [fetchClaims]);

    /**
     * Unlike the bill list above, this hook is LEGITIMATELY mounted more than
     * once for the same bill: app/split-bill/[id].tsx pushes both
     * assign/[id].tsx and person/[participantId].tsx with its own bill id, and
     * pushing a screen does not unmount its parent. A provider is the wrong
     * shape here (the data is per-bill, not global), so each instance gets its
     * OWN topic instead.
     *
     * Without the suffix all of those instances asked supabase-js for the same
     * topic, and it dedupes by topic: the second caller got the FIRST one's
     * channel object, appended bindings to it, and its `subscribe()` no-opped
     * because the channel was no longer `closed`. The server then ACKed the
     * join with fewer bindings than the client held and realtime-js errored the
     * whole channel ("mismatch between server and client bindings") — silently,
     * with no status callback. Backing out of the child then called
     * `removeChannel` on the shared object and killed claims realtime for the
     * detail screen still on screen.
     */
    const instanceId = useId();

    useEffect(() => {
        if (!billId || !enabled) return;
        const channel = supabase
            .channel(`split_claims_${billId}_${instanceId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'split_line_items', filter: `split_bill_id=eq.${billId}` },
                scheduleRefetch,
            )
            // Claims have no split_bill_id column → can't server-filter to this
            // bill. RLS limits the rows we receive; the refetch re-scopes by
            // line_item_id, so cross-bill noise just triggers a cheap no-op.
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'split_item_claims' },
                scheduleRefetch,
            )
            .subscribe();

        return () => {
            if (timerRef.current) {
                clearTimeout(timerRef.current);
                timerRef.current = null;
            }
            supabase.removeChannel(channel);
        };
    }, [billId, enabled, instanceId, scheduleRefetch]);

    return { ...state, refresh: fetchClaims };
}
