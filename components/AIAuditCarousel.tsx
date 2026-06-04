import React, { memo, useCallback, useRef, useState } from 'react';
import { Dimensions, FlatList, StyleSheet, View } from 'react-native';
import { Text } from './Text';

const { width } = Dimensions.get('window');
const CARD_WIDTH = width * 0.85;

export interface AIAuditCarouselProps {
    audits: {
        id: string;
        icon: string;
        title: string;
        summary: string;
    }[];
}

type Audit = AIAuditCarouselProps['audits'][number];

// Memoized card so swiping (which updates currentIndex for the dots) re-renders
// only the dots, not every card in the list.
const AuditCard = memo(function AuditCard({ item }: { item: Audit }) {
    return (
        <View style={styles.cardContainer}>
            <View style={styles.card}>
                <Text style={styles.emoji}>{item.icon}</Text>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.summary}>{item.summary}</Text>
            </View>
        </View>
    );
});

function AIAuditCarousel({ audits }: AIAuditCarouselProps) {
    // Track which card is currently centered on the screen
    const [currentIndex, setCurrentIndex] = useState(0);

    // This magic function updates the dots when the user swipes
    const onViewableItemsChanged = useRef(({ viewableItems }: any) => {
        if (viewableItems.length > 0) {
            setCurrentIndex(viewableItems[0].index);
        }
    }).current;

    const viewabilityConfig = useRef({
        itemVisiblePercentThreshold: 50, // Card must be 50% visible to count as "active"
    }).current;

    const renderItem = useCallback(({ item }: { item: Audit }) => <AuditCard item={item} />, []);

    // If there's no data yet, don't crash or show an empty box
    if (!audits || audits.length === 0) return null;

    return (
        <View style={styles.container}>
            <FlatList
                data={audits}
                keyExtractor={(item) => item.id}
                renderItem={renderItem}
                horizontal={true}
                showsHorizontalScrollIndicator={false}
                snapToInterval={CARD_WIDTH + 16} // Snaps perfectly to the next card
                snapToAlignment="start"
                decelerationRate="fast"
                contentContainerStyle={{ paddingHorizontal: 16 }}
                onViewableItemsChanged={onViewableItemsChanged}
                viewabilityConfig={viewabilityConfig}
            />

            {/* Pagination Dots */}
            <View style={styles.dotContainer}>
                {audits.map((_, index) => (
                    <View
                        key={index.toString()}
                        style={[
                            styles.dot,
                            currentIndex === index ? styles.activeDot : styles.inactiveDot,
                        ]}
                    />
                ))}
            </View>
        </View>
    );
}

export default memo(AIAuditCarousel);

const styles = StyleSheet.create({
    container: {
        marginVertical: 16,
    },
    cardContainer: {
        width: CARD_WIDTH,
        marginRight: 16,
        paddingVertical: 10,
    },
    card: {
        backgroundColor: '#1F2937', // Swapped to theme's surface color from '#ffffff'
        padding: 24,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#222222',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 10,
        elevation: 3,
        minHeight: 180, // Keeps cards roughly the same height
    },
    emoji: {
        fontSize: 32,
        marginBottom: 12,
    },
    title: {
        fontSize: 18,
        fontWeight: '700',
        color: '#FFFFFF', // Swapped from '#111827'
        marginBottom: 8,
        fontFamily: 'Inter_700Bold',
    },
    summary: {
        fontSize: 15,
        color: '#E5E5E5', // Swapped from '#4B5563'
        lineHeight: 22,
        fontFamily: 'Inter_400Regular',
    },
    dotContainer: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 8,
    },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        marginHorizontal: 4,
    },
    activeDot: {
        backgroundColor: '#10B981', // Your Stash AI primary green
        width: 20, // Makes the active dot look like a pill shape
    },
    inactiveDot: {
        backgroundColor: '#333333', // Dark mode inactive dot
    },
});
