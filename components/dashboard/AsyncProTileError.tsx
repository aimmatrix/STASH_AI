import { AlertCircle, RefreshCw } from 'lucide-react-native';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';

interface Props {
    title: string;
    message?: string;
    onRetry: () => void;
}

/**
 * Compact dark-theme inline error for async Pro dashboard tiles (cashflow / net
 * worth). Memoized — dashboard-render-cost pass: rendered from the widget
 * switch, which redraws every widget's JSX on any unrelated re-render. Props
 * are primitive strings plus a stable useCallback retry handler.
 */
export const AsyncProTileError = memo(function AsyncProTileError({ title, message, onRetry }: Props) {
    const body = message ?? translateUiString("Couldn't load this tile. Check your connection and try again.");

    return (
        <View style={styles.tile} accessibilityRole="alert">
            <View style={styles.header}>
                <Text style={styles.title}>{title}</Text>
                <AlertCircle color="#F87171" size={18} strokeWidth={2.2} />
            </View>
            <Text style={styles.message}>{body}</Text>
            <Pressable
                style={styles.retryBtn}
                onPress={onRetry}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Retry')}
            >
                <RefreshCw color="#10B981" size={14} strokeWidth={2.4} />
                <Text style={styles.retryText}>{translateUiString('Retry')}</Text>
            </Pressable>
        </View>
    );
});

/**
 * Thin banner when cached tile data is visible but a refresh failed.
 * Memoized for the same reason as AsyncProTileError above — its only prop is
 * a stable useCallback in every call site (cashflow/net-worth/card-alerts
 * retry handlers).
 */
export const ProTileRefreshBanner = memo(function ProTileRefreshBanner({ onRetry }: { onRetry: () => void }) {
    return (
        <View style={styles.banner} accessibilityRole="alert">
            <Text style={styles.bannerText}>
                {translateUiString("Couldn't refresh — showing last saved data.")}
            </Text>
            <Pressable
                style={styles.bannerRetryBtn}
                onPress={onRetry}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Retry')}
            >
                <Text style={styles.bannerRetry}>{translateUiString('Retry')}</Text>
            </Pressable>
        </View>
    );
});

const styles = StyleSheet.create({
    tile: {
        backgroundColor: '#111827',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#7F1D1D55',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    title: {
        color: '#6B7280',
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1.2,
    },
    message: {
        color: '#FCA5A5',
        fontSize: 13,
        lineHeight: 18,
        marginBottom: 12,
    },
    retryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: 6,
        minHeight: 44,
        paddingVertical: 8,
        paddingHorizontal: 12,
        justifyContent: 'center',
        borderRadius: 8,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
    },
    retryText: {
        color: '#10B981',
        fontSize: 13,
        fontWeight: '700',
    },
    banner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        backgroundColor: '#1F2937',
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 12,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: '#374151',
    },
    bannerText: {
        flex: 1,
        color: '#9CA3AF',
        fontSize: 12,
        lineHeight: 16,
    },
    bannerRetryBtn: {
        minHeight: 44,
        minWidth: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    bannerRetry: {
        color: '#10B981',
        fontSize: 12,
        fontWeight: '700',
    },
});
