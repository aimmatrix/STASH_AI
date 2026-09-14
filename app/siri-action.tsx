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
import { completeSiriRequest, readSiriRequest, type SiriRequest } from '../lib/siriMailbox';
import { spokenMoney } from '../lib/siriSubscriptions';

// Warm links may replace just the ID without remounting the route.
export default function SiriActionRoute() {
    const { id } = useLocalSearchParams<{ id?: string }>();
    return <SiriAction key={typeof id === 'string' ? id : ''} id={typeof id === 'string' ? id : ''} />;
}

// A repeated URL in the same process joins the original operation. The database
// also deduplicates by request UUID across process restarts.
const operations = new Map<string, Promise<SiriActionResult>>();

function SiriAction({ id }: { id: string }) {
    const router = useRouter();
    const { user, isLoading, hasCompletedOnboarding } = useAuth();
    const unlocked = useVaultUnlocked();
    const [request] = useState(() => readSiriRequest(id));
    const [reply, setReply] = useState('');
    const done = useRef(false);
    const current = useRef({ userId: user?.id, unlocked, mounted: true });
    current.current.userId = user?.id;
    current.current.unlocked = unlocked;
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
            const userId = current.current.userId;
            const handoffDeadline = Date.now() + 10_000;
            const timer = setInterval(() => {
                if (!current.current.mounted || !current.current.unlocked || current.current.userId !== userId) {
                    clearInterval(timer); return;
                }
                if (Date.now() >= handoffDeadline) {
                    clearInterval(timer);
                    setReply('The call could not start while Siri was open. Please try calling Solon again.');
                    return;
                }
                if (!readSiriRequest(id) && AppState.currentState === 'active') {
                    clearInterval(timer);
                    router.replace(result.route!);
                }
            }, 300);
        }
    }, [id, router]);

    useEffect(() => {
        if (isLoading || done.current) return;
        if (!request || Platform.OS !== 'ios') { finish({ reply: 'Ask Siri to start a new Stash AI action.' }); return; }
        if (!user || user.is_anonymous) { finish({ reply: 'Please sign in to Stash AI, then ask Siri again.' }); return; }
        if (hasCompletedOnboarding === null) return;
        if (!hasCompletedOnboarding) { finish({ reply: 'Please finish setting up Stash AI, then ask Siri again.' }); return; }
        if (!unlocked || request.action === 'safe-to-spend') return;
        const userId = user.id;
        let operation = operations.get(id);
        if (!operation) {
            operation = performSiriAction(request, userId, () => current.current.mounted && current.current.unlocked && current.current.userId === userId && !!readSiriRequest(id));
            operations.set(id, operation);
            // Retain settled promises for the native request's whole lifetime.
            setTimeout(() => operations.delete(id), Math.max(0, request.expiresAt - Date.now()) + 1000);
        }
        let active = true;
        operation.then(result => { if (active) finish(result); }).catch(error => {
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
        {!reply && <ActivityIndicator color="#10B981" />}
        <Text style={styles.message}>{reply || (unlocked ? 'Working on your request…' : 'Unlock Stash to continue.')}</Text>
        {!!reply && <Pressable style={styles.button} onPress={() => router.replace(user && !user.is_anonymous && hasCompletedOnboarding ? '/(tabs)' : '/(auth)/login')}>
            <Text style={styles.buttonText}>Continue to Stash</Text>
        </Pressable>}
        {request?.action === 'safe-to-spend' && !reply && unlocked && user && !user.is_anonymous && hasCompletedOnboarding === true &&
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
                const remaining = runway?.todaySafeToSpend ?? fresh.safeToSpend;
                const currency = runway?.currency ?? fresh.currencyCode;
                if (!Number.isFinite(remaining)) throw new Error('unavailable');
                finish({ reply: remaining > 0
                    ? `You have ${spokenMoney(remaining, currency)} left in your daily safe to spend today.`
                    : 'You have no daily safe to spend left today.' });
            } catch {
                if (active) finish({ reply: 'I could not refresh your daily safe to spend. Please check your connection and try again.' });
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
