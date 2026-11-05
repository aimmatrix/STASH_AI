import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';
import type { ShoppingCardOffer, ShoppingCardState, ShoppingCardStatus } from '../../lib/shoppingCardState';
import { accent, border, radius, text as textTok } from '../../constants/designTokens';
import { OfferRow } from './OfferRow';
import { constraintParts, emptyText, listFreshnessText } from './offerText';
import { AutoHeight, Reveal, ScanLine, ShoppingSearching } from './SearchScan';

/** A reply this fast would flash the search past: hold it for about one pass of the line. */
const MIN_SEARCH_MS = 900;
/** When each row rises, timed to the last pass of the line crossing it. */
const ROW_REVEAL_MS = [100, 270, 380, 460, 520, 560];
const FOOTER_REVEAL_MS = 560;
/** The height of the "Find options" button the search opens out of. */
const BUTTON_HEIGHT = 44;

type SearchPhase = 'idle' | 'searching' | 'holding' | 'landing';

/**
 * Where the card is in a search it watched happen. A card that mounts already settled
 * (reopened chat, a card scrolled back into view) stays 'idle' and does not replay anything.
 */
function useSearchPhase(status: ShoppingCardStatus | undefined): SearchPhase {
    const [seen, setSeen] = useState(status);
    const [phase, setPhase] = useState<SearchPhase>(status === 'loading' ? 'searching' : 'idle');
    const startedAt = useRef(Date.now());

    // Decided during render, so a settled status never paints one frame ahead of the hold.
    if (status !== seen) {
        setSeen(status);
        if (status === 'loading') setPhase('searching');
        else if (seen === 'loading') setPhase('holding');
    }

    useEffect(() => {
        if (phase === 'searching') startedAt.current = Date.now();
        if (phase !== 'holding') return undefined;
        const left = MIN_SEARCH_MS - (Date.now() - startedAt.current);
        const timer = setTimeout(() => setPhase('landing'), Math.max(left, 0));
        return () => clearTimeout(timer);
    }, [phase]);

    return phase;
}

interface ShoppingResultsProps {
    shopping?: ShoppingCardState;
    onOfferPress: (offer: ShoppingCardOffer) => void;
    onRefineSearch?: () => void;
    onRetrySearch?: () => void;
    /**
     * Say so when the shop search is switched off or not offered here, instead of rendering nothing.
     * The tap-started verdict card sets this (its button was just pressed, so silence would be a
     * dead tap); the auto-run legacy card leaves it off and stays as it was.
     */
    explainUnavailable?: boolean;
    /** The host card already has a primary action: Refine stays a quiet link. */
    quietRefine?: boolean;
    /** The money behind the "leaves £X" lines has moved: show the offers without them. */
    hideImpact?: boolean;
}

/**
 * The product section under the affordability card. The financial answer above is never
 * held back by this: searching shows placeholder rows, no guessed products, no prices.
 *
 * Every state has one clear next step or none to take:
 *   loading      status line + the scan line over placeholder rows
 *   ok / partial the options (confirmed first, then delivery-not-confirmed ones as real results)
 *   empty        "We couldn't confirm ..." + Refine search (primary)
 *   error        "Couldn't search" + Try again
 *   offline      "You're offline" + Try again
 *   rate_limited a plain line (nothing to tap: come back tomorrow)
 *   disabled / unsupported_market  a plain line when explainUnavailable, else nothing
 */
