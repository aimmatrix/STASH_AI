import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';
import type { ShoppingCardOffer, ShoppingCardState } from '../../lib/shoppingCardState';
import { OfferRow } from './OfferRow';
import { constraintParts, emptyText } from './offerText';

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
 * held back by this: loading shows a quiet progress row, no guessed products, no prices.
 *
 * Every state has one clear next step or none to take:
 *   loading      progress row
 *   ok / partial the options (confirmed first, then delivery-not-confirmed ones as real results)
 *   empty        "We couldn't confirm ..." + Refine search (primary)
 *   error        "Couldn't search" + Try again
 *   offline      "You're offline" + Try again
 *   rate_limited a plain line (nothing to tap: come back tomorrow)
 *   disabled / unsupported_market  a plain line when explainUnavailable, else nothing
 */
export const ShoppingResults = ({ shopping, onOfferPress, onRefineSearch, onRetrySearch, explainUnavailable, quietRefine, hideImpact }: ShoppingResultsProps) => {
    if (!shopping) return null;
    if (shopping.status === 'unsupported_market' || shopping.status === 'disabled') {
        if (!explainUnavailable) return null;
        return (
            <View style={styles.section}>
                <View style={styles.divider} />
                <Text style={styles.message}>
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
    const offers = shopping.offers.slice(0, 4);
    const unconfirmed = shopping.unconfirmedDelivery.slice(0, 2);
    const settled = shopping.status === 'ok' || shopping.status === 'partial' || shopping.status === 'empty';
    const hasConfirmed = settled && offers.length > 0;
    const hasUnconfirmed = settled && unconfirmed.length > 0;
    const hasRows = hasConfirmed || hasUnconfirmed;
    // "Within your £X limit" is for a limit the user set; a cap from the spending ceiling is not theirs.
    const limitMinor = request?.budgetSource === 'stated' ? request.priceMax?.minor ?? null : null;
    const parts = request ? constraintParts(request) : [];

    const rendered = [...(hasConfirmed ? offers : []), ...(hasUnconfirmed ? unconfirmed : [])];
    // Legacy AI picks have model-typed shops and unchecked links: they never get a "Buy at" link.
    const showLink = shopping.source === 'shopping_search';
    const showDisclosure = !!shopping.disclosure && rendered.some((o) => !!o.affiliateUrl);

    let body: React.ReactNode = null;
    if (shopping.status === 'loading') {
        body = (
            <View style={styles.statusRow}>
                <ActivityIndicator size="small" color="#8B95A5" />
                <Text style={styles.statusText}>{translateUiString('Finding real options…')}</Text>
            </View>
        );
    } else if (shopping.status === 'error' || shopping.status === 'offline') {
        body = (
            <>
                <Text style={styles.message}>
                    {translateUiString(
                        shopping.status === 'offline'
                            ? "You're offline. Connect to search shops."
                            : "Couldn't search shops right now.",
                    )}
                </Text>
                {onRetrySearch ? <ActionButton label="Try again" onPress={onRetrySearch} /> : null}
            </>
        );
    } else if (shopping.status === 'rate_limited') {
        body = <Text style={styles.message}>{translateUiString("You've used today's shop searches. Try again tomorrow.")}</Text>;
    } else if (hasRows) {
        // Confirmed-total options lead. When there are none, the delivery-not-confirmed ones ARE the
        // results: same full-strength rows, the first one the lead, no "nothing found" sentence.
        const main = hasConfirmed ? offers : unconfirmed;
        body = (
            <>
                <OfferRow offer={main[0]} lead limitMinor={limitMinor} hideImpact={hideImpact} showLink={showLink} onPress={onOfferPress} />
                {main.length > 1 ? <Text style={styles.subHeader}>{translateUiString('Other options')}</Text> : null}
                {main.slice(1).map((o) => (
                    <OfferRow key={o.id} offer={o} limitMinor={limitMinor} hideImpact={hideImpact} showLink={showLink} onPress={onOfferPress} />
                ))}
                {hasConfirmed && hasUnconfirmed ? (
                    <View style={styles.unconfirmed}>
                        <Text style={styles.subHeader}>
                            {translateUiString(
                                unconfirmed.every((o) => o.deliveryMinor === null)
                                    ? 'Delivery cost not confirmed'
                                    : 'Total cost not confirmed',
                            )}
                        </Text>
                        {unconfirmed.map((o) => (
                            <OfferRow key={o.id} offer={o} hideImpact={hideImpact} showLink={showLink} onPress={onOfferPress} />
                        ))}
                    </View>
                ) : null}
            </>
        );
    } else {
        // 'empty', or ok/partial that ended up with nothing usable: never "doesn't exist".
        body = <Text style={styles.message}>{emptyText(request)}</Text>;
    }

    const showRefineButton = !!onRefineSearch && settled && !hasRows && !quietRefine;
    const showRefineLink = !!onRefineSearch && (hasRows || (settled && !!quietRefine));

    return (
        <View style={styles.section}>
            <View style={styles.divider} />
            <Text style={styles.header}>{translateUiString('Options we found')}</Text>
            {parts.length > 0 ? <Text style={styles.constraints} translate={false}>{parts.join(' · ')}</Text> : null}

            {body}

            {showRefineButton ? <ActionButton label="Refine search" onPress={onRefineSearch as () => void} /> : null}
            {showRefineLink ? (
                <Pressable style={styles.refineLink} onPress={onRefineSearch} accessibilityRole="button">
                    <Text style={styles.refineLinkText}>{translateUiString('Refine search')}</Text>
                </Pressable>
            ) : null}

            {showDisclosure ? <Text style={styles.disclosure}>{translateUiString(shopping.disclosure)}</Text> : null}
        </View>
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
    divider: { height: 1, backgroundColor: '#232d3d', marginVertical: 12 },
    header: {
        color: '#8B95A5',
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        marginBottom: 6,
    },
    constraints: { color: '#8B95A5', fontSize: 12, lineHeight: 18, marginBottom: 10 },
    subHeader: { color: '#8B95A5', fontSize: 11, lineHeight: 16, fontWeight: '600', marginBottom: 6 },
    unconfirmed: { marginTop: 6 },
    statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
    statusText: { color: '#8B95A5', fontSize: 12, lineHeight: 18, flexShrink: 1 },
    message: { color: '#C7CFDB', fontSize: 13, lineHeight: 20, marginBottom: 10 },
    actionBtn: {
        backgroundColor: '#10B981',
        minHeight: 44,
        justifyContent: 'center',
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 8,
        alignItems: 'center',
        alignSelf: 'flex-start',
        marginBottom: 4,
    },
    actionBtnText: { color: '#FFF', fontWeight: '600', fontSize: 13 },
    refineLink: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginBottom: 2 },
    refineLinkText: { color: '#C7CFDB', fontSize: 13, textDecorationLine: 'underline' },
    disclosure: { color: '#8B95A5', fontSize: 11, lineHeight: 16, marginTop: 4 },
});
