import { randomUUID } from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, AppState, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVaultUnlocked } from '../components/BiometricVault';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { performSiriAction, SiriSaveUnconfirmedError, type SavedVoiceExpense } from '../lib/siriActions';
import { previewSpokenExpense, SiriInputError, type SpokenExpense } from '../lib/siriExpense';
import {
    beginExpenseJourney,
    classifySiriFailure,
    handoffExpenseJourney,
    type AttemptHandle,
    type JourneyHandle,
    type SaveTry,
} from '../lib/expenseJourney';
import { safeEmit } from '../lib/analyticsPolicy';
import { noteQuickExpenseRouteEntryPoint } from '../lib/quickExpenseEvents';
import { cancelPendingExpenseAskForReview, undoExpenseLoggedForReview } from '../lib/reviewMoments';
import { deleteTransaction } from '../lib/transactionEdit';
import { consumeVoiceExpenseLaunch } from '../lib/voiceExpenseLaunch';
import { ExpenseDictation } from '../modules/expense-dictation';
import { assertExpenseAudioAvailable } from '../lib/voice/expenseAudioGuard';
import { useIsFocused } from '@react-navigation/native';

type Phase = 'ready' | 'preparing' | 'listening' | 'saving' | 'saved' | 'error' | 'uncertain';
type Operation = {
    id: string; userId: string; generation: number; saving: boolean; heard?: boolean;
    /** Analytics: this recording's attempt and save try in the screen's expense journey. */
    attempt?: AttemptHandle | null; saveTry?: SaveTry | null;
    /** Analytics: how far performSiriAction got, and whether the screen let go of a sent save. */
    stage?: 'parsing' | 'parsed' | 'save_sent'; released?: boolean;
};

/**
 * Analytics: the recording's save try, opened only once its save has an outcome
 * (confirmed, unconfirmed or failed). A transcript the save path rejects opens
 * none, so "Try speaking again" or a typed fallback is never counted as a
 * second, concurrent save of the journey.
 */
function saveTryOf(op: Operation): SaveTry | null {
    if (!op.saveTry) op.saveTry = op.attempt?.beginSave() ?? null;
    return op.saveTry;
}

/**
 * Analytics: the screen let go of a recording (Cancel, background, Close,
 * unmount). Once the save was sent its result can no longer be confirmed;
 * before that, nothing was written and the recording was cancelled.
 */
function releaseOp(op: Operation, point: 'recording' | 'background'): void {
    try {
        if (op.stage === 'save_sent') {
            op.released = true;
            saveTryOf(op)?.result({ outcome: 'unconfirmed' });
        } else {
            op.attempt?.captureResult({ outcome: 'cancelled', cancelPoint: point });
        }
    } catch {
        // analytics never reaches the recording
    }
}

const SAVE_DEADLINE_MS = 55_000;
const UNDO_FAILED = 'Could not undo that. Open Activity to remove it.';
// Once the words already read as one complete purchase, a short pause ends the
// recording; otherwise the native three-second silence timer still applies.
const COMPLETE_PAUSE_MS = 1200;
const EXAMPLES: Record<string, string> = { GBP: '£15 at Tesco', EUR: '€15 at Lidl', USD: '$15 at Target', NGN: '5,000 naira at Shoprite' };
/** The screen's own test for a microphone / speech permission message (it offers Settings then). */
const PERMISSION_BLOCKED = /Allow (?:Microphone|Speech Recognition)/i;

const haptic = (kind: 'start' | 'success' | 'warning') => {
    const run = kind === 'start'
        ? () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        : () => Haptics.notificationAsync(kind === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning);
    try { void run().catch(() => {}); } catch { /* haptics are optional */ }
};
// accessibilityLiveRegion is Android-only; iOS needs an explicit announcement.
const announce = (text: string) => { try { AccessibilityInfo.announceForAccessibility(text); } catch { /* optional */ } };

export default function VoiceExpenseRoute() {
    const { requestId } = useLocalSearchParams<{ requestId?: string }>();
    const id = typeof requestId === 'string' ? requestId : undefined;
    return <VoiceExpense key={id ?? 'manual'} requestId={id} />;
}

