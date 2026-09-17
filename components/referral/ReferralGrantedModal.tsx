import { Gift, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { ScreenOverlay } from '../ScreenOverlay';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';
import type { ReferralGrantedPayload } from '../../lib/referral';

interface Props {
    visible: boolean;
    payload: ReferralGrantedPayload | null;
    onDismiss: () => void;
}

function formatProUntil(iso: string): string {
    try {
        return new Date(iso).toLocaleDateString(undefined, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
        });
    } catch {
        return iso;
    }
}

export function ReferralGrantedModal({ visible, payload, onDismiss }: Props) {
    if (!payload) return null;

    const dateLabel = formatProUntil(payload.proUntil);
    const title = translateUiString("You've unlocked {days} days of Pro 🎉 — until {date}")
        .replace('{days}', String(payload.rewardDays))
        .replace('{date}', dateLabel);

    return (
        <ScreenOverlay visible={visible} animationType="fade" onRequestClose={onDismiss}>
            <View style={styles.backdrop}>
                <View style={styles.card}>
                    <Pressable
                        style={styles.close}
                        onPress={onDismiss}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Dismiss')}
                        hitSlop={12}
                    >
                        <X size={18} color="#AAAAAA" />
                    </Pressable>

                    <View style={styles.iconWrap}>
                        <Gift size={28} color="#10B981" />
                    </View>

                    <Text style={styles.title}>{title}</Text>
                    <Text style={styles.body}>
                        {translateUiString('Your friend gets their Pro days once you log your first expense.')}
                    </Text>

                    <Pressable
                        style={styles.primaryBtn}
                        onPress={onDismiss}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Awesome')}
                    >
                        <Text style={styles.primaryBtnText}>{translateUiString('Awesome')}</Text>
                    </Pressable>
                </View>
            </View>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.75)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    card: {
        width: '100%',
        maxWidth: 380,
        backgroundColor: '#0a0a0a',
        borderRadius: 20,
        padding: 24,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    close: {
        position: 'absolute',
        top: 12,
        right: 12,
        padding: 4,
        zIndex: 1,
    },
    iconWrap: {
        alignSelf: 'flex-start',
        backgroundColor: '#10B98115',
        padding: 12,
        borderRadius: 14,
        marginBottom: 16,
    },
    title: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        marginBottom: 8,
        fontFamily: 'Inter_700Bold',
    },
    body: {
        fontFamily: 'Inter_400Regular',
        fontSize: 14,
        color: '#AAAAAA',
        marginBottom: 20,
        lineHeight: 20,
    },
    primaryBtn: {
        backgroundColor: '#10B981',
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
    },
    primaryBtnText: {
        fontFamily: 'Inter_700Bold',
        color: '#000000',
        fontSize: 15,
        fontWeight: '700',
    },
});