export const ShoppingResults = ({ shopping, onOfferPress, onRefineSearch, onRetrySearch, explainUnavailable, quietRefine, hideImpact }: ShoppingResultsProps) => {
    const phase = useSearchPhase(shopping?.status);
    const [rowsHeight, setRowsHeight] = useState(0);
    const landing = phase === 'landing';

    const offers = shopping?.offers.slice(0, 4) ?? [];
    const unconfirmed = shopping?.unconfirmedDelivery.slice(0, 2) ?? [];
    const status = shopping?.status;
    const settled = status === 'ok' || status === 'partial' || status === 'empty';
    const hasConfirmed = settled && offers.length > 0;
    const hasUnconfirmed = settled && unconfirmed.length > 0;
    const hasRows = hasConfirmed || hasUnconfirmed;

    useEffect(() => {
        if (!landing || !hasRows) return;
        // One soft tap as the results arrive. Haptics are a nicety: never let one fail the card.
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }, [landing, hasRows]);

    if (!shopping) return null;
    if (shopping.status === 'unsupported_market' || shopping.status === 'disabled') {
        if (!explainUnavailable) return null;
        return (
            <View style={styles.section}>
                <View style={styles.divider} />
                <Text style={styles.title}>
                    {translateUiString(
                        shopping.status === 'disabled'
                            ? "Shop search isn't available right now."
                            : "Shop search isn't available in your country yet.",
                    )}
                </Text>
            </View>
        );
    }

    const { request } = shopping;
    const parts = request ? constraintParts(request) : [];
    const constraints = parts.length > 0 ? parts.join(' · ') : undefined;
    const searching = shopping.status === 'loading' || phase === 'holding';

    const rendered = [...(hasConfirmed ? offers : []), ...(hasUnconfirmed ? unconfirmed : [])];
    // Legacy AI picks have model-typed shops and unchecked links: they never get a "Buy at" button.
    const showLink = shopping.source === 'shopping_search';
    const showDisclosure = !!shopping.disclosure && rendered.some((o) => !!o.affiliateUrl);
    const freshness = listFreshnessText(rendered);

    const showRefineButton = !!onRefineSearch && settled && !hasRows && !quietRefine;
    const showRefineLink = !!onRefineSearch && (hasRows || (settled && !!quietRefine));

    const refineLink = showRefineLink ? (
        <Pressable style={styles.refineLink} onPress={onRefineSearch} accessibilityRole="button">
            <Text style={styles.refineLinkText}>{translateUiString('Refine search')}</Text>
        </Pressable>
    ) : null;

    let body: React.ReactNode;
    if (searching) {
        body = <ShoppingSearching constraints={constraints} />;
    } else if (hasRows) {
        // Confirmed-total options lead. When there are none, the delivery-not-confirmed ones ARE the
        // results: same full-strength rows, the first one the lead, no "nothing found" sentence.
        const main = hasConfirmed ? offers : unconfirmed;
        const grouped = hasConfirmed && hasUnconfirmed ? unconfirmed : [];
        const reveal = (i: number) => ROW_REVEAL_MS[Math.min(i, ROW_REVEAL_MS.length - 1)];
        body = (
            <>
                <Text style={styles.title}>{translateUiString('Options we found')}</Text>
                {constraints ? <Text style={styles.constraints} translate={false}>{constraints}</Text> : null}
                <View
                    style={styles.rows}
                    onLayout={landing ? (e: LayoutChangeEvent) => setRowsHeight(e.nativeEvent.layout.height) : undefined}
                >
                    {main.map((o, i) => (
                        <Reveal key={o.id} active={landing} delay={reveal(i)}>
                            <OfferRow offer={o} lead={i === 0} hideImpact={hideImpact} showLink={showLink} onPress={onOfferPress} />
                        </Reveal>
                    ))}
                    {grouped.length > 0 ? (
                        <Reveal active={landing} delay={reveal(main.length)}>
                            <Text style={styles.subHeader}>
                                {translateUiString(
                                    unconfirmed.every((o) => o.deliveryMinor === null)
                                        ? 'Delivery cost not confirmed'
                                        : 'Total cost not confirmed',
                                )}
                            </Text>
                        </Reveal>
                    ) : null}
                    {grouped.map((o, i) => (
                        <Reveal key={o.id} active={landing} delay={reveal(main.length + i)}>
                            <OfferRow offer={o} hideImpact={hideImpact} showLink={showLink} onPress={onOfferPress} />
                        </Reveal>
                    ))}
                    {landing ? <ScanLine height={rowsHeight} once /> : null}
                </View>
                <Reveal active={landing} delay={FOOTER_REVEAL_MS}>
                    <View style={styles.footer}>
                        <Text style={styles.footerText}>{freshness ?? ''}</Text>
                        {refineLink}
                    </View>
                    {showDisclosure ? <Text style={styles.disclosure}>{translateUiString(shopping.disclosure)}</Text> : null}
                </Reveal>
            </>
        );
    } else {
        const message = shopping.status === 'offline'
            ? translateUiString("You're offline. Connect to search shops.")
            : shopping.status === 'error'
                ? translateUiString("Couldn't search shops right now.")
                : shopping.status === 'rate_limited'
                    ? translateUiString("You've used today's shop searches. Try again tomorrow.")
                    // 'empty', or ok/partial that ended up with nothing usable: never "doesn't exist".
                    : emptyText(request);
        const canRetry = (shopping.status === 'error' || shopping.status === 'offline') && !!onRetrySearch;
        body = (
            <Reveal active={landing}>
                <Text style={styles.title}>{message}</Text>
                {constraints && shopping.status !== 'rate_limited' ? <Text style={styles.constraints} translate={false}>{constraints}</Text> : null}
                {canRetry ? <ActionButton label="Try again" onPress={onRetrySearch as () => void} /> : null}
                {showRefineButton ? <ActionButton label="Refine search" onPress={onRefineSearch as () => void} /> : null}
                {refineLink}
            </Reveal>
        );
    }

    return (
        <AutoHeight busy={searching} growFrom={searching ? BUTTON_HEIGHT : undefined}>
            <View style={styles.section}>
                <View style={styles.divider} />
                {body}
            </View>
        </AutoHeight>
    );
};

/** The single primary action of an empty / error state. */
const ActionButton = ({ label, onPress }: { label: string; onPress: () => void }) => (
    <Pressable style={styles.actionBtn} onPress={onPress} accessibilityRole="button">
        <Text style={styles.actionBtnText}>{translateUiString(label)}</Text>
    </Pressable>
);

const styles = StyleSheet.create({
    section: { marginTop: 4 },
    divider: { height: 1, backgroundColor: border.divider, marginTop: 10, marginBottom: 12 },
    title: { color: textTok.primary, fontSize: 14, lineHeight: 22, fontWeight: '600' },
    constraints: { color: textTok.secondary, fontSize: 12, lineHeight: 18, marginBottom: 10 },
    rows: { gap: 8, overflow: 'hidden' },
    subHeader: { color: textTok.secondary, fontSize: 12, lineHeight: 18, fontWeight: '600', marginTop: 6 },
    footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 4 },
    footerText: { flexShrink: 1, color: textTok.secondary, fontSize: 12, lineHeight: 16 },
    actionBtn: {
        backgroundColor: accent.base,
        minHeight: 44,
        justifyContent: 'center',
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: radius.control,
        alignItems: 'center',
        marginTop: 2,
    },
    actionBtnText: { color: accent.onAccent, fontWeight: '700', fontSize: 15 },
    refineLink: { minHeight: 44, justifyContent: 'center' },
    refineLinkText: { color: textTok.primary, fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
    disclosure: { color: textTok.secondary, fontSize: 12, lineHeight: 16, marginTop: 2 },
});
