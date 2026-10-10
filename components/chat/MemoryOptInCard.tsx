/**
 * components/chat/MemoryOptInCard.tsx
 *
 * Atlas noticed something worth remembering, but the user has never chosen
 * whether Atlas may remember. Nothing was saved. This card says, in one
 * sentence, what memory is, why, and where to review it, shows the exact thing
 * Atlas would keep, and offers one primary action.
 *
 * "Turn on memory" = atlas_memory_set_enabled(true) THEN atlas_memory_save_from_offer.
 * "Saved" appears only after both calls succeed. If either fails the card stays,
 * with one line saying which step failed, and tapping again retries (turning
 * memory on twice is harmless). Nothing here needs an AI call or a chat quota.
 */

import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Check, BookmarkPlus } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { C, MONO, RADIUS } from './chatTokens';
import { translateUiString } from '../../lib/i18n/translationStore';
import { formatIsolatedAmount } from '../../lib/currencyBidi';
import { formatMoneyAnyCurrency } from '../../constants/Currencies';
import {
    dismissMemoryOffer,
    linkMemoryRecord,
    noteSavedMemoryForMessage,
    recordForMessage,
    getMemoryCardOutcome,
    memoryDueLabel,
    saveMemoryFromOffer,
    setMemoryCardOutcome,
    setMemoryEnabled,
    type MemoryCandidate,
} from '../../lib/atlasMemory';

type Status = 'idle' | 'working' | 'saved' | 'dismissed' | 'enable_failed' | 'save_failed';

