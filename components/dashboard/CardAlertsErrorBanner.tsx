import { AlertCircle, RefreshCw } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';

interface Props {
    onRetry: () => void;
}

/** Compact inline error when card alerts fail to load on the dashboard. */
export function CardAlertsErrorBanner({ onRetry }: Props) {
    return (
        <View style={styles.banner} accessibilityRole="alert">
            <View style={styles.row}>
                <AlertCircle color="#F59E0B" size={16} strokeWidth={2.2} />
                <Text style={styles.text}>
                    {translateUiString("Couldn't load card alerts.")}
                </Text>
            </View>
            <Pressable
                style={styles.retryBtn}
                onPress={onRetry}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Retry')}
            >
                <RefreshCw color="#10B981" size={13} strokeWidth={2.4} />
                <Text style={styles.retryText}>{translateUiString('Retry')}</Text>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    banner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        backgroundColor: '#111827',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 14,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#374151',
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
    },
    text: {
        flex: 1,
        color: '#D1D5DB',
        fontSize: 13,
        lineHeight: 18,
    },
    retryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        minHeight: 44,
        minWidth: 44,
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 8,
        backgroundColor: '#1F2937',
    },
    retryText: {
        color: '#10B981',
        fontSize: 12,
        fontWeight: '700',
    },
});
