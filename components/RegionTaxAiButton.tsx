import { useRouter } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { persistRegionTaxChatContext } from '../lib/tax/regions/chatContext';

type RegionTaxAiButtonProps = {
    onPress?: () => void;
    calculatorContext?: string;
    compact?: boolean;
    regionName?: string;
};

export function RegionTaxAiButton({
    onPress,
    calculatorContext,
    compact = false,
    regionName,
}: RegionTaxAiButtonProps) {
    const router = useRouter();

    const region = regionName?.trim() || '';
    const askLabel = `Ask ${region || 'Tax'} AI`;
    const subtitle = `Any ${region ? `${region} ` : ''}tax question · official government guidance`;

    const handlePress = () => {
        if (onPress) {
            onPress();
            return;
        }

        void persistRegionTaxChatContext(calculatorContext)
            .catch(() => undefined)
            .finally(() => {
                router.push('/region-tax-chat');
            });
    };

    return (
        <View style={[styles.wrap, compact && styles.wrapCompact]} testID="region-tax-ai-button">
            <Pressable
                onPress={handlePress}
                style={({ pressed }) => [styles.hitArea, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={`Ask ${region || ''} tax AI assistant`.replace(/\s+/g, ' ').trim()}
            >
                <View style={[styles.button, compact && styles.buttonCompact]} collapsable={false}>
                    <View style={styles.row} collapsable={false}>
                        <View style={[styles.iconWrap, compact && styles.iconWrapCompact]}>
                            <MessageCircle size={compact ? 14 : 15} color="#0B1220" strokeWidth={2.2} />
                        </View>

                        {compact ? (
                            <Text style={styles.compactLabel} numberOfLines={1} ellipsizeMode="tail">
                                {askLabel}
                            </Text>
                        ) : (
                            <View style={styles.textColumn} collapsable={false}>
                                <Text style={styles.title} numberOfLines={1}>
                                    {askLabel}
                                </Text>
                                <Text style={styles.subtitle} numberOfLines={2}>
                                    {subtitle}
                                </Text>
                            </View>
                        )}
                    </View>
                </View>
            </Pressable>

            {!compact ? (
                <Text style={styles.helper}>
                    Guidance based on official government documentation — not personalised tax advice.
                </Text>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        alignSelf: 'stretch',
        marginTop: 4,
        marginBottom: 4,
    },
    wrapCompact: {
        marginTop: 10,
        marginBottom: 0,
    },
    hitArea: {
        alignSelf: 'stretch',
    },
    // Visual chrome on a plain View — Pressable only handles the tap (iOS New Arch safe).
    button: {
        borderRadius: 12,
        backgroundColor: '#10B981',
        borderWidth: 1,
        borderColor: '#059669',
        paddingHorizontal: 12,
        paddingVertical: Platform.OS === 'ios' ? 9 : 10,
        overflow: 'hidden',
    },
    buttonCompact: {
        paddingHorizontal: 10,
        paddingVertical: Platform.OS === 'ios' ? 8 : 9,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        width: '100%',
    },
    iconWrap: {
        width: 28,
        height: 28,
        borderRadius: 7,
        backgroundColor: 'rgba(255, 255, 255, 0.22)',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 8,
        flexShrink: 0,
    },
    iconWrapCompact: {
        width: 26,
        height: 26,
        marginRight: 7,
    },
    textColumn: {
        flex: 1,
        minWidth: 0,
        justifyContent: 'center',
    },
    compactLabel: {
        flex: 1,
        minWidth: 0,
        color: '#0B1220',
        fontSize: 13,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        lineHeight: 17,
        ...Platform.select({
            ios: { marginTop: -1 },
            default: {},
        }),
    },
    title: {
        color: '#0B1220',
        fontSize: 13,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        lineHeight: 17,
    },
    subtitle: {
        color: 'rgba(11, 18, 32, 0.72)',
        fontSize: 10,
        lineHeight: 14,
        fontFamily: 'Inter_400Regular',
        marginTop: 1,
    },
    helper: {
        color: '#94A3B8',
        fontSize: 11,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        lineHeight: 15,
        paddingHorizontal: 8,
        marginTop: 8,
    },
    pressed: {
        opacity: 0.9,
    },
});
