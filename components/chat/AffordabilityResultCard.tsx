/**
 * components/chat/AffordabilityResultCard.tsx
 *
 * "Can I afford it?", answered as a card. The verdict is computed by the
 * server in code (supabase/functions/_shared/purchaseCheck.ts), validated by
 * lib/affordabilityResult.ts, and the words and the one number are chosen
 * there too (affordabilityCardCopy). This component only translates, formats
 * and handles the single button.
 *
 * Shape, top to bottom: the verdict in plain words, one number with the few
 * words that say what it is, at most one reason. The button appears only when
 * it helps: on a "yes" for a named one-off purchase it offers "Log {amount}",
 * which logs the expense through the same path as an Atlas proposal
 * (log_manual_transaction, keyed on the message id so a second tap or a lost
 * response can never log twice) and then runs afterExpenseLogged.
 */

import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Check } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { C, RADIUS, MONO } from './chatTokens';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import { formatIsolatedAmount } from '../../lib/currencyBidi';
import { formatMoneyAnyCurrency } from '../../constants/Currencies';
import { affordabilityCardCopy, type AffordabilityResultV1 } from '../../lib/affordabilityResult';
import { asProposalCategory } from '../../lib/api/geminiWrapper';
import { getCachedCategory } from '../../lib/merchantCategoryCache';
import { inferCategoryFromMerchant } from '../../lib/transactionEmoji';
import { logProposedItems, shortDate } from './ActionProposalCard';

interface AffordabilityResultCardProps {
    result: AffordabilityResultV1;
    /** The signed-in user; without one the card never offers to log. */
    userId: string | null | undefined;
    /** The assistant message id: the idempotency reference for the log. */
    messageRef: string;
    /**
     * Whether the "Log" offer is still live. True only for replies that
     * arrived in this session: a verdict reloaded from history is a record,
     * and last week's "yes" must not log a purchase with today's date.
     */
    canLog: boolean;
    /** Called after the expense is logged, so the screen can refresh balances. */
    onLogged?: () => void;
}

type Status = 'idle' | 'working' | 'done' | 'error';

/** A category for the logged purchase: what they chose last time, else the keyword rules, else Other. */
async function categoryFor(item: string): Promise<string> {
    let guess: string | null = null;
    try { guess = await getCachedCategory(item); } catch { /* cache is best-effort */ }
    return asProposalCategory(guess ?? inferCategoryFromMerchant(item) ?? 'Other');
}

export function AffordabilityResultCard({ result, userId, messageRef, canLog, onLogged }: AffordabilityResultCardProps) {
    const [status, setStatus] = useState<Status>('idle');
    // Same same-frame double-tap latch as ActionProposalCard: React state has
    // not flipped to 'working' by the time a second tap in the same frame runs.
    const inFlightRef = useRef(false);

    const copy = useMemo(() => affordabilityCardCopy(result), [result]);
    const money = useCallback(
        (amount: number) => formatIsolatedAmount('', formatMoneyAnyCurrency(amount, result.currency)),
        [result.currency],
    );

    const logAmount = canLog && userId && result.item ? copy.logAmount : null;

    const handleLog = useCallback(async () => {
        if (inFlightRef.current || !userId || !result.item || logAmount == null) return;
        if (status === 'working' || status === 'done') return;
        inFlightRef.current = true;
        setStatus('working');
        let next: Status = 'error';
        try {
            const category = await categoryFor(result.item);
            const { logged } = await logProposedItems({
                userId,
                currencyCode: result.currency,
                items: [{ amount: logAmount, type: 'expense', description: result.item, category, reference: `${messageRef}:afford` }],
                surface: 'atlas_affordability',
            });
            next = logged > 0 ? 'done' : 'error';
        } catch {
            next = 'error';
        } finally {
            inFlightRef.current = false;
        }
        setStatus(next);
        if (next === 'done') {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            onLogged?.();
        }
    }, [userId, result.item, result.currency, logAmount, status, messageRef, onLogged]);

    const headline = copy.headlineDate
        ? fillTokens(translateUiString(copy.headline), { '{date}': shortDate(copy.headlineDate) })
        : translateUiString(copy.headline);
    const tone = result.verdict === 'yes' ? C.mint
        : result.verdict === 'not_yet' ? C.danger
            : result.verdict === 'yes_if' ? C.amber
                : C.onSurface;
    const logLabel = logAmount != null
        ? fillTokens(translateUiString('Log {amount}'), { '{amount}': money(logAmount) })
        : '';

    return (
        <View style={styles.card} testID="affordability-result-card">
            <Text style={[styles.headline, { color: tone }]} translate={false}>{headline}</Text>

            {copy.amount != null && (
                <View>
                    <Text style={styles.amount} translate={false}>{money(copy.amount)}</Text>
                    {copy.caption && <Text style={styles.caption}>{translateUiString(copy.caption)}</Text>}
                </View>
            )}

            {copy.reason && copy.reasonAmount != null && (
                <Text style={styles.reason} translate={false}>
                    {fillTokens(translateUiString(copy.reason), { '{amount}': money(copy.reasonAmount) })}
                </Text>
            )}

            {logAmount != null && (status === 'done' ? (
                <View style={styles.doneRow}>
                    <Check size={14} color={C.mint} />
                    <Text style={styles.doneText}>{translateUiString('Logged to your spending.')}</Text>
                </View>
            ) : (
                <>
                    {status === 'error' && (
                        <Text style={styles.errorText}>{translateUiString("That didn't work. Try again.")}</Text>
                    )}
                    <Pressable
                        style={styles.button}
                        onPress={handleLog}
                        disabled={status === 'working'}
                        accessibilityRole="button"
                        accessibilityLabel={logLabel}
                    >
                        {status === 'working'
                            ? <ActivityIndicator size="small" color="#0B1220" />
                            : <Text style={styles.buttonText} translate={false}>{logLabel}</Text>}
                    </Pressable>
                </>
            ))}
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
        gap: 6,
    },
    headline: { fontSize: 15, fontWeight: '700' },
    amount: { color: C.onSurface, fontSize: 22, fontFamily: MONO },
    caption: { color: C.muted, fontSize: 12 },
    reason: { color: C.muted, fontSize: 12 },
    button: {
        minHeight: 38,
        marginTop: 6,
        borderRadius: RADIUS.pill,
        backgroundColor: C.mint,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 14,
    },
    buttonText: { color: '#0B1220', fontSize: 13, fontWeight: '700' },
    doneRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
    doneText: { color: C.mint, fontSize: 13, fontWeight: '600' },
    errorText: { color: C.danger, fontSize: 12, marginTop: 4 },
});

export default AffordabilityResultCard;
