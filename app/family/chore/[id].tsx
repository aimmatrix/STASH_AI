// app/family/chore/[id].tsx — chore / request / gift detail.
//
// Role-dependent actions live entirely in this one screen: upload proof,
// cancel, approve/decline, or convert a request into a chore. Approve and
// "set a chore" are Pro-gated on submit (parent-side money moves); decline,
// cancel and proof submission never are.

import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Camera, Check, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Image,
    Platform,
    ScrollView,
    StyleSheet,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { OverlayKeyboardAvoidingView, ScreenOverlay } from '../../../components/ScreenOverlay';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/Text';
import { TextInput } from '../../../components/TextInput';
import { useAuth } from '../../../context/AuthContext';
import { useCurrency } from '../../../context/CurrencyContext';
import { useProStatus } from '../../../context/ProStatusContext';
import { formatMoneyAnyCurrency } from '../../../constants/Currencies';
import { formatIsolatedAmount } from '../../../lib/currencyBidi';
import { useFamily } from '../../../hooks/useFamily';
import {
    approveChore,
    cancelChore,
    declineChore,
    notifyChore,
    resolveFamilyFx,
    setChoreTask,
    submitProof,
    type FamilyChore,
    type FamilyRpcResult,
} from '../../../lib/family';
import { deleteChoreProof, getSignedProofUrl, uploadChoreProof, type PickedProof } from '../../../lib/choreProofs';
import { useStashCamera } from '../../../components/StashCamera';
import { fillTokens, translateUiString } from '../../../lib/i18n/translationStore';
import { safeGoBack } from '../../../lib/navigation';
import { parseMoneyInput } from '../../../lib/parseMoneyInput';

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

function formatWhen(iso: string): string {
    try {
        return new Date(iso).toLocaleString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
        });
    } catch {
        return iso;
    }
}

function TimelineStep({
    label,
    when,
    done,
    isLast,
}: {
    label: string;
    when: string | null;
    done: boolean;
    isLast: boolean;
}) {
    return (
        <View style={styles.timelineStep}>
            <View style={styles.timelineMarkerCol}>
                <View style={[styles.timelineDot, done && styles.timelineDotDone]} />
                {!isLast ? <View style={[styles.timelineLine, done && styles.timelineLineDone]} /> : null}
            </View>
            <View style={styles.timelineTextCol}>
                <Text style={[styles.timelineLabel, done && styles.timelineLabelDone]}>{label}</Text>
                {when ? <Text style={styles.timelineWhen}>{formatWhen(when)}</Text> : null}
            </View>
        </View>
    );
}

