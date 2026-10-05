// app/family/index.tsx — Family Chores hub.
//
// Empty state: two invite paths (parent inviting a member, or a member/teen
// generating a code to send their own parent) collapsed into one screen.
// Linked state: family members + grouped chores, with role-scoped primary
// actions. Parent-side money moves (create chore, send money, set a chore,
// approve) are Pro-gated on submit; member-side actions (invite, join, submit
// proof, request money, decline, cancel) never are.

import * as Haptics from 'expo-haptics';
import { Stack, router, type Href } from 'expo-router';
import {
    ArrowLeft,
    ChevronRight,
    Eye,
    Gift,
    HandCoins,
    Plus,
    Send,
    Sparkles,
    UserPlus,
    Users,
} from 'lucide-react-native';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Modal,
    Platform,
    RefreshControl,
    ScrollView,
    Share,
    StyleSheet,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { OverlayKeyboardAvoidingView, ScreenOverlay } from '../../components/ScreenOverlay';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { CopyButton, ShareButton } from '../../components/ui/ActionButtons';
import { TextInput } from '../../components/TextInput';
import { JoinFamilySheet, type JoinFamilySheetRef } from '../../components/JoinFamilySheet';
import { AddFamilySheet, type AddFamilySheetRef } from '../../components/friends/AddFamilySheet';
import { FriendAvatar } from '../../components/friends/FriendAvatar';
import { friendsAddFamilyCopy } from '../../components/friends/friendsCopy';
import type { FriendRow as FriendRowData } from '../../hooks/useFriends';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useProStatus } from '../../context/ProStatusContext';
import { formatMoneyAnyCurrency, SUPPORTED_CURRENCIES, type CurrencyCode } from '../../constants/Currencies';
import { useFamily } from '../../hooks/useFamily';
import { useGoals } from '../../hooks/useGoals';
import {
    createChore,
    createFamilyInvite,
    fetchPendingFamilyLinks,
    notifyChore,
    notifyFamilyLinkEvent,
    requestMoney,
    respondFamilyLink,
    respondFamilyMonitoring,
    resolveFamilyFx,
    sendMoney,
    type ChoreDestination,
    type FamilyChore,
    type FamilyLink,
    type FamilyRelationship,
    type FamilyRole,
    type FamilyRpcResult,
    type PendingFamilyLink,
} from '../../lib/family';
import { translateUiString } from '../../lib/i18n/translationStore';
import { safeGoBack } from '../../lib/navigation';
import { parseMoneyInput } from '../../lib/parseMoneyInput';

const COLORS = {
    bg: '#0B0F14',
    surface: '#111827',
    surfaceAlt: '#0F172A',
    border: '#1F2937',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    textFaint: '#6B7280',
    emerald: '#10B981',
    amber: '#F59E0B',
    danger: '#EF4444',
};

const STATUS_LABEL: Record<FamilyChore['status'], string> = {
    open: 'Open',
    submitted: 'Submitted',
    approved: 'Approved',
    declined: 'Declined',
    cancelled: 'Cancelled',
};

const STATUS_COLOR: Record<FamilyChore['status'], string> = {
    open: COLORS.textMuted,
    submitted: COLORS.amber,
    approved: COLORS.emerald,
    declined: COLORS.danger,
    cancelled: COLORS.textFaint,
};

const KIND_ICON: Record<FamilyChore['kind'], string> = {
    chore: '🧹',
    request: '💸',
    gift: '🎁',
};

function StatusPill({ status }: { status: FamilyChore['status'] }) {
    const color = STATUS_COLOR[status];
    return (
        <View style={[styles.statusPill, { borderColor: `${color}55`, backgroundColor: `${color}1A` }]}>
            <Text style={[styles.statusPillText, { color }]}>{STATUS_LABEL[status]}</Text>
        </View>
    );
}

function ChoreRow({ chore, currencyCode }: { chore: FamilyChore; currencyCode: string }) {
    return (
        <Pressable
            style={styles.choreRow}
            onPress={() => router.push(`/family/chore/${chore.id}` as Href)}
            accessibilityRole="button"
            accessibilityLabel={translateUiString(chore.title)}
            testID={`family-chore-${chore.id}`}
        >
            <Text style={styles.choreKindIcon}>{KIND_ICON[chore.kind]}</Text>
            <View style={styles.choreRowMain}>
                <Text style={styles.choreTitle} numberOfLines={1}>{chore.title}</Text>
                {chore.rewardAmount != null ? (
                    <Text style={styles.choreAmount}>
                        {formatMoneyAnyCurrency(chore.rewardAmount, chore.rewardCurrency || currencyCode)}
                    </Text>
                ) : null}
            </View>
            <StatusPill status={chore.status} />
            <ChevronRight size={16} color={COLORS.textFaint} />
        </Pressable>
    );
}