function VoiceExpense({ requestId }: { requestId?: string }) {
    const router = useRouter();
    const focused = useIsFocused();
    const { user, isLoading, hasCompletedOnboarding } = useAuth();
    const { currencyCode } = useCurrency();
    const unlocked = useVaultUnlocked();
    const insets = useSafeAreaInsets();
    const [phase, setPhase] = useState<Phase>('ready');
    const [transcript, setTranscript] = useState('');
    const [preview, setPreview] = useState<SpokenExpense | null>(null);
    const [saved, setSaved] = useState<SavedVoiceExpense | null>(null);
    const [undoing, setUndoing] = useState(false);
    const [undoFailed, setUndoFailed] = useState(false);
    const [message, setMessage] = useState('');
    const operation = useRef<Operation | null>(null);
    const autoAttempted = useRef(false);
    const contentOwner = useRef(user?.id);
    const pauseTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    // Every token refresh re-runs AuthContext.applySession, which blanks
    // hasCompletedOnboarding to null while it re-reads the profile. For the
    // same, already-onboarded user that is not a reason to drop a recording.
    const onboardedUser = useRef<string | null>(null);
    if (hasCompletedOnboarding === true && user?.id) onboardedUser.current = user.id;
    else if (hasCompletedOnboarding === false || !user) onboardedUser.current = null;
    const onboarded = hasCompletedOnboarding === true || (hasCompletedOnboarding === null && !!user && onboardedUser.current === user.id);
    const ready = focused && !isLoading && !!user && !user.is_anonymous && onboarded && unlocked;
    const live = useRef({ mounted: true, ready, userId: user?.id, generation: 0 });
    if (live.current.ready !== ready || live.current.userId !== user?.id) live.current.generation++;
    live.current.ready = ready;
    live.current.userId = user?.id;
    const current = useCallback((op: Operation) => live.current.mounted && live.current.ready
        && live.current.userId === op.userId && live.current.generation === op.generation, []);
    const currencyRef = useRef(currencyCode);
    currencyRef.current = currencyCode;
    // Analytics: this screen's expense journey (lib/expenseJourney.ts), begun the
    // first time the screen is ready. A Quick Expense "Speak it" hand-off
    // continues that journey instead.
    const journeyRef = useRef<JourneyHandle | null>(null);
    const entryPoint = requestId ? 'siri_dictation' : 'voice_direct';
    const journeyFor = useCallback((userId: string | null) => {
        const existing = journeyRef.current;
        if (existing && !existing.isEnded()) return existing;
        const journey = beginExpenseJourney({ surface: 'voice', startKind: 'user_open', userId, entryPoint });
        journeyRef.current = journey;
        return journey;
    }, [entryPoint]);

    const cancelAt = useCallback((point: 'recording' | 'background') => {
        live.current.generation++;
        clearTimeout(pauseTimer.current);
        const op = operation.current;
        if (op) void ExpenseDictation?.cancel(op.id).catch(() => {});
        if (live.current.mounted) {
            setPhase(op?.saving ? 'uncertain' : 'ready');
            setPreview(null);
            setMessage(op?.saving
                ? 'The save may have completed. Check Activity before recording this purchase again.'
                : 'Recording cancelled. Nothing was saved.');
        }
        // Analytics: a recording stopped, or a save the screen can no longer confirm.
        if (op) releaseOp(op, point);
    }, []);
    const cancel = useCallback(() => cancelAt('recording'), [cancelAt]);

    useEffect(() => {
        live.current.mounted = true;
        const listener = ExpenseDictation?.addListener('transcript', event => {
            const op = operation.current;
            if (!op || event.id !== op.id || !current(op) || op.saving) return;
            // Native sends an empty transcript the moment the microphone is live.
            if (!op.heard) { op.heard = true; haptic('start'); announce('Listening'); }
            setTranscript(event.text);
            setPhase('listening');
            const understood = event.text ? previewSpokenExpense(event.text, currencyRef.current) : null;
            setPreview(understood);
            clearTimeout(pauseTimer.current);
            if (understood) {
                pauseTimer.current = setTimeout(() => {
                    const still = operation.current;
                    if (still === op && current(op) && !op.saving) void ExpenseDictation?.finish(op.id).catch(() => {});
                }, COMPLETE_PAUSE_MS);
            }
        });
        const appState = AppState.addEventListener('change', state => {
            if (state === 'background' && operation.current) cancelAt('background');
        });
        const state = live.current;
        return () => {
            state.mounted = false;
            state.generation++;
            clearTimeout(pauseTimer.current);
            const op = operation.current;
            // Analytics first: the native cancel's rejection must not read as a capture error.
            if (op) releaseOp(op, 'recording');
            if (op) void ExpenseDictation?.cancel(op.id).catch(() => {});
            listener?.remove(); appState.remove();
            // Analytics: leaving the screen ends its journey (a no-op once saved or handed off).
            journeyRef.current?.end({ exitVia: 'unmount' });
            journeyRef.current = null;
        };
    }, [cancelAt, current]);

    // Analytics: the journey starts when the screen can first be used.
    const readyUserId = ready ? user?.id ?? null : null;
    useEffect(() => {
        if (!readyUserId || journeyRef.current) return;
        const journey = journeyFor(readyUserId);
        if (!ExpenseDictation) journey.stage('unavailable');
    }, [readyUserId, journeyFor]);

    useEffect(() => {
        if (operation.current && (!ready || operation.current.userId !== user?.id)) cancel();
        if (contentOwner.current !== user?.id) {
            contentOwner.current = user?.id;
            setTranscript('');
            setPreview(null);
            setSaved(null);
            setMessage('');
            setPhase('ready');
        }
    }, [ready, user?.id, cancel]);

    const start = useCallback(async () => {
        if (!live.current.ready || !live.current.userId || operation.current || !ExpenseDictation) return;
        const op: Operation = { id: randomUUID(), userId: live.current.userId, generation: live.current.generation, saving: false };
        operation.current = op;
        // Analytics: one attempt per recording (never the recording's op id).
        const journey = journeyFor(op.userId);
        op.attempt = journey.beginAttempt('voice_dictation');
        let heardAt = 0;
        let deadlineHit = false;
        setTranscript(''); setPreview(null); setSaved(null); setUndoFailed(false); setMessage(''); setPhase('preparing');
        try {
            assertExpenseAudioAvailable();
            const text = await ExpenseDictation.start(op.id);
            clearTimeout(pauseTimer.current);
            if (!current(op)) return;
            setTranscript(text); setPhase('saving'); op.saving = true;
            heardAt = Date.now();
            let timeout: ReturnType<typeof setTimeout> | undefined;
            const deadline = new Promise<never>((_, reject) => {
                timeout = setTimeout(() => {
                    deadlineHit = true;
                    reject(new SiriSaveUnconfirmedError('The save could not be confirmed. Check Activity before recording this purchase again.'));
                }, SAVE_DEADLINE_MS);
            });
            let result;
            try {
                result = await Promise.race([
                    performSiriAction({ id: op.id, action: 'expense', text, expiresAt: Date.now() + SAVE_DEADLINE_MS }, op.userId, () => current(op), 'dictation', {
                        journeyId: journey.id || undefined,
                        // Analytics: once the write is sent, the journey is saving and has a save try.
                        onStage: (stage) => {
                            op.stage = stage;
                            if (stage === 'save_sent') { journey.stage('saving_server'); saveTryOf(op); }
                        },
                    }),
                    deadline,
                ]);
            } finally { clearTimeout(timeout); }
            // Analytics: the outcome is real even when the screen has moved on.
            op.attempt.captureResult({ outcome: 'rows', resultCount: 1, extractMs: Date.now() - heardAt });
            saveTryOf(op)?.result({ outcome: 'server_confirmed', items: { saved: 1 }, logDelayNewest: 'same_day' });
            journey.end();
            if (current(op)) {
                setMessage(result.reply);
                setSaved(result.saved ?? null);
                setPhase('saved');
                haptic('success');
                announce(result.reply);
            }
        } catch (error) {
            if (current(op)) {
                const text = error instanceof SiriInputError || error instanceof Error
                    ? error.message : 'Could not hear that expense. Please try again or type it.';
                setPhase(error instanceof SiriSaveUnconfirmedError ? 'uncertain' : 'error');
                setMessage(text);
                haptic('warning');
                announce(text);
                // Stop a late profile/RPC completion from reusing this screen
                // after an unconfirmed timeout. The RPC may already have saved.
                if (error instanceof SiriSaveUnconfirmedError) live.current.generation++;
            }
            // Analytics: the outcome is real even when the screen has moved on.
            // A sent save the screen already let go of (Cancel, background, Close)
            // was called unconfirmed then: the rejection that follows ("Please
            // unlock…" at the next liveness check) only closes the journey.
            const failure = classifySiriFailure(error, op.stage, {
                inputError: error instanceof SiriInputError,
                unconfirmed: error instanceof SiriSaveUnconfirmedError,
            });
            if (op.released) {
                journey.end();
            } else if (failure.kind === 'save' && failure.outcome === 'unconfirmed') {
                saveTryOf(op)?.result({ outcome: 'unconfirmed', ...(deadlineHit ? { errorCode: 'timeout' as const } : {}) });
                journey.end();
            } else if (error instanceof SiriSaveUnconfirmedError) {
                // The deadline ran out before the write was sent: nothing was saved.
                op.attempt?.captureResult({ outcome: 'error', errorCode: failure.errorCode });
                journey.end();
            } else if (failure.kind === 'save') {
                // The write was sent and refused (or threw): nothing was saved.
                saveTryOf(op)?.result({ outcome: 'failed', errorCode: failure.errorCode });
                if (!live.current.mounted) journey.end({ exitVia: 'unmount' });
            } else {
                const said = error instanceof Error ? error.message : '';
                op.attempt?.captureResult({
                    outcome: 'error',
                    errorCode: PERMISSION_BLOCKED.test(said) ? 'mic_permission' : failure.errorCode,
                });
            }
        } finally {
            if (operation.current === op) operation.current = null;
        }
    }, [current, journeyFor]);

    const undo = useCallback(async () => {
        const expense = saved;
        const userId = live.current.userId;
        if (!expense || !userId || undoing) return;
        setUndoing(true);
        cancelPendingExpenseAskForReview(userId);
        const journeyId = journeyRef.current?.id || undefined;
        const { error } = await deleteTransaction({ userId, id: expense.id, analytics: { surface: 'voice_undo', journeyId } })
            .catch((e: unknown) => ({ error: e }));
        if (!error) undoExpenseLoggedForReview(userId);
        if (!live.current.mounted) return;
        setUndoing(false);
        if (error) {
            setUndoFailed(true);
            announce(UNDO_FAILED);
            return;
        }
        const undone = `Removed ${formatMoney(expense.amount, expense.currency as CurrencyCode)} ${expense.via === 'place' ? 'at' : 'for'} ${expense.merchant}.`;
        setSaved(null); setTranscript(''); setPreview(null); setPhase('ready'); setMessage(undone);
        announce(undone);
    }, [saved, undoing]);

    useEffect(() => {
        if (!ready || autoAttempted.current) return;
        autoAttempted.current = true;
        if (typeof requestId === 'string' && consumeVoiceExpenseLaunch(requestId, user!.id)) void start();
    }, [ready, requestId, start, user]);

    const busy = phase === 'preparing' || phase === 'listening' || phase === 'saving';
    const permissionBlocked = phase === 'error' && PERMISSION_BLOCKED.test(message);
    const title = phase === 'listening' ? 'Listening…' : phase === 'saving' ? 'Saving…'
        : phase === 'saved' ? 'Saved' : phase === 'uncertain' ? 'Check your Activity' : 'Speak an expense';
    const primary = phase === 'saved' ? 'Done' : phase === 'uncertain' ? 'Open Stash'
        : phase === 'listening' ? 'Finish speaking' : permissionBlocked ? 'Open iPhone Settings' : phase === 'error' ? 'Try speaking again' : 'Speak and save';
    const example = `“${EXAMPLES[currencyCode] ?? '15 at the shop'}”`;
    const goHome = () => {
        // Analytics: a recording still running is cancelled before the journey closes.
        if (operation.current) releaseOp(operation.current, 'recording');
        journeyRef.current?.end({ exitVia: 'close_button' });
        router.replace('/(tabs)');
    };
    // "Type an expense": Quick Expense continues this journey (a typed fallback).
    // The route is the unchanged '/quick-expense': analytics never adds a param.
    const typeInstead = () => {
        if (journeyRef.current) handoffExpenseJourney(journeyRef.current, 'quick_expense');
        safeEmit(() => noteQuickExpenseRouteEntryPoint('voice_fallback'));
        router.replace('/quick-expense');
    };
    const receipt = saved ?? (phase === 'listening' ? preview : null);

    return <ScrollView style={styles.page} contentContainerStyle={[styles.content, { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 28 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close voice expense" onPress={goHome} style={styles.close}><Text style={styles.secondaryText}>Close</Text></Pressable>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        {!ready ? <>
            {isLoading || (user && !user.is_anonymous && hasCompletedOnboarding === null) ? <ActivityIndicator color="#10B981" /> : <>
                <Text style={styles.body}>{!user || user.is_anonymous ? 'Sign in to log your spending.' : !hasCompletedOnboarding ? 'Finish setting up Stash to log your spending.' : 'Unlock Stash to speak an expense.'}</Text>
                {(!user || user.is_anonymous || !hasCompletedOnboarding) && <Pressable style={styles.primary} accessibilityRole="button" onPress={() => router.replace(user && !user.is_anonymous ? '/(auth)/onboarding' : '/(auth)/login')}><Text style={styles.primaryText}>{!user || user.is_anonymous ? 'Sign in to Stash' : 'Finish setup'}</Text></Pressable>}
            </>}
        </> : !ExpenseDictation ? <>
            <Text style={styles.body}>Voice logging needs the latest iPhone build of Stash. You can still type an expense.</Text>
            <Pressable accessibilityRole="button" style={styles.primary} onPress={typeInstead}><Text style={styles.primaryText}>Type an expense</Text></Pressable>
        </> : <>
            {phase === 'ready' && !message && <Text style={styles.body}>Say what you spent, like {example}. It’s saved for today and taken from your manual wallet.</Text>}
            {phase !== 'saved' && <View style={styles.transcript}><Text style={styles.transcriptText}>{transcript || (phase === 'preparing' ? 'Getting the microphone ready…' : phase === 'listening' ? 'Say the amount and the shop…' : 'Your words will appear here.')}</Text></View>}
            {receipt && <View style={styles.receipt} accessible accessibilityLabel={`${formatMoney(receipt.amount, receipt.currency as CurrencyCode)} ${receipt.via === 'place' ? 'at' : 'for'} ${receipt.merchant}, ${receipt.category}`}>
                <Text style={styles.receiptAmount}>{formatMoney(receipt.amount, receipt.currency as CurrencyCode)}</Text>
                <Text style={styles.receiptDetail}>{receipt.via === 'place' ? 'at ' : ''}{receipt.merchant} · {receipt.category}</Text>
            </View>}
            {phase === 'listening' && <Text style={styles.notice}>{preview ? 'Got it. Pause to save, or keep talking to change it.' : 'Pause when you’re done.'}</Text>}
            {!!message && (phase !== 'saved' || !saved) && <Text accessibilityRole={phase === 'error' || phase === 'uncertain' ? 'alert' : undefined} style={styles.body}>{message}</Text>}
            {(phase === 'preparing' || phase === 'saving') && <ActivityIndicator color="#10B981" />}
            {phase !== 'preparing' && phase !== 'saving' && <Pressable accessibilityRole="button" style={styles.primary} onPress={() => {
                if (phase === 'saved') goHome();
                else if (phase === 'uncertain') goHome();
                else if (permissionBlocked) void Linking.openSettings().then(() => { if (live.current.mounted) setPhase('ready'); }).catch(() => setMessage('Open Settings, then Stash, to enable microphone and speech recognition.'));
                else if (phase === 'listening' && operation.current) void ExpenseDictation?.finish(operation.current.id).catch(cancel);
                else void start();
            }}><Text style={styles.primaryText}>{primary}</Text></Pressable>}
            {phase === 'saved' && undoFailed && <Text accessibilityRole="alert" style={styles.body}>{UNDO_FAILED}</Text>}
            {phase === 'saved' && !!saved && <Pressable accessibilityRole="button" accessibilityState={{ disabled: undoing }} disabled={undoing} style={styles.secondary} onPress={() => void undo()}><Text style={styles.secondaryText}>{undoing ? 'Undoing…' : 'Undo'}</Text></Pressable>}
            {(phase === 'preparing' || phase === 'listening') && <Pressable accessibilityRole="button" style={styles.secondary} onPress={cancel}><Text style={styles.secondaryText}>Cancel recording</Text></Pressable>}
            {!busy && phase !== 'saved' && phase !== 'uncertain' && <Pressable accessibilityRole="button" style={styles.secondary} onPress={typeInstead}><Text style={styles.secondaryText}>Type an expense instead</Text></Pressable>}
        </>}
    </ScrollView>;
}

const styles = StyleSheet.create({
    page: { flex: 1, backgroundColor: '#111827' },
    content: { paddingHorizontal: 24, gap: 20, flexGrow: 1 },
    close: { alignSelf: 'flex-end', padding: 12, minHeight: 44 },
    title: { color: '#FFFFFF', fontSize: 28, fontWeight: '700' },
    body: { color: '#E2E8F0', fontSize: 17, lineHeight: 25 },
    notice: { color: '#CBD5E1', fontSize: 14, lineHeight: 21 },
    transcript: { padding: 20, borderRadius: 16, backgroundColor: '#1F2937', minHeight: 100 },
    transcriptText: { color: '#FFFFFF', fontSize: 21, lineHeight: 30 },
    receipt: { padding: 20, borderRadius: 16, backgroundColor: '#064E3B', gap: 4 },
    receiptAmount: { color: '#FFFFFF', fontSize: 34, fontWeight: '700' },
    receiptDetail: { color: '#D1FAE5', fontSize: 17, lineHeight: 24 },
    primary: { backgroundColor: '#10B981', borderRadius: 14, padding: 16, alignItems: 'center', minHeight: 50 },
    primaryText: { color: '#052E25', fontSize: 17, fontWeight: '700' },
    secondary: { padding: 14, alignItems: 'center', minHeight: 48 },
    secondaryText: { color: '#CBD5E1', fontSize: 16 },
});
