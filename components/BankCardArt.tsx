/** @jsxImportSource stash-keep-colours */ // the card's own colour
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';

type Variant = 'credit' | 'debit';
type Network = 'visa' | 'mastercard' | 'amex' | 'other';

export const CARD_COLOR_SWATCHES: { hex: string; label: string }[] = [
    { hex: '#10B981', label: 'Emerald' },
    { hex: '#0F172A', label: 'Midnight' },
    { hex: '#1A1F71', label: 'Visa Blue' },
    { hex: '#EB001B', label: 'Mastercard Red' },
    { hex: '#2E77BC', label: 'Amex Blue' },
    { hex: '#F59E0B', label: 'Amber' },
    { hex: '#7C3AED', label: 'Violet' },
    { hex: '#0EA5E9', label: 'Sky' },
    { hex: '#EC4899', label: 'Pink' },
    { hex: '#52525B', label: 'Graphite' },
];

function darken(hex: string, amount = 0.5): string {
    const m = /^#([0-9A-Fa-f]{6})$/.exec(hex);
    if (!m) return '#0F172A';
    const num = parseInt(m[1], 16);
    const r = Math.max(0, Math.round(((num >> 16) & 0xff) * amount));
    const g = Math.max(0, Math.round(((num >> 8) & 0xff) * amount));
    const b = Math.max(0, Math.round((num & 0xff) * amount));
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function defaultGradient(variant: Variant, network: Network): [string, string] {
    if (variant === 'debit') {
        return ['#052E1E', '#10B981'];
    }
    switch (network) {
        case 'visa': return ['#0F172A', '#1A1F71'];
        case 'mastercard': return ['#1A0A0A', '#EB001B'];
        case 'amex': return ['#0B1B2C', '#2E77BC'];
        default: return ['#064E3B', '#10B981'];
    }
}

function gradientFor(
    customColor: string | null | undefined,
    variant: Variant,
    network: Network,
): [string, string] {
    if (customColor && /^#[0-9A-Fa-f]{6}$/.test(customColor)) {
        return [darken(customColor, 0.4), customColor];
    }
    return defaultGradient(variant, network);
}

function networkLabel(network: Network, variant: Variant): string {
    if (variant === 'debit') return 'DEBIT';
    switch (network) {
        case 'visa': return 'VISA';
        case 'mastercard': return 'MASTERCARD';
        case 'amex': return 'AMEX';
        default: return 'CARD';
    }
}

export interface BankCardArtProps {
    variant: Variant;
    network?: Network;
    /** User-picked hex color, e.g. '#10B981'. Null/undefined falls back to network defaults. */
    customColor?: string | null;
    /** Headline name (e.g. card_name) */
    name: string;
    /** Optional secondary line (e.g. account_name when different from card_name) */
    subtitle?: string;
    /** Last 4 digits or institution short label */
    footer?: string;
    /** "MANUAL" / "LINKED" tag in the corner. */
    badge?: string;
}

/**
 * Visual card-art hero used on both credit and debit account screens.
 * Gradient comes from the user-picked color when provided, otherwise the
 * network or account-type default.
 */
export function BankCardArt({
    variant,
    network = 'other',
    customColor,
    name,
    subtitle,
    footer,
    badge,
}: BankCardArtProps) {
    const grad = gradientFor(customColor, variant, network);
    return (
        <LinearGradient
            colors={grad}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.card}
        >
            <View style={styles.top}>
                <Text style={styles.networkBadge}>{networkLabel(network, variant)}</Text>
                {badge ? <Text style={styles.manualBadge}>{badge}</Text> : <View style={{ width: 1 }} />}
            </View>
            <View style={styles.center}>
                <Text style={styles.name} numberOfLines={2}>
                    {name}
                </Text>
                {subtitle ? (
                    <Text style={styles.subtitle} numberOfLines={1}>
                        {subtitle}
                    </Text>
                ) : null}
            </View>
            <View style={styles.bottom}>
                <Text style={styles.footer}>{footer ?? '•••• •••• •••• ••••'}</Text>
            </View>
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    card: {
        borderRadius: 18,
        padding: 20,
        minHeight: 180,
        justifyContent: 'space-between',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.4,
        shadowRadius: 16,
        elevation: 4,
    },
    top: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    networkBadge: {
        color: 'rgba(255,255,255,0.92)',
        fontSize: 13,
        fontWeight: '800',
        letterSpacing: 2,
        fontFamily: 'Inter_700Bold',
    },
    manualBadge: {
        color: 'rgba(255,255,255,0.7)',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.2,
        backgroundColor: 'rgba(255,255,255,0.12)',
        paddingHorizontal: 7,
        paddingVertical: 3,
        borderRadius: 6,
        fontFamily: 'Inter_700Bold',
    },
    center: { gap: 4 },
    name: {
        color: '#FFFFFF',
        fontSize: 22,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    subtitle: {
        color: 'rgba(255,255,255,0.7)',
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
    },
    bottom: { gap: 4 },
    footer: {
        color: 'rgba(255,255,255,0.85)',
        fontSize: 16,
        letterSpacing: 2,
        fontFamily: 'Inter_600SemiBold',
    },
});
