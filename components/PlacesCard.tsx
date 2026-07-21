import React from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { translateUiString } from '../lib/i18n/translationStore';
import { formatDistance, formatVenuePrice } from '../lib/placesFormat';
import type { NearbyPlacesData, NearbyVenue } from '../lib/nearbyTypes';

// Fill a translateUiString template with live JS values — mirrors
// components/AffordabilityCard.tsx's fill().
function fill(key: string, vars: Record<string, string>): string {
    return Object.entries(vars).reduce(
        (acc, [k, v]) => acc.split(k).join(v),
        translateUiString(key),
    );
}

// Trim a money amount to at most 2dp with no trailing zeros — mirrors
// AffordabilityCard's fmt().
function fmt(n: number): string {
    return n % 1 === 0 ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
}

const MAX_VENUES = 5;

interface PlacesCardProps {
    data: NearbyPlacesData;
    /** The user's own display currency, used ONLY for the max_price budget chip. */
    currencySymbol: string;
}

export const PlacesCard = ({ data, currencySymbol }: PlacesCardProps) => {
    const venues = data.venues.slice(0, MAX_VENUES);
    if (venues.length === 0) return null;

    return (
        <Animated.View entering={FadeInDown.duration(380)} style={styles.card}>
            <View style={styles.headerRow}>
                <Text style={styles.headerTitle} numberOfLines={1}>
                    {translateUiString('Nearby picks')}
                    {data.query ? ` · ${data.query}` : ''}
                </Text>
                {data.max_price != null ? (
                    <View style={styles.budgetChip}>
                        <Text style={styles.budgetChipText}>
                            {fill('Under {price}', { '{price}': `${currencySymbol}${fmt(data.max_price)}` })}
                        </Text>
                    </View>
                ) : null}
            </View>

            {venues.map((venue, idx) => (
                <VenueRow key={venue.id} venue={venue} index={idx} />
            ))}

            <Text style={styles.disclosure}>
                {translateUiString('Prices via Google · typical ranges, not guaranteed')}
            </Text>
        </Animated.View>
    );
};

const VenueRow = ({ venue, index }: { venue: NearbyVenue; index: number }) => {
    const priceText = formatVenuePrice(venue);
    const distanceText = formatDistance(venue.distance_m);
    const ratingText = venue.rating != null
        ? (venue.rating_count != null
            ? `${venue.rating.toFixed(1)} ★ (${venue.rating_count.toLocaleString()})`
            : `${venue.rating.toFixed(1)} ★`)
        : null;

    const content = (
        <View style={styles.venueRow}>
            <View style={styles.venueMain}>
                <Text style={styles.venueName} numberOfLines={1}>{venue.name}</Text>
                <View style={styles.venueMetaRow}>
                    {distanceText ? <Text style={styles.venueMeta}>{distanceText}</Text> : null}
                    {ratingText ? <Text style={styles.venueMeta}>{ratingText}</Text> : null}
                </View>
            </View>
            <Text style={styles.venuePrice}>{priceText}</Text>
        </View>
    );

    if (!venue.maps_uri) {
        return (
            <Animated.View entering={FadeInDown.delay(80 + index * 60).duration(280)}>
                {content}
            </Animated.View>
        );
    }

    return (
        <Animated.View entering={FadeInDown.delay(80 + index * 60).duration(280)}>
            <Pressable
                onPress={() => { void Linking.openURL(venue.maps_uri!); }}
                accessibilityRole="button"
                accessibilityLabel={venue.name}
            >
                {content}
            </Pressable>
        </Animated.View>
    );
};

// Mirrors AffordabilityCard tokens: dark bg #161E2B, borderRadius 12, padding 16.
const styles = StyleSheet.create({
    card: {
        backgroundColor: '#161E2B',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#232d3d',
        padding: 16,
        marginVertical: 8,
        width: '90%',
        alignSelf: 'flex-start',
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10,
        gap: 8,
    },
    headerTitle: {
        color: '#9CA3AF',
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 0.3,
        flex: 1,
    },
    budgetChip: {
        backgroundColor: '#1A2230',
        borderRadius: 20,
        paddingHorizontal: 10,
        paddingVertical: 3,
    },
    budgetChipText: {
        color: '#3DDC97',
        fontSize: 11,
        fontWeight: '700',
    },
    venueRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 10,
        borderTopWidth: 1,
        borderTopColor: '#20293a',
        gap: 10,
    },
    venueMain: {
        flex: 1,
    },
    venueName: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '600',
        marginBottom: 3,
    },
    venueMetaRow: {
        flexDirection: 'row',
        gap: 10,
    },
    venueMeta: {
        color: '#8B95A5',
        fontSize: 12,
    },
    venuePrice: {
        color: '#C7CFDB',
        fontSize: 13,
        fontWeight: '600',
    },
    disclosure: {
        color: '#5A6475',
        fontSize: 10,
        lineHeight: 15,
        marginTop: 10,
    },
});
