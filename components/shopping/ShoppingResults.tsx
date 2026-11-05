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
}

/**
 * The product section under the affordability card. The financial answer above is never
 * held back by this: loading shows a quiet progress row, no guessed products, no prices.
 *
 * unsupported_market / disabled / no state render nothing.
 */
export const ShoppingResults = ({ shopping, onOfferPress, onRefineSearch, onRetrySearch }: ShoppingResultsProps) => {
    if (!shopping || shopping.status === 'unsupported_market' || shopping.status === 'disabled') return null;

    const { request } = shopping;
    const offers = shopping.offers.slice(0, 4);
    const unconfirmed = shopping.unconfirmedDelivery.slice(0, 2);
    const hasOffers = (shopping.status === 'ok' || shopping.status === 'partial') && offers.length > 0;
    const limitMinor = request?.priceMax?.minor ?? null;
    const parts = request ? constraintParts(request) : [];

    const rendered = hasOffers ? [...offers, ...unconfirmed] : shopping.status === 'empty' ? unconfirmed : [];
    const showDisclosure = !!shopping.disclosure && rendered.some((o) => !!o.affiliateUrl);

    let body: React.ReactNode = null;
    if (shopping.status === 'loading') {
        body = (
            <View style={styles.statusRow}>
                <ActivityIndicator size="small" color="#5A6475" />
                <Text style={styles.statusText}>{translateUiString('Finding real options…')}</Text>
            </View>
        );
    } else if (shopping.status === 'error') {
        body = (
            <>
                <Text style={styles.message}>{translateUiString("Couldn't search shops right now.")}</Text>
                {onRetrySearch ? <ActionButton label="Try again" onPress={onRetrySearch} /> : null}
            </>
        );
    } else if (shopping.status === 'rate_limited') {
        body = <Text style={styles.message}>{translateUiString("You've used today's shop searches. Try again tomorrow.")}</Text>;
    } else if (hasOffers) {
        body = (
            <>
                <OfferRow offer={offers[0]} lead limitMinor={limitMinor} onPress={onOfferPress} />
                {offers.length > 1 ? (
                    <Text style={styles.subHeader}>{translateUiString('Other options')}</Text>
                ) : null}
                {offers.slice(1).map((o) => (
                    <OfferRow key={o.id} offer={o} limitMinor={limitMinor} onPress={onOfferPress} />
                ))}
            </>
        );
    } else {
        // 'empty', or ok/partial that ended up with nothing verified: never "doesn't exist".
        body = <Text style={styles.message}>{emptyText(request)}</Text>;
    }

    const showUnconfirmed = unconfirmed.length > 0 && (hasOffers || shopping.status === 'empty');
    const showRefineButton = !!onRefineSearch && !hasOffers && shopping.status === 'empty';
    const showRefineLink = !!onRefineSearch && hasOffers;

    return (
        <View style={styles.section}>
            <View style={styles.divider} />
            <Text style={styles.header}>{translateUiString('Options we found')}</Text>
            {parts.length > 0 ? <Text style={styles.constraints}>{parts.join(' · ')}</Text> : null}

            {body}

            {showUnconfirmed ? (
                <View style={styles.unconfirmed}>
                    <Text style={styles.subHeader}>{translateUiString('Delivery cost not confirmed')}</Text>
                    {unconfirmed.map((o) => (
                        <OfferRow key={o.id} offer={o} muted onPress={onOfferPress} />
                    ))}
                </View>
            ) : null}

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
        color: '#5A6475',
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        marginBottom: 6,
    },
    constraints: { color: '#8B95A5', fontSize: 12, lineHeight: 18, marginBottom: 10 },
    subHeader: { color: '#5A6475', fontSize: 11, lineHeight: 16, fontWeight: '600', marginBottom: 6 },
    unconfirmed: { marginTop: 6 },
    statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
    statusText: { color: '#5A6475', fontSize: 12, lineHeight: 18, flexShrink: 1 },
    message: { color: '#C7CFDB', fontSize: 13, lineHeight: 20, marginBottom: 10 },
    actionBtn: {
        backgroundColor: '#10B981',
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 8,
        alignItems: 'center',
        alignSelf: 'flex-start',
        marginBottom: 4,
    },
    actionBtnText: { color: '#FFF', fontWeight: '600', fontSize: 13 },
    refineLink: { alignSelf: 'flex-start', paddingVertical: 8, marginBottom: 2 },
    refineLinkText: { color: '#8B95A5', fontSize: 12, textDecorationLine: 'underline' },
    disclosure: { color: '#5A6475', fontSize: 10, lineHeight: 15, marginTop: 4 },
});