export default function ChoreDetailScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { user } = useAuth();
    const userId = user?.id ?? null;
    const { currencyCode } = useCurrency();
    const { viewerIsPro, proStatusLoading, openPaywall } = useProStatus();
    const { links, chores, loading, refresh } = useFamily();
    const { open: openCamera, cameraElement } = useStashCamera();

    const chore = useMemo(() => chores.find((c) => c.id === id), [chores, id]);
    const link = useMemo(() => links.find((l) => l.id === chore?.linkId), [links, chore]);
    const role = link?.myRole ?? null;

    const [proofUrl, setProofUrl] = useState<string | null>(null);
    const [proofUrlLoading, setProofUrlLoading] = useState(false);

    useEffect(() => {
        let cancelled = false;
        if (!chore?.proofPath) {
            setProofUrl(null);
            return;
        }
        setProofUrlLoading(true);
        getSignedProofUrl(chore.proofPath)
            .then((url) => { if (!cancelled) setProofUrl(url); })
            .finally(() => { if (!cancelled) setProofUrlLoading(false); });
        return () => { cancelled = true; };
    }, [chore?.proofPath]);

    // ── Upload proof (member) ────────────────────────────────────────────
    const [pickedProof, setPickedProof] = useState<PickedProof | null>(null);
    const [uploadingProof, setUploadingProof] = useState(false);

    // Proof is shot live, in the app, with no route to the photo library — the
    // same rule Summer Challenge proofs follow. A picture chosen from the roll
    // is a picture of something, not evidence the job was just done, and the
    // reward moves real money on the strength of it.
    //
    // The amount is wrapped in an LTR isolate because it is dropped into a
    // sentence: an Arabic-script symbol (AED, OMR) otherwise reorders against
    // the words around it. See lib/currencyBidi.ts.
    const rewardLabel = chore?.rewardAmount != null
        ? formatIsolatedAmount('', formatMoneyAnyCurrency(chore.rewardAmount, chore.rewardCurrency || currencyCode))
        : null;

    const handlePickProof = useCallback(async () => {
        // An empty result is a cancel, not a failure — the camera owns its own
        // permission and missing-module states, so there is nothing to fall
        // back to here.
        const shots = await openCamera({
            mode: 'proof',
            subject: chore?.title || translateUiString('Chore proof'),
            maxShots: 1,
            allowLibrary: false,
            // One template with a token, not three translated fragments glued
            // together — word order moves between languages and the amount does
            // not sit after the verb in all of them.
            confirmNote: rewardLabel
                ? fillTokens(
                    translateUiString('A parent checks the photo, then {amount} lands in your pot.'),
                    { '{amount}': rewardLabel },
                )
                : translateUiString('A parent checks the photo before it counts.'),
            footnote: translateUiString('Only a parent sees this photo'),
        });
        if (shots.length) {
            setPickedProof({ uri: shots[0].uri, mime: 'image/jpeg', name: null });
        }
    }, [chore?.title, openCamera, rewardLabel]);

    const handleSubmitProof = useCallback(async () => {
        if (!chore || !pickedProof) return;
        setUploadingProof(true);
        // Tracked so a failure AFTER a successful upload can clean up the object
        // it orphaned — otherwise every retry leaves another unreferenced copy
        // in the bucket.
        let uploadedPath: string | null = null;
        try {
            const { path } = await uploadChoreProof(chore.id, pickedProof);
            uploadedPath = path;
            const res = await submitProof(chore.id, path);
            if (res.error) {
                await deleteChoreProof(path);
                uploadedPath = null;
                Alert.alert('Could not submit proof', res.message || 'Please try again.');
                return;
            }
            uploadedPath = null;
            notifyChore(chore.id, 'submitted');
            setPickedProof(null);
            await refresh();
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        } catch (err) {
            if (uploadedPath) await deleteChoreProof(uploadedPath);
            Alert.alert('Could not submit proof', err instanceof Error ? err.message : 'Please try again.');
        } finally {
            setUploadingProof(false);
        }
    }, [chore, pickedProof, refresh]);

    // ── Pro gate + generic RPC result handling ───────────────────────────
    const requirePro = useCallback((): boolean => {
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

    // ── Cancel (creator, while open) ─────────────────────────────────────
    const [cancelling, setCancelling] = useState(false);
    const handleCancel = useCallback(() => {
        if (!chore) return;
        Alert.alert(
            'Cancel this?',
            'This cannot be undone.',
            [
                { text: 'Keep it', style: 'cancel' },
                {
                    text: 'Cancel it',
                    style: 'destructive',
                    onPress: async () => {
                        setCancelling(true);
                        try {
                            const res = await cancelChore(chore.id);
                            if (!handleRpcResult(res)) return;
                            notifyChore(chore.id, 'cancelled');
                            await refresh();
                        } catch {
                            Alert.alert('Something went wrong', 'Please try again.');
                        } finally {
                            setCancelling(false);
                        }
                    },
                },
            ],
        );
    }, [chore, handleRpcResult, refresh]);

    // ── Approve (parent) ──────────────────────────────────────────────────
    const [approving, setApproving] = useState(false);
    const handleApprove = useCallback(async () => {
        if (!chore) return;
        const rewardCurrency = chore.rewardCurrency || currencyCode;
        const amountLabel = chore.rewardAmount != null
            ? formatMoneyAnyCurrency(chore.rewardAmount, rewardCurrency)
            : '';
        const destLabel = chore.destination === 'goal' ? 'their goal' : 'their wallet';

        // A request can be raised in the member's currency (or their goal's), so
        // the reward currency is NOT necessarily the parent's. Resolve the rate
        // BEFORE the confirm dialog: it lets the dialog show what the parent
        // actually pays, and a dead rate fails here with an explanation instead
        // of coming back as a server-side 'fx_required' after the tap.
        let resolvedFx: Awaited<ReturnType<typeof resolveFamilyFx>> = { fx: null };
        if (chore.rewardAmount != null) {
            setApproving(true);
            try {
                resolvedFx = await resolveFamilyFx(chore.rewardAmount, rewardCurrency, currencyCode);
            } catch {
                resolvedFx = null;
            } finally {
                setApproving(false);
            }
        }
        if (!resolvedFx) {
            Alert.alert('Exchange rate unavailable', "Couldn't get an exchange rate — try again.");
            return;
        }
        const fx = resolvedFx.fx;

        // Destination amount is what the member gets — always shown. The
        // parent-side debit is an approximation, so it's only added when the
        // two currencies actually differ.
        const message = fx
            ? `${amountLabel} will be sent to ${destLabel}.\nAbout ${formatMoneyAnyCurrency(fx.sourceAmount, fx.sourceCurrency)} will come out of your wallet.`
            : `${amountLabel} will be sent to ${destLabel}.`;

        Alert.alert(
            'Approve this?',
            message,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Approve',
                    onPress: async () => {
                        if (requirePro()) return;
                        setApproving(true);
                        try {
                            const res = await approveChore(chore.id, fx ?? undefined);
                            if (!handleRpcResult(res)) return;
                            notifyChore(chore.id, 'approved');
                            await refresh();
                            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                        } catch {
                            Alert.alert('Something went wrong', 'Please try again.');
                        } finally {
                            setApproving(false);
                        }
                    },
                },
            ],
        );
    }, [chore, currencyCode, requirePro, handleRpcResult, refresh]);

    // ── Decline (parent — never gated) ───────────────────────────────────
    const [declineVisible, setDeclineVisible] = useState(false);
    const [declineReason, setDeclineReason] = useState('');
    const [declining, setDeclining] = useState(false);
    const handleDecline = useCallback(async () => {
        if (!chore) return;
        const reason = declineReason.trim();
        if (!reason) {
            Alert.alert('Add a reason', 'Let them know why.');
            return;
        }
        setDeclining(true);
        try {
            const res = await declineChore(chore.id, reason);
            if (!handleRpcResult(res)) return;
            notifyChore(chore.id, 'declined');
            setDeclineVisible(false);
            setDeclineReason('');
            await refresh();
        } catch {
            Alert.alert('Something went wrong', 'Please try again.');
        } finally {
            setDeclining(false);
        }
    }, [chore, declineReason, handleRpcResult, refresh]);

    // ── Set a chore (parent, converting an open request) ─────────────────
    const [setTaskVisible, setSetTaskVisible] = useState(false);
    const [taskTitle, setTaskTitle] = useState('');
    const [taskAmount, setTaskAmount] = useState('');
    const [settingTask, setSettingTask] = useState(false);

    const openSetTask = useCallback(() => {
        if (!chore) return;
        setTaskTitle(chore.title || '');
        setTaskAmount(chore.rewardAmount != null ? String(chore.rewardAmount) : '');
        setSetTaskVisible(true);
    }, [chore]);

    const handleSetTask = useCallback(async () => {
        if (!chore) return;
        const title = taskTitle.trim();
        if (!title) {
            Alert.alert('Add a title', 'Give the chore a short title.');
            return;
        }
        const amount = parseMoneyInput(taskAmount, chore.rewardCurrency || currencyCode);
        if (!Number.isFinite(amount) || amount <= 0) {
            Alert.alert('Add an amount', 'Enter how much this chore pays.');
            return;
        }
        if (requirePro()) return;
        setSettingTask(true);
        try {
            const res = await setChoreTask({ choreId: chore.id, title, rewardAmount: amount });
            if (!handleRpcResult(res)) return;
            // The request just became an assigned chore — tell the member the
            // same way a freshly created chore would.
            notifyChore(chore.id, 'created');
            setSetTaskVisible(false);
            await refresh();
        } catch {
            Alert.alert('Something went wrong', 'Please try again.');
        } finally {
            setSettingTask(false);
        }
    }, [chore, taskTitle, taskAmount, currencyCode, requirePro, handleRpcResult, refresh]);

    // 'submitted' is included deliberately: submit_family_chore_proof allows
    // re-submission while the chore is still awaiting a decision, so gating the
    // UI on 'open' alone made a bad photo unfixable.
    const canUploadProof = role === 'member'
        && (chore?.status === 'open' || chore?.status === 'submitted')
        && chore?.kind === 'chore'
        && chore?.assigneeId === userId;
    const isReplacingProof = !!chore?.proofPath || chore?.status === 'submitted';
    const canCancel = chore?.createdBy === userId && chore?.status === 'open';
    const canDecide = role === 'parent' && (chore?.status === 'submitted' || (chore?.kind === 'request' && chore?.status === 'open'));
    const canSetTask = role === 'parent' && chore?.kind === 'request' && chore?.status === 'open';

    if (loading && !chore) {
        return (
            <SafeAreaView style={styles.safe}>
                <Stack.Screen options={{ headerShown: false }} />
                <View style={styles.loadingWrap}>
                    <ActivityIndicator size="small" color={COLORS.emerald} />
                </View>
            </SafeAreaView>
        );
    }

    if (!chore) {
        return (
            <SafeAreaView style={styles.safe}>
                <Stack.Screen options={{ headerShown: false }} />
                <View style={styles.header}>
                    <Pressable
                        onPress={() => safeGoBack('/family')}
                        style={styles.backBtn}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Go back')}
                    >
                        <ArrowLeft color={COLORS.text} size={22} />
                    </Pressable>
                    <Text style={styles.headerTitle}>Chore</Text>
                    <View style={styles.backBtn} />
                </View>
                <View style={styles.loadingWrap}>
                    <Text style={styles.notFoundText}>This chore isn't available anymore.</Text>
                </View>
            </SafeAreaView>
        );
    }

    const statusColor = STATUS_COLOR[chore.status];
    const amountLabel = chore.rewardAmount != null
        ? formatMoneyAnyCurrency(chore.rewardAmount, chore.rewardCurrency || currencyCode)
        : null;

    return (
        <SafeAreaView style={styles.safe}>
            <Stack.Screen options={{ headerShown: false }} />

            {/* Every pushed screen renders its own back button. */}
            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack('/family')}
                    style={styles.backBtn}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Go back')}
                >
                    <ArrowLeft color={COLORS.text} size={22} />
                </Pressable>
                <Text style={styles.headerTitle} numberOfLines={1}>{chore.title}</Text>
                <View style={styles.backBtn} />
            </View>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                <View style={styles.summaryCard}>
                    <Text style={styles.kindIcon}>{KIND_ICON[chore.kind]}</Text>
                    <Text style={styles.title}>{chore.title}</Text>
                    {chore.note ? <Text style={styles.note}>{chore.note}</Text> : null}
                    {amountLabel ? <Text style={styles.amount}>{amountLabel}</Text> : null}
                    <View style={[styles.statusPill, { borderColor: `${statusColor}55`, backgroundColor: `${statusColor}1A` }]}>
                        <Text style={[styles.statusPillText, { color: statusColor }]}>{STATUS_LABEL[chore.status]}</Text>
                    </View>
                </View>

                <View style={styles.timelineCard}>
                    <TimelineStep label="Created" when={chore.createdAt} done isLast={!chore.proofSubmittedAt && !chore.decidedAt} />
                    {chore.kind === 'chore' ? (
                        <TimelineStep
                            label="Submitted"
                            when={chore.proofSubmittedAt}
                            done={!!chore.proofSubmittedAt}
                            isLast={!chore.decidedAt}
                        />
                    ) : null}
                    {chore.decidedAt ? (
                        <TimelineStep
                            label={chore.status === 'declined' ? 'Declined' : chore.status === 'cancelled' ? 'Cancelled' : 'Approved'}
                            when={chore.decidedAt}
                            done
                            isLast
                        />
                    ) : null}
                </View>

                {chore.status === 'declined' && chore.declineReason ? (
                    <View style={styles.declineReasonCard}>
                        <Text style={styles.declineReasonLabel}>Reason</Text>
                        <Text style={styles.declineReasonText}>{chore.declineReason}</Text>
                    </View>
                ) : null}

                {chore.proofPath ? (
                    <View style={styles.proofCard}>
                        <Text style={styles.proofLabel}>Proof</Text>
                        {proofUrlLoading ? (
                            <View style={styles.proofImagePlaceholder}>
                                <ActivityIndicator size="small" color={COLORS.emerald} />
                            </View>
                        ) : proofUrl ? (
                            <Image source={{ uri: proofUrl }} style={styles.proofImage} resizeMode="cover" />
                        ) : (
                            <View style={styles.proofImagePlaceholder}>
                                <Text style={styles.proofLoadFailedText}>Couldn't load the photo.</Text>
                            </View>
                        )}
                    </View>
                ) : null}

                {canUploadProof ? (
                    <View style={styles.actionCard}>
                        <Text style={styles.actionCardTitle}>{isReplacingProof ? 'Replace photo' : 'Upload proof'}</Text>
                        {pickedProof ? (
                            <>
                                <Image source={{ uri: pickedProof.uri }} style={styles.proofImage} resizeMode="cover" />
                                <View style={styles.actionRow}>
                                    <Pressable style={styles.secondaryBtn} onPress={() => setPickedProof(null)} accessibilityRole="button">
                                        <Text style={styles.secondaryBtnText}>Choose another</Text>
                                    </Pressable>
                                    <Pressable
                                        style={[styles.primaryBtn, uploadingProof && styles.btnDisabled]}
                                        onPress={handleSubmitProof}
                                        disabled={uploadingProof}
                                        accessibilityRole="button"
                                        accessibilityLabel={translateUiString('Submit proof')}
                                        testID="chore-submit-proof"
                                    >
                                        {uploadingProof ? <ActivityIndicator size="small" color="#000000" /> : <Text style={styles.primaryBtnText}>Submit</Text>}
                                    </Pressable>
                                </View>
                            </>
                        ) : (
                            <Pressable
                                style={styles.pickPhotoBtn}
                                onPress={handlePickProof}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString(isReplacingProof ? 'Replace photo' : 'Take a photo')}
                                testID="chore-pick-proof"
                            >
                                <Camera size={18} color={COLORS.emerald} />
                                <Text style={styles.pickPhotoBtnText}>{isReplacingProof ? 'Replace photo' : 'Take a photo'}</Text>
                            </Pressable>
                        )}
                    </View>
                ) : null}

                {canDecide ? (
                    <View style={styles.actionRow}>
                        <Pressable
                            style={[styles.declineBtn, declining && styles.btnDisabled]}
                            onPress={() => setDeclineVisible(true)}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Decline')}
                            testID="chore-decline-btn"
                        >
                            <X size={16} color={COLORS.danger} />
                            <Text style={styles.declineBtnText}>Decline</Text>
                        </Pressable>
                        <Pressable
                            style={[styles.primaryBtn, approving && styles.btnDisabled]}
                            onPress={handleApprove}
                            disabled={approving}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Approve')}
                            testID="chore-approve-btn"
                        >
                            {approving ? <ActivityIndicator size="small" color="#000000" /> : (
                                <>
                                    <Check size={16} color="#000000" />
                                    <Text style={styles.primaryBtnText}>Approve</Text>
                                </>
                            )}
                        </Pressable>
                    </View>
                ) : null}

                {canSetTask ? (
                    <Pressable
                        style={styles.secondaryBtnFull}
                        onPress={openSetTask}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Set a chore')}
                        testID="chore-set-task-btn"
                    >
                        <Text style={styles.secondaryBtnText}>Set a chore for this instead</Text>
                    </Pressable>
                ) : null}

                {canCancel ? (
                    <Pressable
                        style={styles.cancelLink}
                        onPress={handleCancel}
                        disabled={cancelling}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Cancel')}
                        testID="chore-cancel-btn"
                    >
                        {cancelling ? <ActivityIndicator size="small" color={COLORS.textFaint} /> : <Text style={styles.cancelLinkText}>Cancel this</Text>}
                    </Pressable>
                ) : null}

                <View style={styles.footerSpacer} />
            </ScrollView>

            {/* In-tree overlays, not native Modals — see components/ScreenOverlay.tsx (freeze class). */}
            {/* Decline reason */}
            <ScreenOverlay visible={declineVisible} animationType="slide" onRequestClose={() => setDeclineVisible(false)}>
                <Pressable style={() => styles.backdrop} onPress={() => setDeclineVisible(false)} />
                <OverlayKeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.sheet}>
                    <View style={styles.handle} />
                    <View style={styles.sheetContent}>
                        <Text style={styles.sheetTitle}>Decline this</Text>
                        <TextInput
                            style={[styles.input, styles.inputMultiline]}
                            placeholder="Let them know why…"
                            placeholderTextColor={COLORS.textFaint}
                            value={declineReason}
                            onChangeText={setDeclineReason}
                            multiline
                            maxLength={200}
                            autoFocus
                        />
                        <Pressable
                            style={[styles.submitBtn, declining && styles.btnDisabled]}
                            onPress={handleDecline}
                            disabled={declining}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Send decline')}
                            testID="chore-decline-submit"
                        >
                            {declining ? <ActivityIndicator size="small" color="#000000" /> : <Text style={styles.submitBtnText}>Decline</Text>}
                        </Pressable>
                    </View>
                </OverlayKeyboardAvoidingView>
            </ScreenOverlay>

            {/* Set a chore */}
            <ScreenOverlay visible={setTaskVisible} animationType="slide" onRequestClose={() => setSetTaskVisible(false)}>
                <Pressable style={() => styles.backdrop} onPress={() => setSetTaskVisible(false)} />
                <OverlayKeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.sheet}>
                    <View style={styles.handle} />
                    <View style={styles.sheetContent}>
                        <Text style={styles.sheetTitle}>Set a chore</Text>
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Title</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="e.g. Tidy your room"
                                placeholderTextColor={COLORS.textFaint}
                                value={taskTitle}
                                onChangeText={setTaskTitle}
                                maxLength={60}
                            />
                        </View>
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Reward</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="0.00"
                                placeholderTextColor={COLORS.textFaint}
                                value={taskAmount}
                                onChangeText={setTaskAmount}
                                keyboardType="decimal-pad"
                            />
                        </View>
                        <Pressable
                            style={[styles.submitBtn, settingTask && styles.btnDisabled]}
                            onPress={handleSetTask}
                            disabled={settingTask}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Save chore')}
                            testID="chore-set-task-submit"
                        >
                            {settingTask ? <ActivityIndicator size="small" color="#000000" /> : <Text style={styles.submitBtnText}>Save</Text>}
                        </Pressable>
                    </View>
                </OverlayKeyboardAvoidingView>
            </ScreenOverlay>

            {cameraElement}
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
        gap: 12,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    backBtn: { padding: 4, width: 30 },
    headerTitle: { flex: 1, fontSize: 16, color: COLORS.text, fontFamily: 'Inter_700Bold', textAlign: 'center' },
    loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    notFoundText: { color: COLORS.textMuted, fontSize: 14, fontFamily: 'Inter_400Regular', textAlign: 'center' },
    content: { padding: 16, paddingBottom: 40 },

    summaryCard: {
        alignItems: 'center', gap: 8, padding: 20, borderRadius: 16,
        backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, marginBottom: 16,
    },
    kindIcon: { fontSize: 28 },
    title: { color: COLORS.text, fontSize: 18, fontFamily: 'Inter_700Bold', textAlign: 'center' },
    note: { color: COLORS.textMuted, fontSize: 13.5, textAlign: 'center', lineHeight: 19, fontFamily: 'Inter_400Regular' },
    amount: { color: COLORS.emerald, fontSize: 22, fontFamily: 'Inter_800ExtraBold', marginTop: 4 },
    statusPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, marginTop: 2 },
    statusPillText: { fontSize: 11, fontFamily: 'Inter_700Bold' },

    timelineCard: {
        padding: 16, borderRadius: 16, backgroundColor: COLORS.surface,
        borderWidth: 1, borderColor: COLORS.border, marginBottom: 16,
    },
    timelineStep: { flexDirection: 'row', gap: 12 },
    timelineMarkerCol: { alignItems: 'center', width: 16 },
    timelineDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.border },
    timelineDotDone: { backgroundColor: COLORS.emerald },
    timelineLine: { width: 2, flex: 1, minHeight: 24, backgroundColor: COLORS.border, marginTop: 2 },
    timelineLineDone: { backgroundColor: COLORS.emerald },
    timelineTextCol: { flex: 1, paddingBottom: 16 },
    timelineLabel: { color: COLORS.textFaint, fontSize: 13.5, fontFamily: 'Inter_600SemiBold' },
    timelineLabelDone: { color: COLORS.text },
    timelineWhen: { color: COLORS.textFaint, fontSize: 11.5, marginTop: 2, fontFamily: 'Inter_400Regular' },

    declineReasonCard: {
        padding: 14, borderRadius: 14, backgroundColor: 'rgba(239,68,68,0.08)',
        borderWidth: 1, borderColor: 'rgba(239,68,68,0.25)', marginBottom: 16,
    },
    declineReasonLabel: { color: COLORS.danger, fontSize: 11, fontFamily: 'Inter_700Bold', textTransform: 'uppercase', letterSpacing: 0.5 },
    declineReasonText: { color: COLORS.text, fontSize: 13.5, marginTop: 4, lineHeight: 19, fontFamily: 'Inter_400Regular' },

    proofCard: { marginBottom: 16 },
    proofLabel: { color: COLORS.textMuted, fontSize: 12.5, fontFamily: 'Inter_600SemiBold', marginBottom: 8 },
    proofImage: { width: '100%', height: 220, borderRadius: 14, backgroundColor: COLORS.surfaceAlt },
    proofImagePlaceholder: {
        width: '100%', height: 220, borderRadius: 14, backgroundColor: COLORS.surfaceAlt,
        alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.border,
    },
    proofLoadFailedText: { color: COLORS.textFaint, fontSize: 12.5, fontFamily: 'Inter_400Regular' },

    actionCard: {
        padding: 16, borderRadius: 16, backgroundColor: COLORS.surface,
        borderWidth: 1, borderColor: COLORS.border, marginBottom: 16, gap: 12,
    },
    actionCardTitle: { color: COLORS.text, fontSize: 14.5, fontFamily: 'Inter_700Bold' },
    pickPhotoBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
        borderWidth: 1, borderColor: COLORS.emerald, borderStyle: 'dashed', borderRadius: 14, paddingVertical: 24,
    },
    pickPhotoBtnText: { color: COLORS.emerald, fontSize: 14, fontFamily: 'Inter_600SemiBold' },

    actionRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
    primaryBtn: {
        flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        backgroundColor: COLORS.emerald, borderRadius: 14, paddingVertical: 13,
    },
    primaryBtnText: { color: '#000000', fontSize: 14.5, fontFamily: 'Inter_700Bold' },
    declineBtn: {
        flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        backgroundColor: 'rgba(239,68,68,0.10)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.35)',
        borderRadius: 14, paddingVertical: 13,
    },
    declineBtnText: { color: COLORS.danger, fontSize: 14.5, fontFamily: 'Inter_700Bold' },
    secondaryBtn: {
        flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 14, paddingVertical: 13,
        backgroundColor: COLORS.surfaceAlt, borderWidth: 1, borderColor: COLORS.border,
    },
    secondaryBtnFull: {
        alignItems: 'center', justifyContent: 'center', borderRadius: 14, paddingVertical: 13,
        backgroundColor: COLORS.surfaceAlt, borderWidth: 1, borderColor: COLORS.border, marginBottom: 16,
    },
    secondaryBtnText: { color: COLORS.text, fontSize: 13.5, fontFamily: 'Inter_600SemiBold' },
    btnDisabled: { opacity: 0.7 },

    cancelLink: { alignItems: 'center', paddingVertical: 12, marginBottom: 8 },
    cancelLinkText: { color: COLORS.textFaint, fontSize: 13, fontFamily: 'Inter_600SemiBold' },
    footerSpacer: { height: 20 },

    // Modals
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
    sheet: {
        position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '85%',
        backgroundColor: COLORS.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22,
        borderWidth: 1, borderColor: COLORS.border, borderBottomWidth: 0,
    },
    handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: COLORS.border, alignSelf: 'center', marginTop: 10 },
    sheetContent: { padding: 20, paddingBottom: 36 },
    sheetTitle: { color: COLORS.text, fontSize: 18, fontFamily: 'Inter_700Bold', marginBottom: 16 },
    inputGroup: { marginBottom: 16 },
    label: { color: COLORS.textMuted, fontSize: 12.5, fontFamily: 'Inter_600SemiBold', marginBottom: 6 },
    input: {
        backgroundColor: COLORS.surfaceAlt, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12,
        paddingHorizontal: 14, paddingVertical: 12, color: COLORS.text, fontSize: 15, fontFamily: 'Inter_400Regular',
    },
    inputMultiline: { minHeight: 90, textAlignVertical: 'top', marginBottom: 16 },
    submitBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
        backgroundColor: COLORS.emerald, borderRadius: 14, paddingVertical: 14,
    },
    submitBtnText: { color: '#000000', fontSize: 15, fontFamily: 'Inter_700Bold' },
});
