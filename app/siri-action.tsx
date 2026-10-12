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
import { performSiriAction, SiriSaveUnconfirmedError, type SiriActionResult } from '../lib/siriActions';
import { SiriInputError } from '../lib/siriExpense';
import { beginExpenseJourney, classifySiriFailure, type AttemptHandle, type JourneyHandle, type SaveTry } from '../lib/expenseJourney';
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

// Analytics: a Siri "log an expense" request is one expense journey (surface
// siri_text), kept per request id next to `operations` so a remount or a
// re-run of the same request joins it rather than starting another.
interface SiriJourney {
    journey: JourneyHandle;
    attempt: AttemptHandle;
    /** How far performSiriAction got, and the save try opened when its write was sent. */
    stage?: 'parsing' | 'parsed' | 'save_sent';
    save?: SaveTry;
}

/** The request's save try: the one opened when the write was sent, else a new one. */
function siriSaveTry(tracked: SiriJourney): SaveTry {
    if (!tracked.save) tracked.save = tracked.attempt.beginSave();
    return tracked.save;
}

/** Analytics only: performSiriAction's progress for this request (never throws into it). */
function siriStageNote(tracked: SiriJourney) {
    return (stage: 'parsing' | 'parsed' | 'save_sent') => {
        tracked.stage = stage;
        if (stage === 'save_sent') {
            tracked.journey.stage('saving_server');
            siriSaveTry(tracked);
        }
    };
}
const siriJourneys = new Map<string, SiriJourney>();

function siriJourneyFor(id: string, userId: string): SiriJourney {
    const existing = siriJourneys.get(id);
    if (existing && !existing.journey.isEnded()) return existing;
    const journey = beginExpenseJourney({ surface: 'siri_text', startKind: 'commit_tap', entryPoint: 'shortcuts_automation', userId });
    const tracked = { journey, attempt: journey.beginAttempt('siri_text') };
    siriJourneys.set(id, tracked);
    return tracked;
}

/** How the request's write ended (analytics). Never throws: it runs in the operation's own promise chain. */
function noteSiriOutcome(tracked: SiriJourney, outcome: { saved: boolean } | { error: unknown }): void {
    try {
        const { journey, attempt } = tracked;
        if ('saved' in outcome) {
            attempt.captureResult({ outcome: 'rows', resultCount: 1 });
            siriSaveTry(tracked).result({ outcome: 'server_confirmed', items: { saved: 1 }, logDelayNewest: 'same_day' });
        } else {
            // Classified by how far the request got: a read or liveness failure,
            // the parser rejecting the words, or a sent write refused/unknowable.
            const failure = classifySiriFailure(outcome.error, tracked.stage, {
                inputError: outcome.error instanceof SiriInputError,
                unconfirmed: outcome.error instanceof SiriSaveUnconfirmedError,
            });
            if (failure.kind === 'save') {
                siriSaveTry(tracked).result({ outcome: failure.outcome, ...(failure.errorCode ? { errorCode: failure.errorCode } : {}) });
            } else {
                attempt.captureResult({ outcome: 'error', errorCode: failure.errorCode });
            }
        }
        journey.end();
    } catch {
        // analytics never reaches the Siri reply
    }
}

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
            const tracked = request.action === 'expense' ? siriJourneyFor(id, userId) : null;
            operation = {
                userId,
                isCurrent,
                promise: tracked
                    ? performSiriAction(request, userId, isCurrent, 'siri', { journeyId: tracked.journey.id || undefined, onStage: siriStageNote(tracked) })
                    : performSiriAction(request, userId, isCurrent),
            };
            operations.set(id, operation);
            if (tracked) {
                // Only the request's current, still-live operation settles its
                // journey. One a lock or remount invalidated rejects at its next
                // liveness check ("Please unlock…") before its replacement is
                // registered: not a parse error, and the replacement (idempotent
                // by request id) or the expiry timer reports the real outcome.
                const op = operation;
                const settles = () => (operations.get(id) ?? op) === op;
                op.promise.then(
                    (result) => { if (settles()) noteSiriOutcome(tracked, { saved: !!result.saved }); },
                    (error: unknown) => { if (settles() && op.isCurrent()) noteSiriOutcome(tracked, { error }); },
                );
            }
            // Retain settled promises for the native request's whole lifetime.
            setTimeout(() => {
                if (operations.get(id) === operation) operations.delete(id);
                if (tracked && siriJourneys.get(id) === tracked) siriJourneys.delete(id);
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
        const timer = setTimeout(() => {
            finish({ reply: request.action === 'expense'
                ? 'I could not confirm whether that expense was saved. Check your activity before trying again.'
                : 'This Siri request expired. Please try again.' });
            // Analytics: the request ran out before its write answered.
            const tracked = request.action === 'expense' ? siriJourneys.get(id) : undefined;
            if (tracked && !tracked.journey.isEnded()) {
                // Only a sent write can be unconfirmed; before that nothing was saved.
                if (tracked.stage === 'save_sent') siriSaveTry(tracked).result({ outcome: 'unconfirmed', errorCode: 'timeout' });
                else tracked.attempt.captureResult({ outcome: 'error', errorCode: 'timeout' });
                tracked.journey.end();
            }
        }, Math.max(0, request.expiresAt - Date.now()));
        return () => clearTimeout(timer);
    }, [finish, request, id]);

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
