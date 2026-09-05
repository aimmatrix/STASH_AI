import { useRouter } from 'expo-router';
import { Crown, MessageCircle } from 'lucide-react-native';
import { Platform, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useProStatus } from '../context/ProStatusContext';
import { persistRegionTaxChatContext } from '../lib/tax/regions/chatContext';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { isFeatureAvailable } from '../lib/featureGates';

type RegionTaxAiButtonProps = {
    onPress?: () => void;
    calculatorContext?: string;
    compact?: boolean;
    regionName?: string;
    /**
     * ISO code of the region this calculator is for (e.g. 'GB'). When set it is
     * handed to the chat screen as a search param so the conversation opens on
     * the SAME region the user was calculating in, rather than whatever the
     * profile resolves to. Omitted → the screen keeps its profile-based default.
     */
    regionCode?: string;
};

export function RegionTaxAiButton({
    onPress,
    calculatorContext,
    compact = false,
    regionName,
    regionCode,
}: RegionTaxAiButtonProps) {
    const router = useRouter();
    const { viewerIsPro, proStatusLoading, openPaywall } = useProStatus();
    // viewerIsPro reads `false` while entitlement is still loading — only a
    // resolved false may show the lock or open the paywall.
    const lockedForViewer = !viewerIsPro && !proStatusLoading;

    // Source-keyed i18n: a template literal can never match a translation key,
    // so every label is a FIXED English source string translated first, with the
    // region name (user/route data, not UI copy) substituted afterwards. Each
    // string therefore has a region and a no-region variant.
    const region = regionName?.trim() || '';
    const askLabel = region
        ? fillTokens(translateUiString('Ask {region} AI'), { '{region}': region })
        : translateUiString('Ask Tax AI');
    const subtitle = region
        ? fillTokens(translateUiString('Any {region} tax question · published tax guidance'), {
              '{region}': region,
          })
        : translateUiString('Any tax question · published tax guidance');
    const accessibilityLabel = region
        ? fillTokens(
              translateUiString(
                  lockedForViewer
                      ? 'Ask the {region} tax AI assistant — unlock with Stash Pro'
                      : 'Ask the {region} tax AI assistant',
              ),
              { '{region}': region },
          )
        : translateUiString(
              lockedForViewer
                  ? 'Ask the tax AI assistant — unlock with Stash Pro'
                  : 'Ask the tax AI assistant',
          );

    const handlePress = () => {
        // The AI tax assistant is a Stash Pro feature — the calculator above
        // stays free. Non-Pro taps open the paywall instead of the chat.
        // While entitlement is loading, do nothing — the next tap (or this
        // one, once resolved) goes through.
        if (proStatusLoading) return;
        if (!viewerIsPro) {
            openPaywall('tax');
            return;
        }

        if (onPress) {
            onPress();
            return;
        }

        void persistRegionTaxChatContext(calculatorContext)
            .catch(() => undefined)
            .finally(() => {
                // The calculator's own region wins over the profile-resolved
                // one — a user on the UK calculator must not land in a chat
                // answering for their profile's region.
                router.push(
                    regionCode
                        ? { pathname: '/region-tax-chat', params: { regionCode } }
                        : '/region-tax-chat',
                );
            });
    };

    // Cut-to-the-spine: tax is off-thesis — self-hide wherever embedded.
    if (!isFeatureAvailable('tax')) return null;

    return (
        <View style={[styles.wrap, compact && styles.wrapCompact]} testID="region-tax-ai-button">
            <Pressable
                onPress={handlePress}
                style={({ pressed }) => [styles.hitArea, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={accessibilityLabel}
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

                        {lockedForViewer ? (
                            <View style={styles.proLock} collapsable={false}>
                                <Crown size={12} color="#FBBF24" fill="#FBBF24" />
                                <Text style={styles.proLockLabel}>{translateUiString('Pro')}</Text>
                            </View>
                        ) : null}
                    </View>
                </View>
            </Pressable>

            {!compact ? (
                <Text style={styles.helper}>
                    {/* "official government documentation" over-claimed: the NG/AE/TR/OM
                        references are PwC/EY/KPMG/law-firm summaries, not government pages. */}
                    {translateUiString(
                        'Guidance grounded in published tax sources — not personalised tax advice.',
                    )}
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
    proLock: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginLeft: 8,
        flexShrink: 0,
        backgroundColor: 'rgba(11, 18, 32, 0.16)',
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },
    proLockLabel: {
        color: '#0B1220',
        fontSize: 11,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        lineHeight: 14,
    },
    pressed: {
        opacity: 0.9,
    },
});
