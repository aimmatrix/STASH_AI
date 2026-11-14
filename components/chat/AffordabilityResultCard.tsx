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
 *
 * Shopping (UK pilot, FEATURE_FLAGS.shoppingSearchV1): when the screen passes
 * onFindOptions, one quiet outlined button, "Find options" ("Find cheaper options"
 * when the answer is not a plain yes), sits under everything else. Tapping it
 * is the ONLY thing that starts a search; the screen then passes `shopping`
 * and the card opens into <ShoppingResults>. It never competes with Log, which
 * stays the only filled button.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Check, Search } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { C, RADIUS, MONO } from './chatTokens';
import { accent, border, radius, surface } from '../../constants/designTokens';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import { formatIsolatedAmount } from '../../lib/currencyBidi';
import { formatMoneyAnyCurrency } from '../../constants/Currencies';
import { affordabilityCardCopy, type AffordabilityResultV1 } from '../../lib/affordabilityResult';
import { asProposalCategory } from '../../lib/api/geminiWrapper';
import { getCachedCategory } from '../../lib/merchantCategoryCache';
import { inferCategoryFromMerchant } from '../../lib/transactionEmoji';
import { logProposedItems, noteAtlasLogResult, noteAtlasLogThrew, shortDate } from './ActionProposalCard';
import { beginExpenseJourney, type JourneyHandle } from '../../lib/expenseJourney';
import { AdjustSearch } from '../shopping/AdjustSearch';
import { ShoppingResults } from '../shopping/ShoppingResults';
import type { ShoppingCardOffer, ShoppingCardState } from '../../lib/shoppingCardState';
import type { ShoppingRequestV1 } from '../../supabase/functions/_shared/shoppingContract';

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
    /**
     * Start the shopping search. Pass it ONLY when shopping is available for this
     * answer (flag on, a valid request); without it no shopping UI renders at all.
     */
    onFindOptions?: () => void;
    /**
     * The user's money has moved since this verdict. Its ceiling and "leaves £X" figures
     * are frozen, so no new search starts from them and offers drop their impact lines.
     */
    moneyChanged?: boolean;
    /** The search state once "Find options" was tapped; undefined = not started. */
    shopping?: ShoppingCardState;
    onOfferPress?: (offer: ShoppingCardOffer) => void;
    onRefineSearch?: () => void;
    /** The search this verdict allows. With onAdjustSearch, the card offers one-tap changes to it. */
    originalSearch?: ShoppingRequestV1 | null;
    /** Search again on this card. Used over onRefineSearch while the figures are current. */
    onAdjustSearch?: (next: ShoppingRequestV1) => void;
    onRetrySearch?: () => void;
}

type Status = 'idle' | 'working' | 'done' | 'error';

/** A category for the logged purchase: what they chose last time, else the keyword rules, else Other. */
async function categoryFor(item: string): Promise<string> {
    let guess: string | null = null;
    try { guess = await getCachedCategory(item); } catch { /* cache is best-effort */ }
    return asProposalCategory(guess ?? inferCategoryFromMerchant(item) ?? 'Other');
}

