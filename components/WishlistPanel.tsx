// components/WishlistPanel.tsx
//
// Everything a wishlist item gets that an ordinary goal does not: the reality
// check, "what can I actually get for this?", and a way to argue with Atlas
// about the answer.
//
// Mounted on the personal goal detail screen when goals.kind = 'wishlist'.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { MessageCircle, Sparkles } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { WishlistRealityCheck } from './WishlistRealityCheck';
import { WishlistProducts } from './WishlistProducts';
import { useTranslation } from '../context/LanguageContext';
import { useUserRegion } from '../hooks/useUserRegion';
import { useWishlistProjection } from '../hooks/useWishlistProjection';
import { getWishlistGuidance, type WishlistGuidance } from '../lib/wishlistGuidance';
import { getWishlistProducts, type WishlistProductsResult } from '../lib/wishlistProducts';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import type { GoalPriority } from '../lib/goalPriority';
import { Analytics } from '../lib/analytics';

/**
 * Floor of the product search band, as a fraction of the realistic ceiling.
 *
 * Without a floor the cheapest-first sort fills the list with £4 accessories
 * that happen to match the search words — technically in budget, useless as an
 * answer to "what can I actually get?". 40% keeps results recognisably the
 * thing the user asked for while still spanning a real range.
 */
const PRODUCT_BAND_FLOOR = 0.4;

interface Props {
    goalId: string;
    name: string;
    itemNote?: string | null;
    targetAmount: number;
    currentAmount: number;
    targetDate: string | null;
    priority: GoalPriority;
    currencyCode: CurrencyCode;
    region?: string | null;
}

