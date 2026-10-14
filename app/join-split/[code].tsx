import { useUiLanguage } from '../../lib/i18n/useUiLanguage';
// app/join-split/[code].tsx
//
// Invite landing route — shows a preview of the bill + your share, then
// accept/decline. Reached via stashai://join-split/<CODE> deep link, the
// "you were added to a split" push notification, or pasting the code into
// "Join a split bill".
//
// Two flows, keyed on bill.claim_mode:
//  * 'creator' (default) — the organizer already assigned everyone's share;
//    you accept/decline your own row (or pick an unclaimed slot).
//  * 'self' — the organizer scanned the receipt and let everyone pick their
//    own items. You tap exactly what you ordered; tax/service are added
//    pro-rata and the server returns the authoritative amount you owe.
//
// OWN-SLOT RESOLUTION (why this screen queries participants directly):
// `get_split_bill_open_slots` only returns rows with `user_id IS NULL`, so a
// friend invited from the friend picker — whose row already carries their
// user_id with status 'pending' — used to see "No pre-added slots" and
// self-add a duplicate. After the preview lands we ALSO read the viewer's own
// participant row (RLS policy `split_bill_participants_self_select` allows
// `user_id = auth.uid()`) and branch on it; the open-slot picker is only the
// fallback for a viewer with no row of their own.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, CheckCircle2, Minus, Plus, UserPlus, XCircle } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { KeyboardSafeScroll } from '../../components/KeyboardSafeScroll';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    fetchSplitBillItemsByCode,
    formatSplitAmount,
    formatSplitAmountIsolated,
    respondToSplitBill,
    SplitBill,
    SplitBillItem,
    SplitBillParticipant,
    submitSelfClaim,
    type ParticipantStatus,
} from '../../lib/splitBill';
import { computeSplit, type ParticipantTotal, type SplitClaim, type SplitLineItem } from '../../lib/splitMath';
import { formatMoney, type CurrencyCode } from '../../constants/Currencies';
import { useCurrency } from '../../context/CurrencyContext';
import { convertMajorDebt } from '../../lib/splitBillConversion';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import { track } from '../../lib/analytics';
import { supabase } from '../../lib/supabase';

/**
 * Where app/_layout.tsx stashes a split invite code that arrived by deep link
 * before the user was authenticated. The dashboard redeems it after sign-in
 * (same contract as PENDING_CHALLENGE_INVITE_KEY in join-challenge/[code].tsx).
 * Lives here, not in _layout, so screens can import it without a cycle.
 * The `_v2` name is deliberate: builds before this change wrote
 * 'pending_split_invite_code' on every split link and nothing ever read or
 * cleared it, so that key holds stale codes. A new name means only invites
 * stashed by this build are redeemed; the old key is left inert.
 */
export const PENDING_SPLIT_INVITE_KEY = 'pending_split_invite_code_v2';

/**
 * Drop the stashed code once the user has dealt with THIS invite, so the
 * dashboard does not reopen a bill they already accepted on the next cold
 * start. Compare-then-remove: a different invite stashed since must survive.
 * Not on mount: a signed-in user who has not finished onboarding can mount
 * this screen briefly before the auth guard moves them on, keeping the invite.
 * Call it only once the invite is actually handled (accepted, declined, or
 * already in), never merely because the screen appeared.
 */
function clearPendingSplitInvite(code: string): void {
    const upper = code.toUpperCase();
    AsyncStorage.getItem(PENDING_SPLIT_INVITE_KEY)
        .then((pending) => (
            pending === upper ? AsyncStorage.removeItem(PENDING_SPLIT_INVITE_KEY) : undefined
        ))
        .catch(() => {});
}

const C = {
    bg: '#111827', surface: '#1F2937', border: '#374151',
    text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', rose: '#EF4444',
};

/**
 * The preview RPC returns claim_mode; the base SplitBill type doesn't carry it. It also fills
 * creator_id, payee_contact_name and payee_bank_account_id only for the bill's own creator and
 * returns NULL for everyone else (access matrix 2026-10), so those three are nullable here.
 */
type PreviewBill = Omit<SplitBill, 'creator_id' | 'payee_contact_name' | 'payee_bank_account_id'> & {
    creator_id: string | null;
    payee_contact_name: string | null;
    payee_bank_account_id: string | null;
    claim_mode?: 'creator' | 'self';
};

/** UI phases for a self-claim bill. */
type SelfPhase = 'pick' | 'claim' | 'done';

/**
 * The viewer's own participant row on this bill, when they already have one
 * (friend-picker invite, a previous accept, or — for the creator — their
 * `is_self` organizer row).
 */
interface OwnRow {
    id: string;
    contact_name: string;
    status: ParticipantStatus;
    amount_owed: number;
    amount_owed_local: number;
    currency_code: string;
    is_self: boolean;
}

/**
 * What `submitSelfClaim` resolves to. The money fields are OPTIONAL here on
 * purpose: this screen must compile against both the old
 * `{ participantId, billId }` shape and the richer server-echoed one, and a
 * missing figure falls back to the client-side computeSplit preview.
 */
interface SelfClaimResult {
    participantId: string;
    billId: string;
    amountOwed?: number;
    amountOwedLocal?: number;
    currencyCode?: string;
}

/** What the done state renders. `null` money fields → fall back to the preview. */
interface DoneState {
    billId: string;
    amountOwed: number | null;
    amountOwedLocal: number | null;
    currencyCode: string | null;
}