function LinkPicker({
    links,
    selectedId,
    onSelect,
}: {
    links: FamilyLink[];
    selectedId: string | null;
    onSelect: (id: string) => void;
}) {
    if (links.length <= 1) return null;
    return (
        <View style={styles.inputGroup}>
            <Text style={styles.label}>Who's this for?</Text>
            <View style={styles.chipsRow}>
                {links.map((l) => {
                    const active = l.id === selectedId;
                    return (
                        <Pressable
                            key={l.id}
                            style={[styles.chip, active && styles.chipActive]}
                            onPress={() => onSelect(l.id)}
                            accessibilityRole="button"
                        >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                {l.counterpart.name || 'Family member'}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );
}

export default function FamilyScreen() {
    const { user } = useAuth();
    const userId = user?.id ?? null;
    const { currencyCode, currencySymbol } = useCurrency();
    const { viewerIsPro, proStatusLoading, openPaywall } = useProStatus();
    const { links, chores, loading, refresh, myRole, error: familyError } = useFamily();
    const { goals } = useGoals();

    const [refreshing, setRefreshing] = useState(false);
    const joinSheetRef = useRef<JoinFamilySheetRef>(null);
    const addFamilySheetRef = useRef<AddFamilySheetRef>(null);

    // ── Friends who could become family (the no-code path) ───────────────
    // The invite-code flow asks a user to generate, share, and re-type a code
    // to link someone who is very often ALREADY on their friends list. One
    // lazy read of the same overview RPC the Friends tab uses; failure just
    // hides the section (the code path always remains).
    const [friendCandidates, setFriendCandidates] = useState<FriendRowData[]>([]);
    React.useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const { data, error } = await supabase.rpc('list_friends_overview');
                if (cancelled || error || !data || data.error) return;
                setFriendCandidates((data.friends ?? []) as FriendRowData[]);
            } catch {
                // Section self-hides.
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    // ── Invite generation (empty state + "add another member") ─────────────
    const [addMemberVisible, setAddMemberVisible] = useState(false);
    const [inviteBusy, setInviteBusy] = useState<FamilyRole | null>(null);
    const [inviteResult, setInviteResult] = useState<{ code: string; role: FamilyRole } | null>(null);

    // ── Create chore modal (parent) ──────────────────────────────────────
    const [createChoreVisible, setCreateChoreVisible] = useState(false);
    const [choreTitle, setChoreTitle] = useState('');
    const [choreNote, setChoreNote] = useState('');
    const [choreAmount, setChoreAmount] = useState('');
    const [choreLinkId, setChoreLinkId] = useState<string | null>(null);
    const [choreSubmitting, setChoreSubmitting] = useState(false);

    // ── Send money modal (parent) ────────────────────────────────────────
    const [sendVisible, setSendVisible] = useState(false);
    const [sendAmount, setSendAmount] = useState('');
    const [sendNote, setSendNote] = useState('');
    const [sendLinkId, setSendLinkId] = useState<string | null>(null);
    const [sendSubmitting, setSendSubmitting] = useState(false);

    // ── Request money modal (member) ─────────────────────────────────────
    const [requestVisible, setRequestVisible] = useState(false);
    const [requestAmount, setRequestAmount] = useState('');
    const [requestNote, setRequestNote] = useState('');
    const [requestLinkId, setRequestLinkId] = useState<string | null>(null);
    const [requestDestination, setRequestDestination] = useState<ChoreDestination>('wallet');
    const [requestGoalId, setRequestGoalId] = useState<string | null>(null);
    const [requestSubmitting, setRequestSubmitting] = useState(false);

    const parentLinks = useMemo(() => links.filter((l) => l.myRole === 'parent'), [links]);
    const memberLinks = useMemo(() => links.filter((l) => l.myRole === 'member'), [links]);

    // ── Monitoring (spending summary) ────────────────────────────────────
    // A pending request is the only thing on this screen that needs an answer
    // from the member, so it sits above everything else.
    const [monitorBusy, setMonitorBusy] = useState<string | null>(null);
    const monitorRequests = useMemo(
        () => memberLinks.filter((l) => l.monitoringRequestedAt && !l.monitoringConsentedAt),
        [memberLinks],
    );
    const monitorSharing = useMemo(
        () => memberLinks.filter((l) => l.monitoringConsentedAt),
        [memberLinks],
    );

    const handleMonitorRespond = useCallback(async (linkId: string, accept: boolean) => {
        setMonitorBusy(linkId);
        try {
            const res = await respondFamilyMonitoring(linkId, accept);
            if (res.error) {
                Alert.alert('Something went wrong', res.message || 'Please try again.');
                return;
            }
            notifyFamilyLinkEvent(linkId, accept ? 'monitor_accepted' : 'monitor_declined');
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            await refresh();
        } catch {
            Alert.alert('Something went wrong', 'Please try again.');
        } finally {
            setMonitorBusy(null);
        }
    }, [refresh]);

    // The request RPC stores the amount in the GOAL's currency when the
    // destination is a goal, so the amount field must be labelled in that same
    // currency — not the profile's — or the member types "50" under £ and the
    // parent gets asked for 50 د.إ. handleRequestMoney sends this exact value
    // so label and stored request can't diverge.
    const requestCurrencyCode = useMemo(() => {
        if (requestDestination === 'goal') {
            const goal = goals.find((g) => g.id === requestGoalId);
            if (goal?.currency_code) return goal.currency_code;
        }
        return currencyCode;
    }, [requestDestination, requestGoalId, goals, currencyCode]);
    const requestCurrencySymbol =
        SUPPORTED_CURRENCIES[requestCurrencyCode as CurrencyCode]?.symbol ?? requestCurrencyCode;

    const linksById = useMemo(() => new Map(links.map((l) => [l.id, l])), [links]);
    const roleForChore = useCallback(
        (c: FamilyChore) => linksById.get(c.linkId)?.myRole ?? null,
        [linksById],
    );

    const needsReview = useMemo(
        () => chores.filter((c) => {
            const role = roleForChore(c);
            if (role !== 'parent') return false;
            if (c.status === 'submitted') return true;
            if (c.kind === 'request' && c.status === 'open') return true;
            return false;
        }),
        [chores, roleForChore],
    );

    const toDo = useMemo(
        () => chores.filter((c) => roleForChore(c) === 'member'
            && c.kind === 'chore'
            && c.status === 'open'
            && c.assigneeId === userId),
        [chores, roleForChore, userId],
    );

    // A chore the PARENT created and is still open — the member hasn't
    // submitted proof yet. Without this bucket a freshly-created chore is
    // invisible to the parent who made it until the member acts on it, which
    // reads as "my chore vanished" (see needsReview/toDo/waiting — none of
    // them cover kind='chore' && status='open' on the parent's own side).
    const assigned = useMemo(
        () => chores.filter((c) => roleForChore(c) === 'parent'
            && c.kind === 'chore'
            && c.status === 'open'),
        [chores, roleForChore],
    );

    const waiting = useMemo(
        () => chores.filter((c) => roleForChore(c) === 'member' && c.status === 'submitted'),
        [chores, roleForChore],
    );

    const history = useMemo(
        () => chores
            .filter((c) => c.status === 'approved' || c.status === 'declined' || c.status === 'cancelled')
            .sort((a, b) => new Date(b.decidedAt ?? b.createdAt).getTime() - new Date(a.decidedAt ?? a.createdAt).getTime())
            .slice(0, 10),
        [chores],
    );

    // ── Friend→family requests (pending links) ───────────────────────────
    // Fetched separately from useFamily(): that hook (and everything else on
    // this screen) pins status='active', and a fetch failure here must not
    // take the whole hub down. Errors keep the previous list — same posture
    // as useFamily — so a flaky refresh can't flash a request away.
    const [pendingLinks, setPendingLinks] = useState<PendingFamilyLink[]>([]);
    const [pendingBusy, setPendingBusy] = useState<string | null>(null);

    const reloadPending = useCallback(async () => {
        try {
            setPendingLinks(await fetchPendingFamilyLinks());
        } catch {
            // Pre-migration backend (missing columns) or transport failure —
            // keep whatever we had. The section self-hides when empty.
        }
    }, []);

    React.useEffect(() => {
        void reloadPending();
    }, [reloadPending]);

    const handlePendingRespond = useCallback(async (linkId: string, accept: boolean) => {
        setPendingBusy(linkId);
        try {
            const res = await respondFamilyLink(linkId, accept);
            if (res.error) {
                Alert.alert('Something went wrong', res.message || 'Please try again.');
                return;
            }
            if (accept) {
                // Reuses the invite-accepted push — the copy ("accepted your
                // invite") and the recipient (the requester) both fit.
                notifyFamilyLinkEvent(linkId, 'joined');
            }
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            await Promise.all([refresh(), reloadPending()]);
        } catch {
            Alert.alert('Something went wrong', 'Please try again.');
        } finally {
            setPendingBusy(null);
        }
    }, [refresh, reloadPending]);

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        try {
            await Promise.all([refresh(), reloadPending()]);
        } finally {
            setRefreshing(false);
        }
    }, [refresh, reloadPending]);

    // ── Invite / join handlers ───────────────────────────────────────────
    const handleGenerateInvite = useCallback(async (role: FamilyRole) => {
        setInviteBusy(role);
        try {
            const res = await createFamilyInvite(role);
            if (res.error || !res.code) {
                Alert.alert('Could not create invite', res.message || 'Please try again.');
                return;
            }
            setInviteResult({ code: res.code, role });
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        } catch {
            Alert.alert('Could not create invite', 'Please try again.');
        } finally {
            setInviteBusy(null);
        }
    }, []);

    const handleShareCode = useCallback((code: string, role: FamilyRole) => {
        const message = role === 'parent'
            ? `Join our family on Stash! Use invite code: ${code}`
            : `I'd like to add you as my parent on Stash — use invite code: ${code}`;
        Share.share({ message }).catch(() => {});
    }, []);

    const handleJoined = useCallback(() => {
        setInviteResult(null);
        setAddMemberVisible(false);
        void refresh();
    }, [refresh]);

    const closeAddMember = useCallback(() => {
        setAddMemberVisible(false);
        setInviteResult(null);
    }, []);

    // "I have a code" and the friend rows are rendered both in the empty
    // state and INSIDE the add-member Modal. Opening a bottom sheet while
    // that Modal is up mounts it BEHIND the Modal (nested-modal gotcha —
    // sim-verified 2026-08-06: "Join a Family" visibly peeking behind the
    // add-member sheet, dead until the modal was dismissed by hand). So from
    // the modal context: close the modal first and open the sheet only after
    // teardown — iOS signals that via the Modal's onDismiss; Android never
    // fires onDismiss, so fall back to a short timer covering the slide-out
    // animation. Generalized to a callback so the join sheet and the
    // add-family sheet share one deferral slot.
    const pendingSheetRef = useRef<(() => void) | null>(null);
    const openSheetFromInvite = useCallback((open: () => void) => {
        if (!addMemberVisible) {
            open();
            return;
        }
        pendingSheetRef.current = open;
        closeAddMember();
        if (Platform.OS !== 'ios') {
            setTimeout(() => {
                const fn = pendingSheetRef.current;
                if (!fn) return;
                pendingSheetRef.current = null;
                fn();
            }, 350);
        }
    }, [addMemberVisible, closeAddMember]);
    const openJoinSheet = useCallback(
        () => openSheetFromInvite(() => joinSheetRef.current?.open()),
        [openSheetFromInvite],
    );
    const openAddFamily = useCallback(
        (friend: FriendRowData) => openSheetFromInvite(() => addFamilySheetRef.current?.open(friend)),
        [openSheetFromInvite],
    );
    const handleAddMemberDismissed = useCallback(() => {
        const fn = pendingSheetRef.current;
        if (!fn) return;
        pendingSheetRef.current = null;
        fn();
    }, []);

    // Friends already linked (either side) or mid-request don't get offered
    // again.
    const addableFriends = useMemo(() => {
        const taken = new Set<string>();
        for (const l of links) taken.add(l.counterpart.id);
        for (const p of pendingLinks) taken.add(p.counterpart.id);
        return friendCandidates.filter((f) => !taken.has(f.user_id)).slice(0, 5);
    }, [friendCandidates, links, pendingLinks]);

    // ── Pro gate + RPC result helpers ────────────────────────────────────
    const requirePro = useCallback((): boolean => {
        // Never punish a Pro member for tapping before entitlement resolves.
        if (proStatusLoading) return false;
        if (viewerIsPro) return false;
        openPaywall('familyChores');
        return true;
    }, [proStatusLoading, viewerIsPro, openPaywall]);

    const handleRpcResult = useCallback((res: FamilyRpcResult): boolean => {
        if (res.error === 'pro_required') {
            openPaywall('familyChores');
            return false;
        }
        if (res.error === 'fx_required') {
            Alert.alert('Exchange rate unavailable', "Couldn't get an exchange rate — try again.");
            return false;
        }
        if (res.error) {
            Alert.alert('Something went wrong', res.message || 'Please try again.');
            return false;
        }
        return true;
    }, [openPaywall]);

    // ── Create chore ──────────────────────────────────────────────────────
    const openCreateChore = useCallback(() => {
        setChoreTitle('');
        setChoreNote('');
        setChoreAmount('');
        setChoreLinkId(parentLinks[0]?.id ?? null);
        setCreateChoreVisible(true);
    }, [parentLinks]);

    const handleCreateChore = useCallback(async () => {
        if (!choreLinkId) {
            Alert.alert('Pick a family member', 'Choose who this chore is for.');
            return;
        }
        const title = choreTitle.trim();
        if (!title) {
            Alert.alert('Add a title', 'Give the chore a short title.');
            return;
        }
        const amount = parseMoneyInput(choreAmount, currencyCode);
        if (!Number.isFinite(amount) || amount <= 0) {
            Alert.alert('Add an amount', 'Enter how much this chore pays.');
            return;
        }
        // Gate on submit, not on typing.
        if (requirePro()) return;

        setChoreSubmitting(true);
        try {
            const res = await createChore({
                linkId: choreLinkId,
                title,
                note: choreNote.trim() || undefined,
                rewardAmount: amount,
                rewardCurrency: currencyCode,
                destination: 'wallet',
            });
            if (!handleRpcResult(res)) return;
            if (res.chore_id) notifyChore(res.chore_id, 'created');
            setCreateChoreVisible(false);
            await refresh();
        } catch {
            Alert.alert('Something went wrong', 'Please try again.');
        } finally {
            setChoreSubmitting(false);
        }
    }, [choreLinkId, choreTitle, choreNote, choreAmount, currencyCode, requirePro, handleRpcResult, refresh]);

    // ── Send money ─────────────────────────────────────────────────────────
    const openSendMoney = useCallback(() => {
        setSendAmount('');
        setSendNote('');
        setSendLinkId(parentLinks[0]?.id ?? null);
        setSendVisible(true);
    }, [parentLinks]);

    const handleSendMoney = useCallback(async () => {
        if (!sendLinkId) {
            Alert.alert('Pick a family member', 'Choose who to send money to.');
            return;
        }
        const amount = parseMoneyInput(sendAmount, currencyCode);
        if (!Number.isFinite(amount) || amount <= 0) {
            Alert.alert('Add an amount', 'Enter how much to send.');
            return;
        }
        if (requirePro()) return;

        // The send sheet quotes in the parent's own currency, so this resolves
        // to "no fx" today. It is wired anyway because the amount the member is
        // credited and the amount the parent is debited are separate server
        // params: the moment they can diverge, an unset rate makes the server
        // reject with 'fx_required' rather than debit the raw number at 1:1.
        const sendCurrency = currencyCode;
        const resolvedFx = await resolveFamilyFx(amount, sendCurrency, currencyCode);
        if (!resolvedFx) {
            Alert.alert('Exchange rate unavailable', "Couldn't get an exchange rate — try again.");
            return;
        }

        setSendSubmitting(true);
        try {
            const res = await sendMoney({
                linkId: sendLinkId,
                amount,
                currency: sendCurrency,
                destination: 'wallet',
                note: sendNote.trim() || undefined,
                fx: resolvedFx.fx ?? undefined,
            });
            if (!handleRpcResult(res)) return;
            if (res.chore_id) notifyChore(res.chore_id, 'gift');
            setSendVisible(false);
            await refresh();
        } catch {
            Alert.alert('Something went wrong', 'Please try again.');
        } finally {
            setSendSubmitting(false);
        }
    }, [sendLinkId, sendAmount, sendNote, currencyCode, requirePro, handleRpcResult, refresh]);

    // ── Request money (member — never gated) ────────────────────────────
    const openRequestMoney = useCallback(() => {
        setRequestAmount('');
        setRequestNote('');
        setRequestLinkId(memberLinks[0]?.id ?? null);
        setRequestDestination('wallet');
        setRequestGoalId(null);
        setRequestVisible(true);
    }, [memberLinks]);

    const handleRequestMoney = useCallback(async () => {
        if (!requestLinkId) {
            Alert.alert('Pick a parent', 'Choose who to ask.');
            return;
        }
        const amount = parseMoneyInput(requestAmount, requestCurrencyCode);
        if (!Number.isFinite(amount) || amount <= 0) {
            Alert.alert('Add an amount', 'Enter how much to ask for.');
            return;
        }
        const selectedGoal = requestDestination === 'goal'
            ? goals.find((g) => g.id === requestGoalId) ?? null
            : null;
        if (requestDestination === 'goal' && !selectedGoal) {
            Alert.alert('Pick a goal', 'Choose which goal this should go to.');
            return;
        }

        setRequestSubmitting(true);
        try {
            const res = await requestMoney({
                linkId: requestLinkId,
                amount,
                // Same derivation the amount field's currency label uses —
                // keep them in lockstep so what the member sees is what the
                // parent is asked for.
                currency: requestCurrencyCode,
                destination: requestDestination,
                goalId: selectedGoal?.id,
                note: requestNote.trim() || undefined,
            });
            if (!handleRpcResult(res)) return;
            if (res.chore_id) notifyChore(res.chore_id, 'requested');
            setRequestVisible(false);
            await refresh();
        } catch {
            Alert.alert('Something went wrong', 'Please try again.');
        } finally {
            setRequestSubmitting(false);
        }
    }, [requestLinkId, requestAmount, requestNote, requestDestination, requestGoalId, goals, requestCurrencyCode, handleRpcResult, refresh]);

    // ── Friend→family request cards (both branches: a user whose ONLY link
    //    is a pending request sits in the empty state) ─────────────────────
    const relationshipLabel = (rel: FamilyRelationship | null): string | null => {
        switch (rel) {
            case 'parent': return translateUiString('Parent');
            case 'guardian': return translateUiString('Guardian');
            case 'grandparent': return translateUiString('Grandparent');
            case 'child': return translateUiString('Child');
            case 'sibling': return translateUiString('Sibling');
            case 'partner': return translateUiString('Partner');
            case 'other': return translateUiString('Other');
            default: return null;
        }
    };

    const renderPendingBlock = () => {
        if (pendingLinks.length === 0) return null;
        return (
            <>
                {pendingLinks.map((p) => {
                    const busy = pendingBusy === p.id;
                    const relLabel = relationshipLabel(p.relationship);
                    if (p.direction === 'outgoing') {
                        return (
                            <View key={`pending-${p.id}`} style={styles.consentCard} testID={`family-pending-outgoing-${p.id}`}>
                                <View style={styles.consentHeaderRow}>
                                    <Users size={16} color={COLORS.textMuted} />
                                    <Text style={styles.consentTitle}>
                                        Waiting for {p.counterpart.name || 'your friend'} to accept
                                    </Text>
                                </View>
                                <View style={styles.consentActions}>
                                    <Pressable
                                        style={styles.consentDeclineBtn}
                                        onPress={() => handlePendingRespond(p.id, false)}
                                        disabled={busy}
                                        accessibilityRole="button"
                                        accessibilityLabel={translateUiString('Cancel request')}
                                        testID={`family-pending-cancel-${p.id}`}
                                    >
                                        {busy ? (
                                            <ActivityIndicator size="small" color={COLORS.text} />
                                        ) : (
                                            <Text style={styles.consentDeclineText}>Cancel request</Text>
                                        )}
                                    </Pressable>
                                </View>
                            </View>
                        );
                    }
                    // Incoming: p.myRole is MY role if this activates — so
                    // monitoring copy reads from the side I'd be standing on.
                    const monitoringLine = p.monitoringConsented && p.myRole === 'parent'
                        ? translateUiString("They're happy for you to set spending limits for them.")
                        : p.monitoringRequested && !p.monitoringConsented && p.myRole === 'member'
                            ? translateUiString('They are asking to set spending limits for you — you choose after accepting.')
                            : null;
                    return (
                        <View key={`pending-${p.id}`} style={styles.consentCard} testID={`family-pending-incoming-${p.id}`}>
                            <View style={styles.consentHeaderRow}>
                                <Users size={16} color={COLORS.emerald} />
                                <Text style={styles.consentTitle}>
                                    {p.counterpart.name || 'A friend'} wants to add you as family
                                </Text>
                            </View>
                            {relLabel ? (
                                <Text style={styles.consentBody} translate={false}>
                                    {`${translateUiString('They said you are their:')} ${relLabel}`}
                                </Text>
                            ) : null}
                            {monitoringLine ? (
                                <Text style={styles.consentBody} translate={false}>{monitoringLine}</Text>
                            ) : null}
                            <View style={styles.consentActions}>
                                <Pressable
                                    style={styles.consentDeclineBtn}
                                    onPress={() => handlePendingRespond(p.id, false)}
                                    disabled={busy}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Decline')}
                                    testID={`family-pending-decline-${p.id}`}
                                >
                                    <Text style={styles.consentDeclineText}>Decline</Text>
                                </Pressable>
                                <Pressable
                                    style={styles.consentAcceptBtn}
                                    onPress={() => handlePendingRespond(p.id, true)}
                                    disabled={busy}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Accept')}
                                    testID={`family-pending-accept-${p.id}`}
                                >
                                    {busy ? (
                                        <ActivityIndicator size="small" color="#000000" />
                                    ) : (
                                        <Text style={styles.consentAcceptText}>Accept</Text>
                                    )}
                                </Pressable>
                            </View>
                        </View>
                    );
                })}
            </>
        );
    };

    // ── Shared invite block JSX (empty state + add-member modal) ────────
    const renderInviteBlock = () => (
        <>
            {inviteResult ? (
                <View style={styles.codeCard} testID="family-invite-code-card">
                    <Text style={styles.codeCardLabel}>
                        {inviteResult.role === 'parent' ? 'Share this code' : 'Send this to your parent'}
                    </Text>
                    <Text style={styles.codeCardCode}>{inviteResult.code}</Text>
                    <View style={styles.codeCardActions}>
                        <CopyButton
                            value={inviteResult.code}
                            label="Copy"
                            accessibilityLabel={translateUiString('Copy code')}
                            onCopied={() => {
                                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                            }}
                        />
                        <ShareButton
                            onPress={() => handleShareCode(inviteResult.code, inviteResult.role)}
                            label="Share"
                            accessibilityLabel={translateUiString('Share code')}
                        />
                    </View>
                    <Pressable onPress={() => setInviteResult(null)} accessibilityRole="button">
                        <Text style={styles.codeCardBack}>Back</Text>
                    </Pressable>
                </View>
            ) : (
                <>
                    {/* The no-code path first: most people's family is already
                        on their friends list, and "tap → pick relationship →
                        send" beats generate/share/re-type a code. */}
                    {addableFriends.length > 0 ? (
                        <View style={styles.friendPickWrap}>
                            <Text style={styles.friendPickTitle}>Add from your friends</Text>
                            {addableFriends.map((f) => (
                                <Pressable
                                    key={f.user_id}
                                    style={styles.friendPickRow}
                                    onPress={() => openAddFamily(f)}
                                    accessibilityRole="button"
                                    accessibilityLabel={`${translateUiString('Add as family')} — ${f.nickname?.trim() || f.full_name || f.username}`}
                                    testID={`family-add-friend-${f.user_id}`}
                                >
                                    <FriendAvatar username={f.username} avatarUrl={f.avatar_url} size={40} />
                                    <Text style={styles.friendPickName} numberOfLines={1} translate={false}>
                                        {f.nickname?.trim() || f.full_name || `@${f.username}`}
                                    </Text>
                                    <View style={styles.friendPickAddBtn}>
                                        <UserPlus size={14} color="#000000" />
                                    </View>
                                </Pressable>
                            ))}
                            <Text style={styles.friendPickOr}>Or invite with a code</Text>
                        </View>
                    ) : null}

                    <Pressable
                        style={styles.primaryCta}
                        onPress={() => handleGenerateInvite('parent')}
                        disabled={inviteBusy !== null}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Invite a family member')}
                        testID="family-invite-parent-cta"
                    >
                        {inviteBusy === 'parent' ? (
                            <ActivityIndicator size="small" color="#000000" />
                        ) : (
                            <Users size={16} color="#000000" />
                        )}
                        <Text style={styles.primaryCtaText}>Invite a family member</Text>
                    </Pressable>

                    <Pressable
                        style={styles.secondaryCta}
                        onPress={openJoinSheet}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('I have a code')}
                        testID="family-join-cta"
                    >
                        <Text style={styles.secondaryCtaText}>I have a code</Text>
                    </Pressable>

                    <Pressable
                        onPress={() => handleGenerateInvite('member')}
                        disabled={inviteBusy !== null}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Ask a parent')}
                        testID="family-invite-member-cta"
                        style={styles.askParentRow}
                    >
                        {inviteBusy === 'member' ? (
                            <ActivityIndicator size="small" color={COLORS.emerald} />
                        ) : null}
                        <Text style={styles.askParentText}>
                            Are you a teen? Generate a code to send your parent instead.
                        </Text>
                    </Pressable>
                </>
            )}
        </>
    );

    // The invite empty state is only correct for GENUINELY empty data. When the
    // last refresh failed, `links` is unknown-not-empty, so fall through to the
    // linked layout (which keeps whatever was last loaded) instead of telling a
    // real family they have no family.
    const showEmptyState = !loading && !familyError && links.length === 0;

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
            <Stack.Screen options={{ headerShown: false }} />

            {/* Every pushed screen renders its own back button. */}
            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack()}
                    style={styles.backBtn}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Go back')}
                >
                    <ArrowLeft color={COLORS.text} size={22} />
                </Pressable>
                <Text style={styles.headerTitle}>Family</Text>
                {links.length > 0 ? (
                    <Pressable
                        onPress={() => setAddMemberVisible(true)}
                        style={styles.headerAddBtn}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Add a family member')}
                        testID="family-add-member-btn"
                    >
                        <Plus color={COLORS.text} size={20} />
                    </Pressable>
                ) : (
                    <View style={styles.backBtn} />
                )}
            </View>

            {loading && links.length === 0 ? (
                <View style={styles.loadingWrap}>
                    <ActivityIndicator size="small" color={COLORS.emerald} />
                </View>
            ) : showEmptyState ? (
                <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                    {/* A pending friend→family request is the actionable thing
                        on this screen — it outranks the pitch. */}
                    {renderPendingBlock()}
                    <View style={styles.heroWrap}>
                        <View style={styles.heroIconRing}>
                            <HandCoins size={30} color={COLORS.emerald} />
                        </View>
                        <Text style={styles.heroTitle}>Do chores, get paid</Text>
                        <Text style={styles.heroSubtitle}>
                            Set up paid chores for the family, approve them when done, and send the reward straight to their wallet.
                        </Text>
                    </View>
                    {renderInviteBlock()}
                </ScrollView>
            ) : (
                <ScrollView
                    contentContainerStyle={styles.content}
                    showsVerticalScrollIndicator={false}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.emerald} />}
                >
                    {renderPendingBlock()}

                    {/* A parent has asked to see this member's spending summary.
                        Answering it is the whole point of the screen right now,
                        so it goes above the member list. */}
                    {monitorRequests.map((l) => (
                        <View key={`monitor-req-${l.id}`} style={styles.consentCard} testID={`family-monitor-request-${l.id}`}>
                            <View style={styles.consentHeaderRow}>
                                <Eye size={16} color={COLORS.amber} />
                                <Text style={styles.consentTitle}>
                                    {l.counterpart.name || 'Your parent'} wants to see your spending summary
                                </Text>
                            </View>
                            <Text style={styles.consentBody}>
                                They'd see your weekly and monthly totals and categories — never your individual transactions.
                            </Text>
                            <View style={styles.consentActions}>
                                <Pressable
                                    style={styles.consentDeclineBtn}
                                    onPress={() => handleMonitorRespond(l.id, false)}
                                    disabled={monitorBusy === l.id}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Decline')}
                                    testID={`family-monitor-decline-${l.id}`}
                                >
                                    <Text style={styles.consentDeclineText}>Decline</Text>
                                </Pressable>
                                <Pressable
                                    style={styles.consentAcceptBtn}
                                    onPress={() => handleMonitorRespond(l.id, true)}
                                    disabled={monitorBusy === l.id}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Accept')}
                                    testID={`family-monitor-accept-${l.id}`}
                                >
                                    {monitorBusy === l.id ? (
                                        <ActivityIndicator size="small" color="#000000" />
                                    ) : (
                                        <Text style={styles.consentAcceptText}>Accept</Text>
                                    )}
                                </Pressable>
                            </View>
                        </View>
                    ))}

                    {/* Already sharing — a quiet reminder with a way out. */}
                    {monitorSharing.map((l) => (
                        <Pressable
                            key={`monitor-sharing-${l.id}`}
                            style={styles.monitorRow}
                            onPress={() => router.push(`/family/monitor/${l.id}` as Href)}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Sharing spending summary')}
                            testID={`family-monitor-sharing-${l.id}`}
                        >
                            <Eye size={15} color={COLORS.emerald} />
                            <Text style={styles.monitorRowText} numberOfLines={1}>
                                Sharing spending summary with {l.counterpart.name || 'your parent'}
                            </Text>
                            <ChevronRight size={16} color={COLORS.textFaint} />
                        </Pressable>
                    ))}

                    {/* Linked members */}
                    <View style={styles.linksRow}>
                        {links.map((l) => (
                            <View key={l.id} style={styles.linkChip} testID={`family-link-${l.id}`}>
                                <Text style={styles.linkChipName} numberOfLines={1}>{l.counterpart.name || 'Family member'}</Text>
                                <Text style={styles.linkChipRole}>{l.myRole === 'parent' ? 'Member' : 'Parent'}</Text>
                            </View>
                        ))}
                    </View>

                    {/* Primary actions — gated on LINKS, not the collapsed
                        myRole: someone who is parent on one link and member on
                        another needs BOTH sets (myRole prefers 'parent', which
                        used to hide "Request money" from dual-role users). */}
                    <View style={styles.actionsRow}>
                        {parentLinks.length > 0 && (
                            <>
                                <Pressable
                                    style={styles.actionBtn}
                                    onPress={openCreateChore}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('New chore')}
                                    testID="family-new-chore-btn"
                                >
                                    <Plus size={16} color="#000000" />
                                    <Text style={styles.actionBtnText}>New chore</Text>
                                </Pressable>
                                <Pressable
                                    style={styles.actionBtnSecondary}
                                    onPress={openSendMoney}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Send money')}
                                    testID="family-send-money-btn"
                                >
                                    <Send size={15} color={COLORS.text} />
                                    <Text style={styles.actionBtnSecondaryText}>Send money</Text>
                                </Pressable>
                            </>
                        )}
                        {memberLinks.length > 0 && (
                            <Pressable
                                style={[styles.actionBtn, parentLinks.length > 0 && styles.actionBtnFullRow]}
                                onPress={openRequestMoney}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Request money')}
                                testID="family-request-money-btn"
                            >
                                <HandCoins size={16} color="#000000" />
                                <Text style={styles.actionBtnText}>Request money</Text>
                            </Pressable>
                        )}
                    </View>

                    {/* Parent-side entry into monitoring, one row per member. */}
                    {parentLinks.length > 0 && (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Monitoring</Text>
                            {parentLinks.map((l) => (
                                <Pressable
                                    key={`monitor-${l.id}`}
                                    style={styles.monitorRow}
                                    onPress={() => router.push(`/family/monitor/${l.id}` as Href)}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Monitoring')}
                                    testID={`family-monitor-entry-${l.id}`}
                                >
                                    <Eye size={15} color={l.monitoringConsentedAt ? COLORS.emerald : COLORS.textFaint} />
                                    <Text style={styles.monitorRowText} numberOfLines={1}>
                                        {l.counterpart.name || 'Family member'}
                                    </Text>
                                    <Text style={styles.monitorRowStatus}>
                                        {l.monitoringConsentedAt
                                            ? 'Sharing'
                                            : l.monitoringRequestedAt
                                                ? 'Asked'
                                                : 'Not set up'}
                                    </Text>
                                    <ChevronRight size={16} color={COLORS.textFaint} />
                                </Pressable>
                            ))}
                        </View>
                    )}

                    {needsReview.length > 0 && (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Needs your review</Text>
                            {needsReview.map((c) => <ChoreRow key={c.id} chore={c} currencyCode={currencyCode} />)}
                        </View>
                    )}

                    {toDo.length > 0 && (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>To do</Text>
                            {toDo.map((c) => <ChoreRow key={c.id} chore={c} currencyCode={currencyCode} />)}
                        </View>
                    )}

                    {assigned.length > 0 && (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Assigned — waiting on them</Text>
                            {assigned.map((c) => <ChoreRow key={c.id} chore={c} currencyCode={currencyCode} />)}
                        </View>
                    )}

                    {waiting.length > 0 && (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Waiting</Text>
                            {waiting.map((c) => <ChoreRow key={c.id} chore={c} currencyCode={currencyCode} />)}
                        </View>
                    )}

                    {history.length > 0 && (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>History</Text>
                            {history.map((c) => <ChoreRow key={c.id} chore={c} currencyCode={currencyCode} />)}
                        </View>
                    )}

                    {needsReview.length === 0 && toDo.length === 0 && assigned.length === 0 && waiting.length === 0 && history.length === 0 && (
                        <View style={styles.emptyChores}>
                            <Sparkles size={22} color={COLORS.textFaint} />
                            <Text style={styles.emptyChoresText}>
                                {myRole === 'parent' ? 'No chores yet — create one to get started.' : 'Nothing here yet.'}
                            </Text>
                        </View>
                    )}

                    <View style={styles.footerSpacer} />
                </ScrollView>
            )}

            <JoinFamilySheet ref={joinSheetRef} onJoined={handleJoined} />

            {/* Same sheet the Friends tab uses — one flow, two entry points. */}
            <AddFamilySheet
                ref={addFamilySheetRef}
                copy={friendsAddFamilyCopy()}
                onResult={(message) => Alert.alert(message)}
                onSent={() => {
                    void reloadPending();
                }}
            />

            {/* Add another family member */}
            <Modal
                visible={addMemberVisible}
                animationType="slide"
                transparent
                statusBarTranslucent
                onRequestClose={closeAddMember}
                onDismiss={handleAddMemberDismissed}
            >
                <Pressable style={() => styles.backdrop} onPress={closeAddMember} />
                <View style={styles.sheet}>
                    <View style={styles.handle} />
                    <ScrollView contentContainerStyle={styles.sheetContent} showsVerticalScrollIndicator={false}>
                        <View style={styles.sheetHeader}>
                            <Text style={styles.sheetTitle}>Add a family member</Text>
                        </View>
                        {renderInviteBlock()}
                    </ScrollView>
                </View>
            </Modal>

            {/* Create chore (parent) */}
            {/* In-tree overlay, not a native Modal — see components/ScreenOverlay.tsx (freeze class). */}
            <ScreenOverlay visible={createChoreVisible} animationType="slide" onRequestClose={() => setCreateChoreVisible(false)}>
                <Pressable style={() => styles.backdrop} onPress={() => setCreateChoreVisible(false)} />
                <OverlayKeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.sheet}>
                    <View style={styles.handle} />
                    <ScrollView contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                        <View style={styles.sheetHeader}>
                            <Text style={styles.sheetTitle}>New chore</Text>
                        </View>
                        <LinkPicker links={parentLinks} selectedId={choreLinkId} onSelect={setChoreLinkId} />
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Title</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="e.g. Tidy your room"
                                placeholderTextColor={COLORS.textFaint}
                                value={choreTitle}
                                onChangeText={setChoreTitle}
                                maxLength={60}
                            />
                        </View>
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Note (optional)</Text>
                            <TextInput
                                style={[styles.input, styles.inputMultiline]}
                                placeholder="Any details…"
                                placeholderTextColor={COLORS.textFaint}
                                value={choreNote}
                                onChangeText={setChoreNote}
                                multiline
                                maxLength={200}
                            />
                        </View>
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Reward</Text>
                            <View style={styles.amountRow}>
                                <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                                <TextInput
                                    style={[styles.input, styles.amountInput]}
                                    placeholder="0.00"
                                    placeholderTextColor={COLORS.textFaint}
                                    value={choreAmount}
                                    onChangeText={setChoreAmount}
                                    keyboardType="decimal-pad"
                                />
                            </View>
                            <Text style={styles.helperText}>Goes to their wallet once approved.</Text>
                        </View>
                        <Pressable
                            style={[styles.submitBtn, choreSubmitting && styles.submitBtnDisabled]}
                            onPress={handleCreateChore}
                            disabled={choreSubmitting}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Create chore')}
                            testID="family-create-chore-submit"
                        >
                            {choreSubmitting ? <ActivityIndicator size="small" color="#000000" /> : <Text style={styles.submitBtnText}>Create chore</Text>}
                        </Pressable>
                    </ScrollView>
                </OverlayKeyboardAvoidingView>
            </ScreenOverlay>

            {/* Send money (parent) */}
            <Modal visible={sendVisible} animationType="slide" transparent statusBarTranslucent onRequestClose={() => setSendVisible(false)}>
                <Pressable style={() => styles.backdrop} onPress={() => setSendVisible(false)} />
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.sheet}>
                    <View style={styles.handle} />
                    <ScrollView contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                        <View style={styles.sheetHeader}>
                            <Text style={styles.sheetTitle}>Send money</Text>
                        </View>
                        <LinkPicker links={parentLinks} selectedId={sendLinkId} onSelect={setSendLinkId} />
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Amount</Text>
                            <View style={styles.amountRow}>
                                <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                                <TextInput
                                    style={[styles.input, styles.amountInput]}
                                    placeholder="0.00"
                                    placeholderTextColor={COLORS.textFaint}
                                    value={sendAmount}
                                    onChangeText={setSendAmount}
                                    keyboardType="decimal-pad"
                                />
                            </View>
                        </View>
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Note (optional)</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="What's this for?"
                                placeholderTextColor={COLORS.textFaint}
                                value={sendNote}
                                onChangeText={setSendNote}
                                maxLength={140}
                            />
                        </View>
                        <Pressable
                            style={[styles.submitBtn, sendSubmitting && styles.submitBtnDisabled]}
                            onPress={handleSendMoney}
                            disabled={sendSubmitting}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Send money')}
                            testID="family-send-money-submit"
                        >
                            {sendSubmitting ? <ActivityIndicator size="small" color="#000000" /> : (
                                <>
                                    <Gift size={15} color="#000000" />
                                    <Text style={styles.submitBtnText}>Send</Text>
                                </>
                            )}
                        </Pressable>
                    </ScrollView>
                </KeyboardAvoidingView>
            </Modal>

            {/* Request money (member — never gated) */}
            <Modal visible={requestVisible} animationType="slide" transparent statusBarTranslucent onRequestClose={() => setRequestVisible(false)}>
                <Pressable style={() => styles.backdrop} onPress={() => setRequestVisible(false)} />
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.sheet}>
                    <View style={styles.handle} />
                    <ScrollView contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                        <View style={styles.sheetHeader}>
                            <Text style={styles.sheetTitle}>Request money</Text>
                        </View>
                        <LinkPicker links={memberLinks} selectedId={requestLinkId} onSelect={setRequestLinkId} />
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Amount</Text>
                            <View style={styles.amountRow}>
                                <Text style={styles.currencyPrefix}>{requestCurrencySymbol}</Text>
                                <TextInput
                                    style={[styles.input, styles.amountInput]}
                                    placeholder="0.00"
                                    placeholderTextColor={COLORS.textFaint}
                                    value={requestAmount}
                                    onChangeText={setRequestAmount}
                                    keyboardType="decimal-pad"
                                />
                            </View>
                        </View>
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Send to</Text>
                            <View style={styles.chipsRow}>
                                <Pressable
                                    style={[styles.chip, requestDestination === 'wallet' && styles.chipActive]}
                                    onPress={() => { setRequestDestination('wallet'); setRequestGoalId(null); }}
                                    accessibilityRole="button"
                                >
                                    <Text style={[styles.chipText, requestDestination === 'wallet' && styles.chipTextActive]}>Wallet</Text>
                                </Pressable>
                                {goals.map((g) => {
                                    const active = requestDestination === 'goal' && requestGoalId === g.id;
                                    return (
                                        <Pressable
                                            key={g.id}
                                            style={[styles.chip, active && styles.chipActive]}
                                            onPress={() => { setRequestDestination('goal'); setRequestGoalId(g.id); }}
                                            accessibilityRole="button"
                                        >
                                            <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
                                                {g.emoji} {g.name}
                                            </Text>
                                        </Pressable>
                                    );
                                })}
                            </View>
                        </View>
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Note (optional)</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="What's this for?"
                                placeholderTextColor={COLORS.textFaint}
                                value={requestNote}
                                onChangeText={setRequestNote}
                                maxLength={140}
                            />
                        </View>
                        <Pressable
                            style={[styles.submitBtn, requestSubmitting && styles.submitBtnDisabled]}
                            onPress={handleRequestMoney}
                            disabled={requestSubmitting}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Send request')}
                            testID="family-request-money-submit"
                        >
                            {requestSubmitting ? <ActivityIndicator size="small" color="#000000" /> : <Text style={styles.submitBtnText}>Send request</Text>}
                        </Pressable>
                    </ScrollView>
                </KeyboardAvoidingView>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: COLORS.bg },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    backBtn: { padding: 4, width: 30 },
    headerAddBtn: { padding: 4, width: 30, alignItems: 'flex-end' },
    headerTitle: { fontSize: 18, color: COLORS.text, fontFamily: 'Inter_700Bold' },
    loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    content: { padding: 16, paddingBottom: 40 },

    // Empty state
    heroWrap: { alignItems: 'center', paddingVertical: 24, gap: 8 },
    heroIconRing: {
        width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center',
        backgroundColor: 'rgba(16,185,129,0.10)', borderWidth: 1, borderColor: 'rgba(16,185,129,0.25)',
        marginBottom: 4,
    },
    heroTitle: { fontSize: 20, color: COLORS.text, fontFamily: 'Inter_700Bold', textAlign: 'center' },
    heroSubtitle: { fontSize: 13.5, color: COLORS.textMuted, textAlign: 'center', lineHeight: 20, fontFamily: 'Inter_400Regular', maxWidth: 320 },

    primaryCta: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
        backgroundColor: COLORS.emerald, borderRadius: 14, paddingVertical: 14, marginTop: 12,
    },
    primaryCtaText: { color: '#000000', fontSize: 15, fontFamily: 'Inter_700Bold' },
    secondaryCta: {
        alignItems: 'center', justifyContent: 'center', borderRadius: 14, paddingVertical: 14, marginTop: 10,
        borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface,
    },

    friendPickWrap: {
        marginBottom: 14, padding: 14, borderRadius: 16, backgroundColor: COLORS.surface,
        borderWidth: 1, borderColor: COLORS.border,
    },
    friendPickTitle: {
        color: COLORS.text, fontSize: 13.5, fontFamily: 'Inter_700Bold', marginBottom: 4,
    },
    friendPickRow: {
        flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8,
    },
    friendPickName: {
        flex: 1, color: COLORS.text, fontSize: 13.5, fontFamily: 'Inter_600SemiBold',
    },
    friendPickAddBtn: {
        width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
        backgroundColor: COLORS.emerald,
    },
    friendPickOr: {
        color: COLORS.textFaint, fontSize: 11.5, fontFamily: 'Inter_400Regular', marginTop: 8, textAlign: 'center',
    },
    secondaryCtaText: { color: COLORS.text, fontSize: 15, fontFamily: 'Inter_600SemiBold' },
    askParentRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 18, paddingVertical: 4 },
    askParentText: { color: COLORS.textMuted, fontSize: 12.5, textAlign: 'center', lineHeight: 18, fontFamily: 'Inter_400Regular' },

    codeCard: {
        marginTop: 12, padding: 20, borderRadius: 16, backgroundColor: COLORS.surface,
        borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', gap: 12,
    },
    codeCardLabel: { color: COLORS.textMuted, fontSize: 12.5, fontFamily: 'Inter_600SemiBold' },
    codeCardCode: { color: COLORS.emerald, fontSize: 32, letterSpacing: 6, fontFamily: 'JetBrainsMono_700Bold' },
    codeCardActions: { flexDirection: 'row', gap: 10, width: '100%' },
    codeCardBtn: {
        flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        paddingVertical: 11, borderRadius: 12, backgroundColor: COLORS.surfaceAlt, borderWidth: 1, borderColor: COLORS.border,
    },
    codeCardBack: { color: COLORS.textFaint, fontSize: 12.5, fontFamily: 'Inter_600SemiBold', marginTop: 2 },

    // Linked state
    linksRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
    linkChip: {
        paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: COLORS.surface,
        borderWidth: 1, borderColor: COLORS.border, maxWidth: 180,
    },
    linkChipName: { color: COLORS.text, fontSize: 13, fontFamily: 'Inter_700Bold' },
    linkChipRole: { color: COLORS.textFaint, fontSize: 10.5, fontFamily: 'Inter_400Regular', marginTop: 1 },

    // flexWrap: dual-role users get all three buttons; the third wraps to its
    // own line instead of crushing the labels.
    actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
    // flex:1 has flexBasis 0, so wrap alone never triggers — dual-role users
    // force the request button onto its own full-width line with basis 100%.
    actionBtnFullRow: { flexBasis: '100%' },
    actionBtn: {
        flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        backgroundColor: COLORS.emerald, borderRadius: 14, paddingVertical: 13,
    },
    actionBtnText: { color: '#000000', fontSize: 14, fontFamily: 'Inter_700Bold' },
    actionBtnSecondary: {
        flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        backgroundColor: COLORS.surface, borderRadius: 14, paddingVertical: 13, borderWidth: 1, borderColor: COLORS.border,
    },
    actionBtnSecondaryText: { color: COLORS.text, fontSize: 14, fontFamily: 'Inter_600SemiBold' },

    section: { marginBottom: 20 },
    sectionTitle: { color: COLORS.textMuted, fontSize: 12.5, fontFamily: 'Inter_700Bold', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 },

    // Monitoring consent + entry rows
    consentCard: {
        padding: 14, borderRadius: 16, backgroundColor: COLORS.surface, marginBottom: 12,
        borderWidth: 1, borderColor: 'rgba(245,158,11,0.35)', gap: 8,
    },
    consentHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    consentTitle: { flex: 1, color: COLORS.text, fontSize: 14, lineHeight: 19, fontFamily: 'Inter_700Bold' },
    consentBody: { color: COLORS.textMuted, fontSize: 12.5, lineHeight: 18, fontFamily: 'Inter_400Regular' },
    consentActions: { flexDirection: 'row', gap: 10, marginTop: 2 },
    consentDeclineBtn: {
        flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 11, borderRadius: 12,
        backgroundColor: COLORS.surfaceAlt, borderWidth: 1, borderColor: COLORS.border,
    },
    consentDeclineText: { color: COLORS.text, fontSize: 13.5, fontFamily: 'Inter_600SemiBold' },
    consentAcceptBtn: {
        flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 11, borderRadius: 12,
        backgroundColor: COLORS.emerald,
    },
    consentAcceptText: { color: '#000000', fontSize: 13.5, fontFamily: 'Inter_700Bold' },

    monitorRow: {
        flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.surface,
        borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, padding: 12, marginBottom: 8,
    },
    monitorRowText: { flex: 1, color: COLORS.text, fontSize: 13.5, fontFamily: 'Inter_600SemiBold' },
    monitorRowStatus: { color: COLORS.textFaint, fontSize: 11.5, fontFamily: 'Inter_600SemiBold' },

    choreRow: {
        flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.surface,
        borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, padding: 12, marginBottom: 8,
    },
    choreKindIcon: { fontSize: 18 },
    choreRowMain: { flex: 1, gap: 2 },
    choreTitle: { color: COLORS.text, fontSize: 14, fontFamily: 'Inter_600SemiBold' },
    choreAmount: { color: COLORS.emerald, fontSize: 12.5, fontFamily: 'Inter_600SemiBold' },
    statusPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, borderWidth: 1 },
    statusPillText: { fontSize: 10.5, fontFamily: 'Inter_700Bold' },

    emptyChores: { alignItems: 'center', gap: 8, paddingVertical: 30 },
    emptyChoresText: { color: COLORS.textFaint, fontSize: 13, fontFamily: 'Inter_400Regular', textAlign: 'center' },
    footerSpacer: { height: 20 },

    // Modals / sheets
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
    sheet: {
        position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '85%',
        backgroundColor: COLORS.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22,
        borderWidth: 1, borderColor: COLORS.border, borderBottomWidth: 0,
    },
    handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: COLORS.border, alignSelf: 'center', marginTop: 10 },
    sheetContent: { padding: 20, paddingBottom: 36 },
    sheetHeader: { marginBottom: 16 },
    sheetTitle: { color: COLORS.text, fontSize: 18, fontFamily: 'Inter_700Bold' },

    inputGroup: { marginBottom: 16 },
    label: { color: COLORS.textMuted, fontSize: 12.5, fontFamily: 'Inter_600SemiBold', marginBottom: 6 },
    input: {
        backgroundColor: COLORS.surfaceAlt, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12,
        paddingHorizontal: 14, paddingVertical: 12, color: COLORS.text, fontSize: 15, fontFamily: 'Inter_400Regular',
    },
    inputMultiline: { minHeight: 70, textAlignVertical: 'top' },
    amountRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    currencyPrefix: { color: COLORS.textMuted, fontSize: 18, fontFamily: 'Inter_700Bold' },
    amountInput: { flex: 1 },
    helperText: { color: COLORS.textFaint, fontSize: 11.5, marginTop: 6, fontFamily: 'Inter_400Regular' },

    chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
        paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: COLORS.surfaceAlt,
        borderWidth: 1, borderColor: COLORS.border, maxWidth: 160,
    },
    chipActive: { backgroundColor: COLORS.emerald, borderColor: COLORS.emerald },
    chipText: { color: COLORS.textMuted, fontSize: 12.5, fontFamily: 'Inter_600SemiBold' },
    chipTextActive: { color: '#000000' },

    submitBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
        backgroundColor: COLORS.emerald, borderRadius: 14, paddingVertical: 14, marginTop: 6,
    },
    submitBtnDisabled: { opacity: 0.7 },
    submitBtnText: { color: '#000000', fontSize: 15, fontFamily: 'Inter_700Bold' },
});
