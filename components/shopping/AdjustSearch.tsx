import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import { adjustedRequest, itemOptions, priceChoices, sameItem, type SearchChange } from '../../lib/shoppingAdjust';
import type { ShoppingRequestV1 } from '../../supabase/functions/_shared/shoppingContract';
import { formatLimit } from './offerText';
import { RefineSearchRow } from './RefineSearchRow';

interface AdjustSearchProps {
    /** What is on the card now. */
    request: ShoppingRequestV1;
    /** The search the verdict allowed: the starting item, and the highest limit. */
    original: ShoppingRequestV1;
    onChange: (next: ShoppingRequestV1) => void;
    /** A search is running: the chips stay put, dimmed and not tappable, so the card does not jump. */
    busy?: boolean;
}

const Chip = ({ label, selected, busy, onPress }: { label: string; selected?: boolean; busy?: boolean; onPress: () => void }) => (
    <Pressable
        style={[styles.chip, selected && styles.chipOn]}
        onPress={onPress}
        disabled={selected || busy}
        accessibilityRole="button"
        accessibilityState={{ selected: !!selected, disabled: !!(selected || busy) }}
        accessibilityLabel={label}
        // The pill stays 36pt tall so the row is not heavier; the tap area is 44pt.
        hitSlop={{ top: 4, bottom: 4 }}
    >
        <Text style={[styles.chipText, selected && styles.chipTextOn]} translate={false}>{label}</Text>
    </Pressable>
);

/**
 * Change the limit or the item with one tap: the search runs straight away on this card.
 * Typing is the last resort, behind "Something else".
 */
export const AdjustSearch = ({ request, original, onChange, busy }: AdjustSearchProps) => {
    const [typing, setTyping] = useState(false);
    const change = (c: SearchChange) => {
        setTyping(false);
        onChange(adjustedRequest(request, original, c));
    };

    const limit = original.priceMax?.minor ?? null;
    const prices = limit === null ? [] : priceChoices(limit);
    // The currency's own minor unit, no pence on a round limit, and bidi-isolated for Arabic-script locales.
    const money = (minor: number) => formatLimit(minor, request.currency);
    const items = itemOptions(original.query);

    return (
        <View style={[styles.wrap, busy && styles.wrapBusy]} testID="adjust-search">
            {prices.length > 1 ? (
                <View style={styles.row}>
                    {prices.map((minor) => (
                        <Chip
                            key={minor}
                            label={fillTokens(translateUiString('Up to {amount}'), { '{amount}': money(minor) })}
                            selected={request.priceMax?.minor === minor}
                            busy={busy}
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
                        busy={busy}
                        onPress={() => change({ query: item })}
                    />
                ))}
                <Chip label={translateUiString('Something else')} selected={false} busy={busy} onPress={() => setTyping(true)} />
            </View>
            {typing ? <RefineSearchRow query={request.query} autoFocus disabled={busy} onSubmit={(query) => change({ query })} /> : null}
        </View>
    );
};

const styles = StyleSheet.create({
    wrap: { marginTop: 10, gap: 8 },
    wrapBusy: { opacity: 0.5 },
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
