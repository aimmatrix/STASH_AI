import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import { formatMoneyAnyCurrency } from '../../constants/Currencies';
import { adjustedRequest, itemChoices, priceChoices, type SearchChange } from '../../lib/shoppingAdjust';
import type { ShoppingRequestV1 } from '../../supabase/functions/_shared/shoppingContract';
import { RefineSearchRow } from './RefineSearchRow';

interface AdjustSearchProps {
    /** What is on the card now. */
    request: ShoppingRequestV1;
    /** The search the verdict allowed: the starting item, and the highest limit. */
    original: ShoppingRequestV1;
    onChange: (next: ShoppingRequestV1) => void;
}

const sameItem = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const Chip = ({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) => (
    <Pressable
        style={[styles.chip, selected && styles.chipOn]}
        onPress={onPress}
        disabled={selected}
        accessibilityRole="button"
        accessibilityState={{ selected: !!selected }}
        accessibilityLabel={label}
    >
        <Text style={[styles.chipText, selected && styles.chipTextOn]} translate={false}>{label}</Text>
    </Pressable>
);

/**
 * Change the limit or the item with one tap: the search runs straight away on this card.
 * Typing is the last resort, behind "Something else".
 */
export const AdjustSearch = ({ request, original, onChange }: AdjustSearchProps) => {
    const [typing, setTyping] = useState(false);
    const change = (c: SearchChange) => {
        setTyping(false);
        onChange(adjustedRequest(request, original, c));
    };

    const limit = original.priceMax?.minor ?? null;
    const prices = limit === null ? [] : priceChoices(limit);
    const money = (minor: number) => formatMoneyAnyCurrency(minor / 100, request.currency).replace(/\.00$/, '');
    const startingItem = original.query.charAt(0).toUpperCase() + original.query.slice(1);
    const items = [startingItem, ...itemChoices(original.query)];

    return (
        <View style={styles.wrap} testID="adjust-search">
            {prices.length > 1 ? (
                <View style={styles.row}>
                    {prices.map((minor) => (
                        <Chip
                            key={minor}
                            label={fillTokens(translateUiString('Up to {amount}'), { '{amount}': money(minor) })}
                            selected={request.priceMax?.minor === minor}
                            onPress={() => change({ priceMaxMinor: minor })}
                        />
                    ))}
                </View>
            ) : null}
            <View style={styles.row}>
                {items.map((item, i) => (
                    <Chip
                        key={item}
                        // The first is what the user typed, in their own words.
                        label={i === 0 ? item : translateUiString(item)}
                        selected={sameItem(request.query, item)}
                        onPress={() => change({ query: item })}
                    />
                ))}
                <Chip label={translateUiString('Something else')} selected={false} onPress={() => setTyping(true)} />
            </View>
            {typing ? <RefineSearchRow query={request.query} autoFocus onSubmit={(query) => change({ query })} /> : null}
        </View>
    );
};

const styles = StyleSheet.create({
    wrap: { marginTop: 10, gap: 8 },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: {
        minHeight: 36,
        justifyContent: 'center',
        paddingHorizontal: 12,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#2F3B4E',
    },
    chipOn: { backgroundColor: '#10B981', borderColor: '#10B981' },
    chipText: { color: '#E2E8F0', fontSize: 13, fontWeight: '500' },
    chipTextOn: { color: '#06281D', fontWeight: '700' },
});
