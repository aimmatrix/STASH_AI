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
import { cancelPendingExpenseAskForReview, undoExpenseLoggedForReview } from '../lib/reviewMoments';
import { deleteTransaction } from '../lib/transactionEdit';
import { consumeVoiceExpenseLaunch } from '../lib/voiceExpenseLaunch';
import { ExpenseDictation } from '../modules/expense-dictation';
import { assertExpenseAudioAvailable } from '../lib/voice/expenseAudioGuard';
import { useIsFocused } from '@react-navigation/native';

type Phase = 'ready' | 'preparing' | 'listening' | 'saving' | 'saved' | 'error' | 'uncertain';
type Operation = { id: string; userId: string; generation: number; saving: boolean; heard?: boolean };

const SAVE_DEADLINE_MS = 55_000;
const UNDO_FAILED = 'Could not undo that. Open Activity to remove it.';
// Once the words already read as one complete purchase, a short pause ends the
// recording; otherwise the native three-second silence timer still applies.
const COMPLETE_PAUSE_MS = 1200;
const EXAMPLES: Record<string, string> = { GBP: '£15 at Tesco', EUR: '€15 at Lidl', USD: '$15 at Target', NGN: '5,000 naira at Shoprite' };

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

    const cancel = useCallback(() => {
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
    }, []);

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
            if (state === 'background' && operation.current) cancel();
        });
        const state = live.current;
        return () => {
            state.mounted = false;
            state.generation++;
            clearTimeout(pauseTimer.current);
            const op = operation.current;
            if (op) void ExpenseDictation?.cancel(op.id).catch(() => {});
            listener?.remove(); appState.remove();
        };
    }, [cancel, current]);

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
        setTranscript(''); setPreview(null); setSaved(null); setUndoFailed(false); setMessage(''); setPhase('preparing');
        try {
            assertExpenseAudioAvailable();
            const text = await ExpenseDictation.start(op.id);
            clearTimeout(pauseTimer.current);
            if (!current(op)) return;
            setTranscript(text); setPhase('saving'); op.saving = true;
            let timeout: ReturnType<typeof setTimeout> | undefined;
            const deadline = new Promise<never>((_, reject) => {
                timeout = setTimeout(() => reject(new SiriSaveUnconfirmedError('The save could not be confirmed. Check Activity before recording this purchase again.')), SAVE_DEADLINE_MS);
            });
            let result;
            try {
                result = await Promise.race([
                    performSiriAction({ id: op.id, action: 'expense', text, expiresAt: Date.now() + SAVE_DEADLINE_MS }, op.userId, () => current(op), 'dictation'),
                    deadline,
                ]);
            } finally { clearTimeout(timeout); }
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
        } finally {
            if (operation.current === op) operation.current = null;
        }
    }, [current]);

    const undo = useCallback(async () => {
        const expense = saved;
        const userId = live.current.userId;
        if (!expense || !userId || undoing) return;
        setUndoing(true);
        cancelPendingExpenseAskForReview(userId);
        const { error } = await deleteTransaction({ userId, id: expense.id }).catch((e: unknown) => ({ error: e }));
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
    const permissionBlocked = phase === 'error' && /Allow (?:Microphone|Speech Recognition)/i.test(message);
    const title = phase === 'listening' ? 'Listening…' : phase === 'saving' ? 'Saving…'
        : phase === 'saved' ? 'Saved' : phase === 'uncertain' ? 'Check your Activity' : 'Speak an expense';
    const primary = phase === 'saved' ? 'Done' : phase === 'uncertain' ? 'Open Stash'
        : phase === 'listening' ? 'Finish speaking' : permissionBlocked ? 'Open iPhone Settings' : phase === 'error' ? 'Try speaking again' : 'Speak and save';
    const example = `“${EXAMPLES[currencyCode] ?? '15 at the shop'}”`;
    const goHome = () => router.replace('/(tabs)');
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
            <Pressable accessibilityRole="button" style={styles.primary} onPress={() => router.replace('/quick-expense')}><Text style={styles.primaryText}>Type an expense</Text></Pressable>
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
            {!busy && phase !== 'saved' && phase !== 'uncertain' && <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => router.replace('/quick-expense')}><Text style={styles.secondaryText}>Type an expense instead</Text></Pressable>}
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
