// components/giveaway/ColourPicker.tsx
//
// The 2×2 photo-led colour picker from the approved design
// (scratchpad neo-design/Main.dc.html + EntryCard.dc.html). Shared by the entry
// pop-up and the hub so the two never drift. Each card = lid photo, colour
// name, "MacBook Neo" meta, and a check that fills emerald on the pick.

import { Pressable } from '../Pressable';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { accent, border, surface, text } from '../../constants/designTokens';
import { GIVEAWAY_COLOURS, GIVEAWAY_COLOUR_META, type GiveawayColour } from '../../lib/giveaway';
import { translateUiString } from '../../lib/i18n/translationStore';
import { LidPhoto } from './LidPhoto';

const t = translateUiString;

// Literal keys so the source-keyed i18n scanner finds each name.
export function colourLabel(c: GiveawayColour): string {
    switch (c) {
        case 'silver': return t('Silver');
        case 'blush': return t('Blush');
        case 'indigo': return t('Indigo');
        case 'citrus': return t('Citrus');
    }
}

interface ColourPickerProps {
    colours?: GiveawayColour[];
    selected: GiveawayColour | null;
    onSelect: (c: GiveawayColour) => void;
    /** Photo height inside each card. Entry card uses 92, hub 104. */
    photoHeight?: number;
    /** Hide the "MacBook Neo" meta line (the compact entry-card variant). */
    compact?: boolean;
    disabled?: boolean;
}

export function ColourPicker({
    colours,
    selected,
    onSelect,
    photoHeight = 104,
    compact = false,
    disabled = false,
}: ColourPickerProps) {
    const list = (colours ?? GIVEAWAY_COLOURS).filter((c) => c in GIVEAWAY_COLOUR_META);
    return (
        <View style={styles.grid} testID="giveaway-colour-grid">
            {list.map((c) => {
                const on = c === selected;
                return (
                    <Pressable
                        key={c}
                        testID={`giveaway-colour-${c}`}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on, disabled }}
                        accessibilityLabel={colourLabel(c)}
                        disabled={disabled}
                        onPress={() => onSelect(c)}
                        style={({ pressed }) => [
                            styles.card,
                            on ? styles.cardOn : null,
                            pressed && !disabled ? styles.cardPressed : null,
                        ]}
                    >
                        <View style={styles.cardBg} pointerEvents="none" />
                        <LidPhoto colour={c} width={999} height={photoHeight} radius={10} style={styles.photo} />
                        <View style={styles.meta}>
                            <View style={styles.metaText}>
                                <Text style={styles.name}>{colourLabel(c)}</Text>
                                {compact ? null : <Text style={styles.sub}>{t('MacBook Neo')}</Text>}
                            </View>
                            <View style={[styles.check, on ? styles.checkOn : null]}>
                                {on ? (
                                    <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
                                        <Path d="M5 12.5l4.5 4.5L19 7.5" stroke={accent.onAccent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
                                    </Svg>
                                ) : null}
                            </View>
                        </View>
                    </Pressable>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    // Two columns. 48% + 48% + the 10px gap must stay UNDER the row width or
    // flexWrap drops the second card to its own row (48.5% overshot by 0.7px
    // at 310px and rendered a single column). No flexGrow for the same reason.
    card: {
        width: '47%',
        borderRadius: 16,
        borderWidth: 2,
        borderColor: border.hairline,
        padding: 8,
        paddingBottom: 12,
        gap: 10,
        overflow: 'hidden',
    },
    // Two-layer background: a Pressable's own bg will not paint under a
    // full-size absolute child on Fabric, so the fill is its own layer.
    // Own radius (16 − 2pt border): Fabric does not clip absolute children
    // to the parent's rounded corners.
    cardBg: { ...StyleSheet.absoluteFillObject, backgroundColor: surface.panel, borderRadius: 14 },
    cardOn: { borderColor: accent.base },
    cardPressed: { opacity: 0.85 },
    photo: { width: '100%' },
    meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
    metaText: { flex: 1, minWidth: 0 },
    name: { color: text.primary, fontSize: 13.5, fontWeight: '700' },
    sub: { color: text.muted, fontSize: 10.5, marginTop: 2 },
    check: {
        width: 22, height: 22, borderRadius: 11,
        borderWidth: 1.5, borderColor: 'rgba(148,163,184,0.25)', // no token at this strength
        alignItems: 'center', justifyContent: 'center',
    },
    checkOn: { backgroundColor: accent.base, borderColor: accent.base },
});
