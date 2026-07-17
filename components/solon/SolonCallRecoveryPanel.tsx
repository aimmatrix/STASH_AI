import { PhoneOff, Sparkles } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';
import type { VoiceErrorKind } from '../../lib/voiceTurnLogic';
import { isUpgradeVoiceErrorKind, voiceFatalRecoveryCopy } from '../../lib/voiceTurnLogic';

interface Props {
    message: string;
    kind: VoiceErrorKind | null;
    reduceMotion?: boolean;
    onUpgrade: () => void;
    onClose: () => void;
}

/** In-call recovery surface for fatal Solon voice errors — no native Alert. */
export function SolonCallRecoveryPanel({ message, kind, reduceMotion, onUpgrade, onClose }: Props) {
    const copy = voiceFatalRecoveryCopy(kind, message);
    const showUpgrade = kind != null && isUpgradeVoiceErrorKind(kind);
    const eyebrow = translateUiString('Call ended');
    const title = translateUiString(copy.title);
    const body = translateUiString(copy.body);
    const accessibilityLabel = [eyebrow, title, body]
        .filter((part, index, all) => all.indexOf(part) === index)
        .join('. ');

    return (
        <Animated.View
            entering={reduceMotion ? undefined : FadeIn.duration(240)}
            style={styles.panel}
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
            accessibilityLabel={accessibilityLabel}
        >
            <Text style={styles.eyebrow}>{eyebrow}</Text>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.body}>{body}</Text>

            <View style={styles.actions}>
                {showUpgrade ? (
                    <Pressable
                        style={styles.upgradeBtn}
                        onPress={onUpgrade}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Upgrade to Pro')}
                    >
                        <Sparkles color="#000" size={18} strokeWidth={2.2} />
                        <Text style={styles.upgradeText}>{translateUiString('Upgrade to Pro')}</Text>
                    </Pressable>
                ) : null}
                <Pressable
                    style={[styles.closeBtn, !showUpgrade && styles.closeBtnPrimary]}
                    onPress={onClose}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Close call')}
                >
                    <PhoneOff color="#F9FAFB" size={18} strokeWidth={2.2} />
                    <Text style={styles.closeText}>{translateUiString('Close call')}</Text>
                </Pressable>
            </View>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    panel: {
        marginTop: 20,
        width: '100%',
        backgroundColor: '#111827',
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        borderColor: '#374151',
    },
    eyebrow: {
        color: '#6B7280',
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.4,
        marginBottom: 6,
    },
    title: {
        color: '#F9FAFB',
        fontSize: 18,
        fontWeight: '700',
        marginBottom: 8,
    },
    body: {
        color: '#9CA3AF',
        fontSize: 14,
        lineHeight: 20,
        marginBottom: 16,
    },
    actions: {
        gap: 10,
    },
    upgradeBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
    },
    upgradeText: {
        color: '#000',
        fontSize: 15,
        fontWeight: '800',
    },
    closeBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#1F2937',
        borderRadius: 12,
        paddingVertical: 14,
        borderWidth: 1,
        borderColor: '#374151',
    },
    closeBtnPrimary: {
        backgroundColor: '#DC2626',
        borderColor: '#DC2626',
    },
    closeText: {
        color: '#F9FAFB',
        fontSize: 15,
        fontWeight: '700',
    },
});
