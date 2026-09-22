import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVaultUnlocked } from '../components/BiometricVault';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { useAuth } from '../context/AuthContext';
import { performSiriAction, SiriSaveUnconfirmedError } from '../lib/siriActions';
import { SiriInputError } from '../lib/siriExpense';
import { consumeVoiceExpenseLaunch } from '../lib/voiceExpenseLaunch';
import { ExpenseDictation } from '../modules/expense-dictation';
import { assertExpenseAudioAvailable } from '../lib/voice/expenseAudioGuard';
import { useIsFocused } from '@react-navigation/native';

type Phase = 'ready' | 'preparing' | 'listening' | 'saving' | 'saved' | 'error' | 'uncertain';
type Operation = { id: string; userId: string; generation: number; saving: boolean };

export default function VoiceExpenseRoute() {
    const { requestId } = useLocalSearchParams<{ requestId?: string }>();
    const id = typeof requestId === 'string' ? requestId : undefined;
    return <VoiceExpense key={id ?? 'manual'} requestId={id} />;
}

function VoiceExpense({ requestId }: { requestId?: string }) {
    const router = useRouter();
    const focused = useIsFocused();
    const { user, isLoading, hasCompletedOnboarding } = useAuth();
    const unlocked = useVaultUnlocked();
    const insets = useSafeAreaInsets();
    const [phase, setPhase] = useState<Phase>('ready');
    const [transcript, setTranscript] = useState('');
    const [message, setMessage] = useState('');
    const operation = useRef<Operation | null>(null);
    const autoAttempted = useRef(false);
    const contentOwner = useRef(user?.id);
    const ready = focused && !isLoading && !!user && !user.is_anonymous && hasCompletedOnboarding === true && unlocked;
    const live = useRef({ mounted: true, ready, userId: user?.id, generation: 0 });
    if (live.current.ready !== ready || live.current.userId !== user?.id) live.current.generation++;
    live.current.ready = ready;
    live.current.userId = user?.id;
    const current = useCallback((op: Operation) => live.current.mounted && live.current.ready
        && live.current.userId === op.userId && live.current.generation === op.generation, []);

    const cancel = useCallback(() => {
        live.current.generation++;
        const op = operation.current;
        if (op) void ExpenseDictation?.cancel(op.id).catch(() => {});
        if (live.current.mounted) {
            setPhase(op?.saving ? 'uncertain' : 'ready');
            setMessage(op?.saving
                ? 'The save may have completed. Check Activity before recording this purchase again.'
                : 'Recording cancelled. Nothing was saved.');
        }
    }, []);

    useEffect(() => {
        live.current.mounted = true;
        const listener = ExpenseDictation?.addListener('transcript', event => {
            const op = operation.current;
            if (op && event.id === op.id && current(op) && !op.saving) {
                setTranscript(event.text);
                setPhase('listening');
            }
        });
        const appState = AppState.addEventListener('change', state => {
            if (state === 'background' && operation.current) cancel();
        });
        const state = live.current;
        return () => {
            state.mounted = false;
            state.generation++;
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
            setMessage('');
            setPhase('ready');
        }
    }, [ready, user?.id, cancel]);

    const start = useCallback(async () => {
        if (!live.current.ready || !live.current.userId || operation.current || !ExpenseDictation) return;
        const op: Operation = { id: randomUUID(), userId: live.current.userId, generation: live.current.generation, saving: false };
        operation.current = op;
        setTranscript(''); setMessage(''); setPhase('preparing');
        try {
            assertExpenseAudioAvailable();
            const text = await ExpenseDictation.start(op.id);
            if (!current(op)) return;
            setTranscript(text); setPhase('saving'); op.saving = true;
            let timeout: ReturnType<typeof setTimeout> | undefined;
            const deadline = new Promise<never>((_, reject) => {
                timeout = setTimeout(() => reject(new SiriSaveUnconfirmedError('The save could not be confirmed. Check Activity before recording this purchase again.')), 55_000);
            });
            let result;
            try {
                result = await Promise.race([
                    performSiriAction({ id: op.id, action: 'expense', text, expiresAt: Date.now() + 55_000 }, op.userId, () => current(op)),
                    deadline,
                ]);
            } finally { clearTimeout(timeout); }
            if (current(op)) { setMessage(result.reply); setPhase('saved'); }
        } catch (error) {
            if (current(op)) {
                setPhase(error instanceof SiriSaveUnconfirmedError ? 'uncertain' : 'error');
                setMessage(error instanceof SiriInputError || error instanceof Error
                    ? error.message : 'Could not hear that expense. Please try again or type it.');
                // Stop a late profile/RPC completion from reusing this screen
                // after an unconfirmed timeout. The RPC may already have saved.
                if (error instanceof SiriSaveUnconfirmedError) live.current.generation++;
            }
        } finally {
            if (operation.current === op) operation.current = null;
        }
    }, [current]);

    useEffect(() => {
        if (!ready || autoAttempted.current) return;
        autoAttempted.current = true;
        if (typeof requestId === 'string' && consumeVoiceExpenseLaunch(requestId, user!.id)) void start();
    }, [ready, requestId, start, user]);

    const busy = phase === 'preparing' || phase === 'listening' || phase === 'saving';
    const permissionBlocked = phase === 'error' && /Allow (?:Microphone|Speech Recognition)/i.test(message);
    const title = phase === 'listening' ? 'Listening…' : phase === 'saving' ? 'Saving expense…'
        : phase === 'saved' ? 'Expense saved' : phase === 'uncertain' ? 'Check your Activity' : 'Speak an expense';
    const primary = phase === 'saved' ? 'Done' : phase === 'uncertain' ? 'Open Stash'
        : phase === 'listening' ? 'Finish speaking' : permissionBlocked ? 'Open iPhone Settings' : phase === 'error' ? 'Try speaking again' : 'Speak and save';
    const goHome = () => router.replace('/(tabs)');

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
            <Text style={styles.body}>Say one purchase in your own words, such as “I just spent £15 at Tesco.”</Text>
            <Text style={styles.notice}>Saves one expense for today and deducts it from your manual wallet when you finish. A connection is needed to save.</Text>
            <View style={styles.transcript}><Text style={styles.transcriptText}>{transcript || (phase === 'preparing' ? 'Preparing microphone…' : phase === 'listening' ? 'Say the amount and shop…' : 'Your words will appear here.')}</Text></View>
            {phase === 'listening' && <Text style={styles.body}>Stop speaking for three seconds to finish, or tap below.</Text>}
            {!!message && <Text accessibilityRole={phase === 'error' || phase === 'uncertain' ? 'alert' : undefined} accessibilityLiveRegion="polite" style={styles.body}>{message}</Text>}
            {(phase === 'preparing' || phase === 'saving') && <ActivityIndicator color="#10B981" />}
            {phase !== 'preparing' && phase !== 'saving' && <Pressable accessibilityRole="button" style={styles.primary} onPress={() => {
                if (phase === 'saved') goHome();
                else if (phase === 'uncertain') goHome();
                else if (permissionBlocked) void Linking.openSettings().then(() => { if (live.current.mounted) setPhase('ready'); }).catch(() => setMessage('Open Settings, then Stash, to enable microphone and speech recognition.'));
                else if (phase === 'listening' && operation.current) void ExpenseDictation?.finish(operation.current.id).catch(cancel);
                else void start();
            }}><Text style={styles.primaryText}>{primary}</Text></Pressable>}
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
    primary: { backgroundColor: '#10B981', borderRadius: 14, padding: 16, alignItems: 'center', minHeight: 50 },
    primaryText: { color: '#052E25', fontSize: 17, fontWeight: '700' },
    secondary: { padding: 14, alignItems: 'center', minHeight: 48 },
    secondaryText: { color: '#CBD5E1', fontSize: 16 },
});