export function AffordabilityResultCard({
    result, userId, messageRef, canLog, onLogged,
    moneyChanged, onFindOptions, shopping, onOfferPress, onRefineSearch, originalSearch, onAdjustSearch, onRetrySearch,
}: AffordabilityResultCardProps) {
    const [status, setStatus] = useState<Status>('idle');
    // Same same-frame double-tap latch as ActionProposalCard: React state has
    // not flipped to 'working' by the time a second tap in the same frame runs.
    const inFlightRef = useRef(false);
    // Analytics: the "Log" tap's expense journey (a retry reuses it); leaving the
    // card with the log unfinished ends it; leaving while the log is in flight
    // leaves the end to that log (handleLog, once it settles).
    const logJourneyRef = useRef<JourneyHandle | null>(null);
    const mountedRef = useRef(true);
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            logJourneyRef.current?.end({ exitVia: 'unmount' });
        };
    }, []);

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
        const held = logJourneyRef.current;
        const journey = held && !held.isEnded()
            ? held
            : beginExpenseJourney({ surface: 'atlas_affordability', startKind: 'commit_tap', entryPoint: 'atlas_affordability_card', userId });
        logJourneyRef.current = journey;
        const saveTry = (journey.currentAttempt() ?? journey.beginAttempt('atlas_affordability')).beginSave();
        journey.stage('saving_server');
        let next: Status = 'error';
        try {
            const category = await categoryFor(result.item);
            const logResult = await logProposedItems({
                userId,
                currencyCode: result.currency,
                items: [{ amount: logAmount, type: 'expense', description: result.item, category, reference: `${messageRef}:afford` }],
                surface: 'atlas_affordability',
                analytics: { journeyId: journey.id },
            });
            next = logResult.logged > 0 ? 'done' : 'error';
            noteAtlasLogResult(journey, saveTry, logResult, !mountedRef.current);
        } catch (err) {
            next = 'error';
            noteAtlasLogThrew(journey, saveTry, err, !mountedRef.current);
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

    // Quiet by design: outlined, never a second filled button. Gone once a search has started.
    const findLabel = translateUiString(
        result.verdict === 'not_yet' || result.verdict === 'yes_if' ? 'Find cheaper options' : 'Find options',
    );
    // Logging from this card spends the money, before the screen's context has refreshed.
    const figuresOutOfDate = !!moneyChanged || status === 'done';
    const showFindOptions = !!onFindOptions && !shopping && !figuresOutOfDate;
    // Out-of-date figures cannot be searched against: Refine then asks Atlas afresh, for a new verdict.
    const adjustInPlace = !!onAdjustSearch && !!originalSearch && !figuresOutOfDate;
    const settled = shopping?.status === 'ok' || shopping?.status === 'partial' || shopping?.status === 'empty';
    const searching = shopping?.status === 'loading';
    // The chips stay up (dimmed) through a re-search, so the card does not jump and typed text
    // survives. Not through the first search or a retry after an error: there was nothing to keep.
    const [wasSettled, setWasSettled] = useState(false);
    const shopStatus = shopping?.status;
    useEffect(() => {
        if (shopStatus && shopStatus !== 'loading') setWasSettled(settled);
    }, [shopStatus, settled]);

    return (
        <View style={[styles.card, onFindOptions && styles.cardSearch]} testID="affordability-result-card">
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

            {showFindOptions && (
                <Pressable
                    style={styles.findLink}
                    onPress={onFindOptions}
                    accessibilityRole="button"
                    accessibilityLabel={findLabel}
                    testID="affordability-find-options"
                >
                    <Search size={16} color={accent.light} strokeWidth={2.4} />
                    <Text style={styles.findLinkText} translate={false}>{findLabel}</Text>
                </Pressable>
            )}

            {onFindOptions && shopping ? (
                <ShoppingResults
                    shopping={shopping}
                    onOfferPress={onOfferPress ?? noop}
                    onRefineSearch={adjustInPlace ? undefined : onRefineSearch}
                    onRetrySearch={figuresOutOfDate ? undefined : onRetrySearch}
                    hideImpact={figuresOutOfDate}
                    explainUnavailable
                    quietRefine={canLog}
                />
            ) : null}

            {onFindOptions && adjustInPlace && (settled || (searching && wasSettled)) && shopping?.request && originalSearch && onAdjustSearch ? (
                <AdjustSearch request={shopping.request} original={originalSearch} onChange={onAdjustSearch} busy={searching} />
            ) : null}
        </View>
    );
}

const noop = () => undefined;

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
    // Only where a search can run: results need the full chat column, and rows sit on the app's ramp.
    cardSearch: { maxWidth: 420, padding: 16, borderRadius: radius.panel, backgroundColor: surface.card, borderColor: border.hairline },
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
    findLink: {
        flexDirection: 'row',
        minHeight: 44,
        marginTop: 8,
        gap: 8,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.control,
        borderWidth: 1,
        borderColor: border.accentStrong,
        backgroundColor: accent.wash,
    },
    findLinkText: { color: accent.light, fontSize: 14, fontWeight: '600' },
    doneRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
    doneText: { color: C.mint, fontSize: 13, fontWeight: '600' },
    errorText: { color: C.danger, fontSize: 12, marginTop: 4 },
});

export default AffordabilityResultCard;
