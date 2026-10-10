/**
 * components/chat/MemoryForgetCard.tsx
 *
 * The user asked Atlas to forget something. The server never deletes on the
 * model's say-so: it hands back a forget_request and THIS card is the
 * confirmation. It lists exactly what will be deleted, and "Forgotten" appears
 * only after the delete RPC returned true for every item. A failure keeps the
 * card (and remembers what already went) so a retry finishes the job.
 *
 * Bills and goals in Stash are never touched: memory is only what the user told
 * Atlas.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Check, Trash2 } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { C, RADIUS } from './chatTokens';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import {
    clearAllMemories,
    countMemories,
    forgetMemoryConfirmed,
    getMemoryCardOutcome,
    setMemoryCardOutcome,
    type MemoryForgetRequest,
} from '../../lib/atlasMemory';

type Status = 'idle' | 'working' | 'forgotten' | 'kept' | 'failed';

export function MemoryForgetCard({ request, outcomeKey }: { request: MemoryForgetRequest; outcomeKey: string }) {
    const [status, setStatus] = useState<Status>(() => {
        const outcome = getMemoryCardOutcome(outcomeKey);
        return outcome === 'forgotten' ? 'forgotten' : outcome === 'kept' ? 'kept' : 'idle';
    });
    const inFlight = useRef(false);
    // "Forget everything" shows how many will go before it offers the button.
    const [count, setCount] = useState<number | null>(null);
    const [countFailed, setCountFailed] = useState(false);
    const [countNonce, setCountNonce] = useState(0);
    useEffect(() => {
        if (!request.all || status === 'forgotten' || status === 'kept') return;
        let live = true;
        setCountFailed(false);
        countMemories()
            .then((n) => { if (live) setCount(n); })
            .catch(() => { if (live) setCountFailed(true); });
        return () => { live = false; };
    }, [request.all, countNonce, status === 'forgotten' || status === 'kept']); // eslint-disable-line react-hooks/exhaustive-deps
    // Ids whose delete already came back true, so a retry never re-asks for them.
    const doneIds = useRef<Set<string>>(new Set());

    const onForget = useCallback(async () => {
        if (inFlight.current) return;
        inFlight.current = true;
        setStatus('working');
        let ok = true;
        try {
            if (request.all) {
                ok = (await clearAllMemories()).ok;
            } else {
                for (const id of request.ids) {
                    if (doneIds.current.has(id)) continue;
                    if (await forgetMemoryConfirmed(id)) doneIds.current.add(id);
                    else ok = false;
                }
            }
        } catch {
            ok = false;
        } finally {
            inFlight.current = false;
        }
        if (ok) {
            setMemoryCardOutcome(outcomeKey, 'forgotten');
            setStatus('forgotten');
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        } else {
            setStatus('failed');
        }
    }, [request, outcomeKey]);

    const onKeep = useCallback(() => {
        if (inFlight.current) return;
        setMemoryCardOutcome(outcomeKey, 'kept');
        setStatus('kept');
    }, [outcomeKey]);

    if (status === 'kept') return null;

    if (status === 'forgotten') {
        return (
            <View style={styles.doneRow} testID="memory-forget-done">
                <Check size={14} color={C.mint} />
                <Text style={styles.doneText}>Forgotten</Text>
            </View>
        );
    }

    const working = status === 'working';
    return (
        <View style={styles.card} testID="memory-forget-card">
            <View style={styles.headerRow}>
                <Trash2 size={14} color={C.aiAccent} />
                <Text style={styles.eyebrow}>Forget from Atlas memory</Text>
            </View>
            {request.all ? (
                count !== null ? (
                    <Text style={styles.body} translate={false}>
                        {count === 1
                            ? translateUiString('Delete the 1 memory Atlas has saved.')
                            : fillTokens(translateUiString('Delete all {count} memories Atlas has saved.'), { '{count}': String(count) })}
                    </Text>
                ) : countFailed ? (
                    <>
                        <Text style={styles.errorText}>Couldn't load your memories.</Text>
                        <Pressable
                            style={styles.link}
                            onPress={() => setCountNonce((n) => n + 1)}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Try again')}
                            testID="memory-forget-count-retry"
                        >
                            <Text style={styles.linkText}>Try again</Text>
                        </Pressable>
                    </>
                ) : (
                    <ActivityIndicator size="small" color={C.muted} accessibilityLabel={translateUiString('Loading')} />
                )
            ) : request.facts.length > 0 ? (
                <View style={styles.list}>
                    {request.facts.map((fact, i) => (
                        <Text key={`${i}-${fact}`} style={styles.fact} translate={false}>{fact}</Text>
                    ))}
                </View>
            ) : (
                <Text style={styles.body}>The memory you asked about</Text>
            )}
            <Text style={styles.reassure}>Bills and goals in Stash stay.</Text>
            {status === 'failed' ? (
                <Text style={styles.errorText}>{translateUiString("Couldn't forget that. Try again.")}</Text>
            ) : null}
            {request.all && count === null ? null : <Pressable
                style={[styles.destructive, working && styles.busy]}
                onPress={onForget}
                disabled={working}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Forget')}
                accessibilityState={{ busy: working, disabled: working }}
                testID="memory-forget-confirm"
            >
                {working ? <ActivityIndicator size="small" color="#0B1220" /> : <Text style={styles.destructiveText}>Forget</Text>}
            </Pressable>}
            {!working ? (
                <Pressable
                    style={styles.link}
                    onPress={onKeep}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Keep')}
                    testID="memory-forget-keep"
                >
                    <Text style={styles.linkText}>Keep</Text>
                </Pressable>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        width: '100%',
        maxWidth: 320,
        marginTop: 8,
        padding: 14,
        borderRadius: RADIUS.card,
        backgroundColor: C.surface1,
        borderWidth: 1,
        borderColor: C.hairline,
        gap: 8,
    },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    eyebrow: { color: C.aiAccent, fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase', fontWeight: '700' },
    list: { gap: 4, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, backgroundColor: C.surfaceLow },
    fact: { color: C.onSurface, fontSize: 14, fontWeight: '600' },
    body: { color: C.onSurface, fontSize: 14, fontWeight: '600' },
    reassure: { color: C.muted, fontSize: 12 },
    errorText: { color: C.danger, fontSize: 12 },
    destructive: {
        minHeight: 44,
        borderRadius: RADIUS.pill,
        backgroundColor: C.danger,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 16,
        paddingVertical: 10,
    },
    busy: { opacity: 0.7 },
    destructiveText: { color: '#0B1220', fontSize: 14, fontWeight: '700', textAlign: 'center' },
    link: { alignSelf: 'center', minHeight: 40, justifyContent: 'center', paddingHorizontal: 12 },
    linkText: { color: C.muted, fontSize: 13, fontWeight: '600' },
    doneRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, minHeight: 28 },
    doneText: { color: C.mint, fontSize: 13, fontWeight: '600' },
});
