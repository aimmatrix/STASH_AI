import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, StyleSheet, View } from 'react-native';
import { Text } from '../components/Text';
import { Pressable } from '../components/Pressable';
import { useVaultUnlocked } from '../components/BiometricVault';
import { useAuth } from '../context/AuthContext';
import { useDashboardData } from '../hooks/useDashboardData';
import { loadActiveRunwayState } from '../lib/runwayStore';
import { supabase } from '../lib/supabase';
import { performSiriAction, type SiriActionResult } from '../lib/siriActions';
import { SiriInputError } from '../lib/siriExpense';
import { completeSiriRequest, consumeSiriAcknowledgement, readSiriRequest, type SiriRequest } from '../lib/siriMailbox';
import { spokenMoney } from '../lib/siriSubscriptions';
import { dailySafeToSpendReply, weeklySafeToSpendReply } from '../lib/siriSafeToSpend';
import { authorizeVoiceExpenseLaunch } from '../lib/voiceExpenseLaunch';

// Warm links may replace just the ID without remounting the route.
export default function SiriActionRoute() {
    const { id } = useLocalSearchParams<{ id?: string }>();
    return <SiriAction key={typeof id === 'string' ? id : ''} id={typeof id === 'string' ? id : ''} />;
}

// A repeated URL in the same process joins the original operation. The database
// also deduplicates by request UUID across process restarts.
interface SiriOperation {
    promise: Promise<SiriActionResult>;
    userId: string;
    isCurrent: () => boolean;
}

const operations = new Map<string, SiriOperation>();
// The mailbox does not carry credentials. Once a live route has claimed a
// request, keep that account binding for the request lifetime so a deep-link
// replay after sign-out cannot apply the same UUID to another wallet.
const requestOwners = new Map<string, string>();

function claimRequestOwner(id: string, userId: string, expiresAt: number): boolean {
    const claimedUserId = requestOwners.get(id);
    if (claimedUserId && claimedUserId !== userId) return false;
    if (!claimedUserId) {
        requestOwners.set(id, userId);
        setTimeout(() => {
            if (requestOwners.get(id) === userId) requestOwners.delete(id);
        }, Math.max(0, expiresAt - Date.now()) + 1000);
    }
    return true;
}

function SiriAction({ id }: { id: string }) {
    const router = useRouter();
    const { user, isLoading, hasCompletedOnboarding } = useAuth();
    const unlocked = useVaultUnlocked();
    const [request] = useState(() => readSiriRequest(id));
    const [reply, setReply] = useState('');
    // While Siri still owns the audio, "Continue to Stash" would abandon the
    // call or voice-logging handoff Siri just promised.
    const [handoffPending, setHandoffPending] = useState(false);
    const done = useRef(false);
    const current = useRef({ userId: user?.id, unlocked, mounted: true, generation: 0 });
    if (current.current.userId !== user?.id || current.current.unlocked !== unlocked) {
        // An operation captures this value. A brief lock or account transition
        // must invalidate it even if the screen changes back before its next
        // network await resolves.
        current.current.generation += 1;
    }
    current.current.userId = user?.id;
    current.current.unlocked = unlocked;
    const requestOwner = useRef<string | null>(null);
    useEffect(() => {
        const state = current.current;
        state.mounted = true;
        return () => { state.mounted = false; };
    }, []);
    const finish = useCallback((result: SiriActionResult) => {
        if (!current.current.mounted || done.current) return;
        done.current = true;
        const delivered = completeSiriRequest(id, result.reply);
        setReply(result.reply);
        if (delivered && result.route) {
            // Let the App Intent consume its result and release Siri's audio
            // session before the call screen starts its greeting/microphone.
            // Protocol 2 native code also proves it consumed the reply (rather
            // than being cancelled); older builds only remove the request.
            const acknowledged = (request?.protocol ?? 1) >= 2;
            const userId = current.current.userId;
            const generation = current.current.generation;
            const handoffDeadline = Date.now() + 10_000;
            setHandoffPending(true);
            const timer = setInterval(() => {
                if (!current.current.mounted || !current.current.unlocked || current.current.userId !== userId
                    || current.current.generation !== generation) {
                    clearInterval(timer);
                    if (current.current.mounted) setHandoffPending(false);
                    return;
                }
                if (Date.now() >= handoffDeadline) {
                    clearInterval(timer);
                    setHandoffPending(false);
                    setReply(result.route === '/voice-expense'
                        ? 'Voice logging could not start while Siri was open. Open Stash and tap Speak an expense.'
                        : 'The call could not start while Siri was open. Please try calling Solon again.');
                    return;
                }
                if (!readSiriRequest(id) && AppState.currentState === 'active' && (!acknowledged || consumeSiriAcknowledgement(id))) {
                    clearInterval(timer);
                    if (result.route === '/voice-expense' && userId) {
                        authorizeVoiceExpenseLaunch(id, userId);
                        router.replace({ pathname: '/voice-expense', params: { requestId: id } });
                    } else router.replace(result.route!);
                }
            }, 300);
        }
    }, [id, request, router]);

    useEffect(() => {
        if (isLoading || done.current) return;
        if (!request || Platform.OS !== 'ios') { finish({ reply: 'Ask Siri to start a new Stash AI action.' }); return; }
        if (!user || user.is_anonymous) { finish({ reply: 'Please sign in to Stash AI, then ask Siri again.' }); return; }
        if (hasCompletedOnboarding === null) return;
        if (!hasCompletedOnboarding) { finish({ reply: 'Please finish setting up Stash AI, then ask Siri again.' }); return; }
        const userId = user.id;
        if ((requestOwner.current && requestOwner.current !== userId) || !claimRequestOwner(id, userId, request.expiresAt)) {
            finish({ reply: 'The signed-in account changed. Please ask Siri again.' }); return;
        }
        requestOwner.current = userId;
        if (!unlocked || request.action === 'safe-to-spend') return;
        const generation = current.current.generation;
        const isCurrent = () => current.current.mounted
            && current.current.generation === generation
            && current.current.unlocked
            && current.current.userId === userId
            && !!readSiriRequest(id);
        let operation = operations.get(id);
        // The old route can unmount while I/O is pending. Its captured
        // liveness check is then permanently false, so a later deep link must
        // start a new (database-idempotent) operation rather than join it.
        if (!operation || operation.userId !== userId || !operation.isCurrent()) {
            operation = { userId, isCurrent, promise: performSiriAction(request, userId, isCurrent) };
            operations.set(id, operation);
            // Retain settled promises for the native request's whole lifetime.
            setTimeout(() => {
                if (operations.get(id) === operation) operations.delete(id);
            }, Math.max(0, request.expiresAt - Date.now()) + 1000);
        }
        let active = true;
        operation.promise.then(result => { if (active) finish(result); }).catch(error => {
            if (active) finish({ reply: error instanceof SiriInputError ? error.message : 'I could not complete that request. Please check Stash AI and try again.' });
        });
        return () => { active = false; };
    }, [finish, hasCompletedOnboarding, id, isLoading, request, unlocked, user]);

    useEffect(() => {
        if (!request) return;
        const timer = setTimeout(() => finish({ reply: request.action === 'expense'
            ? 'I could not confirm whether that expense was saved. Check your activity before trying again.'
            : 'This Siri request expired. Please try again.' }), Math.max(0, request.expiresAt - Date.now()));
        return () => clearTimeout(timer);
    }, [finish, request]);

    return <View style={styles.page}>
        <Text style={styles.title}>Stash with Siri</Text>
        {(!reply || handoffPending) && <ActivityIndicator color="#10B981" />}
        <Text style={styles.message}>{reply || (unlocked ? 'Working on your request…' : 'Unlock Stash to continue.')}</Text>
        {!!reply && !handoffPending && <Pressable style={styles.button} onPress={() => router.replace(user && !user.is_anonymous && hasCompletedOnboarding ? '/(tabs)' : '/(auth)/login')}>
            <Text style={styles.buttonText}>Continue to Stash</Text>
        </Pressable>}
        {request?.action === 'safe-to-spend' && !reply && unlocked && user && !user.is_anonymous && hasCompletedOnboarding === true
            && (!requestOwners.has(request.id) || requestOwners.get(request.id) === user.id) &&
            <SafeToSpendAnswer key={user.id} request={request} userId={user.id} finish={finish} />}
    </View>;
}

