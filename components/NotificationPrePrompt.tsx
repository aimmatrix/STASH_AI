import { Bell, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { ScreenOverlay } from './ScreenOverlay';
import { Text } from './Text';

interface Props {
    visible: boolean;
    onEnable: () => void;
    onDismiss: () => void;
}

/**
 * Contextual pre-prompt shown BEFORE the OS notification permission dialog.
 *
 * Users see this the first time after signup/onboarding. Only if they tap
 * "Turn on" do we actually call `requestPermissionsInteractively()` — which
 * is what surfaces the real OS prompt. Rejected OS prompts are permanent on
 * iOS, so we never want to fire it blind.
 */
export function NotificationPrePrompt({ visible, onEnable, onDismiss }: Props) {
    return (
        // In-tree overlay, not a native Modal — see components/ScreenOverlay.tsx (dashboard freeze class).
        <ScreenOverlay visible={visible} animationType="fade" onRequestClose={onDismiss}>
            <View style={styles.backdrop}>
                <View style={styles.card}>
                    <Pressable
                        ph-label="notif-prompt.dismiss"
                        style={styles.close}
                        onPress={onDismiss}
                        accessibilityRole="button"
                        accessibilityLabel="Dismiss notification prompt"
                        hitSlop={12}
                    >
                        <X size={18} color="#AAAAAA" />
                    </Pressable>

                    <View style={styles.iconWrap}>
                        <Bell size={28} color="#10B981" />
                    </View>

                    <Text style={styles.title}>Stay on top of your money</Text>
                    <Text style={styles.body}>
                        Turn on notifications so we can remind you when:
                    </Text>

                    <View style={styles.bullets}>
                        <Text style={styles.bullet}>• Payday is here and your safe-to-spend updates</Text>
                        <Text style={styles.bullet}>• A category is close to its budget limit</Text>
                        <Text style={styles.bullet}>• Your weekly savings recap is ready</Text>
                        <Text style={styles.bullet}>• A subscription is about to charge</Text>
                    </View>

                    <Text style={styles.fineprint}>
                        You can change this anytime in your phone's Settings.
                    </Text>

                    <Pressable
                        ph-label="notif-prompt.enable"
                        style={styles.primaryBtn}
                        onPress={onEnable}
                        accessibilityRole="button"
                        accessibilityLabel="Turn on notifications"
                    >
                        <Text style={styles.primaryBtnText}>Turn on notifications</Text>
                    </Pressable>

                    <Pressable
                        ph-label="notif-prompt.skip"
                        style={styles.secondaryBtn}
                        onPress={onDismiss}
                        accessibilityRole="button"
                        accessibilityLabel="Skip for now"
                    >
                        <Text style={styles.secondaryBtnText}>Not now</Text>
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
        fontSize: 14,
        color: '#AAAAAA',
        marginBottom: 12,
    },
    bullets: {
        marginBottom: 16,
    },
    bullet: {
        fontSize: 13,
        color: '#DDDDDD',
        lineHeight: 22,
    },
    fineprint: {
        fontSize: 12,
        color: '#666666',
        marginBottom: 20,
    },
    primaryBtn: {
        backgroundColor: '#10B981',
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
        marginBottom: 8,
    },
    primaryBtnText: {
        color: '#000000',
        fontSize: 15,
        fontWeight: '700',
    },
    secondaryBtn: {
        paddingVertical: 12,
        alignItems: 'center',
    },
    secondaryBtnText: {
        color: '#AAAAAA',
        fontSize: 14,
    },
});