export function WishlistPanel({
    goalId, name, itemNote, targetAmount, currentAmount, targetDate, priority, currencyCode, region,
}: Props) {
    const { t, language } = useTranslation();
    const router = useRouter();

    /**
     * The user's ISO country code.
     *
     * Resolved from the hook rather than taken solely from the `region` prop:
     * the prop is optional and the goal-detail screen does not pass it, which
     * silently made every EUR user look like an unsupported market
     * (resolveMarketplace('EUR', undefined) → null) and suppressed the whole
     * listings card in Germany, France, Ireland, Italy, Spain and the
     * Netherlands. Sourcing it here means no caller can forget it; an explicit
     * prop still wins where one is passed.
     */
    const { region: resolvedRegion, regionResolved } = useUserRegion();
    const effectiveRegion = region ?? resolvedRegion;

    const focus = useMemo(() => ({
        id: goalId,
        targetAmount,
        currentAmount,
        targetDate,
        priority,
    }), [goalId, targetAmount, currentAmount, targetDate, priority]);

    const { projection, loading } = useWishlistProjection(focus);

    const [guidance, setGuidance] = useState<WishlistGuidance | null>(null);
    const [guidanceLoading, setGuidanceLoading] = useState(false);
    const [guidanceFailed, setGuidanceFailed] = useState(false);
    const [products, setProducts] = useState<WishlistProductsResult | null>(null);
    /**
     * The realistic ceiling the listings on screen were actually fetched for.
     *
     * The projection resolves asynchronously and can change afterwards (priority
     * edits, a contribution landing). Without this the reality check would
     * update while the listings kept the old ceiling — showing prices above what
     * the user can now reach, which is precisely the claim this feature exists
     * to stop making.
     */
    const [productsForAmount, setProductsForAmount] = useState<number | null>(null);

    /**
     * Generation counter for in-flight work.
     *
     * Clearing state on a goal change is not enough on its own: a slow Gemini or
     * eBay response for the PREVIOUS goal resolves later and would call
     * setGuidance/setProducts, putting one item's prices and links under another
     * item's name. Every async result checks it is still the current run.
     */
    const runRef = useRef(0);

    /**
     * A product search to re-run once the region finishes resolving.
     *
     * useUserRegion resolves asynchronously. If AI Suggest is pressed first, a
     * EUR user has no region yet, resolveMarketplace('EUR', null) returns null,
     * and they get `unsupported_market` — then the guidance card replaces the
     * button, so there is no way back and a large share of euro users would
     * never see listings at all without leaving the screen. Retried once, and
     * only for a result that failed this specific way.
     */
    const [pendingRegionRetry, setPendingRegionRetry] = useState<
        { query: string; ceiling: number } | null
    >(null);

    // The figure the whole feature turns on: what they will REALISTICALLY have.
    // Falls back to the asking price only when there is no projection to use —
    // never silently, because asking the model about £4,000 when the user will
    // have £3,000 produces exactly the advice this feature exists to replace.
    const realisticAmount = projection && projection.basis === 'ok'
        ? projection.projectedAmount
        : targetAmount;

    /**
     * Drop everything item-specific when the panel is pointed at a different
     * target. Without this, a component instance reused across goals (expo-
     * router does not guarantee a remount) would keep showing the previous
     * item's guidance and — worse — its listings and prices.
     */
    useEffect(() => {
        // Invalidate anything still in flight for the previous target.
        runRef.current += 1;
        setGuidance(null);
        setGuidanceFailed(false);
        // Must be reset here too: an in-flight run for the old goal returns
        // early once invalidated and never clears this itself, which would
        // leave the new goal's button stuck in a spinner forever.
        setGuidanceLoading(false);
        setProducts(null);
        setProductsForAmount(null);
        setPendingRegionRetry(null);
    }, [goalId]);

    /**
     * Drop listings once the ceiling they were fetched for no longer holds.
     *
     * Deliberately clears rather than silently re-fetching: a refetch would
     * spend one of the user's daily searches without them asking. They can press
     * AI Suggest again against the new number.
     */
    useEffect(() => {
        if (productsForAmount !== null && Math.abs(productsForAmount - realisticAmount) > 0.005) {
            setProducts(null);
            setProductsForAmount(null);
        }
    }, [realisticAmount, productsForAmount]);

    /**
     * Fetch and store listings for a query at a fixed ceiling.
     *
     * Shared by the AI Suggest press and the region retry so the two can never
     * drift on band, analytics or staleness handling. `run` is the generation
     * the caller claimed; a result from a superseded run is discarded.
     */
    const runProductSearch = useCallback(async (query: string, ceiling: number, run: number) => {
        const found = await getWishlistProducts({
            query,
            minPrice: ceiling * PRODUCT_BAND_FLOOR,
            // The REALISTIC figure, never targetAmount. Showing listings at the
            // asking price is exactly the fantasy the reality check just
            // dismantled two cards further up the screen.
            maxPrice: ceiling,
            currencyCode,
            region: effectiveRegion,
        });

        if (runRef.current !== run) return;

        Analytics.wishlistProductsFetched({
            status: found.status,
            count: found.products.length,
            max_price: found.maxPrice,
            currency: found.currency,
        });
        setProducts(found);
        // Recorded so the effect above can drop these listings if the realistic
        // ceiling later moves away from what they were fetched for.
        setProductsForAmount(ceiling);

        // Region had not resolved when we asked, so "unsupported" may be our own
        // timing rather than the truth about this market. Queue one retry.
        if (found.status === 'unsupported_market' && !regionResolved) {
            setPendingRegionRetry({ query, ceiling });
        }
    }, [currencyCode, effectiveRegion, regionResolved]);

    /** Re-run the queued search once the region is actually known. */
    useEffect(() => {
        if (!pendingRegionRetry || !regionResolved) return;
        const { query, ceiling } = pendingRegionRetry;
        // Clear first: this retries exactly once, never loops.
        setPendingRegionRetry(null);
        void runProductSearch(query, ceiling, runRef.current);
    }, [pendingRegionRetry, regionResolved, runProductSearch]);

    const handleSuggest = useCallback(async () => {
        // Claim this run. Anything already in flight is now stale and its
        // results will be discarded below.
        const run = ++runRef.current;
        // Pin the ceiling for the whole run, so a projection that resolves
        // mid-flight cannot leave the guidance and the listings built on two
        // different numbers.
        const ceiling = realisticAmount;

        setGuidanceLoading(true);
        setGuidanceFailed(false);
        // Clear last run's listings up front. A second press that fails, or one
        // whose guidance yields no usable query, must not leave the previous
        // run's prices on screen next to fresh guidance they no longer match.
        setProducts(null);
        setProductsForAmount(null);
        Analytics.wishlistAiSuggested({
            reachable: projection?.reachable ?? null,
            basis: projection?.basis ?? null,
        });

        const result = await getWishlistGuidance({
            itemName: name,
            itemNote,
            askingPrice: targetAmount,
            realisticAmount: ceiling,
            currencyCode,
            targetDate,
            region: effectiveRegion,
            language,
        });

        // The panel moved on (different goal, or a newer press) while we were
        // waiting. Dropping the result is the only safe move — writing it would
        // put this item's answer under another item's name.
        if (runRef.current !== run) return;

        setGuidance(result);
        setGuidanceFailed(result === null);
        setGuidanceLoading(false);

        // ── Real listings ────────────────────────────────────────────────────
        //
        // Second, and strictly downstream: the model's ONLY contribution here is
        // result.searchQueries. Every price and link below comes from the eBay
        // edge function. If the model gave us nothing usable we simply show the
        // guidance, which is the Phase 3 behaviour and a complete answer on its
        // own — never a reason to invent a query and pretend we searched.
        const query = result?.searchQueries[0];
        if (!query) return;

        await runProductSearch(query, ceiling, run);
    }, [name, itemNote, targetAmount, realisticAmount, currencyCode, targetDate, effectiveRegion, language, projection, runProductSearch]);

    /**
     * Hand the whole situation to Atlas, pre-seeded, so the user's first message
     * is the argument rather than the setup. Uses the existing ?ask= deep link —
     * no new plumbing.
     */
    const handleDiscuss = useCallback(() => {
        const price = formatMoney(targetAmount, currencyCode);
        const when = targetDate
            ? new Date(targetDate).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
            : null;

        const parts = [
            t('wishlist_seed_open').replace('{name}', name).replace('{price}', price),
            when ? t('wishlist_seed_when').replace('{date}', when) : '',
            itemNote ? t('wishlist_seed_note').replace('{note}', itemNote) : '',
            projection && projection.basis === 'ok' && !projection.reachable
                ? t('wishlist_seed_gap')
                    .replace('{realistic}', formatMoney(projection.projectedAmount, currencyCode))
                    .replace('{price}', price)
                : '',
            projection?.reachable
                ? t('wishlist_seed_reachable')
                : '',
            t('wishlist_seed_ask'),
        ].filter(Boolean);

        Analytics.wishlistAtlasHandoff({ reachable: projection?.reachable ?? null });
        router.push(`/assistant/atlas?ask=${encodeURIComponent(parts.join(' '))}` as never);
    }, [name, itemNote, targetAmount, targetDate, currencyCode, projection, router, t]);

    return (
        <View style={styles.wrap}>
            {loading && !projection ? (
                <View style={styles.loadingCard}>
                    <ActivityIndicator color="#10B981" />
                </View>
            ) : projection ? (
                <WishlistRealityCheck
                    projection={projection}
                    itemName={name}
                    currencyCode={currencyCode}
                />
            ) : null}

            {/* ── AI Suggest ─────────────────────────────────────────────── */}
            {guidance ? (
                <View style={styles.guidanceCard}>
                    <View style={styles.headRow}>
                        <Sparkles color="#A78BFA" size={16} />
                        <Text style={styles.guidanceTitle}>{t('wishlist_ai_title')}</Text>
                    </View>

                    {!!guidance.verdict && <Text style={styles.body}>{guidance.verdict}</Text>}

                    {guidance.bands.map((band, i) => (
                        <View key={`${band.label}-${i}`} style={styles.band}>
                            <View style={styles.bandHead}>
                                <Text style={styles.bandLabel}>{band.label}</Text>
                                <Text style={styles.bandRange}>
                                    {formatMoney(band.from, currencyCode)}–{formatMoney(band.to, currencyCode)}
                                </Text>
                            </View>
                            <Text style={styles.body}>{band.whatYouGet}</Text>
                            {!!band.lookFor && (
                                <Text style={styles.meta}>
                                    <Text style={styles.metaKey}>{t('wishlist_ai_lookfor')}: </Text>{band.lookFor}
                                </Text>
                            )}
                            {!!band.compromise && (
                                <Text style={styles.meta}>
                                    <Text style={styles.metaKey}>{t('wishlist_ai_compromise')}: </Text>{band.compromise}
                                </Text>
                            )}
                        </View>
                    ))}

                    {!!guidance.avoid && (
                        <Text style={styles.meta}>
                            <Text style={styles.metaKey}>{t('wishlist_ai_avoid')}: </Text>{guidance.avoid}
                        </Text>
                    )}

                    {/* Non-negotiable: this is guidance, not a price quote and
                        not a listing. Stated every time, not once on first use.
                        Still true when real listings render below — THOSE are
                        priced, this card is not. */}
                    <Text style={styles.disclaimer}>{t('wishlist_ai_disclaimer')}</Text>
                </View>
            ) : (
                <Pressable
                    style={[styles.suggestBtn, guidanceLoading && styles.btnDisabled]}
                    onPress={handleSuggest}
                    disabled={guidanceLoading}
                    accessibilityRole="button"
                    accessibilityLabel={t('wishlist_ai_suggest')}
                >
                    {guidanceLoading ? (
                        <ActivityIndicator color="#A78BFA" />
                    ) : (
                        <>
                            <Sparkles color="#A78BFA" size={18} />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.suggestTitle}>{t('wishlist_ai_suggest')}</Text>
                                <Text style={styles.meta}>{t('wishlist_ai_suggest_hint')}</Text>
                            </View>
                        </>
                    )}
                </Pressable>
            )}

            {guidanceFailed && <Text style={styles.failed}>{t('wishlist_ai_failed')}</Text>}

            {/* ── Real listings ──────────────────────────────────────────────
                Renders nothing at all when eBay cannot serve this user's market
                or the lookup failed, leaving the guidance card above as the
                complete answer (the Phase 3 behaviour). */}
            {products && (
                <WishlistProducts
                    status={products.status}
                    products={products.products}
                    fetchedAt={products.fetchedAt}
                    minPrice={products.minPrice}
                    maxPrice={products.maxPrice}
                    currencyCode={currencyCode}
                />
            )}

            {/* ── Discuss with Atlas ─────────────────────────────────────── */}
            <Pressable
                style={styles.discussBtn}
                onPress={handleDiscuss}
                accessibilityRole="button"
                accessibilityLabel={t('wishlist_discuss_atlas')}
            >
                <MessageCircle color="#10B981" size={18} />
                <Text style={styles.discussText}>{t('wishlist_discuss_atlas')}</Text>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { gap: 12, marginBottom: 20 },
    loadingCard: {
        borderRadius: 14,
        padding: 24,
        backgroundColor: '#1F2937',
        alignItems: 'center',
    },
    headRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    guidanceCard: {
        borderRadius: 14,
        padding: 16,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#A78BFA30',
        gap: 10,
    },
    guidanceTitle: { fontSize: 15, fontFamily: 'Inter-SemiBold', color: '#C4B5FD' },
    band: {
        gap: 4,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#FFFFFF10',
    },
    bandHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    bandLabel: { fontSize: 14, fontFamily: 'Inter-SemiBold', color: '#FFFFFF' },
    bandRange: { fontSize: 13, fontFamily: 'Inter-SemiBold', color: '#A78BFA' },
    body: { fontSize: 14, lineHeight: 20, color: '#E5E7EB', fontFamily: 'Inter_400Regular' },
    meta: { fontSize: 12, lineHeight: 17, color: '#9CA3AF', fontFamily: 'Inter_400Regular' },
    metaKey: { color: '#D1D5DB', fontFamily: 'Inter-SemiBold' },
    disclaimer: {
        fontSize: 11,
        lineHeight: 15,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    suggestBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderRadius: 14,
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#A78BFA30',
        minHeight: 60,
        justifyContent: 'center',
    },
    suggestTitle: { fontSize: 15, fontFamily: 'Inter-SemiBold', color: '#C4B5FD' },
    btnDisabled: { opacity: 0.6 },
    failed: { fontSize: 12, color: '#9CA3AF', fontFamily: 'Inter_400Regular', textAlign: 'center' },
    discussBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderRadius: 14,
        paddingVertical: 14,
        borderWidth: 1,
        borderColor: '#10B98150',
        backgroundColor: '#10B98110',
    },
    discussText: { fontSize: 15, fontFamily: 'Inter-SemiBold', color: '#10B981' },
});