export function MemoryOptInCard({ candidate, turnRef, outcomeKey, messageKey, conversationId, secondary, onOpenMemory }: {
    candidate: MemoryCandidate;
    /** The memory_turn_ref the offer was made for. */
    turnRef: string;
    /** Stable per user + reply, so a remounted row opens in its settled state. */
    outcomeKey: string;
    /** user:message key shared with the reply's action card, to link memory and record. */
    messageKey?: string;
    conversationId?: string | null;
    /** The reply also has an action card: this one must not be a second filled primary. */
    secondary?: boolean;
    onOpenMemory?: () => void;
}) {
    const [status, setStatus] = useState<Status>(() => {
        const outcome = getMemoryCardOutcome(outcomeKey);
        return outcome === 'saved' ? 'saved' : outcome === 'dismissed' ? 'dismissed' : 'idle';
    });
    // Synchronous latch: two taps in one frame must not run the pair twice.
    const inFlight = useRef(false);

    const onTurnOn = useCallback(async () => {
        if (inFlight.current) return;
        inFlight.current = true;
        setStatus('working');
        try {
            const enabled = await setMemoryEnabled(true);
            if (!enabled.ok) { setStatus('enable_failed'); return; }
            const saved = await saveMemoryFromOffer(turnRef, candidate, conversationId);
            if (!saved.ok) { setStatus('save_failed'); return; }
            if (messageKey) {
                const memoryId = saved.saved[0].id;
                // The action card may already have been applied: link after the fact.
                noteSavedMemoryForMessage(messageKey, memoryId);
                const record = recordForMessage(messageKey);
                if (record) void linkMemoryRecord(memoryId, record.kind, record.recordId);
            }
            setMemoryCardOutcome(outcomeKey, 'saved');
            setStatus('saved');
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        } catch {
            setStatus('enable_failed');
        } finally {
            inFlight.current = false;
        }
    }, [turnRef, candidate, outcomeKey, messageKey, conversationId]);

    const onNotNow = useCallback(() => {
        if (inFlight.current) return;
        setMemoryCardOutcome(outcomeKey, 'dismissed');
        setStatus('dismissed');
        void dismissMemoryOffer();
    }, [outcomeKey]);

    if (status === 'dismissed') return null;

    if (status === 'saved') {
        return (
            <Pressable
                style={styles.doneRow}
                onPress={onOpenMemory}
                disabled={!onOpenMemory}
                accessibilityRole={onOpenMemory ? 'button' : undefined}
                accessibilityLabel={translateUiString('Saved to Atlas memory')}
                accessibilityHint={onOpenMemory ? translateUiString('Opens Atlas memory in your profile') : undefined}
                testID="memory-optin-saved"
            >
                <Check size={14} color={C.mint} />
                <Text style={styles.doneText}>Saved to Atlas memory</Text>
            </Pressable>
        );
    }

    const amount = candidate.amount != null
        ? (candidate.currency_code
            ? formatIsolatedAmount('', formatMoneyAnyCurrency(candidate.amount, candidate.currency_code))
            : String(candidate.amount))
        : null;
    const due = memoryDueLabel({
        due_date: candidate.due_date, due_text: candidate.due_text, due_precision: candidate.due_precision,
    });
    const working = status === 'working';

    return (
        <View style={styles.card} testID="memory-optin-card">
            <View style={styles.headerRow}>
                <BookmarkPlus size={14} color={C.aiAccent} />
                <Text style={styles.eyebrow}>Atlas memory</Text>
            </View>
            <Text style={styles.body}>
                Atlas can remember things you tell it, like upcoming payments, so it can plan with you next time. You can review or delete them in Profile → Atlas memory.
            </Text>
            <View style={styles.factBox}>
                <Text style={styles.fact} translate={false}>{candidate.fact}</Text>
                {amount ? <Text style={styles.amount} translate={false}>{amount}</Text> : null}
                {due ? <Text style={styles.detail} translate={false}>{due}</Text> : null}
            </View>
            {status === 'enable_failed' ? (
                <Text style={styles.errorText}>{translateUiString("Couldn't turn on memory. Try again.")}</Text>
            ) : null}
            {status === 'save_failed' ? (
                <Text style={styles.errorText}>{translateUiString("Memory is on, but that wasn't saved. Try again.")}</Text>
            ) : null}
            <Pressable
                style={[styles.primary, secondary && styles.secondaryButton, working && styles.primaryBusy]}
                onPress={onTurnOn}
                disabled={working}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Turn on memory')}
                accessibilityState={{ busy: working, disabled: working }}
                testID="memory-optin-turn-on"
            >
                {working ? <ActivityIndicator size="small" color="#0B1220" /> : <Text style={[styles.primaryText, secondary && styles.secondaryText]}>Turn on memory</Text>}
            </Pressable>
            {!working ? (
                <Pressable
                    style={styles.link}
                    onPress={onNotNow}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Not now')}
                    testID="memory-optin-not-now"
                >
                    <Text style={styles.linkText}>Not now</Text>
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
    body: { color: C.onSurface, fontSize: 13, lineHeight: 19 },
    factBox: { gap: 2, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, backgroundColor: C.surfaceLow },
    fact: { color: C.onSurface, fontSize: 14, fontWeight: '600' },
    amount: { color: C.mint, fontSize: 15, fontFamily: MONO },
    detail: { color: C.muted, fontSize: 12 },
    errorText: { color: C.danger, fontSize: 12 },
    // minHeight + padding, not a fixed height: a long translation grows the button.
    primary: {
        minHeight: 44,
        borderRadius: RADIUS.pill,
        backgroundColor: C.mint,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 16,
        paddingVertical: 10,
    },
    // Outlined, not filled: the action card above owns the one green button.
    secondaryButton: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.mint },
    secondaryText: { color: C.mint },
    primaryBusy: { opacity: 0.7 },
    primaryText: { color: '#0B1220', fontSize: 14, fontWeight: '700', textAlign: 'center' },
    link: { alignSelf: 'center', minHeight: 40, justifyContent: 'center', paddingHorizontal: 12 },
    linkText: { color: C.muted, fontSize: 13, fontWeight: '600' },
    doneRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, minHeight: 28 },
    doneText: { color: C.mint, fontSize: 13, fontWeight: '600' },
});