// Synthetic participant ids for the client-side preview split. `computeSplit`
// prorates tax/service against the value everyone claimed, so a one-participant
// list would hand the viewer 100% of the tax. Modelling "everyone else" as a
// single pseudo-participant (from the per-item aggregate `claimed_qty` the
// preview RPC returns) reproduces the server's basis exactly.
const ME_ID = '__viewer__';
const OTHERS_ID = '__others__';

/** Edge errors arrive as "<fn>: <server message>" — show the server half. */
const stripFnPrefix = (msg: string) => msg.replace(/^[a-z0-9-]+:\s+/i, '');

export default function JoinSplitScreen() {
    const memoLanguage = useUiLanguage();
    const router = useRouter();
    const { currencyCode } = useCurrency();
    const { code } = useLocalSearchParams<{ code: string }>();
    const [bill, setBill] = useState<PreviewBill | null>(null);
    const [viewerId, setViewerId] = useState<string | null>(null);
    const [ownRow, setOwnRow] = useState<OwnRow | null>(null);
    const [openSlots, setOpenSlots] = useState<SplitBillParticipant[]>([]);
    const [pickedSlotId, setPickedSlotId] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [redirecting, setRedirecting] = useState(false);
    const [acting, setActing] = useState(false);
    const [equivTotal, setEquivTotal] = useState<string | null>(null);
    const [equivSlots, setEquivSlots] = useState<Record<string, string>>({});

    // ── Self-claim state ──────────────────────────────────────────────────────
    const [selfPhase, setSelfPhase] = useState<SelfPhase>('pick');
    // The participant we resolved to claim for: the viewer's own row, an
    // accepted pre-added slot, OR null when self-adding (then `selfName` is used).
    const [claimParticipantId, setClaimParticipantId] = useState<string | null>(null);
    const [selfName, setSelfName] = useState('');
    // EVERY line-item kind (item + tax + service + discount). The tap list shows
    // only kind==='item'; the rest feed computeSplit for the breakdown.
    const [allItems, setAllItems] = useState<SplitBillItem[]>([]);
    const [itemsLoading, setItemsLoading] = useState(false);
    // lineItemId → qty I'm claiming right now.
    const [qtyById, setQtyById] = useState<Record<string, number>>({});
    // lineItemId → qty I have ALREADY saved. `claimed_qty` from the RPC is the
    // all-participants total, so subtracting this yields everyone else's claims.
    const [savedQtyById, setSavedQtyById] = useState<Record<string, number>>({});
    const [done, setDone] = useState<DoneState | null>(null);

    const isSelfClaim = bill?.claim_mode === 'self';
    const billCurrency = bill?.currency ?? 'GBP';
    // The creator owes nothing to themselves — their own row is the is_self one.
    const isCreatorViewer =
        !!ownRow?.is_self || (!!viewerId && !!bill && bill.creator_id === viewerId);
    const items = useMemo(() => allItems.filter((r) => r.kind === 'item'), [allItems]);

    // ── Receipt items + my already-saved claims ───────────────────────────────
    const loadItems = useCallback(
        async (participantId: string | null, keepPicks = false) => {
            if (!code) return;
            setItemsLoading(true);
            try {
                const rows = await fetchSplitBillItemsByCode(String(code));
                setAllItems(rows);

                const itemIds = rows.filter((r) => r.kind === 'item').map((r) => r.id);
                const saved: Record<string, number> = {};
                if (participantId && itemIds.length > 0) {
                    // RLS `split_item_claims_member_select` lets any member of the
                    // bill read its claims; scoping to my participant_id keeps it
                    // to my own picks.
                    const { data: claimRows, error: claimsErr } = await supabase
                        .from('split_item_claims')
                        .select('line_item_id, claimed_qty')
                        .eq('participant_id', participantId)
                        .in('line_item_id', itemIds);
                    if (claimsErr) {
                        console.error('[join-split] my claims error', claimsErr);
                    }
                    for (const r of (claimRows ?? []) as { line_item_id: string; claimed_qty: number }[]) {
                        saved[r.line_item_id] = Number(r.claimed_qty);
                    }
                }
                setSavedQtyById(saved);
                if (!keepPicks) {
                    setQtyById(saved);
                } else {
                    // Race refresh: keep the user's picks but clamp each to what
                    // is still available now that others' claims are live —
                    // otherwise the running total prices units they can't have
                    // and the next submit 409s again with no visible cause.
                    const capById: Record<string, number> = {};
                    for (const r of rows) {
                        if (r.kind !== 'item') continue;
                        const others = Math.max(0, Number(r.claimed_qty) - (saved[r.id] ?? 0));
                        capById[r.id] = Math.max(0, Number(r.quantity) - others);
                    }
                    setQtyById((prev) => {
                        const next: Record<string, number> = {};
                        for (const [id, q] of Object.entries(prev)) {
                            const c = Math.min(q, capById[id] ?? 0);
                            if (c > 0) next[id] = c;
                        }
                        return next;
                    });
                }
            } catch (err) {
                Alert.alert(
                    translateUiString('Failed'),
                    err instanceof Error ? err.message : translateUiString('Could not load the receipt. Try again.'),
                );
            } finally {
                setItemsLoading(false);
            }
        },
        [code],
    );

    useEffect(() => {
        if (!code) { setLoading(false); return; }
        (async () => {
            const upper = String(code).toUpperCase();
            // RLS on split_bills only lets the creator or already-joined
            // participants SELECT — a brand-new invitee can't see the row.
            // We route through SECURITY DEFINER RPCs (defined in
            // supabase/migrations/20260518040000_split_bill_join_preview.sql)
            // that gate on the invite code rather than auth.uid().
            const [previewRes, authRes] = await Promise.all([
                supabase.rpc('get_split_bill_preview', { p_code: upper }),
                supabase.auth.getUser(),
            ]);
            if (previewRes.error) {
                console.error('[join-split] preview error', previewRes.error);
            }
            const uid = authRes.data?.user?.id ?? null;
            setViewerId(uid);

            const billRow = (Array.isArray(previewRes.data) ? previewRes.data[0] : null) as PreviewBill | null;
            if (!billRow) {
                // The server answered and has no such bill: this code can never
                // work, so stop offering it on every launch. A failed call keeps it.
                if (!previewRes.error) clearPendingSplitInvite(upper);
                setLoading(false);
                return;
            }
            setBill(billRow);
            const selfMode = billRow.claim_mode === 'self';

            // The viewer's own row — the slot RPC can't see it once user_id is set.
            let own: OwnRow | null = null;
            if (uid) {
                const { data: mineRow, error: mineErr } = await supabase
                    .from('split_bill_participants')
                    .select('id, contact_name, status, amount_owed, amount_owed_local, currency_code, is_self')
                    .eq('split_bill_id', billRow.id)
                    .eq('user_id', uid)
                    .maybeSingle();
                if (mineErr) {
                    console.error('[join-split] own row error', mineErr);
                }
                if (mineRow) {
                    const r = mineRow as Record<string, unknown>;
                    own = {
                        id: String(r.id),
                        contact_name: String(r.contact_name ?? ''),
                        status: (r.status ?? 'pending') as ParticipantStatus,
                        amount_owed: Number(r.amount_owed ?? 0),
                        amount_owed_local: Number(r.amount_owed_local ?? r.amount_owed ?? 0),
                        currency_code: String(r.currency_code ?? billRow.currency ?? 'GBP'),
                        is_self: r.is_self === true,
                    };
                }
                setOwnRow(own);
            }

            const { data: slotRows, error: slotsErr } = await supabase
                .rpc('get_split_bill_open_slots', { p_code: upper });
            if (slotsErr) {
                console.error('[join-split] slots error', slotsErr);
            }
            const pRows = (slotRows ?? []) as SplitBillParticipant[];
            setOpenSlots(pRows);
            if (pRows.length > 0) setPickedSlotId(pRows[0].id);

            // Already in? Creator-mode has nothing left to decide — go to the bill.
            // A creator's own is_self row is created 'accepted', which is exactly
            // the branch they should land in (the server rejects addMeAsNew for
            // creators, so they must claim through their own slot).
            const alreadyIn = !!own && (own.status === 'accepted' || own.status === 'paid');
            // A creator with NO row of their own (a mirrored IOU a friend
            // recorded into their account) has nothing to claim either — the
            // server rejects addMeAsNew for creators and open-slots is empty,
            // so this screen would dead-end. Send them to the bill.
            const creatorWithoutRow = !own && !!uid && billRow.creator_id === uid;
            if ((alreadyIn && !selfMode) || creatorWithoutRow) {
                clearPendingSplitInvite(upper);
                setRedirecting(true);
                setLoading(false);
                router.replace(`/split-bill/${billRow.id}`);
                return;
            }
            if (alreadyIn && selfMode && own) {
                setClaimParticipantId(own.id);
                setSelfPhase('claim');
                setLoading(false);
                await loadItems(own.id);
                return;
            }
            setLoading(false);
        })();
        // `loadItems` is keyed on `code` alone, so this stays a per-code effect.
    }, [code, loadItems, router]);

    /* Convert bill amounts into the viewer's profile currency when it differs from the bill. */
    useEffect(() => {
        if (!bill) {
            setEquivTotal(null);
            setEquivSlots({});
            return;
        }
        const billCur = (bill.currency || 'GBP').toUpperCase();
        const viewerCur = currencyCode.toUpperCase();
        let cancelled = false;
        setEquivSlots({});

        if (billCur === viewerCur) {
            setEquivTotal(null);
            return;
        }

        (async () => {
            const t = await convertMajorDebt(Number(bill.total_amount), billCur, viewerCur);
            if (!cancelled && t)
                setEquivTotal(`≈ ${formatMoney(t.converted, currencyCode as CurrencyCode)}`);

            const rows: { id: string; amount: number }[] = openSlots.map((p) => ({
                id: p.id,
                amount: Number(p.amount_owed),
            }));
            if (ownRow) rows.push({ id: ownRow.id, amount: Number(ownRow.amount_owed) });

            const next: Record<string, string> = {};
            for (const row of rows) {
                const conv = await convertMajorDebt(row.amount, billCur, viewerCur);
                if (conv && !cancelled)
                    next[row.id] = `≈ ${formatMoney(conv.converted, currencyCode as CurrencyCode)}`;
            }
            if (!cancelled) setEquivSlots(next);
        })();

        return () => {
            cancelled = true;
        };
    }, [bill, openSlots, ownRow, currencyCode]);

    // ── Creator flow: accept / decline ────────────────────────────────────────
    // `participantId` is the viewer's own row when they have one (splitbill-respond
    // accepts any participantId whose user_id equals the caller), otherwise the
    // open slot they tapped.
    const respond = async (response: 'accept' | 'decline', participantId?: string) => {
        const target = participantId ?? pickedSlotId;
        if (!code || !target) {
            Alert.alert(translateUiString('Pick your slot'), translateUiString('Tap the row that\'s yours first.'));
            return;
        }
        setActing(true);
        try {
            const r = await respondToSplitBill({
                inviteCode: String(code).toUpperCase(),
                response,
                participantId: target,
            });
            clearPendingSplitInvite(String(code));
            if (r.status === 'accepted') {
                router.replace(`/split-bill/${r.billId}`);
            } else {
                Alert.alert(translateUiString('Declined'), translateUiString('You\'re marked as declined on this bill.'));
                router.back();
            }
        } catch (err) {
            Alert.alert(translateUiString('Failed'), err instanceof Error ? err.message : translateUiString('Try again.'));
        } finally {
            setActing(false);
        }
    };

    // ── Self-claim: accept a slot (own row or open slot), then pick items ─────
    const claimSlot = async (participantId?: string) => {
        const target = participantId ?? pickedSlotId;
        if (!code || !target) {
            Alert.alert(translateUiString('Pick your slot'), translateUiString('Tap the row that\'s yours first.'));
            return;
        }
        setActing(true);
        try {
            const r = await respondToSplitBill({
                inviteCode: String(code).toUpperCase(),
                response: 'accept',
                participantId: target,
            });
            clearPendingSplitInvite(String(code));
            if (r.status !== 'accepted') {
                Alert.alert(translateUiString('Declined'), translateUiString('You\'re marked as declined on this bill.'));
                router.back();
                return;
            }
            setClaimParticipantId(r.participantId);
            setSelfPhase('claim');
            await loadItems(r.participantId);
        } catch (err) {
            Alert.alert(translateUiString('Failed'), err instanceof Error ? err.message : translateUiString('Try again.'));
        } finally {
            setActing(false);
        }
    };

    // ── Self-claim: "I'm not listed — add me" ─────────────────────────────────
    const startSelfAdd = async () => {
        const name = selfName.trim();
        if (!name) {
            Alert.alert(translateUiString('Add your name'), translateUiString('Enter the name to show on the bill.'));
            return;
        }
        track('selfclaim_self_added', {});
        setClaimParticipantId(null);
        setSelfPhase('claim');
        await loadItems(null);
    };

    // ── Self-claim: per-item availability ─────────────────────────────────────
    // `claimed_qty` from the RPC counts EVERY participant including my own saved
    // claims — subtract those to get what other people hold.
    const othersQtyForItem = useCallback(
        (it: SplitBillItem) => Math.max(0, Number(it.claimed_qty) - (savedQtyById[it.id] ?? 0)),
        [savedQtyById],
    );
    /** How many units are available to me at all (0 → "All taken"). */
    const capacityForItem = useCallback(
        (it: SplitBillItem) => Math.max(0, Number(it.quantity) - othersQtyForItem(it)),
        [othersQtyForItem],
    );
    /** How many are still free after my current picks — the "{n} left" figure. */
    const remainingForItem = useCallback(
        (it: SplitBillItem) => Math.max(0, capacityForItem(it) - (qtyById[it.id] ?? 0)),
        [capacityForItem, qtyById],
    );

    const incItem = (it: SplitBillItem) => {
        const cap = capacityForItem(it);
        setQtyById((prev) => {
            const mine = prev[it.id] ?? 0;
            if (mine >= cap) return prev;
            return { ...prev, [it.id]: mine + 1 };
        });
    };
    const decItem = (it: SplitBillItem) => {
        setQtyById((prev) => {
            const mine = prev[it.id] ?? 0;
            if (mine <= 0) return prev;
            return { ...prev, [it.id]: mine - 1 };
        });
    };
    /**
     * One tap on the row = claim one. A second tap only un-claims a
     * single-quantity item; for multiples the +/- stepper owns the count so a
     * stray tap never wipes a 3 back to 0.
     */
    const toggleItem = (it: SplitBillItem) => {
        const cap = capacityForItem(it);
        setQtyById((prev) => {
            const mine = prev[it.id] ?? 0;
            if (mine > 0) {
                if (Number(it.quantity) > 1) return prev;
                const next = { ...prev };
                delete next[it.id];
                return next;
            }
            if (cap <= 0) return prev;
            return { ...prev, [it.id]: 1 };
        });
    };

    const claimedCount = useMemo(
        () => items.reduce((n, it) => n + ((qtyById[it.id] ?? 0) > 0 ? 1 : 0), 0),
        [items, qtyById],
    );

    /**
     * The viewer's share the same way the server computes it: items subtotal
     * plus a pro-rata slice of tax/service/discount. Everyone else's claims are
     * folded into one pseudo-participant so the pro-rata basis matches
     * splitbill-finalize; the rounding residue is parked on that pseudo row so
     * it never distorts the figure we show.
     */
    const mySplit: ParticipantTotal | null = useMemo(() => {
        if (allItems.length === 0) return null;
        const lineItems: SplitLineItem[] = allItems.map((r) => ({
            id: r.id,
            name: r.name,
            quantity: Number(r.quantity),
            unitPrice: Number(r.unit_price),
            lineTotal: Number(r.line_total),
            kind: r.kind as SplitLineItem['kind'],
        }));
        const claims: SplitClaim[] = [];
        for (const it of allItems) {
            if (it.kind !== 'item') continue;
            const mine = qtyById[it.id] ?? 0;
            if (mine > 0) claims.push({ lineItemId: it.id, participantId: ME_ID, claimedQty: mine });
            const others = Math.max(0, Number(it.claimed_qty) - (savedQtyById[it.id] ?? 0));
            if (others > 0) claims.push({ lineItemId: it.id, participantId: OTHERS_ID, claimedQty: others });
        }
        const res = computeSplit(
            lineItems,
            claims,
            [{ id: ME_ID, name: 'me' }, { id: OTHERS_ID, name: 'others' }],
            // The rounding residue lands on the organizer server-side; mirror
            // that so the organizer's own running total matches what gets
            // written, and everyone else's stays residue-free.
            isCreatorViewer ? ME_ID : OTHERS_ID,
            bill ? Number(bill.total_amount) : undefined,
            billCurrency,
        );
        return res.participantTotals.find((pt) => pt.participantId === ME_ID) ?? null;
    }, [allItems, qtyById, savedQtyById, bill, billCurrency, isCreatorViewer]);

    const previewTotal = mySplit?.total ?? 0;

    /** "Items £18.00 · Tax £1.80 · Service £2.25" — only when extras exist. */
    const breakdownText = useMemo(() => {
        if (!mySplit) return null;
        const hasExtras =
            mySplit.taxShare > 0 || mySplit.serviceShare > 0 || mySplit.discountShare > 0;
        if (!hasExtras) return null;
        const parts = [
            fillTokens(translateUiString('Items {amount}', memoLanguage), {
                '{amount}': formatSplitAmountIsolated(mySplit.itemsSubtotal, billCurrency),
            }),
        ];
        if (mySplit.taxShare > 0) {
            parts.push(fillTokens(translateUiString('Tax {amount}', memoLanguage), {
                '{amount}': formatSplitAmountIsolated(mySplit.taxShare, billCurrency),
            }));
        }
        if (mySplit.serviceShare > 0) {
            parts.push(fillTokens(translateUiString('Service {amount}', memoLanguage), {
                '{amount}': formatSplitAmountIsolated(mySplit.serviceShare, billCurrency),
            }));
        }
        if (mySplit.discountShare > 0) {
            parts.push(fillTokens(translateUiString('Discount {amount}', memoLanguage), {
                '{amount}': formatSplitAmountIsolated(mySplit.discountShare, billCurrency),
            }));
        }
        return parts.join('  ·  ');
    }, [mySplit, billCurrency, memoLanguage]);

    /**
     * The done figure. The SERVER's owed amount wins — it is what the bill will
     * actually charge — preferring the viewer's own currency. The client-side
     * preview is only the fallback for an older server that echoes no money.
     */
    const doneAmountText = useMemo(() => {
        // Isolated: this figure is interpolated INTO a sentence ("Pay £12.40"),
        // and an un-isolated symbol+number pair reorders next to RTL copy.
        // `submitSelfClaim` coerces a missing figure to 0 / '' rather than
        // undefined, so test for a REAL value — a submitted claim is never 0.
        if (done && done.amountOwedLocal != null && done.amountOwedLocal > 0 && done.currencyCode) {
            return formatSplitAmountIsolated(done.amountOwedLocal, done.currencyCode);
        }
        if (done && done.amountOwed != null && done.amountOwed > 0) {
            return formatSplitAmountIsolated(done.amountOwed, billCurrency);
        }
        return formatSplitAmountIsolated(previewTotal, billCurrency);
    }, [done, previewTotal, billCurrency]);

    // ── Self-claim: submit picks ──────────────────────────────────────────────
    const submitClaims = async () => {
        if (!code) return;
        const claims = items
            .map((it) => ({ lineItemId: it.id, claimedQty: qtyById[it.id] ?? 0 }))
            .filter((c) => c.claimedQty > 0);
        if (claims.length === 0) {
            Alert.alert(
                translateUiString('Tap what you ordered'),
                translateUiString('Add at least one item before you submit.'),
            );
            return;
        }
        setActing(true);
        try {
            const r: SelfClaimResult = await submitSelfClaim({
                inviteCode: String(code).toUpperCase(),
                ...(claimParticipantId
                    ? { participantId: claimParticipantId }
                    : { addMeAsNew: { contactName: selfName.trim() } }),
                claims,
            });
            clearPendingSplitInvite(String(code));
            track('selfclaim_item_claimed', { count: claims.length });
            setClaimParticipantId(r.participantId);
            // What we just sent is now what's saved — keeps the "{n} left"
            // arithmetic right if they come back to edit.
            setSavedQtyById({ ...qtyById });
            setDone({
                billId: r.billId,
                amountOwed: typeof r.amountOwed === 'number' ? r.amountOwed : null,
                amountOwedLocal: typeof r.amountOwedLocal === 'number' ? r.amountOwedLocal : null,
                currencyCode: r.currencyCode ?? null,
            });
            setSelfPhase('done');
        } catch (err) {
            const raw = err instanceof Error ? err.message : '';
            const msg = stripFnPrefix(raw);
            const status = (err as { status?: number } | null)?.status;
            // Someone claimed the last one between load and submit. The server
            // message names the item and the count — show it as-is and refresh
            // the remaining counts so the next attempt is against live numbers.
            const isRace = msg.startsWith('Only') || msg.includes('already fully claimed');
            if (isRace || status === 409) {
                Alert.alert(
                    translateUiString('Someone got there first'),
                    isRace ? msg : (msg || translateUiString('Try again.')),
                );
                await loadItems(claimParticipantId, true);
            } else {
                Alert.alert(translateUiString('Failed'), raw || translateUiString('Try again.'));
            }
        } finally {
            setActing(false);
        }
    };

    // A viewer with their own row has no slot to pick, so Back leaves the screen
    // rather than dropping them into a picker they never saw.
    const canStepBackToPick = isSelfClaim && selfPhase === 'claim' && !ownRow;
    const doneBillId = done?.billId ?? bill?.id ?? '';
    const ownRowPending = !!ownRow && ownRow.status !== 'accepted' && ownRow.status !== 'paid';

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable
                    onPress={() => {
                        // Within a self-claim flow, Back steps the wizard rather than leaving.
                        if (canStepBackToPick) { setSelfPhase('pick'); return; }
                        router.back();
                    }}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Go back')}
                >
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.headerTitle}>{translateUiString('Join split bill')}</Text>
                <View style={{ width: 24 }} />
            </View>

            {loading || redirecting ? (
                    <View style={styles.center}>
                        <ActivityIndicator color={C.emerald} size="large" />
                    </View>
                ) : !bill ? (
                    <View style={styles.center}>
                        <Text style={styles.title}>{translateUiString('Bill not found')}</Text>
                        <Text style={styles.subtitle}>
                            {translateUiString('The code')}{' '}
                            <Text style={styles.code}>{String(code).toUpperCase()}</Text>{' '}
                            {translateUiString('doesn\'t match an open bill. Double-check the link or ask the creator.')}
                        </Text>
                    </View>
                ) : (
                    <KeyboardSafeScroll
                        style={styles.scroll}
                        contentContainerStyle={styles.body}
                        showsVerticalScrollIndicator={false}
                    >
                        <View style={styles.summary}>
                            <Text style={styles.title}>{bill.title}</Text>
                            <Text style={styles.amount}>{formatSplitAmount(bill.total_amount, bill.currency)}</Text>
                            {equivTotal ? (
                                <>
                                    <Text style={styles.equiv}>{equivTotal} {translateUiString('in your currency')}</Text>
                                    <Text style={styles.equivSmall}>
                                        {translateUiString('Rate locks in')} {currencyCode} {translateUiString('when you accept.')}
                                    </Text>
                                </>
                            ) : null}
                        </View>

                        {/* ── SELF-CLAIM FLOW ─────────────────────────────────── */}
                        {isSelfClaim ? (
                            selfPhase === 'done' ? (
                                <View style={styles.doneBox}>
                                    <View style={styles.doneIcon}>
                                        <CheckCircle2 size={40} color={C.emerald} />
                                    </View>
                                    <Text style={styles.doneTitle}>
                                        {translateUiString('You\'re in for')} {doneAmountText}
                                    </Text>
                                    {breakdownText ? (
                                        <Text style={styles.subtitle}>{breakdownText}</Text>
                                    ) : null}
                                    <Text style={styles.subtitle}>
                                        {translateUiString('You can change your picks until the organizer finalizes.')}
                                    </Text>
                                    {isCreatorViewer ? (
                                        // The organizer owes themselves nothing — there is no settle step.
                                        <Pressable
                                            style={styles.btnAccept}
                                            onPress={() => router.replace(`/split-bill/${doneBillId}`)}
                                        >
                                            <Text style={styles.btnAcceptText}>{translateUiString('View bill')}</Text>
                                        </Pressable>
                                    ) : (
                                        // ?settle=1 → the bill screen auto-opens the settle sheet
                                        // for the viewer's own participant row.
                                        <Pressable
                                            style={styles.btnAccept}
                                            onPress={() => router.replace(`/split-bill/${doneBillId}?settle=1`)}
                                        >
                                            <Text style={styles.btnAcceptText}>
                                                {fillTokens(translateUiString('Pay {amount}'), { '{amount}': doneAmountText })}
                                            </Text>
                                        </Pressable>
                                    )}
                                    <Pressable
                                        style={styles.btnOutline}
                                        onPress={() => { setSelfPhase('claim'); }}
                                    >
                                        <Text style={styles.btnOutlineText}>{translateUiString('Edit my picks')}</Text>
                                    </Pressable>
                                </View>
                            ) : selfPhase === 'claim' ? (
                                <>
                                    <Text style={styles.label}>{translateUiString('Tap what you ordered')}</Text>
                                    <Text style={styles.subtitle}>
                                        {translateUiString('One tap claims an item. Use + for more than one.')}
                                    </Text>
                                    {itemsLoading ? (
                                        <ActivityIndicator color={C.emerald} style={{ marginTop: 16 }} />
                                    ) : items.length === 0 ? (
                                        <Text style={styles.subtitle}>
                                            {translateUiString('No items to claim on this bill yet.')}
                                        </Text>
                                    ) : (
                                        items.map((it) => {
                                            const mine = qtyById[it.id] ?? 0;
                                            const capacity = capacityForItem(it);
                                            const remaining = remainingForItem(it);
                                            const allTaken = capacity <= 0;
                                            return (
                                                <Pressable
                                                    key={it.id}
                                                    style={[
                                                        styles.itemRow,
                                                        mine > 0 && styles.itemRowPicked,
                                                        allTaken && styles.itemRowDisabled,
                                                    ]}
                                                    onPress={() => toggleItem(it)}
                                                    disabled={allTaken}
                                                    accessibilityRole="button"
                                                    accessibilityState={{ disabled: allTaken, selected: mine > 0 }}
                                                    accessibilityLabel={it.name}
                                                >
                                                    <View style={{ flex: 1 }}>
                                                        <Text style={styles.itemName}>{it.name}</Text>
                                                        <Text style={styles.itemMeta}>
                                                            {formatSplitAmountIsolated(Number(it.unit_price), billCurrency)}
                                                            {'  ·  '}
                                                            {allTaken
                                                                ? translateUiString('All taken')
                                                                : `${remaining} ${translateUiString('left')}`}
                                                        </Text>
                                                    </View>
                                                    <View style={styles.stepper}>
                                                        <Pressable
                                                            style={[styles.stepBtn, mine <= 0 && styles.stepBtnDisabled]}
                                                            onPress={() => decItem(it)}
                                                            disabled={mine <= 0}
                                                            accessibilityRole="button"
                                                            accessibilityLabel={translateUiString('Remove one')}
                                                        >
                                                            <Minus size={16} color={mine <= 0 ? C.muted : C.text} />
                                                        </Pressable>
                                                        <Text style={styles.stepQty}>{mine}</Text>
                                                        <Pressable
                                                            style={[styles.stepBtn, remaining <= 0 && styles.stepBtnDisabled]}
                                                            onPress={() => incItem(it)}
                                                            disabled={remaining <= 0}
                                                            accessibilityRole="button"
                                                            accessibilityLabel={translateUiString('Add one')}
                                                        >
                                                            <Plus size={16} color={remaining <= 0 ? C.muted : C.text} />
                                                        </Pressable>
                                                    </View>
                                                </Pressable>
                                            );
                                        })
                                    )}

                                    <View style={styles.runningTotal}>
                                        <Text style={styles.runningLabel}>{translateUiString('Your total so far')}</Text>
                                        <Text style={styles.runningAmount}>
                                            {formatSplitAmount(previewTotal, billCurrency)}
                                        </Text>
                                    </View>
                                    {breakdownText ? (
                                        <Text style={styles.breakdown}>{breakdownText}</Text>
                                    ) : null}

                                    <Pressable
                                        style={[styles.btnAccept, (acting || claimedCount === 0) && { opacity: 0.6 }]}
                                        onPress={submitClaims}
                                        disabled={acting || claimedCount === 0}
                                    >
                                        <Text style={styles.btnAcceptText}>{translateUiString('Submit my picks')}</Text>
                                    </Pressable>
                                </>
                            ) : ownRowPending && ownRow ? (
                                // The viewer already has a row (friend-picker invite) — no
                                // slot list, no self-add, just their own name.
                                <>
                                    <Text style={styles.label}>
                                        {fillTokens(translateUiString('You were added as {name}'), { '{name}': ownRow.contact_name })}
                                    </Text>
                                    <Pressable
                                        style={[styles.btnAccept, acting && { opacity: 0.6 }]}
                                        onPress={() => claimSlot(ownRow.id)}
                                        disabled={acting}
                                    >
                                        <CheckCircle2 size={16} color={C.bg} />
                                        <Text style={styles.btnAcceptText}>{translateUiString('That\'s me — pick my items')}</Text>
                                    </Pressable>
                                </>
                            ) : (
                                // selfPhase === 'pick', no own row
                                <>
                                    <Text style={styles.label}>{translateUiString('Pick your slot')}</Text>
                                    {openSlots.length === 0 ? (
                                        <Text style={styles.subtitle}>
                                            {translateUiString('No pre-added slots — add yourself below.')}
                                        </Text>
                                    ) : (
                                        openSlots.map((p) => (
                                            <Pressable
                                                key={p.id}
                                                style={[styles.slot, pickedSlotId === p.id && styles.slotSelected]}
                                                onPress={() => setPickedSlotId(p.id)}
                                            >
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.slotName}>{p.contact_name}</Text>
                                                </View>
                                            </Pressable>
                                        ))
                                    )}

                                    {openSlots.length > 0 && (
                                        <Pressable
                                            style={[styles.btnAccept, acting && { opacity: 0.6 }]}
                                            onPress={() => claimSlot()}
                                            disabled={acting}
                                        >
                                            <CheckCircle2 size={16} color={C.bg} />
                                            <Text style={styles.btnAcceptText}>{translateUiString('That\'s me — pick my items')}</Text>
                                        </Pressable>
                                    )}

                                    <View style={styles.divider} />

                                    <Text style={styles.label}>{translateUiString('I\'m not listed — add me')}</Text>
                                    <TextInput
                                        style={styles.input}
                                        placeholder={translateUiString('Your name')}
                                        placeholderTextColor={C.muted}
                                        value={selfName}
                                        onChangeText={setSelfName}
                                        autoCapitalize="words"
                                    />
                                    <Pressable
                                        style={[styles.btnOutline, acting && { opacity: 0.6 }]}
                                        onPress={startSelfAdd}
                                        disabled={acting}
                                    >
                                        <UserPlus size={16} color={C.emerald} />
                                        <Text style={styles.btnOutlineText}>{translateUiString('Add me & pick items')}</Text>
                                    </Pressable>
                                </>
                            )
                        ) : ownRowPending && ownRow ? (
                            /* ── CREATOR-ASSIGNED, viewer already has a row ──── */
                            <>
                                <Text style={styles.label}>
                                    {fillTokens(translateUiString('You were added as {name}'), { '{name}': ownRow.contact_name })}
                                </Text>
                                <View style={styles.slot}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.slotName}>{translateUiString('Your share')}</Text>
                                        {equivSlots[ownRow.id] ? (
                                            <Text style={styles.equivSmall}>{equivSlots[ownRow.id]} {translateUiString('for you')}</Text>
                                        ) : null}
                                    </View>
                                    <Text style={styles.slotAmount}>{formatSplitAmount(ownRow.amount_owed, bill.currency)}</Text>
                                </View>
                                <View style={styles.actions}>
                                    <Pressable
                                        style={[styles.btnDecline, acting && { opacity: 0.6 }]}
                                        onPress={() => respond('decline', ownRow.id)}
                                        disabled={acting}
                                    >
                                        <XCircle size={16} color={C.rose} />
                                        <Text style={styles.btnDeclineText}>{translateUiString('Decline')}</Text>
                                    </Pressable>
                                    <Pressable
                                        style={[styles.btnAcceptFlex, acting && { opacity: 0.6 }]}
                                        onPress={() => respond('accept', ownRow.id)}
                                        disabled={acting}
                                    >
                                        <CheckCircle2 size={16} color={C.bg} />
                                        <Text style={styles.btnAcceptText}>{translateUiString('Accept')}</Text>
                                    </Pressable>
                                </View>
                            </>
                        ) : (
                            /* ── CREATOR-ASSIGNED, open-slot fallback ────────── */
                            <>
                                <Text style={styles.label}>{translateUiString('Pick your slot')}</Text>
                                {openSlots.length === 0 ? (
                                    <Text style={styles.subtitle}>{translateUiString('No open slots remain. Ask the creator to add you.')}</Text>
                                ) : (
                                    openSlots.map((p) => (
                                        <Pressable
                                            key={p.id}
                                            style={[styles.slot, pickedSlotId === p.id && styles.slotSelected]}
                                            onPress={() => setPickedSlotId(p.id)}
                                        >
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.slotName}>{p.contact_name}</Text>
                                                {equivSlots[p.id] ? (
                                                    <Text style={styles.equivSmall}>{equivSlots[p.id]} {translateUiString('for you')}</Text>
                                                ) : null}
                                            </View>
                                            <Text style={styles.slotAmount}>{formatSplitAmount(p.amount_owed, bill.currency)}</Text>
                                        </Pressable>
                                    ))
                                )}

                                {openSlots.length > 0 && (
                                    <View style={styles.actions}>
                                        <Pressable
                                            style={[styles.btnDecline, acting && { opacity: 0.6 }]}
                                            onPress={() => respond('decline')}
                                            disabled={acting}
                                        >
                                            <XCircle size={16} color={C.rose} />
                                            <Text style={styles.btnDeclineText}>{translateUiString('Decline')}</Text>
                                        </Pressable>
                                        <Pressable
                                            style={[styles.btnAcceptFlex, acting && { opacity: 0.6 }]}
                                            onPress={() => respond('accept')}
                                            disabled={acting}
                                        >
                                            <CheckCircle2 size={16} color={C.bg} />
                                            <Text style={styles.btnAcceptText}>{translateUiString('Accept')}</Text>
                                        </Pressable>
                                    </View>
                                )}
                            </>
                        )}
                    </KeyboardSafeScroll>
                )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    header: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border,
    },
    headerTitle: { color: C.text, fontSize: 17, fontWeight: '600' },
    scroll: { flex: 1 },
    // NOTE: never put flex:1 on a ScrollView contentContainerStyle — it silently
    // kills scrolling. Growth comes from the content itself.
    body: { padding: 16, gap: 12, paddingBottom: 40 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16 },
    summary: {
        backgroundColor: C.surface, borderRadius: 14, padding: 18,
        borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
        alignItems: 'center', gap: 4,
    },
    title: { color: C.text, fontSize: 17, fontWeight: '600' },
    amount: { color: C.text, fontSize: 28, fontWeight: '700' },
    code: { color: C.emerald, fontFamily: 'Courier', fontWeight: '700' },
    label: { color: C.text, fontSize: 13, fontWeight: '500', marginTop: 8 },
    subtitle: { color: C.muted, fontSize: 13, lineHeight: 18, textAlign: 'center' },
    equiv: { color: C.muted, fontSize: 13, marginTop: 6, textAlign: 'center' },
    equivSmall: { color: C.muted, fontSize: 11, marginTop: 4 },
    slot: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        backgroundColor: C.surface, borderRadius: 10, padding: 14,
        borderWidth: 1, borderColor: C.border,
    },
    slotSelected: { borderColor: C.emerald, backgroundColor: '#10B98115' },
    slotName: { color: C.text, fontSize: 15 },
    slotAmount: { color: C.text, fontSize: 15, fontWeight: '600' },
    actions: { flexDirection: 'row', gap: 12, marginTop: 12 },
    btnDecline: {
        flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        padding: 14, borderRadius: 12, borderWidth: 1, borderColor: C.rose,
    },
    btnDeclineText: { color: C.rose, fontSize: 14, fontWeight: '600' },
    btnAccept: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        padding: 14, borderRadius: 12, backgroundColor: C.emerald,
    },
    /** Same button inside the two-up Accept/Decline row. */
    btnAcceptFlex: {
        flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        padding: 14, borderRadius: 12, backgroundColor: C.emerald,
    },
    btnAcceptText: { color: C.bg, fontSize: 14, fontWeight: '700' },
    // ── Self-claim additions ──────────────────────────────────────────────────
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: C.border, marginVertical: 12 },
    input: {
        backgroundColor: C.surface, borderRadius: 10, padding: 14,
        borderWidth: 1, borderColor: C.border, color: C.text, fontSize: 15,
    },
    btnOutline: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        padding: 14, borderRadius: 12, borderWidth: 1, borderColor: C.emerald,
    },
    btnOutlineText: { color: C.emerald, fontSize: 14, fontWeight: '700' },
    itemRow: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        backgroundColor: C.surface, borderRadius: 10, padding: 14,
        borderWidth: 1, borderColor: C.border,
    },
    itemRowPicked: { borderColor: C.emerald, backgroundColor: '#10B98115' },
    itemRowDisabled: { opacity: 0.45 },
    itemName: { color: C.text, fontSize: 15 },
    itemMeta: { color: C.muted, fontSize: 12, marginTop: 3 },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    stepBtn: {
        width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center',
        borderWidth: 1, borderColor: C.border, backgroundColor: C.bg,
    },
    stepBtnDisabled: { opacity: 0.4 },
    stepQty: { color: C.text, fontSize: 15, fontWeight: '600', minWidth: 18, textAlign: 'center' },
    runningTotal: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        marginTop: 12, paddingTop: 12,
        borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border,
    },
    runningLabel: { color: C.muted, fontSize: 14 },
    runningAmount: { color: C.emerald, fontSize: 18, fontWeight: '700' },
    breakdown: { color: C.muted, fontSize: 12, textAlign: 'right' },
    doneBox: { alignItems: 'stretch', gap: 10, marginTop: 24 },
    doneIcon: { alignItems: 'center' },
    doneTitle: { color: C.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
});