function SafeToSpendAnswer({ request, userId, finish }: { request: SiriRequest; userId: string; finish: (result: SiriActionResult) => void }) {
    // Mount only for an authenticated, unlocked request: no cached snapshot is
    // read aloud. lastFetchedAtRef advances only on a successful server fetch.
    const { data, loading, error, lastFetchedAtRef } = useDashboardData();
    const attempted = useRef(false);
    const startedDay = useRef(new Date().toDateString());
    const liveData = useRef(data);
    liveData.current = data;
    useEffect(() => {
        if (loading || attempted.current) return;
        attempted.current = true;
        let active = true;
        void (async () => {
            try {
                if (error || !data || !lastFetchedAtRef.current) throw new Error('unavailable');
                const runway = await loadActiveRunwayState(userId, true);
                const { data: { session } } = await supabase.auth.getSession();
                if (!active || session?.user.id !== userId || !readSiriRequest(request.id)) return;
                const fresh = liveData.current;
                if (!fresh || new Date().toDateString() !== startedDay.current) throw new Error('unavailable');
                // An expired runway reports zero by design while its completion
                // is waiting for the dashboard UI. It is not an active spending
                // constraint and must not replace the live dashboard figure.
                const activeRunway = runway && !runway.isExpired && runway.daysLeft > 0 ? runway : null;
                const remaining = activeRunway?.todaySafeToSpend ?? fresh.safeToSpend;
                const currency = activeRunway?.currency ?? fresh.currencyCode;
                if (!Number.isFinite(remaining)) throw new Error('unavailable');
                // The hero headlines the week; a runway hero is still a per-day figure, so it
                // keeps its daily sentence (the same split BalanceHeader makes).
                const week = activeRunway ? null : fresh.weekly ?? null;
                if (week && !Number.isFinite(week.left)) throw new Error('unavailable');
                const money = (amount: number) => spokenMoney(amount, currency);
                finish({ reply: week ? weeklySafeToSpendReply(week, money) : dailySafeToSpendReply(remaining, money) });
            } catch {
                if (active) finish({ reply: 'I could not refresh your safe to spend. Please check your connection and try again.' });
            }
        })();
        return () => { active = false; };
    // Only launch when initial loading settles; liveData supplies later overlay updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loading]);
    return null;
}

const styles = StyleSheet.create({
    page: { flex: 1, backgroundColor: '#111827', justifyContent: 'center', alignItems: 'center', padding: 28, gap: 22 },
    title: { fontSize: 24, fontWeight: '700', color: '#FFFFFF' },
    message: { color: '#E2E8F0', fontSize: 17, textAlign: 'center', lineHeight: 26 },
    button: { backgroundColor: '#10B981', paddingHorizontal: 22, paddingVertical: 14, borderRadius: 14 },
    buttonText: { color: '#FFFFFF', fontWeight: '600' },
});
