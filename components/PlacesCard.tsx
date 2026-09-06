import React, { useEffect, useState } from 'react';
import { Linking, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { translateUiString } from '../lib/i18n/translationStore';
import { formatDistance, formatVenuePrice, venueOpeningStatus } from '../lib/placesFormat';
import { describeGroupBudget } from '../lib/groupNearbyBudget';
import { describeNearbyFx, nearbyFxUnavailableNote } from '../lib/nearbyFx';
import type { NearbyPlacesData, NearbyVenue } from '../lib/nearbyTypes';

const MAX_VENUES = 5;

interface PlacesCardProps {
    data: NearbyPlacesData;
    /** The asker's display currency, used ONLY for the budget chip. */
    currencySymbol: string;
    /**
     * Width/spacing override for hosts whose layout already constrains the
     * card — the group chat renders it inside a message column that's narrower
     * than the Atlas chat's full-width message list.
     */
    containerStyle?: StyleProp<ViewStyle>;
    testID?: string;
}

export const PlacesCard = ({ data, currencySymbol, containerStyle, testID }: PlacesCardProps) => {
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        setNow(Date.now());
        const timer = setInterval(() => setNow(Date.now()), 30_000);
        return () => clearInterval(timer);
    }, [data.fetched_at]);
    const venues = data.venues.slice(0, MAX_VENUES);
    // The chip reads the server's own figures — in a group search that includes
    // the per-head split it already filtered venues by, so the card can never
    // quote a number the venue list wasn't chosen against.
    const budgetLabel = describeGroupBudget(data, currencySymbol);
    // Destination + conversion, both echoed by the server — "£20 ≈ €23 · Paris".
    // Absent on an ordinary near-me card (and on every card a pre-destination
    // server produced), where these render nothing at all.
    const fxLabel = describeNearbyFx(data, currencySymbol);
    const fxNote = nearbyFxUnavailableNote(data);
    if (venues.length === 0) return null;

    return (
        <Animated.View entering={FadeInDown.duration(380)} style={[styles.card, containerStyle]} testID={testID}>
            <View style={styles.headerRow}>
                <Text style={styles.headerTitle} numberOfLines={1}>
                    {data.query
                        ? data.query
                        : translateUiString('Nearby spots')}
                </Text>
                {data.halal_filter ? (
                    <View style={styles.halalChip}>
                        <Text style={styles.halalChipText} numberOfLines={1} testID="places-card-halal">
                            {translateUiString('Halal search')}
                        </Text>
                    </View>
                ) : null}
                {budgetLabel ? (
                    <View style={styles.budgetChip}>
                        <Text style={styles.budgetChipText} numberOfLines={1} testID="places-card-budget">
                            {budgetLabel}
                        </Text>
                    </View>
                ) : null}
            </View>

            {fxLabel ? (
                <Text style={styles.fxLine} numberOfLines={2} testID="places-card-fx">
                    {fxLabel}
                </Text>
            ) : null}
            {fxNote ? (
                <Text style={styles.fxNote} numberOfLines={2} testID="places-card-fx-note">
                    {fxNote}
                </Text>
            ) : null}

            {venues.map((venue, idx) => (
                <VenueRow key={venue.id} venue={venue} index={idx} fetchedAt={data.fetched_at} now={now} />
            ))}

            {data.halal_filter ? (
                <Text style={styles.disclosure} testID="places-card-halal-note">
                    {translateUiString('Halal search matches · confirm menu and certification with the venue')}
                </Text>
            ) : null}
            <Text style={styles.disclosure}>
                {translateUiString('Prices via Google · typical ranges, not guaranteed')}
            </Text>
            <Text style={styles.disclosure}>
                {translateUiString('Hours via Google · tap a place to check before you go')}
            </Text>
        </Animated.View>
    );
};

const VenueRow = ({ venue, index, fetchedAt, now }: { venue: NearbyVenue; index: number; fetchedAt: string; now: number }) => {
    const opening = venueOpeningStatus(venue, fetchedAt, now);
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
                    <Text style={opening.tone === 'open' ? styles.venueOpen : opening.tone === 'closed' ? styles.venueClosed : styles.venueMeta}>
                        {translateUiString(opening.label)}
                    </Text>
                    {distanceText ? <Text style={styles.venueMeta}>{distanceText}</Text> : null}
                    {ratingText ? <Text style={styles.venueMeta}>{ratingText}</Text> : null}
                </View>
                {venue.address ? <Text style={styles.venueMeta} numberOfLines={2}>{venue.address}</Text> : null}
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
                accessibilityLabel={`${venue.name}, ${translateUiString(opening.label)}`}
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
        // Group labels ("£50 for 3 · £16.67 each") are much longer than the solo
        // "Under £15" this chip was built for — cap it so the title keeps room
        // rather than being crushed to an ellipsis on narrow devices.
        flexShrink: 0,
        maxWidth: '62%',
    },
    budgetChipText: {
        color: '#3DDC97',
        fontSize: 11,
        fontWeight: '700',
    },
    halalChip: {
        backgroundColor: '#1A2230',
        borderRadius: 20,
        paddingHorizontal: 10,
        paddingVertical: 3,
        flexShrink: 0,
    },
    halalChipText: {
        color: '#3DDC97',
        fontSize: 11,
        fontWeight: '700',
    },
    fxLine: {
        color: '#3DDC97',
        fontSize: 12,
        fontWeight: '600',
        marginBottom: 8,
    },
    fxNote: {
        color: '#8B95A5',
        fontSize: 11,
        lineHeight: 15,
        marginBottom: 8,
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
        flexWrap: 'wrap',
        gap: 8,
    },
    venueMeta: {
        color: '#8B95A5',
        fontSize: 12,
    },
    venueOpen: {
        color: '#6EE7B7',
        fontSize: 12,
        fontWeight: '600',
    },
    venueClosed: {
        color: '#9CA3AF',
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
